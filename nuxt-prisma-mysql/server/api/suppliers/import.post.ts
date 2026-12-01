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
        company: z.string().default(''),
        category: z.string().default('توريد عام'),
        openingBalance: z.number().min(0).default(0),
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
    const existingList = await tx.supplier.findMany();
    for (const row of body.rows) {
      const nameTrim = row.name.trim();
      const phoneTrim = row.phone.trim();
      const opening = Number(Math.max(0, row.openingBalance || 0).toFixed(2));
      const match = existingList.find(
        (s) =>
          (phoneTrim && s.phone.trim() === phoneTrim) ||
          s.name.trim().toLowerCase() === nameTrim.toLowerCase()
      );

      if (!match) {
        const createdRec = await tx.supplier.create({
          data: {
            name: nameTrim,
            phone: phoneTrim,
            company: row.company.trim(),
            category: row.category.trim() || 'توريد عام',
            openingBalance: opening,
            balanceOwed: opening,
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
        await tx.supplier.update({
          where: { id: match.id },
          data: {
            name: nameTrim,
            phone: phoneTrim || match.phone,
            company: row.company.trim() || match.company,
            category: row.category.trim() || match.category,
            openingBalance: opening,
            balanceOwed: Number(Math.max(0, num(match.balanceOwed) + delta).toFixed(2)),
            notes: row.notes.trim() || match.notes,
          },
        });
        updated += 1;
      }
    }
  });

  await logSecurityAudit(actor, `استيراد موردين (${created} جديد، ${updated} تحديث)`, 'partner', 'suppliers_import');
  return { created, updated, skipped };
});
