import { PriceTier } from '@prisma/client';
import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import { z } from 'zod';
import { logSecurityAudit, requirePermission } from '../../utils/crypto';
import { getPrisma, num } from '../../utils/prisma';

const patchCustomerSchema = z.object({
  name: z.string().min(1).optional(),
  phone: z.string().optional(),
  openingBalance: z.number().min(0).optional(),
  creditLimit: z.number().min(0).optional(),
  defaultPriceTier: z.nativeEnum(PriceTier).optional(),
  defaultDiscountPercent: z.number().min(0).max(100).optional(),
  notes: z.string().optional(),
});

export default defineEventHandler(async (event) => {
  const actor = await requirePermission(event, 'manage_partners');
  const id = getRouterParam(event, 'id');
  if (!id) throw createError({ statusCode: 400, statusMessage: 'معرف العميل مطلوب' });
  const body = patchCustomerSchema.parse(await readBody(event));
  const prisma = getPrisma();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findUnique({ where: { id } });
    if (!existing) throw createError({ statusCode: 404, statusMessage: 'العميل غير موجود' });

    const oldOpening = num(existing.openingBalance);
    const nextOpening =
      body.openingBalance !== undefined ? Number(Math.max(0, body.openingBalance).toFixed(2)) : oldOpening;
    const openingDelta = Number((nextOpening - oldOpening).toFixed(2));
    const nextBalanceDue = Number(Math.max(0, num(existing.balanceDue) + openingDelta).toFixed(2));

    return await tx.customer.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name.trim() } : {}),
        ...(body.phone !== undefined ? { phone: body.phone.trim() } : {}),
        ...(body.creditLimit !== undefined ? { creditLimit: body.creditLimit } : {}),
        ...(body.defaultPriceTier !== undefined ? { defaultPriceTier: body.defaultPriceTier } : {}),
        ...(body.defaultDiscountPercent !== undefined ? { defaultDiscountPercent: body.defaultDiscountPercent } : {}),
        ...(body.notes !== undefined ? { notes: body.notes.trim() } : {}),
        openingBalance: nextOpening,
        balanceDue: nextBalanceDue,
      },
    });
  });

  await logSecurityAudit(actor, `تعديل بيانات العميل ${updated.name}`, 'partner', id);
  return { customer: updated };
});
