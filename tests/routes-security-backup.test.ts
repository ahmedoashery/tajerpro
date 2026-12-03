import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { StoreAppContext } from '../src/server/createApp.ts';
import { BACKUP_TABLE_NAMES } from '../src/server/db/backupService.ts';
import type { BootstrapSnapshot, PermissionKey, StoreSettings } from '../src/shared/types.ts';

const ORIGINAL_ENV = {
  SQLITE_PATH: process.env.SQLITE_PATH,
  TAJIRPRO_KEYS_DIR: process.env.TAJIRPRO_KEYS_DIR,
  TAJIRPRO_BACKUP_DIR: process.env.TAJIRPRO_BACKUP_DIR,
  SESSION_AUTH_SECRET: process.env.SESSION_AUTH_SECRET,
};

const TEST_RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEMP_DB_PATH = path.join(os.tmpdir(), `tajirpro-routes-test-${TEST_RUN_ID}.db`);
const TEMP_KEYS_DIR = path.join(os.tmpdir(), `tajirpro-keys-test-${TEST_RUN_ID}`);
const TEMP_BACKUP_DIR = path.join(os.tmpdir(), `tajirpro-backup-test-${TEST_RUN_ID}`);
const TEST_SESSION_SECRET = 'test-only-tajirpro-session-secret-key-32bytes';

process.env.SQLITE_PATH = TEMP_DB_PATH;
process.env.TAJIRPRO_KEYS_DIR = TEMP_KEYS_DIR;
process.env.TAJIRPRO_BACKUP_DIR = TEMP_BACKUP_DIR;
process.env.SESSION_AUTH_SECRET = TEST_SESSION_SECRET;

let ctx: StoreAppContext;
let httpServer: http.Server;
let baseUrl = '';

async function apiRequest<T = Record<string, unknown>>(
  routePath: string,
  options: {
    method?: string;
    token?: string;
    cookie?: string;
    headers?: Record<string, string>;
    body?: unknown;
    rawBody?: string;
  } = {}
): Promise<{ status: number; headers: Headers; data: T }> {
  const headers: Record<string, string> = {
    ...(options.headers || {}),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.cookie) {
    headers.Cookie = options.cookie;
  }

  let body: string | undefined;
  if (options.rawBody !== undefined) {
    body = options.rawBody;
    if (!headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
  } else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    if (!headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
  }

  const res = await fetch(`${baseUrl}${routePath}`, {
    method: options.method || 'GET',
    headers,
    body,
  });

  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { rawText: text };
    }
  }
  return { status: res.status, headers: res.headers, data: data as T };
}

function extractSessionCookie(headers: Headers): string {
  const raw = headers.get('set-cookie') || '';
  const match = raw.match(/tajirpro_session=([^;]+)/);
  return match ? `tajirpro_session=${match[1]}` : '';
}

async function loginAs(
  userId: string,
  pin: string,
  ip = '198.51.100.1'
): Promise<{ token: string; cookie: string; status: number }> {
  const res = await apiRequest<{ token: string; error?: string }>('/api/auth/login', {
    method: 'POST',
    headers: { 'x-forwarded-for': ip },
    body: { userId, pin },
  });
  return {
    status: res.status,
    token: res.data.token || '',
    cookie: extractSessionCookie(res.headers),
  };
}

