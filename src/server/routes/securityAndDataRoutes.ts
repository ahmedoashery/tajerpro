import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import type express from 'express';
import type { PermissionKey, UserRole } from '../../shared/types.ts';
import {
  appendDurableRestoreAudit,
  BackupArchiveError,
  BackupValidationError,
} from '../db/backupService.ts';

const gzipAsync = promisify(zlib.gzip);
import {
  listExternalMysqlDatabases,
  provisionExternalMysqlSchema,
  testExternalMysqlConnection,
  validateMysqlDatabaseName,
} from '../db/mysqlSchema.ts';
import type { StoreDatabase } from '../db/storeDatabase.ts';
import type { RealtimeHub } from '../realtime/wsHub.ts';
import type { RouteAuthContext } from '../security/authContext.ts';
import { SlidingWindowRateLimiter } from '../security/rateLimiter.ts';
import { buildZipBuffer, collectDirectoryZipEntries } from '../utils/zipBuilder.ts';

const MAX_BACKUP_BODY_BYTES = 100 * 1024 * 1024;

function readCappedRequestBuffer(
  req: express.Request,
  maxBytes: number,
  callback: (err: unknown, buf?: Buffer) => void
): void {
  const contentLenHeader = req.header('content-length');
  if (contentLenHeader) {
    const declaredLen = Number(contentLenHeader);
    if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
      req.resume();
      callback(
        Object.assign(new Error('حجم النسخة الاحتياطية يتجاوز الحد الأقصى المسموح (100 ميجابايت).'), {
          status: 413,
        })
      );
      return;
    }
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  let settled = false;

  const finish = (err: unknown, buf?: Buffer) => {
    if (settled) return;
    settled = true;
    callback(err, buf);
  };

  req.on('data', (chunk: Buffer) => {
    if (settled) return;
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      req.pause();
      finish(
        Object.assign(new Error('حجم النسخة الاحتياطية يتجاوز الحد الأقصى المسموح (100 ميجابايت).'), {
          status: 413,
        })
      );
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    finish(null, Buffer.concat(chunks));
  });

  req.on('aborted', () => {
    finish(Object.assign(new Error('تم إلغاء رفع ملف النسخة الاحتياطية.'), { status: 400 }));
  });

  req.on('error', (err) => {
    finish(Object.assign(err, { status: 400 }));
  });
}

function largeBackupBodyParser(
  req: express.Request,
  _res: express.Response,
  next: express.NextFunction
): void {
  readCappedRequestBuffer(req, MAX_BACKUP_BODY_BYTES, (readErr, rawBuf) => {
    if (readErr) {
      next(readErr);
      return;
    }
    if (!rawBuf || rawBuf.length === 0) {
      req.body = {};
      next();
      return;
    }

    const contentEncoding = String(req.header('content-encoding') || '').trim().toLowerCase();
    const contentType = String(req.header('content-type') || '').trim().toLowerCase();
    const hasGzipMagic = rawBuf.length >= 2 && rawBuf[0] === 0x1f && rawBuf[1] === 0x8b;
    const isGzip =
      contentEncoding === 'gzip' || contentType.includes('application/gzip') || hasGzipMagic;

    const parseJsonBuffer = (jsonBuf: Buffer) => {
      const text = jsonBuf.toString('utf8').trim();
      if (!text) {
        req.body = {};
        next();
        return;
      }
      try {
        req.body = JSON.parse(text);
        next();
      } catch {
        next(
          Object.assign(new SyntaxError('صيغة JSON في ملف النسخة الاحتياطية غير صالحة.'), {
            status: 400,
          })
        );
      }
    };

    if (isGzip) {
      zlib.gunzip(rawBuf, { maxOutputLength: MAX_BACKUP_BODY_BYTES }, (zipErr, unzipped) => {
        if (zipErr) {
          const errCode = (zipErr as NodeJS.ErrnoException).code;
          const status = errCode === 'ERR_BUFFER_TOO_LARGE' ? 413 : 400;
          const msg =
            status === 413
              ? 'حجم النسخة الاحتياطية بعد فك الضغط يتجاوز الحد الأقصى المسموح (100 ميجابايت).'
              : 'ملف النسخة الاحتياطية المضغوط (gzip) تالف أو غير صالح.';
          next(Object.assign(new Error(msg), { status }));
          return;
        }
        parseJsonBuffer(unzipped);
      });
      return;
    }

    if (contentEncoding && contentEncoding !== 'identity') {
      next(Object.assign(new Error('ترميز المحتوى (Content-Encoding) غير مدعوم.'), { status: 415 }));
      return;
    }

    parseJsonBuffer(rawBuf);
  });
}

function sanitizeImportRows(raw: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(raw)) return [];
  if (raw.length > 10000) {
    throw new Error('الحد الأقصى للاستيراد في الدفعة الواحدة هو 10,000 صف.');
  }
  const blocked = new Set(['__proto__', 'constructor', 'prototype']);
  return raw.map((row) => {
    const clean: Record<string, unknown> = Object.create(null);
    if (row && typeof row === 'object' && !Array.isArray(row)) {
      for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
        if (!blocked.has(k)) clean[k] = v;
      }
    }
    return clean;
  });
}

