import { PaymentMethod, PriceTier } from '@prisma/client';
import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import { z } from 'zod';
import { hashInvoiceRecord, logSecurityAudit, requirePermission } from '../../utils/crypto';
import { getPrisma, num } from '../../utils/prisma';

const allocationSchema = z.object({
  treasuryId: z.string().nullable().optional(),
  method: z.nativeEnum(PaymentMethod).exclude(['SPLIT']),
  amount: z.number().positive(),
  referenceCode: z.string().optional(),
});

const updateInvoiceSchema = z.object({
  customerId: z.string().nullable().optional(),
  paymentMethod: z.nativeEnum(PaymentMethod),
  paymentRef: z.string().optional(),
  paidAmount: z.number().nonnegative().optional(),
  dueDate: z.string().nullable().optional(),
  discountTotal: z.number().min(0).default(0),
  applyPromotions: z.boolean().default(true),
  redeemPoints: z.number().int().min(0).default(0),
  useStoreCredit: z.number().min(0).default(0),
  notes: z.string().optional(),
  allocations: z.array(allocationSchema).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().positive(),
        priceTier: z.nativeEnum(PriceTier).default(PriceTier.RETAIL),
        customUnitPrice: z.number().nonnegative().optional(),
        discountAmount: z.number().min(0).default(0),
      })
    )
    .min(1),
});

function treasuryTypeForMethod(method: PaymentMethod): string {
  if (method === 'INSTAPAY') return 'INSTAPAY';
  if (method === 'VODAFONE_CASH') return 'WALLET';
  if (method === 'CARD') return 'BANK_POS';
  return 'CASH_DRAWER';
}