function signExpiredTokenForTest(userId: string, role: string, tokenVersion = 1): string {
  const secret = crypto.createHash('sha256').update(TEST_SESSION_SECRET).digest('hex');
  const payload = {
    uid: userId,
    role,
    tv: tokenVersion,
    jti: crypto.randomBytes(12).toString('hex'),
    iat: Date.now() - 120_000,
    exp: Date.now() - 60_000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function restoreEnvVar(key: keyof typeof ORIGINAL_ENV): void {
  const original = ORIGINAL_ENV[key];
  if (original === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = original;
  }
}

describe('TajirPro HTTP Routes, Authentication, RBAC & Data Exchange Integration Tests', () => {
  before(async () => {
    const { createStoreApp } = await import('../src/server/createApp.ts');
    ctx = createStoreApp({ httpServer: null });
    httpServer = http.createServer(ctx.app);
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral test HTTP port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (httpServer) {
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
    }
    if (ctx?.storeDb) {
      ctx.storeDb.close();
    }
    for (const suffix of ['', '-wal', '-shm']) {
      const target = `${TEMP_DB_PATH}${suffix}`;
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }
    if (fs.existsSync(TEMP_KEYS_DIR)) {
      fs.rmSync(TEMP_KEYS_DIR, { recursive: true, force: true });
    }
    if (fs.existsSync(TEMP_BACKUP_DIR)) {
      fs.rmSync(TEMP_BACKUP_DIR, { recursive: true, force: true });
    }
    restoreEnvVar('SQLITE_PATH');
    restoreEnvVar('TAJIRPRO_KEYS_DIR');
    restoreEnvVar('TAJIRPRO_BACKUP_DIR');
    restoreEnvVar('SESSION_AUTH_SECRET');
  });

  describe('1. Authentication & Session Lifecycle', () => {
    it('1.1 rejects unauthenticated access to protected endpoints and redacts locked bootstrap', async () => {
      const health = await apiRequest<{ ok: boolean; dbDriver: string }>('/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.data.ok, true);
      assert.equal(health.data.dbDriver, 'sqlite');

      const boot = await apiRequest<BootstrapSnapshot>('/api/bootstrap');
      assert.equal(boot.status, 200);
      assert.equal(boot.data.locked, true);
      assert.equal(boot.data.authenticated, false);
      assert.deepEqual(boot.data.invoices, []);
      assert.deepEqual(boot.data.products, []);
      assert.deepEqual(boot.data.treasuries, []);
      assert.deepEqual(boot.data.auditLogs, []);

      const protectedGets = [
        '/api/expenses',
        '/api/reports',
        '/api/security/audit-logs',
        '/api/security/integrity',
        '/api/database/export-backup',
        '/api/quotations',
        '/api/batches',
        '/api/promotions',
        '/api/insights/alerts',
        '/api/server/info',
      ];
      for (const route of protectedGets) {
        const res = await apiRequest(route);
        assert.equal(res.status, 401, `Expected 401 for unauthenticated GET ${route}`);
      }

      const protectedPost = await apiRequest('/api/invoices', {
        method: 'POST',
        body: { items: [], paymentMethod: 'cash' },
      });
      assert.equal(protectedPost.status, 401);
    });

    it('1.2 authenticates via valid PIN and supports both Bearer token and HttpOnly session cookie', async () => {
      const login = await apiRequest<{
        user: { id: string; role: string };
        token: string;
      }>('/api/auth/login', {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.2' },
        body: { userId: 'usr-owner', pin: '1234' },
      });
      assert.equal(login.status, 200);
      assert.equal(login.data.user.id, 'usr-owner');
      assert.equal(login.data.user.role, 'owner');
      assert.ok(login.data.token.includes('.'));

      const cookie = extractSessionCookie(login.headers);
      assert.ok(cookie.startsWith('tajirpro_session='));
      const rawSetCookie = login.headers.get('set-cookie') || '';
      assert.match(rawSetCookie, /HttpOnly/i);

      // Session check via Bearer token
      const bearerSession = await apiRequest<{ authenticated: boolean; user: { id: string } }>(
        '/api/auth/session',
        { token: login.data.token }
      );
      assert.equal(bearerSession.status, 200);
      assert.equal(bearerSession.data.authenticated, true);
      assert.equal(bearerSession.data.user.id, 'usr-owner');

      // Session check via Cookie
      const cookieSession = await apiRequest<{ authenticated: boolean; user: { id: string } }>(
        '/api/auth/session',
        { cookie }
      );
      assert.equal(cookieSession.status, 200);
      assert.equal(cookieSession.data.authenticated, true);
      assert.equal(cookieSession.data.user.id, 'usr-owner');

      // Protected endpoints accept both Bearer and Cookie
      const reportsBearer = await apiRequest('/api/reports', { token: login.data.token });
      assert.equal(reportsBearer.status, 200);

      const reportsCookie = await apiRequest('/api/reports', { cookie });
      assert.equal(reportsCookie.status, 200);
    });

    it('1.3 rejects tampered, malformed, and expired tokens', async () => {
      const malformed = await apiRequest<{ authenticated: boolean }>('/api/auth/session', {
        token: 'not-a-valid-token',
      });
      assert.equal(malformed.status, 200);
      assert.equal(malformed.data.authenticated, false);

      const tamperedProtected = await apiRequest('/api/reports', {
        token: 'tamperedPayload.tamperedSig',
      });
      assert.equal(tamperedProtected.status, 401);

      const expiredToken = signExpiredTokenForTest('usr-owner', 'owner', 1);
      const expiredSession = await apiRequest<{ authenticated: boolean }>('/api/auth/session', {
        token: expiredToken,
      });
      assert.equal(expiredSession.data.authenticated, false);

      const expiredProtected = await apiRequest('/api/reports', { token: expiredToken });
      assert.equal(expiredProtected.status, 401);
    });

    it('1.4 revokes token on logout and invalidates prior sessions via revoke-sessions', async () => {
      const ownerLogin = await loginAs('usr-owner', '1234', '198.51.100.3');
      assert.equal(ownerLogin.status, 200);

      // Logout revokes the token & clears cookie
      const logoutRes = await apiRequest<{ ok: boolean }>('/api/auth/logout', {
        method: 'POST',
        token: ownerLogin.token,
      });
      assert.equal(logoutRes.status, 200);
      assert.equal(logoutRes.data.ok, true);
      assert.match(logoutRes.headers.get('set-cookie') || '', /Max-Age=0/);

      // Reusing revoked token fails
      const afterLogout = await apiRequest('/api/reports', { token: ownerLogin.token });
      assert.equal(afterLogout.status, 401);

      // Token version revocation via /api/security/staff/:id/revoke-sessions
      const cashierLogin1 = await loginAs('usr-cashier', '1111', '198.51.100.4');
      const ownerAdmin = await loginAs('usr-owner', '1234', '198.51.100.5');
      assert.equal(cashierLogin1.status, 200);

      const beforeRevoke = await apiRequest('/api/shifts/summary', { token: cashierLogin1.token });
      assert.equal(beforeRevoke.status, 200);

      const revokeRes = await apiRequest('/api/security/staff/usr-cashier/revoke-sessions', {
        method: 'POST',
        token: ownerAdmin.token,
      });
      assert.equal(revokeRes.status, 200);

      const afterRevoke = await apiRequest('/api/shifts/summary', { token: cashierLogin1.token });
      assert.equal(afterRevoke.status, 401);
    });

    it('1.5 enforces per-account PIN lockout (5 wrong attempts) and IP sliding-window rate limiting', async () => {
      // Account-level lockout after 5 wrong PIN attempts (isolated IP)
      for (let i = 1; i <= 4; i++) {
        const bad = await apiRequest<{ error: string; lockedRemainingSec?: number }>(
          '/api/auth/login',
          {
            method: 'POST',
            headers: { 'x-forwarded-for': '198.51.100.50' },
            body: { userId: 'usr-manager', pin: '9999' },
          }
        );
        assert.equal(bad.status, 401);
      }
      const fifth = await apiRequest<{ error: string; lockedRemainingSec?: number }>(
        '/api/auth/login',
        {
          method: 'POST',
          headers: { 'x-forwarded-for': '198.51.100.50' },
          body: { userId: 'usr-manager', pin: '9999' },
        }
      );
      assert.equal(fifth.status, 429);
      assert.ok((fifth.data.lockedRemainingSec || 0) > 0);

      // Even correct PIN from that locked IP/account key is blocked during lockout window
      const lockedCorrectPin = await apiRequest('/api/auth/login', {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.50' },
        body: { userId: 'usr-manager', pin: '2222' },
      });
      assert.equal(lockedCorrectPin.status, 429);

      // IP-level SlidingWindowRateLimiter (25 req / 60s on /api/auth/login) using a fresh IP
      const burstIp = '198.51.100.51';
      for (let i = 0; i < 25; i++) {
        const r = await apiRequest('/api/auth/login', {
          method: 'POST',
          headers: { 'x-forwarded-for': burstIp },
          body: { userId: 'usr-cashier', pin: '1111' },
        });
        assert.equal(r.status, 200, `Request #${i + 1} within 25-req window should succeed`);
      }
      const burstBlocked = await apiRequest<{ retryAfterSec?: number }>('/api/auth/login', {
        method: 'POST',
        headers: { 'x-forwarded-for': burstIp },
        body: { userId: 'usr-cashier', pin: '1111' },
      });
      assert.equal(burstBlocked.status, 429);
      assert.ok(Number(burstBlocked.headers.get('retry-after') || 0) >= 1);
    });
  });

  describe('2. Role-Based Access Control (RBAC) & Header Spoofing Resistance', () => {
    it('2.1 denies cashier on restricted endpoints across commerce, treasury, security & data routes', async () => {
      const cashier = await loginAs('usr-cashier', '1111', '198.51.100.60');
      assert.equal(cashier.status, 200);

      const deniedChecks: Array<{ method: string; path: string; body?: unknown }> = [
        { method: 'GET', path: '/api/reports' },
        { method: 'GET', path: '/api/security/audit-logs' },
        { method: 'GET', path: '/api/security/integrity' },
        { method: 'POST', path: '/api/security/staff', body: { name: 'X', role: 'cashier', pin: '4321' } },
        { method: 'POST', path: '/api/products', body: { name: 'P', currentCostPrice: 10, currentSalePrice: 20 } },
        { method: 'POST', path: '/api/purchases', body: { supplierId: 'sup-1', items: [] } },
        { method: 'POST', path: '/api/expenses', body: { title: 'Test', category: 'misc', amount: 10 } },
        { method: 'GET', path: '/api/expenses' },
        { method: 'POST', path: '/api/payments/config', body: { cardFeePercent: 2 } },
        { method: 'GET', path: '/api/database/export-backup' },
        { method: 'POST', path: '/api/database/reset-empty', body: { confirmPhrase: 'RESET' } },
      ];

      for (const req of deniedChecks) {
        const res = await apiRequest(req.path, {
          method: req.method,
          token: cashier.token,
          body: req.body,
        });
        assert.equal(
          res.status,
          403,
          `Cashier should receive 403 for ${req.method} ${req.path}, got ${res.status}`
        );
      }

      // Spoofing x-actor-user-id header with cashier token must NOT bypass RBAC
      const spoofActorHeader = await apiRequest('/api/security/audit-logs', {
        token: cashier.token,
        headers: { 'x-actor-user-id': 'usr-owner' },
      });
      assert.equal(spoofActorHeader.status, 403);

      // Invalid x-admin-pin override header must be rejected with 401
      const badAdminPin = await apiRequest('/api/security/audit-logs', {
        token: cashier.token,
        headers: { 'x-admin-pin': '0000', 'x-forwarded-for': '198.51.100.61' },
      });
      assert.equal(badAdminPin.status, 401);
    });

    it('2.2 allows manager and owner according to role permissions', async () => {
      const manager = await loginAs('usr-manager', '2222', '198.51.100.62');
      const owner = await loginAs('usr-owner', '1234', '198.51.100.63');
      assert.equal(manager.status, 200);
      assert.equal(owner.status, 200);

      // Manager allowed: reports & expenses list
      const mgrReports = await apiRequest('/api/reports', { token: manager.token });
      assert.equal(mgrReports.status, 200);
      const mgrExpenses = await apiRequest('/api/expenses', { token: manager.token });
      assert.equal(mgrExpenses.status, 200);

      // Manager denied by default rolePermissions: security_rbac, data_xlsx, manage_payments
      assert.equal((await apiRequest('/api/security/audit-logs', { token: manager.token })).status, 403);
      assert.equal((await apiRequest('/api/database/export-backup', { token: manager.token })).status, 403);
      assert.equal(
        (
          await apiRequest('/api/payments/config', {
            method: 'POST',
            token: manager.token,
            body: { cardFeePercent: 2 },
          })
        ).status,
        403
      );

      // Owner allowed on security & settings
      assert.equal((await apiRequest('/api/security/audit-logs', { token: owner.token })).status, 200);
      assert.equal((await apiRequest('/api/security/integrity', { token: owner.token })).status, 200);
    });

    it('2.3 applies and clears per-user custom permission overrides and protects owner-only escalation', async () => {
      const owner = await loginAs('usr-owner', '1234', '198.51.100.64');
      const cashier = await loginAs('usr-cashier', '1111', '198.51.100.65');
      const manager = await loginAs('usr-manager', '2222', '198.51.100.66');

      // Baseline: cashier denied /api/reports
      assert.equal((await apiRequest('/api/reports', { token: cashier.token })).status, 403);

      // Owner grants view_reports override to cashier (also bumps cashier token_version)
      const grantRes = await apiRequest('/api/security/staff/usr-cashier/permissions', {
        method: 'POST',
        token: owner.token,
        body: { customPermissions: { view_reports: true } satisfies Partial<Record<PermissionKey, boolean | null>> },
      });
      assert.equal(grantRes.status, 200);

      // Old cashier token is invalidated by token_version bump upon permission update
      assert.equal((await apiRequest('/api/reports', { token: cashier.token })).status, 401);

      // Fresh login picks up granted view_reports override
      const cashierWithOverride = await loginAs('usr-cashier', '1111', '198.51.100.67');
      assert.equal(cashierWithOverride.status, 200);
      assert.equal((await apiRequest('/api/reports', { token: cashierWithOverride.token })).status, 200);

      // Clear override back to role default (null) -> invalidates prior token & restores 403
      const clearRes = await apiRequest('/api/security/staff/usr-cashier/permissions', {
        method: 'POST',
        token: owner.token,
        body: { customPermissions: { view_reports: null } },
      });
      assert.equal(clearRes.status, 200);
      const cashierReset = await loginAs('usr-cashier', '1111', '198.51.100.68');
      assert.equal((await apiRequest('/api/reports', { token: cashierReset.token })).status, 403);

      // Even if a manager is temporarily granted manage_security_rbac, they cannot grant manage_security_rbac or reset-empty
      await apiRequest('/api/security/staff/usr-manager/permissions', {
        method: 'POST',
        token: owner.token,
        body: { customPermissions: { manage_security_rbac: true } },
      });
      const managerWithSec = await loginAs('usr-manager', '2222', '198.51.100.69');
      assert.equal(managerWithSec.status, 200);

      const escalateRes = await apiRequest('/api/security/staff/usr-cashier/permissions', {
        method: 'POST',
        token: managerWithSec.token,
        body: { customPermissions: { manage_security_rbac: true } },
      });
      assert.equal(escalateRes.status, 403);

      const mgrReset = await apiRequest('/api/database/reset-empty', {
        method: 'POST',
        token: managerWithSec.token,
        body: { confirmPhrase: 'RESET' },
      });
      assert.equal(mgrReset.status, 403);

      // Clean up manager override
      await apiRequest('/api/security/staff/usr-manager/permissions', {
        method: 'POST',
        token: owner.token,
        body: { customPermissions: { manage_security_rbac: null } },
      });
    });
  });

  describe('3. Invoice Editing Authorization & Shift Boundary Characterization (PATCH /api/invoices/:id)', () => {
    it('3.1 characterizes current PATCH /api/invoices/:id behavior (requires pos_sell only; TODO: Roadmap Item 1.4)', async () => {
      const owner = await loginAs('usr-owner', '1234', '198.51.100.70');
      const cashier = await loginAs('usr-cashier', '1111', '198.51.100.71');

      const prodRes = await apiRequest<{ product: { id: string; currentSalePrice: number } }>(
        '/api/products',
        {
          method: 'POST',
          token: owner.token,
          body: {
            name: 'صنف اختبار تعديل الفاتورة HTTP',
            category: 'مواد غذائية',
            unit: 'قطعة',
            currentCostPrice: 20,
            currentSalePrice: 50,
            stockQty: 30,
            minStockAlert: 5,
          },
        }
      );
      assert.equal(prodRes.status, 201);
      const productId = prodRes.data.product.id;

      // Cashier creates a completed invoice
      const createRes = await apiRequest<{ invoice: { id: string; grandTotal: number } }>(
        '/api/invoices',
        {
          method: 'POST',
          token: cashier.token,
          body: {
            items: [{ productId, quantity: 2 }],
            paymentMethod: 'cash',
          },
        }
      );
      assert.equal(createRes.status, 201);
      const invoiceId = createRes.data.invoice.id;

      // Unauthenticated edit is rejected
      const unauthPatch = await apiRequest(`/api/invoices/${invoiceId}`, {
        method: 'PATCH',
        body: { items: [{ productId, quantity: 1 }], paymentMethod: 'cash' },
      });
      assert.equal(unauthPatch.status, 401);

      // Close the shift while this invoice is inside the closed shift period
      const closeRes = await apiRequest('/api/shifts/close', {
        method: 'POST',
        token: owner.token,
        body: { openingFloat: 0, actualCash: 100, notes: 'إغلاق وردية اختبار' },
      });
      assert.equal(closeRes.status, 201);

      // CHARACTERIZATION FINDING (Roadmap Item 1.4):
      // Currently commerceRoutes.ts:184 gates PATCH /api/invoices/:id with `pos_sell` only
      // and updateSaleInvoice() does not reject edits to invoices from an already-closed shift.
      // TODO(security / Roadmap Item 1.4): Restrict PATCH /api/invoices/:id to elevated permission / owner PIN
      // and block/require override for invoices inside closed shift_closures periods.
      const cashierPatchAfterShift = await apiRequest<{ invoice: { grandTotal: number } }>(
        `/api/invoices/${invoiceId}`,
        {
          method: 'PATCH',
          token: cashier.token,
          body: { items: [{ productId, quantity: 1 }], paymentMethod: 'cash' },
        }
      );
      assert.equal(cashierPatchAfterShift.status, 200);
      assert.equal(cashierPatchAfterShift.data.invoice.grandTotal, 50);

      // Revoking pos_sell on cashier denies PATCH /api/invoices/:id (403)
      await apiRequest('/api/security/staff/usr-cashier/permissions', {
        method: 'POST',
        token: owner.token,
        body: { customPermissions: { pos_sell: false } },
      });
      const cashierNoSell = await loginAs('usr-cashier', '1111', '198.51.100.72');
      const deniedPatch = await apiRequest(`/api/invoices/${invoiceId}`, {
        method: 'PATCH',
        token: cashierNoSell.token,
        body: { items: [{ productId, quantity: 2 }], paymentMethod: 'cash' },
      });
      assert.equal(deniedPatch.status, 403);

      // Restore cashier pos_sell default
      await apiRequest('/api/security/staff/usr-cashier/permissions', {
        method: 'POST',
        token: owner.token,
        body: { customPermissions: { pos_sell: null } },
      });
    });
  });

  describe('4. Backup Export & Restore v2 Security & Behavior', () => {
    it('4.1 enforces owner-only authorization and explicit export mode on backup endpoints', async () => {
      const cashier = await loginAs('usr-cashier', '1111', '198.51.100.80');
      const owner = await loginAs('usr-owner', '1234', '198.51.100.81');

      assert.equal((await apiRequest('/api/database/export-backup?unencrypted=true')).status, 401);
      assert.equal(
        (await apiRequest('/api/database/export-backup?unencrypted=true', { token: cashier.token })).status,
        403
      );
      assert.equal(
        (
          await apiRequest('/api/database/restore-json', {
            method: 'POST',
            token: cashier.token,
            body: {},
          })
        ).status,
        403
      );

      // Even granting manage_data_xlsx override does NOT allow cashier to export/restore full backups
      await apiRequest('/api/security/staff/usr-cashier/permissions', {
        method: 'POST',
        token: owner.token,
        body: { customPermissions: { manage_data_xlsx: true } },
      });
      const cashierWithDataPerm = await loginAs('usr-cashier', '1111', '198.51.100.81a');
      const cashierExport = await apiRequest('/api/database/export-backup?unencrypted=true', {
        token: cashierWithDataPerm.token,
      });
      assert.equal(cashierExport.status, 403);

      await apiRequest('/api/security/staff/usr-cashier/permissions', {
        method: 'POST',
        token: owner.token,
        body: { customPermissions: { manage_data_xlsx: null } },
      });

      // Owner GET without explicit ?unencrypted=true is rejected
      const missingModeRes = await apiRequest<{ code?: string }>('/api/database/export-backup', {
        token: owner.token,
      });
      assert.equal(missingModeRes.status, 400);
      assert.equal(missingModeRes.data.code, 'BACKUP_EXPORT_MODE_REQUIRED');

      // Owner GET with ?unencrypted=true succeeds with security warning header
      const unencRes = await apiRequest<{
        formatVersion: string;
        metadata: { securityWarning?: string };
      }>('/api/database/export-backup?unencrypted=true', {
        token: owner.token,
      });
      assert.equal(unencRes.status, 200);
      assert.equal(unencRes.data.formatVersion, '2.0');
      assert.ok(unencRes.headers.get('x-backup-security-warning'));
      assert.ok(unencRes.data.metadata.securityWarning);
    });

    it('4.2 rejects malformed JSON syntax, array payloads, and legacy v1 backups on restore', async () => {
      const owner = await loginAs('usr-owner', '1234', '198.51.100.82');

      // Syntax-invalid JSON body is rejected with 400
      const badJsonRes = await apiRequest('/api/database/restore-json', {
        method: 'POST',
        token: owner.token,
        headers: { 'x-restore-confirm': 'RESTORE' },
        rawBody: '{"settings": ',
      });
      assert.equal(badJsonRes.status, 400);

      // Array payload is rejected with 400 INVALID_TOP_LEVEL_TYPE
      const arrayPayloadRes = await apiRequest<{ code?: string }>(
        '/api/database/restore-json',
        {
          method: 'POST',
          token: owner.token,
          headers: { 'x-restore-confirm': 'RESTORE' },
          body: ['not', 'a', 'backup'],
        }
      );
      assert.equal(arrayPayloadRes.status, 400);
      assert.equal(arrayPayloadRes.data.code, 'INVALID_TOP_LEVEL_TYPE');

      // Legacy v1 payload is explicitly rejected with 400 LEGACY_V1_UNSUPPORTED
      const legacyV1Res = await apiRequest<{ code?: string }>(
        '/api/database/restore-json',
        {
          method: 'POST',
          token: owner.token,
          body: {
            confirmPhrase: 'RESTORE',
            backup: {
              exportedAt: new Date().toISOString(),
              settings: { storeName: 'Old' },
              products: [],
            },
          },
        }
      );
      assert.equal(legacyV1Res.status, 400);
      assert.equal(legacyV1Res.data.code, 'LEGACY_V1_UNSUPPORTED');
    });

    it('4.3 exports full v2 snapshot across all 31 tables and restores all data atomically with fresh login required', async () => {
      const owner = await loginAs('usr-owner', '1234', '198.51.100.83');

      await apiRequest('/api/settings', {
        method: 'POST',
        token: owner.token,
        body: { storeName: 'متجر اختبار النسخ الاحتياطي' },
      });
      const supRes = await apiRequest<{ supplier: { id: string; name: string } }>('/api/suppliers', {
        method: 'POST',
        token: owner.token,
        body: { name: 'مورد نسخة احتياطية', phone: '01099887766', category: 'عام' },
      });
      assert.equal(supRes.status, 201);

      await apiRequest('/api/customers', {
        method: 'POST',
        token: owner.token,
        body: { name: 'عميل نسخة احتياطية', phone: '01011223399' },
      });

      const prodRes = await apiRequest<{ product: { id: string; barcode: string } }>('/api/products', {
        method: 'POST',
        token: owner.token,
        body: {
          name: 'صنف نسخة احتياطية',
          barcode: 'BC-BACKUP-001',
          category: 'مواد غذائية',
          unit: 'قطعة',
          currentCostPrice: 10,
          currentSalePrice: 25,
          stockQty: 15,
          minStockAlert: 5,
          supplierId: supRes.data.supplier.id,
        },
      });
      assert.equal(prodRes.status, 201);

      const expRes = await apiRequest('/api/expenses', {
        method: 'POST',
        token: owner.token,
        body: { title: 'مصروف اختبار النسخة', category: 'misc', amount: 75 },
      });
      assert.equal(expRes.status, 201);

      const exportRes = await apiRequest<{
        formatVersion: string;
        collections: Record<string, unknown[]>;
      }>('/api/database/export-backup', {
        method: 'POST',
        token: owner.token,
        body: { mode: 'unencrypted', confirmUnencrypted: true },
      });
      assert.equal(exportRes.status, 200);
      const backup = exportRes.data;
      assert.equal(backup.formatVersion, '2.0');
      assert.equal(Object.keys(backup.collections).length, BACKUP_TABLE_NAMES.length);
      assert.ok(backup.collections.treasuries.length > 0);
      assert.ok(backup.collections.staff_users.length > 0);
      assert.ok(backup.collections.document_templates.length > 0);

      // Reset to empty database, then restore the exported v2 JSON
      const resetRes = await apiRequest<{ token: string }>('/api/database/reset-empty', {
        method: 'POST',
        token: owner.token,
        body: {
          mode: 'wipe_empty',
          confirmPhrase: 'RESET',
          storeName: 'نسخة فارغة مؤقتة',
          archiveBeforeReset: false,
        },
      });
      assert.equal(resetRes.status, 200);
      const freshOwnerToken = resetRes.data.token;

      const restoreRes = await apiRequest<{
        ok: boolean;
        requiresFreshLogin: boolean;
        authenticated: boolean;
        token?: string;
        restoredCounts: Record<string, number>;
      }>('/api/database/restore-json', {
        method: 'POST',
        token: freshOwnerToken,
        body: {
          confirmPhrase: 'RESTORE',
          backup,
        },
      });
      assert.equal(restoreRes.status, 200);
      assert.equal(restoreRes.data.ok, true);
      assert.equal(restoreRes.data.requiresFreshLogin, true);
      assert.equal(restoreRes.data.authenticated, false);
      assert.equal(restoreRes.data.token, undefined);

      // Prior token is now invalidated after restore
      assert.equal((await apiRequest('/api/reports', { token: freshOwnerToken })).status, 401);

      // Fresh owner login succeeds and all data (products, invoices, expenses) is restored
      const relogin = await loginAs('usr-owner', '1234', '198.51.100.84');
      assert.equal(relogin.status, 200);
      const boot = await apiRequest<BootstrapSnapshot>('/api/bootstrap', { token: relogin.token });
      assert.equal(boot.status, 200);
      assert.equal(boot.data.settings.storeName, 'متجر اختبار النسخ الاحتياطي');
      assert.ok(boot.data.allProducts.some((p) => p.barcode === 'BC-BACKUP-001'));
      assert.ok(boot.data.invoices.length > 0);
      assert.ok(boot.data.expenses.some((e) => e.title === 'مصروف اختبار النسخة'));
    });
  });
});
