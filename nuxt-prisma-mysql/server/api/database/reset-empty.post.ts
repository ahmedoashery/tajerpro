import { createError, defineEventHandler, getHeader, readBody } from 'h3';
import { z } from 'zod';
import { hashPin, issueAuthToken, requirePermission } from '../../utils/crypto';
import { getPrisma } from '../../utils/prisma';

const resetEmptySchema = z.object({
  mode: z.enum(['empty_only', 'new_instance_setup']).default('empty_only'),
  confirmPhrase: z.string().optional(),
  storeName: z.string().optional(),
  activityId: z.string().optional(),
  customActivityName: z.string().optional(),
  customActivitySubtitle: z.string().optional(),
  customCategories: z.array(z.string()).optional(),
  customUnits: z.array(z.string()).optional(),
  customAttributeLabel: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  taxNumber: z.string().optional(),
  vatPercent: z.number().min(0).max(30).optional(),
  receiptFooter: z.string().optional(),
  openingCashBalance: z.number().min(0).optional(),
  mainTreasuryName: z.string().optional(),
  ownerName: z.string().optional(),
  ownerPin: z
    .string()
    .regex(/^\d{4,12}$/, 'الرمز السري للمالك يجب أن يكون من 4 إلى 12 رقماً')
    .optional()
    .or(z.literal('')),
  requireLoginOnStart: z.boolean().optional(),
  allowNegativeStock: z.boolean().optional(),
  autoPrintAfterSale: z.boolean().optional(),
});