/**
 * Modular Express routes for Authentication, Health/Bootstrap, Staff RBAC,
 * Cryptographic Licensing, Audit & Integrity, MySQL Provisioning, Backups, and XLSX Imports.
 */
export function registerSecurityAndDataRoutes(
  app: express.Express,
  storeDb: StoreDatabase,
  wsHub: RealtimeHub,
  auth: RouteAuthContext
): void {
  const authRateLimiter = new SlidingWindowRateLimiter(
    60_000,
    25,
    'تم إيقاف محاولات التحقق مؤقتاً لحماية الحساب من التكرار السريع'
  );
  const authGuard = authRateLimiter.middleware();

  // Authentication & Signed Session Endpoints (HMAC-SHA256 + rate-limited)
  app.post('/api/auth/login', authGuard, (req, res) => {
    const { userId, pin } = req.body || {};
    const fwd = req.header('x-forwarded-for');
    const clientIp = (fwd ? fwd.split(',')[0].trim() : req.socket?.remoteAddress) || 'local';
    const result = storeDb.authenticateWithPin(
      String(userId || ''),
      String(pin || ''),
      clientIp
    );
    if (!result.ok) {
      const code = result.lockedRemainingSec ? 429 : 401;
      res.status(code).json({ error: result.error, lockedRemainingSec: result.lockedRemainingSec });
      return;
    }
    auth.setSessionCookie(req, res, result.token);
    res.json({ user: result.user, token: result.token });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = auth.extractToken(req);
    const actor = auth.resolveActor(req);
    if (token) {
      storeDb.revokeAuthToken(token);
    }
    if (actor) {
      storeDb.logAudit({
        actorUserId: actor.id,
        actorName: actor.name,
        action: 'تسجيل خروج من الجلسة',
        category: 'auth',
        target: actor.id,
      });
    }
    auth.clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/session', (req, res) => {
    const actor = auth.resolveActor(req);
    res.json({ authenticated: Boolean(actor), user: actor });
  });

  // Health & Server Diagnostics (accessible pre-login for Server Config Modal)
  app.get('/api', (_req, res) => {
    res.json({
      ok: true,
      service: 'tajirpro-api',
      health: '/api/health',
      bootstrap: '/api/bootstrap',
    });
  });

  app.get('/api/download/nuxt-project.zip', (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const actor = auth.getActorContext(req);
    if (actor?.role !== 'owner') {
      res.status(403).json({ error: 'تنزيل حزمة المشروع متاح لحساب مالك المحل فقط.' });
      return;
    }
    const nuxtDir = path.resolve(process.cwd(), 'nuxt-prisma-mysql');
    if (!fs.existsSync(nuxtDir)) {
      res.status(404).json({ error: 'مجلد مشروع Nuxt غير متوفر في هذه البيئة.' });
      return;
    }
    const entries = collectDirectoryZipEntries(nuxtDir, { prefixDir: 'tajirpro-nuxt-prisma-mysql' });
    const zipBuf = buildZipBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="tajirpro-nuxt-prisma-mysql.zip"');
    res.setHeader('Content-Length', String(zipBuf.length));
    res.send(zipBuf);
  });

  app.get('/api/download/windows7-project.zip', (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const actor = auth.getActorContext(req);
    if (actor?.role !== 'owner') {
      res.status(403).json({ error: 'تنزيل حزمة المشروع متاح لحساب مالك المحل فقط.' });
      return;
    }
    const win7Dir = path.resolve(process.cwd(), 'windows7-legacy');
    if (!fs.existsSync(win7Dir)) {
      res.status(404).json({ error: 'مجلد نسخة Windows 7 غير متوفر في هذه البيئة.' });
      return;
    }
    const entries = collectDirectoryZipEntries(win7Dir, { prefixDir: 'tajirpro-windows7' });
    const zipBuf = buildZipBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="tajirpro-windows7.zip"');
    res.setHeader('Content-Length', String(zipBuf.length));
    res.send(zipBuf);
  });

  app.get('/api/download/full-project.zip', (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const actor = auth.getActorContext(req);
    if (actor?.role !== 'owner') {
      res.status(403).json({ error: 'تنزيل حزمة المشروع متاح لحساب مالك المحل فقط.' });
      return;
    }
    const rootDir = process.cwd();
    const entries = collectDirectoryZipEntries(rootDir, {
      prefixDir: 'tajirpro-full-project',
      extraIgnoredDirs: new Set(['nuxt-prisma-mysql', 'windows7-legacy']),
    });
    const zipBuf = buildZipBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="tajirpro-full-project.zip"');
    res.setHeader('Content-Length', String(zipBuf.length));
    res.send(zipBuf);
  });

  app.get('/api/health', (_req, res) => {
    const settings = storeDb.getSettings();
    res.json({
      ok: true,
      status: 'healthy',
      storeName: settings.storeName,
      dbDriver: settings.dbDriver,
      realtimeWs: wsHub.enabled,
      uptimeSec: Math.floor(process.uptime()),
      serverTime: new Date().toISOString(),
    });
  });

  app.get('/api/server/info', (req, res) => {
    try {
      const actor = auth.getActorContext(req);
      if (!actor) {
        res.status(401).json({ error: 'مطلوب تسجيل الدخول أو إدخال رمز المالك للاطلاع على تفاصيل الخادم.' });
        return;
      }
      res.json(storeDb.getServerRuntimeInfo(wsHub.getClientCount(), actor.role === 'owner'));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'تعذر قراءة معلومات الخادم' });
    }
  });

  // Bootstrap application state (redacted when requireLoginOnStart is active & unauthenticated)
  app.get('/api/bootstrap', (req, res) => {
    try {
      const actor = auth.resolveActor(req);
      res.json(storeDb.getBootstrapSnapshot(wsHub.getClientCount(), actor));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'فشل تحميل بيانات المتجر' });
    }
  });

  // Security, Staff RBAC & Cryptographic Licensing
  app.post('/api/security/verify-pin', authGuard, (req, res) => {
    const { userId, pin } = req.body || {};
    const fwd = req.header('x-forwarded-for');
    const clientIp = (fwd ? fwd.split(',')[0].trim() : req.socket?.remoteAddress) || 'local';
    const result = storeDb.authenticateWithPin(
      String(userId || ''),
      String(pin || ''),
      clientIp
    );
    if (!result.ok) {
      const code = result.lockedRemainingSec ? 429 : 401;
      res.status(code).json({ error: result.error, lockedRemainingSec: result.lockedRemainingSec });
      return;
    }
    auth.setSessionCookie(req, res, result.token);
    res.json({ user: result.user, token: result.token });
  });

  app.post('/api/security/update-pin', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
      const actor = auth.getActorContext(req);
      const targetUserId = String(req.body?.userId || '');
      const target = storeDb.getStaffUsers().find((u) => u.id === targetUserId);
      if (!target) {
        res.status(404).json({ error: 'الموظف غير موجود.' });
        return;
      }
      if (target.role === 'owner' && actor?.role !== 'owner') {
        res.status(403).json({ error: 'فقط مالك المحل يمكنه إعادة تعيين الرمز السري لحساب مالك.' });
        return;
      }
      storeDb.updateStaffPin(targetUserId, String(req.body?.newPin || ''));
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `إعادة تعيين الرمز السري للموظف (${target.name}) وإبطال الجلسات القديمة`,
        category: 'rbac',
        target: target.id,
      });
      wsHub.broadcast({ type: 'state:refresh', reason: 'تم تحديث الرمز السري وتأمين جلسات الحساب' });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'فشل تحديث الرمز' });
    }
  });

  app.post('/api/security/rbac/permissions', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
      const actor = auth.getActorContext(req);
      const role = String(req.body?.role) as UserRole;
      if (!['owner', 'manager', 'cashier'].includes(role)) {
        res.status(400).json({ error: 'الدور الوظيفي غير صالح.' });
        return;
      }
      const permissions = (req.body?.permissions || {}) as Partial<Record<PermissionKey, boolean>>;
      if (actor?.role !== 'owner') {
        if (role === 'owner' || permissions.manage_security_rbac !== undefined) {
          res.status(403).json({ error: 'فقط مالك المحل يمكنه تعديل صلاحيات المالك أو منح صلاحية إدارة الأمان.' });
          return;
        }
      }
      const rolePermissions = storeDb.updateRolePermissions(role, permissions);
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `تعديل مصفوفة صلاحيات دور (${role})`,
        category: 'rbac',
        target: role,
      });
      wsHub.broadcast({ type: 'state:refresh', reason: 'تم تحديث مصفوفة صلاحيات الأدوار' });
      res.json({ rolePermissions });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'فشل تحديث الصلاحيات' });
    }
  });

  app.post('/api/security/staff', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
      const actor = auth.getActorContext(req);
      const user = storeDb.createStaffUser({
        ...req.body,
        actorUserId: actor?.id,
        actorRole: actor?.role,
      });
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `إضافة حساب موظف جديد (${user.name} - ${user.role})`,
        category: 'rbac',
        target: user.id,
      });
      wsHub.broadcast({ type: 'state:refresh', reason: 'تمت إضافة موظف جديد' });
      res.status(201).json({ user, staff: storeDb.getStaffUsers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'فشل إضافة الموظف' });
    }
  });

  app.patch('/api/security/staff/:id', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
      const actor = auth.getActorContext(req);
      const customPerms = req.body?.customPermissions as
        | Partial<Record<PermissionKey, boolean | null>>
        | undefined;
      if (actor?.role !== 'owner' && customPerms?.manage_security_rbac !== undefined) {
        res.status(403).json({
          error: 'فقط مالك المحل يمكنه تعديل صلاحية إدارة الأمان لموظف.',
        });
        return;
      }
      const user = storeDb.updateStaffUser(
        req.params.id,
        {
          name: req.body?.name,
          role: req.body?.role,
          active: req.body?.active,
          newPin: req.body?.newPin,
          customPermissions: customPerms,
        },
        { actorUserId: actor?.id, actorRole: actor?.role }
      );
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `تحديث بيانات أو صلاحية الموظف (${user.name})`,
        category: 'rbac',
        target: user.id,
      });
      wsHub.broadcast({ type: 'state:refresh', reason: 'تم تحديث بيانات الموظف' });
      res.json({ user, staff: storeDb.getStaffUsers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'فشل تحديث الموظف' });
    }
  });

  app.post('/api/security/staff/:id/permissions', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
      const actor = auth.getActorContext(req);
      const customPermissions = (req.body?.customPermissions || {}) as Partial<
        Record<PermissionKey, boolean | null>
      >;
      if (actor?.role !== 'owner' && customPermissions.manage_security_rbac !== undefined) {
        res.status(403).json({ error: 'فقط مالك المحل يمكنه تعديل صلاحية إدارة الأمان لموظف.' });
        return;
      }
      const user = storeDb.updateStaffUser(
        req.params.id,
        { customPermissions },
        { actorUserId: actor?.id, actorRole: actor?.role }
      );
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `تخصيص صلاحيات فردية للموظف (${user.name})`,
        category: 'rbac',
        target: user.id,
        details: JSON.stringify(customPermissions),
      });
      wsHub.broadcast({ type: 'state:refresh', reason: `تم تحديث الصلاحيات الخاصة للموظف: ${user.name}` });
      res.json({ user, staff: storeDb.getStaffUsers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'فشل تحديث الصلاحيات الفردية' });
    }
  });

  app.post('/api/security/staff/:id/revoke-sessions', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
      const actor = auth.getActorContext(req);
      const user = storeDb.revokeUserSessions(req.params.id);
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `إلغاء كافة الجلسات النشطة للموظف (${user.name})`,
        category: 'security',
        target: user.id,
      });
      wsHub.broadcast({ type: 'state:refresh', reason: `تم إنهاء جلسات الحساب: ${user.name}` });
      res.json({ user, staff: storeDb.getStaffUsers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر إلغاء الجلسات' });
    }
  });

  app.delete('/api/security/staff/:id', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
      const actor = auth.getActorContext(req);
      const target = storeDb.getStaffUsers().find((u) => u.id === req.params.id);
      storeDb.deleteStaffUser(req.params.id, actor?.id, actor?.role);
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `حذف حساب الموظف (${target?.name || req.params.id})`,
        category: 'rbac',
        target: req.params.id,
      });
      wsHub.broadcast({ type: 'state:refresh', reason: 'تم حذف حساب موظف' });
      res.json({ ok: true, staff: storeDb.getStaffUsers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'تعذر حذف الموظف' });
    }
  });

  app.get('/api/security/audit-logs', (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    res.json({ auditLogs: storeDb.getAuditLogs(100) });
  });

  app.get('/api/security/integrity', (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    res.json(storeDb.verifyLedgerIntegrity());
  });

  app.post('/api/security/license/activate', (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const result = storeDb.activateLicenseKey(String(req.body?.licenseKey || ''));
    if (!result.ok) {
      res.status(400).json({ error: result.status.reason, status: result.status });
      return;
    }
    const actor = auth.getActorContext(req);
    storeDb.logAudit({
      actorUserId: actor?.id || 'usr-owner',
      actorName: actor?.name || 'صاحب المحل',
      action: 'تفعيل مفتاح ترخيص Ed25519 جديد',
      category: 'security',
      target: result.status.payload?.tier || 'pro',
    });
    wsHub.broadcast({ type: 'state:refresh', reason: 'تم تفعيل ترخيص موثق جديد' });
    res.json({ status: result.status });
  });

  app.post('/api/security/license/issue-demo', (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const tier = req.body?.tier === 'enterprise' ? 'enterprise' : 'pro';
    const durationDays = Number(req.body?.durationDays || 365);
    const maxTerminals = Number(req.body?.maxTerminals || 10);
    const key = storeDb.issueTestSignedLicense({ tier, durationDays, maxTerminals });
    res.json({ licenseKey: key });
  });

  // External MySQL Connection Test, Database Discovery & Engine Switch
  app.post('/api/database/list-databases', async (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const { dbDriver, host, port, user, password, ssl } = req.body || {};
    if (dbDriver === 'sqlite') {
      res.json({
        ok: true,
        driver: 'sqlite',
        databases: storeDb.listLocalSqliteDatabases(),
        message: 'تم جلب قائمة قواعد بيانات SQLite المتاحة بنجاح.',
      });
      return;
    }
    const result = await listExternalMysqlDatabases({
      host: String(host || '127.0.0.1'),
      port: Number(port || 3306),
      user: String(user || 'root'),
      password: String(password || ''),
      ssl: Boolean(ssl),
    });
    res.status(result.ok ? 200 : 400).json({
      ...result,
      driver: 'mysql',
    });
  });

  app.post('/api/database/test-mysql', async (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const { host, port, user, password, database, ssl, connectionLimit } = req.body || {};
    let safeDbName: string;
    try {
      safeDbName = validateMysqlDatabaseName(String(database || 'tajirpro_pos'));
    } catch (err) {
      res.status(400).json({ ok: false, message: err instanceof Error ? err.message : 'اسم قاعدة البيانات غير صالح.' });
      return;
    }
    const result = await testExternalMysqlConnection({
      host: String(host || '127.0.0.1'),
      port: Number(port || 3306),
      user: String(user || 'root'),
      password: String(password || ''),
      database: safeDbName,
      ssl: Boolean(ssl),
    });
    if (result.ok) {
      storeDb.updateStoreSettings({
        mysqlConfig: {
          host: String(host || '127.0.0.1'),
          port: Number(port || 3306),
          user: String(user || 'root'),
          database: safeDbName,
          connected: true,
          ssl: Boolean(ssl),
          connectionLimit: Number(connectionLimit || 10),
        },
      });
    }
    res.json(result);
  });

  app.post('/api/database/provision-mysql', async (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const { host, port, user, password, database, ssl } = req.body || {};
    let safeDbName: string;
    try {
      safeDbName = validateMysqlDatabaseName(String(database || 'tajirpro_pos'));
    } catch (err) {
      res.status(400).json({ ok: false, message: err instanceof Error ? err.message : 'اسم قاعدة البيانات غير صالح.' });
      return;
    }
    const result = await provisionExternalMysqlSchema({
      host: String(host || '127.0.0.1'),
      port: Number(port || 3306),
      user: String(user || 'root'),
      password: String(password || ''),
      database: safeDbName,
      ssl: Boolean(ssl),
    });
    res.json(result);
  });

  app.post('/api/database/config', (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const { dbDriver, mysqlConfig } = req.body || {};
    const nextDriver = dbDriver === 'mysql' ? 'mysql' : 'sqlite';
    let safeDbName = String(mysqlConfig?.database || 'tajirpro_pos').trim();
    if (nextDriver === 'mysql' || mysqlConfig?.database) {
      try {
        safeDbName = validateMysqlDatabaseName(safeDbName || 'tajirpro_pos');
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'اسم قاعدة البيانات غير صالح.' });
        return;
      }
    }
    const actor = auth.getActorContext(req);
    const settings = storeDb.updateStoreSettings({
      dbDriver: nextDriver,
      mysqlConfig: mysqlConfig
        ? {
            host: String(mysqlConfig.host || '127.0.0.1'),
            port: Number(mysqlConfig.port || 3306),
            database: safeDbName,
            user: String(mysqlConfig.user || 'root'),
            connected: Boolean(mysqlConfig.connected),
            ssl: Boolean(mysqlConfig.ssl),
            connectionLimit: Number(mysqlConfig.connectionLimit || 10),
          }
        : undefined,
    });
    wsHub.broadcast({ type: 'state:refresh', reason: 'تم تحديث إعدادات قاعدة البيانات ومحرك التشغيل' });
    res.json({
      ok: true,
      settings,
      serverInfo: storeDb.getServerRuntimeInfo(wsHub.getClientCount(), actor?.role === 'owner'),
    });
  });

  app.get('/api/database/export-backup', (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const actor = auth.getActorContext(req);
    if (!actor || actor.role !== 'owner') {
      res.status(403).json({
        error: 'تصدير النسخة الاحتياطية الكاملة متاح لحساب مالك المحل فقط.',
      });
      return;
    }

    const explicitUnencrypted =
      String(req.query.unencrypted || '').toLowerCase() === 'true' ||
      String(req.query.mode || '').toLowerCase() === 'unencrypted';

    if (!explicitUnencrypted) {
      const msg =
        'يجب اختيار وضع التصدير صراحة: استخدم POST /api/database/export-backup للتصدير المشفر بكلمة مرور، أو مرر ?unencrypted=true لتأكيد تصدير نسخة غير مشفرة.';
      storeDb.logAudit({
        actorUserId: actor.id,
        actorName: actor.name,
        action: 'رفض تصدير نسخة احتياطية دون تأكيد وضع التشفير',
        category: 'security',
        target: 'database',
        details: msg,
      });
      const auditWrite = appendDurableRestoreAudit(storeDb.getBackupBaseDir(), {
        timestamp: new Date().toISOString(),
        outcome: 'export_rejected',
        actorUserId: actor.id,
        actorName: actor.name,
        code: 'BACKUP_EXPORT_MODE_REQUIRED',
        details: msg,
      });
      if (!auditWrite.ok) {
        res.setHeader('X-External-Audit-Warning', 'EXTERNAL_AUDIT_APPEND_FAILED');
      }
      res.status(400).json({ error: msg, code: 'BACKUP_EXPORT_MODE_REQUIRED' });
      return;
    }

    try {
      const backup = storeDb.exportBackupJson(
        { mode: 'unencrypted', confirmUnencrypted: true },
        { id: actor.id, name: actor.name }
      );
      storeDb.logAudit({
        actorUserId: actor.id,
        actorName: actor.name,
        action: 'تصدير نسخة احتياطية كاملة v2 (غير مشفرة بتأكيد صريح)',
        category: 'data',
        target: 'database',
        details: JSON.stringify({ encrypted: false, via: 'GET' }),
      });
      const auditWrite = appendDurableRestoreAudit(storeDb.getBackupBaseDir(), {
        timestamp: new Date().toISOString(),
        outcome: 'export_success',
        actorUserId: actor.id,
        actorName: actor.name,
        formatVersion: backup.formatVersion,
        encrypted: false,
        details: 'Exported unencrypted v2 backup with explicit confirmation via GET.',
      });
      if (!auditWrite.ok) {
        res.setHeader('X-External-Audit-Warning', 'EXTERNAL_AUDIT_APPEND_FAILED');
      }
      res.setHeader(
        'X-Backup-Security-Warning',
        'UNENCRYPTED_BACKUP_CONTAINS_SENSITIVE_DATA_AND_PIN_HASHES'
      );
      res.json(backup);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'فشل تصدير النسخة الاحتياطية',
      });
    }
  });

  app.post('/api/database/export-backup', async (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const actor = auth.getActorContext(req);
    if (!actor || actor.role !== 'owner') {
      res.status(403).json({
        error: 'تصدير النسخة الاحتياطية الكاملة متاح لحساب مالك المحل فقط.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const mode = body.mode === 'encrypted' || body.mode === 'unencrypted' ? body.mode : undefined;
    const password = typeof body.password === 'string' ? body.password : undefined;
    const confirmUnencrypted = body.confirmUnencrypted === true;
    const compress = body.compress === true;
    const rawGzip = body.rawGzip === true;

    try {
      if (!mode) {
        throw new Error('يرجى تحديد وضع التصدير: مشفر (encrypted) أو غير مشفر (unencrypted).');
      }
      const backup = await storeDb.exportBackupJsonAsync(
        { mode, password, confirmUnencrypted },
        { id: actor.id, name: actor.name }
      );
      storeDb.logAudit({
        actorUserId: actor.id,
        actorName: actor.name,
        action:
          mode === 'encrypted'
            ? 'تصدير نسخة احتياطية كاملة v2 مشفرة (AES-256-GCM)'
            : 'تصدير نسخة احتياطية كاملة v2 (غير مشفرة بتأكيد صريح)',
        category: 'data',
        target: 'database',
        details: JSON.stringify({ encrypted: mode === 'encrypted', compressed: compress || rawGzip }),
      });
      const auditWrite = appendDurableRestoreAudit(storeDb.getBackupBaseDir(), {
        timestamp: new Date().toISOString(),
        outcome: 'export_success',
        actorUserId: actor.id,
        actorName: actor.name,
        formatVersion: backup.formatVersion,
        encrypted: mode === 'encrypted',
        details: `Exported ${mode} v2 backup via POST.`,
      });
      if (!auditWrite.ok) {
        res.setHeader('X-External-Audit-Warning', 'EXTERNAL_AUDIT_APPEND_FAILED');
      }

      if (mode === 'unencrypted') {
        res.setHeader(
          'X-Backup-Security-Warning',
          'UNENCRYPTED_BACKUP_CONTAINS_SENSITIVE_DATA_AND_PIN_HASHES'
        );
      }

      if (rawGzip) {
        const gz = await gzipAsync(Buffer.from(JSON.stringify(backup), 'utf8'));
        res.setHeader('Content-Type', 'application/gzip');
        res.setHeader('Content-Disposition', 'attachment; filename="tajirpro-backup-v2.json.gz"');
        res.setHeader('Content-Length', String(gz.length));
        res.send(gz);
        return;
      }

      if (compress) {
        const gz = await gzipAsync(Buffer.from(JSON.stringify(backup), 'utf8'));
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Length', String(gz.length));
        res.send(gz);
        return;
      }

      res.json(backup);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل تصدير النسخة الاحتياطية';
      storeDb.logAudit({
        actorUserId: actor.id,
        actorName: actor.name,
        action: 'فشل أو رفض تصدير نسخة احتياطية',
        category: 'security',
        target: 'database',
        details: msg,
      });
      const auditWrite = appendDurableRestoreAudit(storeDb.getBackupBaseDir(), {
        timestamp: new Date().toISOString(),
        outcome: 'export_rejected',
        actorUserId: actor.id,
        actorName: actor.name,
        code: 'BACKUP_EXPORT_REJECTED',
        details: msg,
      });
      if (!auditWrite.ok) {
        res.setHeader('X-External-Audit-Warning', 'EXTERNAL_AUDIT_APPEND_FAILED');
      }
      res.status(400).json({ error: msg, code: 'BACKUP_EXPORT_REJECTED' });
    }
  });

  // Authenticate and verify owner role BEFORE buffering/gunzipping/parsing 100 MB backup payloads
  const requireOwnerAuthForBackup: express.RequestHandler = (req, res, next) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const actor = auth.getActorContext(req);
    if (!actor || actor.role !== 'owner') {
      res.status(403).json({
        error: req.path.includes('validate-backup')
          ? 'فحص صحة النسخة الاحتياطية متاح لحساب مالك المحل فقط.'
          : 'استعادة النسخة الاحتياطية الكاملة متاحة لحساب مالك المحل فقط.',
      });
      return;
    }
    res.locals.backupActor = actor;
    next();
  };

  app.post(
    '/api/database/validate-backup',
    requireOwnerAuthForBackup,
    largeBackupBodyParser,
    async (req, res) => {
      const isWrapper = Boolean(
        req.body && typeof req.body === 'object' && !Array.isArray(req.body) && 'backup' in req.body
      );
      const backupPayload = isWrapper ? (req.body as Record<string, unknown>).backup : req.body;
      const password =
        isWrapper && typeof req.body.password === 'string'
          ? req.body.password
          : req.header('x-backup-password') || undefined;
      const recomputeLedgerChainOnCrossMachine = isWrapper
        ? req.body.recomputeLedgerChainOnCrossMachine === true
        : String(req.header('x-recompute-ledger-chain') || '').toLowerCase() === 'true';

      try {
        const report = await storeDb.validateBackupJsonAsync(backupPayload, {
          password,
          recomputeLedgerChainOnCrossMachine,
        });
        res.status(report.valid ? 200 : 400).json(report);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'فشل التحقق من النسخة الاحتياطية',
        });
      }
    }
  );

  app.post(
    '/api/database/restore-json',
    requireOwnerAuthForBackup,
    largeBackupBodyParser,
    async (req, res) => {
      const actor =
        (res.locals.backupActor as { id: string; name: string; role: UserRole } | undefined) ||
        auth.getActorContext(req);
      if (!actor || actor.role !== 'owner') {
        res.status(403).json({
          error: 'استعادة النسخة الاحتياطية الكاملة متاحة لحساب مالك المحل فقط.',
        });
        return;
      }

      const isWrapper = Boolean(
        req.body && typeof req.body === 'object' && !Array.isArray(req.body) && 'backup' in req.body
      );
      const backupPayload = isWrapper ? (req.body as Record<string, unknown>).backup : req.body;
      const password =
        isWrapper && typeof req.body.password === 'string'
          ? req.body.password
          : req.header('x-backup-password') || undefined;
      const recomputeLedgerChainOnCrossMachine = isWrapper
        ? req.body.recomputeLedgerChainOnCrossMachine === true
        : String(req.header('x-recompute-ledger-chain') || '').toLowerCase() === 'true';

      const rawConfirm = String(
        (isWrapper ? (req.body as Record<string, unknown>).confirmPhrase : undefined) ??
          req.header('x-restore-confirm') ??
          ''
      )
        .trim()
        .toUpperCase();
      const validConfirmPhrase = ['RESTORE', 'استعادة', 'تأكيد'].includes(rawConfirm);
      const hasValidPinOverride = Boolean(req.header('x-admin-pin')) && auth.hasValidAdminPin(req);

      if (!hasValidPinOverride && !validConfirmPhrase) {
        const msg =
          'يرجى تأكيد عملية الاستعادة بكتابة كلمة التأكيد (RESTORE أو استعادة) أو إدخال رمز PIN المالك.';
        storeDb.logAudit({
          actorUserId: actor.id,
          actorName: actor.name,
          action: 'رفض استعادة نسخة احتياطية لعدم وجود تأكيد أمان إضافي',
          category: 'security',
          target: 'database',
          details: msg,
        });
        const auditWrite = appendDurableRestoreAudit(storeDb.getBackupBaseDir(), {
          timestamp: new Date().toISOString(),
          outcome: 'rejected',
          actorUserId: actor.id,
          actorName: actor.name,
          code: 'STEP_UP_CONFIRMATION_REQUIRED',
          details: msg,
        });
        if (!auditWrite.ok) {
          res.setHeader('X-External-Audit-Warning', 'EXTERNAL_AUDIT_APPEND_FAILED');
        }
        res.status(400).json({ error: msg, code: 'STEP_UP_CONFIRMATION_REQUIRED' });
        return;
      }

      try {
        const result = await storeDb.restoreBackupJsonAsync(backupPayload, {
          password,
          recomputeLedgerChainOnCrossMachine,
          actorUserId: actor.id,
          actorName: actor.name,
        });
        const currentToken = auth.extractToken(req);
        if (currentToken) {
          storeDb.revokeAuthToken(currentToken);
        }
        auth.clearSessionCookie(req, res);
        wsHub.broadcast({
          type: 'state:refresh',
          reason: 'تمت استعادة قاعدة البيانات بالكامل من نسخة احتياطية — يلزم تسجيل الدخول مجدداً',
        });
        if (!result.externalAuditPersisted) {
          res.setHeader('X-External-Audit-Warning', 'EXTERNAL_AUDIT_APPEND_FAILED');
        }
        res.json({
          ok: true,
          requiresFreshLogin: true,
          authenticated: false,
          restoreOperationId: result.restoreOperationId,
          formatVersion: result.formatVersion,
          schemaVersion: result.schemaVersion,
          encrypted: result.encrypted,
          totalRecords: result.totalRecords,
          tableCounts: result.tableCounts,
          restoredCounts: result.restoredCounts,
          preRestoreArchiveFile: result.preRestoreArchiveFile,
          archiveEncryptedAtRest: result.archiveEncryptedAtRest,
          externalAuditStatus: result.externalAuditStatus,
          externalAuditPersisted: result.externalAuditPersisted,
          ...(result.externalAuditError ? { externalAuditError: result.externalAuditError } : {}),
          crossMachineResealed: result.crossMachineResealed,
          chainEvidence: result.chainEvidence,
          warnings: result.warnings,
        });
      } catch (err) {
        if (err instanceof BackupValidationError) {
          res.status(400).json({
            error: err.message,
            code: err.code,
            validation: err.report,
          });
          return;
        }
        if (err instanceof BackupArchiveError) {
          res.status(500).json({
            error: err.message,
            code: err.code,
          });
          return;
        }
        res.status(400).json({
          error: err instanceof Error ? err.message : 'فشل استعادة النسخة الاحتياطية',
          code: 'RESTORE_FAILED',
        });
      }
    }
  );

  // XLSX Bulk Data Management Endpoints
  app.post('/api/data/import/products', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_data_xlsx')) return;
      const actor = auth.getActorContext(req);
      const rows = sanitizeImportRows(req.body?.rows);
      const options = req.body?.options && typeof req.body.options === 'object' ? req.body.options : undefined;
      const summary = storeDb.importProductsBatch(rows, actor?.name || 'استيراد XLSX', options);
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `استيراد بيانات البضاعة XLSX (+${summary.inserted} / ~${summary.updated})`,
        category: 'data',
        target: 'products',
      });
      wsHub.broadcast({ type: 'state:refresh', reason: 'تم استيراد وتحديث جدول البضاعة عبر Excel' });
      res.json(summary);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'فشل استيراد البضاعة' });
    }
  });

  app.post('/api/data/import/customers', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_data_xlsx')) return;
      const actor = auth.getActorContext(req);
      const rows = sanitizeImportRows(req.body?.rows);
      const summary = storeDb.importCustomersBatch(rows);
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `استيراد بيانات العملاء XLSX (+${summary.inserted} / ~${summary.updated})`,
        category: 'data',
        target: 'customers',
      });
      wsHub.broadcast({ type: 'state:refresh', reason: 'تم استيراد وتحديث العملاء عبر Excel' });
      res.json(summary);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'فشل استيراد العملاء' });
    }
  });

  app.post('/api/data/import/suppliers', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_data_xlsx')) return;
      const actor = auth.getActorContext(req);
      const rows = sanitizeImportRows(req.body?.rows);
      const summary = storeDb.importSuppliersBatch(rows);
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `استيراد بيانات الموردين XLSX (+${summary.inserted} / ~${summary.updated})`,
        category: 'data',
        target: 'suppliers',
      });
      wsHub.broadcast({ type: 'state:refresh', reason: 'تم استيراد وتحديث الموردين عبر Excel' });
      res.json(summary);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'فشل استيراد الموردين' });
    }
  });

  app.post('/api/data/import/expenses', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_data_xlsx')) return;
      const actor = auth.getActorContext(req);
      const rows = sanitizeImportRows(req.body?.rows);
      const summary = storeDb.importExpensesBatch(rows, actor?.name || 'استيراد XLSX');
      storeDb.logAudit({
        actorUserId: actor?.id || 'usr-owner',
        actorName: actor?.name || 'صاحب المحل',
        action: `استيراد بيانات المصروفات XLSX (+${summary.inserted})`,
        category: 'data',
        target: 'expenses',
      });
      wsHub.broadcast({ type: 'state:refresh', reason: 'تم استيراد المصروفات عبر Excel' });
      res.json(summary);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'فشل استيراد المصروفات' });
    }
  });

  app.post('/api/database/reset-empty', (req, res) => {
    try {
      if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
      const actor = auth.getActorContext(req);
      if (actor?.role !== 'owner') {
        res.status(403).json({ error: 'فقط مالك المحل يمكنه مسح البيانات أو تهيئة نسخة جديدة.' });
        return;
      }
      const rawConfirm = String(req.body?.confirmPhrase || '').trim().toUpperCase();
      const validConfirm = ['RESET', 'EMPTY', 'مسح', 'تأكيد'].includes(rawConfirm);
      if (!req.header('x-admin-pin') && !validConfirm) {
        res.status(400).json({
          error: 'يرجى كتابة كلمة التأكيد (مسح أو RESET) لإتمام إعادة تهيئة قاعدة البيانات.',
        });
        return;
      }
      const result = storeDb.resetToEmptyDatabase(req.body || {}, actor);
      auth.setSessionCookie(req, res, result.token);
      wsHub.broadcast({
        type: 'state:refresh',
        reason:
          result.mode === 'new_instance_setup'
            ? 'تم إنشاء نسخة نظام جديدة فارغة واعتماد الإعداد الأولي'
            : 'تم مسح البيانات وإعادة قاعدة البيانات إلى نسخة فارغة',
      });
      res.json({
        ok: true,
        mode: result.mode,
        archiveFileName: result.archiveFileName,
        token: result.token,
        user: result.user,
        snapshot: storeDb.getBootstrapSnapshot(wsHub.getClientCount(), result.user),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'تعذر مسح البيانات وإعادة تهيئة القاعدة',
      });
    }
  });

  app.post('/api/database/reset-demo', (req, res) => {
    if (!auth.checkActorPerm(req, res, 'manage_security_rbac')) return;
    const actor = auth.getActorContext(req);
    if (actor?.role !== 'owner') {
      res.status(403).json({ error: 'فقط مالك المحل يمكنه استعادة البيانات التجريبية.' });
      return;
    }
    storeDb.resetDemoData();
    wsHub.broadcast({ type: 'state:refresh', reason: 'تمت استعادة البيانات الافتراضية المؤقتة للتجربة' });
    res.json({
      ok: true,
      snapshot: storeDb.getBootstrapSnapshot(wsHub.getClientCount(), auth.resolveActor(req)),
    });
  });
}
