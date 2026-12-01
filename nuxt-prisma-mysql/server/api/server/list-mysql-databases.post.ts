import { defineEventHandler, readBody } from 'h3';
import { z } from 'zod';
import { requirePermission } from '../../utils/crypto';
import { isDatabaseConfigured } from '../../utils/prisma';

const listSchema = z.object({
  host: z.string().min(1).max(255),
  port: z.number().int().min(1).max(65535).default(3306),
  user: z.string().min(1).max(128),
  password: z.string().default(''),
  ssl: z.boolean().default(false),
});

const SYSTEM_DATABASES = new Set([
  'information_schema',
  'performance_schema',
  'mysql',
  'sys',
]);

export default defineEventHandler(async (event) => {
  if (isDatabaseConfigured()) {
    await requirePermission(event, 'manage_security_rbac');
  }

  const body = listSchema.parse(await readBody(event));
  const encodedUser = encodeURIComponent(body.user.trim());
  const encodedPass = encodeURIComponent(body.password);
  const qs = body.ssl ? '?sslaccept=strict' : '';
  const url = `mysql://${encodedUser}:${encodedPass}@${body.host.trim()}:${body.port}/information_schema${qs}`;

  const { PrismaClient } = await import('@prisma/client');
  const probe = new PrismaClient({ datasources: { db: { url } } });
  try {
    const rows = await probe.$queryRawUnsafe<Array<{ Database?: string; database?: string; SCHEMA_NAME?: string }>>(
      'SHOW DATABASES'
    );
    const databases = rows
      .map((r) => String(r.Database ?? r.database ?? r.SCHEMA_NAME ?? '').trim())
      .filter((name) => name.length > 0 && !SYSTEM_DATABASES.has(name.toLowerCase()));

    return {
      ok: true,
      databases,
      message: databases.length
        ? `تم العثور على ${databases.length} قاعدة بيانات متاحة على الخادم`
        : 'تم الاتصال بنجاح ولكن لا توجد قواعد بيانات مستخدمة حالياً',
    };
  } catch (err) {
    return {
      ok: false,
      databases: [] as string[],
      message: err instanceof Error ? err.message : 'تعذر جلب قواعد البيانات من خادم MySQL',
    };
  } finally {
    await probe.$disconnect().catch(() => {});
  }
});
