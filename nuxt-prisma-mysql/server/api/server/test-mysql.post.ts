import { createError, defineEventHandler, readBody } from 'h3';
import { z } from 'zod';
import { requirePermission } from '../../utils/crypto';
import { isDatabaseConfigured, switchRuntimeMysqlUrl } from '../../utils/prisma';

const MYSQL_DB_NAME_REGEX = /^[a-zA-Z0-9_$-]{1,64}$/;

const testSchema = z.object({
  host: z.string().min(1).max(255),
  port: z.number().int().min(1).max(65535).default(3306),
  database: z.string().min(1).max(64),
  user: z.string().min(1).max(128),
  password: z.string().default(''),
  ssl: z.boolean().default(false),
  applyRuntime: z.boolean().default(false),
});

export default defineEventHandler(async (event) => {
  if (isDatabaseConfigured()) {
    await requirePermission(event, 'manage_security_rbac');
  }

  const body = testSchema.parse(await readBody(event));
  const dbName = body.database.trim();
  if (!MYSQL_DB_NAME_REGEX.test(dbName)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'اسم قاعدة بيانات MySQL غير صالح (يسمح بالحروف والأرقام و _ و - و $ فقط)',
    });
  }

  const encodedUser = encodeURIComponent(body.user.trim());
  const encodedPass = encodeURIComponent(body.password);
  const qs = body.ssl ? '?sslaccept=strict' : '';
  const url = `mysql://${encodedUser}:${encodedPass}@${body.host.trim()}:${body.port}/${dbName}${qs}`;

  try {
    if (body.applyRuntime) {
      await switchRuntimeMysqlUrl(url);
      return {
        ok: true,
        database: dbName,
        message: `تم الاتصال واعتماد قاعدة البيانات (${dbName}) لبدء النظام بنجاح`,
      };
    }
    const { PrismaClient } = await import('@prisma/client');
    const probe = new PrismaClient({ datasources: { db: { url } } });
    await probe.$queryRaw`SELECT 1`;
    await probe.$disconnect();
    return {
      ok: true,
      database: dbName,
      message: `نجح الاتصال بقاعدة البيانات (${dbName}) عبر خادم MySQL`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'تعذر الاتصال بخادم MySQL المحدد',
    };
  }
});