export default defineEventHandler(async (event) => {
  const actor = await requirePermission(event, 'pos_sell');
  const invoiceId = getRouterParam(event, 'id');
  if (!invoiceId) throw createError({ statusCode: 400, statusMessage: 'معرف الفاتورة مطلوب' });
  const body = updateInvoiceSchema.parse(await readBody(event));
  const prisma = getPrisma();

  const updatedInvoice = await prisma.$transaction(async (tx) => {
    const existing = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: { items: true, allocations: true, returns: true },
    });
    if (!existing) throw createError({ statusCode: 404, statusMessage: 'الفاتورة غير موجودة' });
    if (existing.status !== 'COMPLETED' || existing.returns.length > 0 || num(existing.returnedTotal) > 0) {
      throw createError({
        statusCode: 409,
        statusMessage: 'لا يمكن تعديل فاتورة تم تسجيل مرتجع عليها.',
      });
    }

    // 1. Reverse old invoice stock & batches
    for (const oldItem of existing.items) {
      const oldProd = await tx.product.findUnique({ where: { id: oldItem.productId } });
      if (oldProd) {
        await tx.product.update({
          where: { id: oldProd.id },
          data: { stockQty: { increment: num(oldItem.quantity) } },
        });
      }
      const latestBatch = await tx.productBatch.findFirst({
        where: { productId: oldItem.productId },
        orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }],
      });
      if (latestBatch) {
        await tx.productBatch.update({
          where: { id: latestBatch.id },
          data: { qty: { increment: num(oldItem.quantity) } },
        });
      }
    }

    // 2. Reverse old treasury allocations
    for (const oldAl of existing.allocations) {
      if (oldAl.method !== PaymentMethod.CREDIT && oldAl.treasuryId) {
        const netDeposit = Number((num(oldAl.amount) - num(oldAl.feeAmount)).toFixed(2));
        await tx.treasuryAccount
          .update({
            where: { id: oldAl.treasuryId },
            data: { currentBalance: { decrement: netDeposit } },
          })
          .catch(() => {});
      }
    }

    // 3. Reverse old customer ledger
    if (existing.customerId) {
      const oldCus = await tx.customer.findUnique({ where: { id: existing.customerId } });
      if (oldCus) {
        const oldCreditPortion = Number(
          existing.allocations
            .filter((a) => a.method === PaymentMethod.CREDIT)
            .reduce((s, a) => s + num(a.amount), 0)
            .toFixed(2)
        );
        await tx.customer.update({
          where: { id: oldCus.id },
          data: {
            balanceDue: Math.max(0, Number((num(oldCus.balanceDue) - oldCreditPortion).toFixed(2))),
            totalPurchases: Math.max(0, Number((num(oldCus.totalPurchases) - num(existing.grandTotal)).toFixed(2))),
            loyaltyPoints: Math.max(
              0,
              oldCus.loyaltyPoints - (existing.loyaltyPointsEarned || 0) + (existing.loyaltyPointsRedeemed || 0)
            ),
            storeCreditBalance: Number((num(oldCus.storeCreditBalance) + num(existing.storeCreditUsed)).toFixed(2)),
          },
        });
      }
    }

    await tx.paymentTransaction.deleteMany({ where: { invoiceId: existing.id } });
    await tx.invoicePaymentAllocation.deleteMany({ where: { invoiceId: existing.id } });
    await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
    await tx.stockMovement.deleteMany({ where: { refId: existing.invoiceNumber, type: 'SALE' } });

    // 4. Recompute & apply updated invoice
    const settings = await tx.storeSettings.findUnique({ where: { id: 1 } });
    const allowNegative = Boolean(settings?.allowNegativeStock);
    const vatPercent = num(settings?.vatPercent);
    const cardFeePercent = num(settings?.cardFeePercent, 1.5);

    let subtotal = 0;
    let itemDiscountTotal = 0;
    let totalCost = 0;

    const preparedItems: Array<{
      productId: string;
      productName: string;
      sku: string;
      unit: string;
      priceTier: PriceTier;
      quantity: number;
      unitPriceSnapshot: number;
      unitCostSnapshot: number;
      discountAmount: number;
      lineTotal: number;
      lineProfit: number;
      stockAfter: number;
    }> = [];

    for (const line of body.items) {
      const product = await tx.product.findUnique({ where: { id: line.productId } });
      if (!product) throw createError({ statusCode: 404, statusMessage: 'أحد الأصناف غير موجود' });
      const available = num(product.stockQty);
      if (!allowNegative && available < line.quantity) {
        throw createError({
          statusCode: 409,
          statusMessage: `الرصيد غير كافٍ للصنف ${product.name} (المتاح ${available})`,
        });
      }

      let unitPrice = num(product.salePrice);
      if (line.priceTier === PriceTier.HALF_WHOLESALE && num(product.halfWholesalePrice) > 0) {
        unitPrice = num(product.halfWholesalePrice);
      } else if (line.priceTier === PriceTier.WHOLESALE && num(product.wholesalePrice) > 0) {
        unitPrice = num(product.wholesalePrice);
      } else if (line.priceTier === PriceTier.CUSTOM && line.customUnitPrice !== undefined) {
        unitPrice = line.customUnitPrice;
      }

      const unitCost = num(product.costPrice);
      const gross = unitPrice * line.quantity;
      const lineTotal = Math.max(0, gross - line.discountAmount);
      const lineCost = unitCost * line.quantity;
      const lineProfit = Number((lineTotal - lineCost).toFixed(2));
      const stockAfter = Number((available - line.quantity).toFixed(2));

      subtotal += gross;
      itemDiscountTotal += line.discountAmount;
      totalCost += lineCost;

      preparedItems.push({
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        unit: product.unit,
        priceTier: line.priceTier,
        quantity: line.quantity,
        unitPriceSnapshot: unitPrice,
        unitCostSnapshot: unitCost,
        discountAmount: line.discountAmount,
        lineTotal: Number(lineTotal.toFixed(2)),
        lineProfit,
        stockAfter,
      });
    }

    let promotionDiscount = 0;
    if (body.applyPromotions) {
      const now = new Date();
      const promos = await tx.storePromotion.findMany({ where: { active: true } });
      const totalQty = preparedItems.reduce((s, i) => s + i.quantity, 0);
      for (const promo of promos) {
        if (promo.startsAt && promo.startsAt > now) continue;
        if (promo.endsAt && promo.endsAt < now) continue;
        if (subtotal < num(promo.minSubtotal) || totalQty < num(promo.minQty)) continue;
        const candidate = promo.ruleType === 'PERCENT' ? (subtotal * num(promo.value)) / 100 : num(promo.value);
        if (candidate > promotionDiscount) promotionDiscount = candidate;
      }
      promotionDiscount = Number(Math.min(subtotal - itemDiscountTotal, promotionDiscount).toFixed(2));
    }

    let customerName = 'عميل نقدي';
    let loyaltyDiscount = 0;
    let storeCreditApplied = 0;
    let redeemedPoints = 0;
    const customer = body.customerId ? await tx.customer.findUnique({ where: { id: body.customerId } }) : null;
    if (customer) {
      customerName = customer.name;
      if (body.redeemPoints > 0 && settings?.loyaltyEnabled) {
        const minPts = settings.minRedeemPoints || 10;
        if (body.redeemPoints <= customer.loyaltyPoints && body.redeemPoints >= minPts) {
          redeemedPoints = body.redeemPoints;
          loyaltyDiscount = Number((redeemedPoints * num(settings.pointValueEgp, 1)).toFixed(2));
        }
      }
      if (body.useStoreCredit > 0 && num(customer.storeCreditBalance) > 0) {
        storeCreditApplied = Math.min(num(customer.storeCreditBalance), body.useStoreCredit);
      }
    }

    const totalDiscounts = Number((itemDiscountTotal + body.discountTotal + promotionDiscount + loyaltyDiscount).toFixed(2));
    const taxableBase = Math.max(0, subtotal - totalDiscounts);
    const vatAmount = Number(((taxableBase * vatPercent) / 100).toFixed(2));
    const grandTotal = Number(Math.max(0, taxableBase + vatAmount - storeCreditApplied).toFixed(2));
    const netProfit = Number((grandTotal - totalCost).toFixed(2));

    const hasExplicitPaid = body.paidAmount !== undefined && body.paidAmount !== null;
    const paidInput =
      body.paymentMethod === PaymentMethod.CREDIT ? 0 : hasExplicitPaid ? Number(body.paidAmount) : grandTotal;

    if (!customer) {
      if (
        body.paymentMethod === PaymentMethod.CREDIT ||
        (body.allocations || []).some((a) => a.method === PaymentMethod.CREDIT)
      ) {
        throw createError({
          statusCode: 400,
          statusMessage: 'العميل النقدي السريع لا يدعم البيع الآجل.',
        });
      }
      if (body.paymentMethod !== PaymentMethod.SPLIT && paidInput < grandTotal - 0.01) {
        throw createError({
          statusCode: 400,
          statusMessage: `لا يمكن ترك متبقي (${(grandTotal - paidInput).toFixed(2)} ج.م) لعميل نقدي سريع.`,
        });
      }
    }

    const activeTreasuries = await tx.treasuryAccount.findMany({ where: { active: true } });
    let allocInputs: Array<{
      treasuryId?: string | null;
      method: PaymentMethod;
      amount: number;
      referenceCode?: string;
    }> = [];

    if (body.allocations && body.allocations.length > 0) {
      const allocSum = Number(body.allocations.reduce((s, a) => s + Number(a.amount || 0), 0).toFixed(2));
      if (!customer && allocSum < grandTotal - 0.01) {
        throw createError({ statusCode: 400, statusMessage: 'إجمالي الدفعات للعميل النقدي يجب أن يغطي الفاتورة بالكامل.' });
      }
      allocInputs = [...body.allocations];
      if (customer && allocSum < grandTotal - 0.01) {
        allocInputs.push({ treasuryId: null, method: PaymentMethod.CREDIT, amount: Number((grandTotal - allocSum).toFixed(2)), referenceCode: '' });
      }
    } else if (body.paymentMethod === PaymentMethod.CREDIT) {
      allocInputs = grandTotal > 0 ? [{ treasuryId: null, method: PaymentMethod.CREDIT, amount: grandTotal, referenceCode: '' }] : [];
    } else {
      const effectiveMethod = body.paymentMethod === PaymentMethod.SPLIT ? PaymentMethod.CASH : body.paymentMethod;
      const settled = Math.min(grandTotal, Math.max(0, paidInput));
      if (settled > 0.009) {
        allocInputs.push({
          treasuryId: null,
          method: effectiveMethod,
          amount: Number(settled.toFixed(2)),
          referenceCode: body.paymentRef || '',
        });
      }
      const unpaidRemainder = Number(Math.max(0, grandTotal - settled).toFixed(2));
      if (customer && unpaidRemainder > 0.009) {
        allocInputs.push({ treasuryId: null, method: PaymentMethod.CREDIT, amount: unpaidRemainder, referenceCode: '' });
      }
    }

    const creditIncrement = Number(
      allocInputs
        .filter((a) => a.method === PaymentMethod.CREDIT)
        .reduce((s, a) => s + a.amount, 0)
        .toFixed(2)
    );

    if (customer && creditIncrement > 0 && num(customer.creditLimit) > 0) {
      if (num(customer.balanceDue) + creditIncrement > num(customer.creditLimit)) {
        throw createError({
          statusCode: 409,
          statusMessage: `تجاوز الحد الائتماني للعميل (${num(customer.creditLimit).toFixed(2)} ج.م)`,
        });
      }
    }

    const resolvedAllocations: Array<{
      treasuryId: string | null;
      treasuryName: string;
      method: PaymentMethod;
      amount: number;
      feeAmount: number;
      referenceCode: string;
    }> = [];

    for (const al of allocInputs) {
      if (al.method === PaymentMethod.CREDIT) {
        resolvedAllocations.push({
          treasuryId: null,
          treasuryName: 'آجل على العميل',
          method: al.method,
          amount: al.amount,
          feeAmount: 0,
          referenceCode: al.referenceCode || '',
        });
        continue;
      }
      const targetType = treasuryTypeForMethod(al.method);
      const treasury =
        (al.treasuryId ? activeTreasuries.find((t) => t.id === al.treasuryId) : null) ||
        activeTreasuries.find((t) => t.type === targetType) ||
        activeTreasuries.find((t) => t.isDefault) ||
        activeTreasuries[0];
      const feeAmount = al.method === PaymentMethod.CARD ? Number(((al.amount * cardFeePercent) / 100).toFixed(2)) : 0;
      const netDeposit = Number((al.amount - feeAmount).toFixed(2));
      if (treasury) {
        await tx.treasuryAccount.update({
          where: { id: treasury.id },
          data: { currentBalance: { increment: netDeposit } },
        });
      }
      resolvedAllocations.push({
        treasuryId: treasury?.id || null,
        treasuryName: treasury?.name || 'الخزينة الرئيسية',
        method: al.method,
        amount: al.amount,
        feeAmount,
        referenceCode: al.referenceCode || body.paymentRef || '',
      });
    }

    const settledNonCredit = Number(
      resolvedAllocations
        .filter((a) => a.method !== PaymentMethod.CREDIT)
        .reduce((s, a) => s + a.amount, 0)
        .toFixed(2)
    );
    const paidAmount =
      body.paymentMethod === PaymentMethod.CREDIT
        ? 0
        : body.paymentMethod === PaymentMethod.SPLIT
          ? settledNonCredit
          : Number(paidInput.toFixed(2));
    const changeAmount = creditIncrement > 0 ? 0 : Number(Math.max(0, paidAmount - grandTotal).toFixed(2));
    const persistedPaymentMethod =
      resolvedAllocations.filter((a) => a.amount > 0).length > 1 ? PaymentMethod.SPLIT : body.paymentMethod;

    const earnRate = num(settings?.earnRateEgpPerPoint, 50);
    const earnedPoints =
      customer && settings?.loyaltyEnabled && creditIncrement < grandTotal
        ? Math.floor(Math.max(0, grandTotal - creditIncrement) / Math.max(1, earnRate))
        : 0;

    if (customer) {
      await tx.customer.update({
        where: { id: customer.id },
        data: {
          balanceDue: { increment: creditIncrement },
          totalPurchases: { increment: grandTotal },
          loyaltyPoints: Math.max(0, customer.loyaltyPoints - redeemedPoints + earnedPoints),
          storeCreditBalance: Math.max(0, num(customer.storeCreditBalance) - storeCreditApplied),
          lastPurchaseAt: new Date(),
        },
      });
    }

    const updatedHash = hashInvoiceRecord(existing.prevHash, existing.invoiceNumber, grandTotal, 'completed');

    const saved = await tx.invoice.update({
      where: { id: existing.id },
      data: {
        customerId: customer?.id || null,
        customerName,
        paymentMethod: persistedPaymentMethod,
        subtotal: Number(subtotal.toFixed(2)),
        discountTotal: Number((itemDiscountTotal + body.discountTotal + loyaltyDiscount).toFixed(2)),
        promotionDiscount,
        vatAmount,
        grandTotal,
        totalCost: Number(totalCost.toFixed(2)),
        netProfit,
        paidAmount,
        changeAmount,
        loyaltyPointsEarned: earnedPoints,
        loyaltyPointsRedeemed: redeemedPoints,
        storeCreditUsed: storeCreditApplied,
        paymentRef: body.paymentRef || '',
        dueDate: creditIncrement > 0 && body.dueDate ? new Date(body.dueDate) : null,
        notes: body.notes || '',
        recordHash: updatedHash,
        items: {
          create: preparedItems.map(({ stockAfter: _sa, ...rest }) => rest),
        },
        allocations: {
          create: resolvedAllocations,
        },
      },
      include: { items: true, allocations: true },
    });

    // Deduct new stock & FEFO batches
    for (const item of preparedItems) {
      await tx.product.update({
        where: { id: item.productId },
        data: { stockQty: item.stockAfter },
      });
      await tx.stockMovement.create({
        data: {
          productId: item.productId,
          type: 'SALE',
          deltaQty: -item.quantity,
          stockAfter: item.stockAfter,
          refId: saved.invoiceNumber,
          note: `تعديل فاتورة ${saved.invoiceNumber}`,
          actorId: actor.id,
        },
      });

      let rem = item.quantity;
      const batches = await tx.productBatch.findMany({
        where: { productId: item.productId, qty: { gt: 0 } },
        orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
      });
      for (const b of batches) {
        if (rem <= 0) break;
        const bQty = num(b.qty);
        const take = Math.min(bQty, rem);
        await tx.productBatch.update({
          where: { id: b.id },
          data: { qty: Number((bQty - take).toFixed(2)) },
        });
        rem -= take;
      }
    }

    for (const al of resolvedAllocations) {
      if (al.method !== PaymentMethod.CASH && al.method !== PaymentMethod.CREDIT) {
        await tx.paymentTransaction.create({
          data: {
            invoiceId: saved.id,
            customerId: customer?.id || null,
            treasuryId: al.treasuryId,
            treasuryName: al.treasuryName,
            gateway: al.method,
            referenceCode: al.referenceCode || `REF-${Date.now()}`,
            amount: al.amount,
            feeAmount: al.feeAmount,
            netAmount: Number((al.amount - al.feeAmount).toFixed(2)),
            status: 'CONFIRMED',
          },
        });
      }
    }

    // Recompute SHA-256 chain hashes for subsequent invoices
    const allOrdered = await tx.invoice.findMany({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    let runningPrev = 'GENESIS_00000000';
    for (const invRow of allOrdered) {
      const expectedHash = hashInvoiceRecord(runningPrev, invRow.invoiceNumber, num(invRow.grandTotal), invRow.status);
      if (invRow.prevHash !== runningPrev || invRow.recordHash !== expectedHash) {
        await tx.invoice.update({
          where: { id: invRow.id },
          data: { prevHash: runningPrev, recordHash: expectedHash },
        });
      }
      runningPrev = expectedHash;
    }

    return saved;
  });

  await logSecurityAudit(actor, `تعديل الفاتورة ${updatedInvoice.invoiceNumber}`, 'data', updatedInvoice.id);
  return { invoice: updatedInvoice };
});
