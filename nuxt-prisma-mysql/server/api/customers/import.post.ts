import { PriceTier } from '@prisma/client';
import { defineEventHandler, readBody } from 'h3';
import { z } from 'zod';
import { logSecurityAudit, requirePermission } from '../../utils/crypto';
import { getPrisma, num } from '../../utils/prisma';

const importSchema = z.object({
  rows: z
    .array(
      z.object({
        name: z.string().min(1),
        phone: z.string().default(''),
        openingBalance: z.number().min(0).default(0),
        creditLimit: z.number().min(0).default(0),
        defaultPriceTier: z.nativeEnum(PriceTier).default(PriceTier.RETAIL),
        notes: z.string().default(''),
      })
    )
    .min(1),
  duplicateMode: z.enum(['update', 'skip']).default('update'),
});

export default defineEventHandler(async (event) => {
  const actor = await requirePermission(event, 'manage_partners');
  const body = importSchema.parse(await readBody(event));
  const prisma = getPrisma();

  let created = 0;
  let updated = 0;
  let skipped = 0;

  await prisma.$transaction(async (tx) => {
    const existingList = await tx.customer.findMany();
    for (const row of body.rows) {
      const nameTrim = row.name.trim();
      const phoneTrim = row.phone.trim();
      const opening = Number(Math.max(0, row.openingBalance || 0).toFixed(2));
      const match = existingList.find(
        (c) =>
          (phoneTrim && c.phone.trim() === phoneTrim) ||
          c.name.trim().toLowerCase() === nameTrim.toLowerCase()
      );

      if (!match) {
        const createdRec = await tx.customer.create({
          data: {
            name: nameTrim,
            phone: phoneTrim,
            openingBalance: opening,
            balanceDue: opening,
            creditLimit: row.creditLimit,
            defaultPriceTier: row.defaultPriceTier,
            notes: row.notes.trim(),
          },
        });
        existingList.push(createdRec);
        created += 1;
      } else if (body.duplicateMode === 'skip') {
        skipped += 1;
      } else {
        const oldOpening = num(match.openingBalance);
        const delta = Number((opening - oldOpening).toFixed(2));
        await tx.customer.update({
          where: { id: match.id },
          data: {
            name: nameTrim,
            phone: phoneTrim || match.phone,
            openingBalance: opening,
            balanceDue: Number(Math.max(0, num(match.balanceDue) + delta).toFixed(2)),
            creditLimit: row.creditLimit > 0 ? row.creditLimit : match.creditLimit,
            notes: row.notes.trim() || match.notes,
          },
        });
        updated += 1;
      }
    }
  });

  await logSecurityAudit(actor, `استيراد عملاء (${created} جديد، ${updated} تحديث)`, 'partner', 'customers_import');
  return { created, updated, skipped };
});
