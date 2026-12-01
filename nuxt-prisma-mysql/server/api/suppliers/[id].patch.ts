import { createError, defineEventHandler, getRouterParam, readBody } from 'h3';
import { z } from 'zod';
import { logSecurityAudit, requirePermission } from '../../utils/crypto';
import { getPrisma, num } from '../../utils/prisma';

const patchSupplierSchema = z.object({
  name: z.string().min(1).optional(),
  phone: z.string().optional(),
  company: z.string().optional(),
  category: z.string().optional(),
  openingBalance: z.number().min(0).optional(),
  notes: z.string().optional(),
});

export default defineEventHandler(async (event) => {
  const actor = await requirePermission(event, 'manage_partners');
  const id = getRouterParam(event, 'id');
  if (!id) throw createError({ statusCode: 400, statusMessage: 'معرف المورد مطلوب' });
  const body = patchSupplierSchema.parse(await readBody(event));
  const prisma = getPrisma();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.supplier.findUnique({ where: { id } });
    if (!existing) throw createError({ statusCode: 404, statusMessage: 'المورد غير موجود' });

    const oldOpening = num(existing.openingBalance);
    const nextOpening =
      body.openingBalance !== undefined ? Number(Math.max(0, body.openingBalance).toFixed(2)) : oldOpening;
    const openingDelta = Number((nextOpening - oldOpening).toFixed(2));
    const nextBalanceOwed = Number(Math.max(0, num(existing.balanceOwed) + openingDelta).toFixed(2));

    return await tx.supplier.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name.trim() } : {}),
        ...(body.phone !== undefined ? { phone: body.phone.trim() } : {}),
        ...(body.company !== undefined ? { company: body.company.trim() } : {}),
        ...(body.category !== undefined ? { category: body.category.trim() } : {}),
        ...(body.notes !== undefined ? { notes: body.notes.trim() } : {}),
        openingBalance: nextOpening,
        balanceOwed: nextBalanceOwed,
      },
    });
  });

  await logSecurityAudit(actor, `تعديل بيانات المورد ${updated.name}`, 'partner', id);
  return { supplier: updated };
});