export default defineEventHandler(async (event) => {
  const actor = await requirePermission(event, 'manage_security_rbac');
  if (actor.role !== 'OWNER') {
    throw createError({
      statusCode: 403,
      statusMessage: 'فقط مالك المحل يمكنه مسح البيانات أو إنشاء نسخة نظام جديدة.',
    });
  }

  const body = resetEmptySchema.parse((await readBody(event)) || {});
  const rawConfirm = String(body.confirmPhrase || '').trim().toUpperCase();
  const validConfirm = ['RESET', 'EMPTY', 'مسح', 'تأكيد'].includes(rawConfirm);
  if (!getHeader(event, 'x-admin-pin') && !validConfirm) {
    throw createError({
      statusCode: 400,
      statusMessage: 'يرجى كتابة كلمة التأكيد (مسح أو RESET) لإتمام إعادة تهيئة قاعدة البيانات.',
    });
  }

  const prisma = getPrisma();
  const isNewSetup = body.mode === 'new_instance_setup';
  const currentSettings = await prisma.storeSettings.findUnique({ where: { id: 1 } }).catch(() => null);
  const currentOwner = await prisma.staffUser.findUnique({ where: { id: actor.id } });

  const nextStoreName = isNewSetup
    ? (body.storeName || '').trim() || 'متجري الجديد'
    : 'متجر جديد (نسخة فارغة)';
  const nextOwnerName = (body.ownerName || '').trim() || currentOwner?.name || 'صاحب المحل';
  const nextPinHash =
    body.ownerPin && body.ownerPin.trim()
      ? hashPin(body.ownerPin.trim())
      : currentOwner?.pinHash || hashPin('1234');
  const nextTreasuryName = (body.mainTreasuryName || '').trim() || 'الخزينة الرئيسية';
  const nextOpeningCash = isNewSetup ? Math.max(0, Number(body.openingCashBalance || 0)) : 0;

  const newOwner = await prisma.$transaction(async (tx) => {
    await tx.invoiceReturnItem.deleteMany();
    await tx.invoiceReturn.deleteMany();
    await tx.purchaseReturnItem.deleteMany();
    await tx.purchaseReturn.deleteMany();
    await tx.invoicePaymentAllocation.deleteMany();
    await tx.invoiceItem.deleteMany();
    await tx.paymentTransaction.deleteMany();
    await tx.invoice.deleteMany();
    await tx.purchaseOrderItem.deleteMany();
    await tx.purchaseOrder.deleteMany();
    await tx.stockMovement.deleteMany();
    await tx.productPriceHistory.deleteMany();
    await tx.productBatch.deleteMany();
    await tx.storePromotion.deleteMany();
    await tx.salesQuotation.deleteMany();
    await tx.storeExpense.deleteMany();
    await tx.recurringExpense.deleteMany();
    await tx.equityDrawing.deleteMany();
    await tx.equityPartner.deleteMany();
    await tx.scheduledReportDigest.deleteMany();
    await tx.scheduledReportConfig.deleteMany();
    await tx.shiftClosure.deleteMany();
    await tx.treasuryTransfer.deleteMany();
    await tx.treasuryAccount.deleteMany();
    await tx.product.deleteMany();
    await tx.customer.deleteMany();
    await tx.supplier.deleteMany();
    await tx.securityAuditLog.deleteMany();
    await tx.staffUser.deleteMany();

    const createdOwner = await tx.staffUser.create({
      data: {
        id: 'usr-owner',
        name: nextOwnerName,
        role: 'OWNER',
        pinHash: nextPinHash,
        active: true,
        tokenVersion: 1,
      },
    });

    const customName = isNewSetup ? (body.customActivityName || '').trim() : '';
    const resolvedActivityId = customName
      ? (body.activityId && body.activityId !== 'custom' ? body.activityId : `custom_${Date.now().toString(36)}`)
      : body.activityId || currentSettings?.activityId || 'grocery';
    const customCategories = (body.customCategories || []).map((s) => s.trim()).filter(Boolean);
    const customUnits = (body.customUnits || []).map((s) => s.trim()).filter(Boolean);

    await tx.storeSettings.upsert({
      where: { id: 1 },
      update: {
        storeName: nextStoreName,
        activityId: resolvedActivityId,
        customActivityName: customName,
        customActivitySubtitle: isNewSetup ? (body.customActivitySubtitle || '').trim() : '',
        customCategoriesJson: customName ? customCategories : [],
        customUnitsJson: customName ? customUnits : [],
        customAttributeLabel: customName ? (body.customAttributeLabel || '').trim() : '',
        phone: isNewSetup ? (body.phone || '').trim() : '',
        address: isNewSetup ? (body.address || '').trim() : '',
        taxNumber: isNewSetup ? (body.taxNumber || '').trim() : '',
        vatPercent: isNewSetup ? Number(body.vatPercent || 0) : 0,
        receiptFooter:
          isNewSetup && body.receiptFooter?.trim()
            ? body.receiptFooter.trim()
            : 'شكراً لتعاملكم معنا — أهلاً بكم دائماً',
        allowNegativeStock: Boolean(body.allowNegativeStock),
        autoPrintAfterSale: body.autoPrintAfterSale ?? true,
        requireLoginOnStart: body.requireLoginOnStart ?? Boolean(currentSettings?.requireLoginOnStart),
        setupCompleted: isNewSetup,
      },
      create: {
        id: 1,
        storeName: nextStoreName,
        activityId: resolvedActivityId,
        customActivityName: customName,
        customActivitySubtitle: isNewSetup ? (body.customActivitySubtitle || '').trim() : '',
        customCategoriesJson: customName ? customCategories : [],
        customUnitsJson: customName ? customUnits : [],
        customAttributeLabel: customName ? (body.customAttributeLabel || '').trim() : '',
        phone: isNewSetup ? (body.phone || '').trim() : '',
        address: isNewSetup ? (body.address || '').trim() : '',
        taxNumber: isNewSetup ? (body.taxNumber || '').trim() : '',
        vatPercent: isNewSetup ? Number(body.vatPercent || 0) : 0,
        receiptFooter:
          isNewSetup && body.receiptFooter?.trim()
            ? body.receiptFooter.trim()
            : 'شكراً لتعاملكم معنا — أهلاً بكم دائماً',
        allowNegativeStock: Boolean(body.allowNegativeStock),
        autoPrintAfterSale: body.autoPrintAfterSale ?? true,
        requireLoginOnStart: body.requireLoginOnStart ?? false,
        setupCompleted: isNewSetup,
      },
    });

    await tx.treasuryAccount.create({
      data: {
        id: 'trs-cash-main',
        name: nextTreasuryName,
        type: 'CASH_DRAWER',
        accountNumber: 'DRAWER-01',
        currentBalance: nextOpeningCash,
        active: true,
        isDefault: true,
        notes: 'الخزينة النقدية الرئيسية بعد تهيئة النظام',
      },
    });

    await tx.securityAuditLog.create({
      data: {
        actorUserId: createdOwner.id,
        actorName: createdOwner.name,
        action: isNewSetup
          ? `إنشاء نسخة نظام جديدة (${nextStoreName})`
          : 'مسح جميع البيانات وإعادة قاعدة البيانات لنسخة فارغة',
        category: 'security',
        target: 'database',
      },
    });

    return createdOwner;
  });

  const token = issueAuthToken({
    id: newOwner.id,
    role: newOwner.role,
    tokenVersion: newOwner.tokenVersion,
  });

  return {
    ok: true,
    mode: body.mode,
    token,
    user: {
      id: newOwner.id,
      name: newOwner.name,
      role: newOwner.role,
      active: newOwner.active,
      tokenVersion: newOwner.tokenVersion,
    },
  };
});
