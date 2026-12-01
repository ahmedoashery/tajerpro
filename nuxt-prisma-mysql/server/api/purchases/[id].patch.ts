import { PurchasePaymentSource } from '@prisma/client';
import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import { z } from 'zod';
import { logSecurityAudit, requirePermission } from '../../utils/crypto';
import { getPrisma, num } from '../../utils/prisma';

const updatePurchaseSchema = z.object({
  supplierId: z.string().min(1),
  supplierInvoiceRef: z.string().default(''),
  paymentSource: z.nativeEnum(PurchasePaymentSource),
  paidAmount: z.number().min(0),
  treasuryId: z.string().nullable().optional(),
  notes: z.string().default(''),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().positive(),
        unitCost: z.number().nonnegative(),
        newSalePrice: z.number().nonnegative().nullable().optional(),
        batchCode: z.string().default(''),
        expiryDate: z.string().nullable().optional(),
      })
    )
    .min(1),
});

export default defineEventHandler(async (event) => {
  const actor = await requirePermission(event, 'manage_purchases');
  const purchaseId = getRouterParam(event, 'id');
  if (!purchaseId) throw createError({ statusCode: 400, statusMessage: 'معرف فاتورة الشراء مطلوب' });
  const body = updatePurchaseSchema.parse(await readBody(event));
  const prisma = getPrisma();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.purchaseOrder.findUnique({
      where: { id: purchaseId },
      include: { items: true, returns: true },
    });
    if (!existing) throw createError({ statusCode: 404, statusMessage: 'فاتورة الشراء غير موجودة' });
    if (existing.returns.length > 0 || num(existing.returnedTotal) > 0) {
      throw createError({
        statusCode: 409,
        statusMessage: 'لا يمكن تعديل فاتورة شراء تم تسجيل مرتجع مورد عليها.',
      });
    }

    const settings = await tx.storeSettings.findUnique({ where: { id: 1 } });
    const allowNegative = Boolean(settings?.allowNegativeStock);

    // Check net stock safety if reducing purchased qty
    const oldQtyByProd = new Map<string, number>();
    for (const oldItem of existing.items) {
      oldQtyByProd.set(oldItem.productId, (oldQtyByProd.get(oldItem.productId) || 0) + num(oldItem.quantity));
    }
    const newQtyByProd = new Map<string, number>();
    for (const newItem of body.items) {
      newQtyByProd.set(newItem.productId, (newQtyByProd.get(newItem.productId) || 0) + newItem.quantity);
    }

    for (const [prodId, oldQty] of oldQtyByProd.entries()) {
      const nextQty = newQtyByProd.get(prodId) || 0;
      const netDelta = nextQty - oldQty;
      if (netDelta < 0 && !allowNegative) {
        const prod = await tx.product.findUnique({ where: { id: prodId } });
        if (prod && num(prod.stockQty) + netDelta < -0.001) {
          throw createError({
            statusCode: 409,
            statusMessage: `الرصيد الحالي للصنف "${prod.name}" (${num(prod.stockQty)}) لا يكفي لتقليل كمية التوريد لأن جزءاً منها تم بيعه بالفعل.`,
          });
        }
      }
    }

    // Reverse old stock, supplier debt, treasury payout & batches
    for (const oldItem of existing.items) {
      await tx.product
        .update({
          where: { id: oldItem.productId },
          data: { stockQty: { decrement: num(oldItem.quantity) } },
        })
        .catch(() => {});
    }
    await tx.productBatch.deleteMany({ where: { purchaseId: existing.id } });
    await tx.purchaseOrderItem.deleteMany({ where: { purchaseId: existing.id } });
    await tx.stockMovement.deleteMany({ where: { refId: existing.purchaseNumber, type: 'PURCHASE' } });

    if (num(existing.paidAmount) > 0 && existing.treasuryId) {
      await tx.treasuryAccount
        .update({
          where: { id: existing.treasuryId },
          data: { currentBalance: { increment: num(existing.paidAmount) } },
        })
        .catch(() => {});
    }
    if (num(existing.remainingDebt) > 0) {
      await tx.supplier
        .update({
          where: { id: existing.supplierId },
          data: { balanceOwed: { decrement: num(existing.remainingDebt) } },
        })
        .catch(() => {});
    }

    // Validate new supplier & items
    const supplier = await tx.supplier.findUnique({ where: { id: body.supplierId } });
    if (!supplier) throw createError({ statusCode: 404, statusMessage: 'المورد غير موجود' });

    let grandTotal = 0;
    const poItems: Array<{
      productId: string;
      productName: string;
      unit: string;
      quantity: number;
      unitCost: number;
      newSalePrice: number | null;
      batchCode: string;
      expiryDate: Date | null;
      lineTotal: number;
    }> = [];

    for (const item of body.items) {
      const prod = await tx.product.findUnique({ where: { id: item.productId } });
      if (!prod) throw createError({ statusCode: 404, statusMessage: 'أحد الأصناف غير موجود' });
      const lineTotal = Number((item.quantity * item.unitCost).toFixed(2));
      grandTotal += lineTotal;
      poItems.push({
        productId: prod.id,
        productName: prod.name,
        unit: prod.unit,
        quantity: item.quantity,
        unitCost: item.unitCost,
        newSalePrice: item.newSalePrice ?? null,
        batchCode: item.batchCode.trim(),
        expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
        lineTotal,
      });
    }

    grandTotal = Number(grandTotal.toFixed(2));
    const paidAmount =
      body.paymentSource === PurchasePaymentSource.CREDIT
        ? Math.min(grandTotal, body.paidAmount)
        : Math.min(grandTotal, body.paidAmount || grandTotal);
    const remainingDebt = Number(Math.max(0, grandTotal - paidAmount).toFixed(2));

    const treasury = body.treasuryId
      ? await tx.treasuryAccount.findUnique({ where: { id: body.treasuryId } })
      : await tx.treasuryAccount.findFirst({ where: { active: true }, orderBy: [{ isDefault: 'desc' }] });

    if (paidAmount > 0 && treasury) {
      await tx.treasuryAccount.update({
        where: { id: treasury.id },
        data: { currentBalance: { decrement: paidAmount } },
      });
    }
    if (remainingDebt > 0) {
      await tx.supplier.update({
        where: { id: supplier.id },
        data: { balanceOwed: { increment: remainingDebt }, lastSupplyAt: new Date() },
      });
    }

    const saved = await tx.purchaseOrder.update({
      where: { id: existing.id },
      data: {
        supplierId: supplier.id,
        supplierName: supplier.name,
        supplierInvoiceRef: body.supplierInvoiceRef,
        grandTotal,
        paidAmount,
        remainingDebt,
        paymentSource: body.paymentSource,
        treasuryId: treasury?.id || null,
        treasuryName: treasury?.name || '',
        notes: body.notes,
        items: { create: poItems },
      },
      include: { items: true },
    });

    for (const line of poItems) {
      const prod = await tx.product.findUnique({ where: { id: line.productId } });
      if (!prod) continue;
      const oldQty = Math.max(0, num(prod.stockQty));
      const nextQty = Number((oldQty + line.quantity).toFixed(2));
      const nextSale = line.newSalePrice !== null ? line.newSalePrice : num(prod.salePrice);

      await tx.product.update({
        where: { id: prod.id },
        data: {
          stockQty: nextQty,
          costPrice: line.unitCost,
          salePrice: nextSale,
        },
      });

      await tx.stockMovement.create({
        data: {
          productId: prod.id,
          type: 'PURCHASE',
          deltaQty: line.quantity,
          stockAfter: nextQty,
          refId: saved.purchaseNumber,
          note: `تعديل فاتورة شراء ${saved.purchaseNumber}`,
          actorId: actor.id,
        },
      });

      if (line.batchCode || line.expiryDate) {
        await tx.productBatch.create({
          data: {
            productId: prod.id,
            productName: prod.name,
            batchCode: line.batchCode || `PO-${saved.purchaseNumber}`,
            expiryDate: line.expiryDate,
            qty: line.quantity,
            costPrice: line.unitCost,
            supplierId: supplier.id,
            purchaseId: saved.id,
          },
        });
      }
    }

    return saved;
  });

  await logSecurityAudit(actor, `تعديل فاتورة المشتريات ${updated.purchaseNumber}`, 'data', updated.id);
  return { purchase: updated };
});
