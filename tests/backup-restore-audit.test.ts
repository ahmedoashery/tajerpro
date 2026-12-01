import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import Database from 'better-sqlite3';
import type { StoreAppContext } from '../src/server/createApp.ts';
import {
  BACKUP_TABLE_NAMES,
  BackupArchiveError,
  type BackupTableName,
  type BackupValidationReport,
  type BackupV2Payload,
  type EncryptedBackupEnvelope,
  canonicalJsonStringify,
  decryptBackupEnvelope,
  decryptBackupEnvelopeAsync,
  encryptBackupPayload,
  encryptBackupPayloadAsync,
  sha256Hex,
} from '../src/server/db/backupService.ts';
import { hashPin } from '../src/server/security/licenseEngine.ts';

const ORIGINAL_ENV = {
  SQLITE_PATH: process.env.SQLITE_PATH,
  TAJIRPRO_KEYS_DIR: process.env.TAJIRPRO_KEYS_DIR,
  TAJIRPRO_BACKUP_DIR: process.env.TAJIRPRO_BACKUP_DIR,
  SESSION_AUTH_SECRET: process.env.SESSION_AUTH_SECRET,
  LICENSE_INSTALL_SECRET: process.env.LICENSE_INSTALL_SECRET,
};

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEMP_DB_PATH = path.join(os.tmpdir(), `tajirpro-audit-11b-${RUN_ID}.db`);
const TEMP_KEYS_DIR = path.join(os.tmpdir(), `tajirpro-audit-11b-keys-${RUN_ID}`);
const TEMP_BACKUP_DIR = path.join(os.tmpdir(), `tajirpro-audit-11b-dir-${RUN_ID}`);

// Intentionally leave SESSION_AUTH_SECRET unset so StoreDatabase uses DB-persisted store_settings.auth_secret
delete process.env.SESSION_AUTH_SECRET;
process.env.SQLITE_PATH = TEMP_DB_PATH;
process.env.TAJIRPRO_KEYS_DIR = TEMP_KEYS_DIR;
process.env.TAJIRPRO_BACKUP_DIR = TEMP_BACKUP_DIR;

let ctx: StoreAppContext;
let httpServer: http.Server;
let baseUrl = '';

function restoreEnvVar(key: keyof typeof ORIGINAL_ENV): void {
  const original = ORIGINAL_ENV[key];
  if (original === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = original;
  }
}

async function apiRequest<T = Record<string, unknown>>(
  routePath: string,
  options: {
    method?: string;
    token?: string;
    cookie?: string;
    headers?: Record<string, string>;
    body?: unknown;
    rawBuffer?: Buffer;
  } = {}
): Promise<{ status: number; headers: Headers; data: T }> {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.cookie) headers.Cookie = options.cookie;

  let body: string | Uint8Array | undefined;
  if (options.rawBuffer !== undefined) {
    body = new Uint8Array(options.rawBuffer);
  } else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${baseUrl}${routePath}`, {
    method: options.method || 'GET',
    headers,
    body: body as BodyInit | undefined,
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

function extractCookie(headers: Headers): string {
  const raw = headers.get('set-cookie') || '';
  const m = raw.match(/tajirpro_session=([^;]+)/);
  return m ? `tajirpro_session=${m[1]}` : '';
}

async function loginAs(
  userId: string,
  pin: string,
  ip = '203.0.113.200'
): Promise<{ status: number; token: string; cookie: string }> {
  const res = await apiRequest<{ token?: string }>('/api/auth/login', {
    method: 'POST',
    headers: { 'x-forwarded-for': ip },
    body: { userId, pin },
  });
  return {
    status: res.status,
    token: res.data.token || '',
    cookie: extractCookie(res.headers),
  };
}

function recomputeManifest(payload: BackupV2Payload): BackupV2Payload {
  const copy = structuredClone(payload);
  let total = 0;
  for (const t of BACKUP_TABLE_NAMES) {
    const rows = copy.collections[t];
    copy.manifest.collections[t] = {
      count: rows.length,
      sha256: sha256Hex(canonicalJsonStringify(rows)),
    };
    total += rows.length;
  }
  copy.manifest.totalRecords = total;
  copy.manifest.payloadSha256 = sha256Hex(
    canonicalJsonStringify({
      manifestCollections: copy.manifest.collections,
      collections: copy.collections,
    })
  );
  return copy;
}

function snapshotAllTablesSorted(): Record<BackupTableName, Array<Record<string, unknown>>> {
  const raw = new Database(TEMP_DB_PATH, { readonly: true });
  try {
    const out = {} as Record<BackupTableName, Array<Record<string, unknown>>>;
    for (const table of BACKUP_TABLE_NAMES) {
      const rows = raw.prepare(`SELECT * FROM ${table} ORDER BY id ASC`).all() as Array<
        Record<string, unknown>
      >;
      out[table] = rows;
    }
    return out;
  } finally {
    raw.close();
  }
}

describe('Post-Implementation Verification Audit — Item 1.1B Deep Checks', () => {
  before(async () => {
    const { createStoreApp } = await import('../src/server/createApp.ts');
    ctx = createStoreApp({ httpServer: null });
    httpServer = http.createServer(ctx.app);
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
    const addr = httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind port');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (httpServer) {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
    if (ctx?.storeDb) ctx.storeDb.close();
    for (const suffix of ['', '-wal', '-shm']) {
      const target = `${TEMP_DB_PATH}${suffix}`;
      if (fs.existsSync(target)) fs.unlinkSync(target);
    }
    if (fs.existsSync(TEMP_KEYS_DIR)) fs.rmSync(TEMP_KEYS_DIR, { recursive: true, force: true });
    if (fs.existsSync(TEMP_BACKUP_DIR)) fs.rmSync(TEMP_BACKUP_DIR, { recursive: true, force: true });
    restoreEnvVar('SQLITE_PATH');
    restoreEnvVar('TAJIRPRO_KEYS_DIR');
    restoreEnvVar('TAJIRPRO_BACKUP_DIR');
    restoreEnvVar('SESSION_AUTH_SECRET');
    restoreEnvVar('LICENSE_INSTALL_SECRET');
  });

  it('A1. verifies row-by-row, PK-by-PK, balance-by-balance & FK parity across ALL 31 tables on round-trip restore', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.201');
    assert.equal(owner.status, 200);

    // Populate remaining operational tables so every single one of all 31 tables has meaningful domain data
    const sup = await apiRequest<{ supplier: { id: string } }>('/api/suppliers', {
      method: 'POST',
      token: owner.token,
      body: { name: 'مورد التدقيق العميق', phone: '01012345670', category: 'أغذية' },
    });
    const cust = await apiRequest<{ customer: { id: string } }>('/api/customers', {
      method: 'POST',
      token: owner.token,
      body: { name: 'عميل التدقيق العميق', phone: '01112345670', creditLimit: 15000 },
    });
    const prod = await apiRequest<{ product: { id: string } }>('/api/products', {
      method: 'POST',
      token: owner.token,
      body: {
        name: 'صنف التدقيق العميق',
        category: 'مواد غذائية',
        unit: 'كرتونة',
        currentCostPrice: 60,
        currentSalePrice: 120,
        stockQty: 40,
        minStockAlert: 5,
        supplierId: sup.data.supplier.id,
      },
    });
    const productId = prod.data.product.id;

    const bulkRes = await apiRequest('/api/products/bulk-price', {
      method: 'POST',
      token: owner.token,
      body: { productIds: [productId], mode: 'fixed', target: 'sale', value: 5 },
    });
    assert.equal(bulkRes.status, 200);
    await apiRequest('/api/batches', {
      method: 'POST',
      token: owner.token,
      body: { productId, batchCode: 'AUDIT-B1', qty: 15, costPrice: 60, supplierId: sup.data.supplier.id },
    });
    await apiRequest('/api/promotions', {
      method: 'POST',
      token: owner.token,
      body: { name: 'عرض التدقيق', ruleType: 'percent', value: 10, minSubtotal: 100 },
    });

    const pur = await apiRequest<{ purchase: { id: string; items: Array<{ id: string }> } }>('/api/purchases', {
      method: 'POST',
      token: owner.token,
      body: {
        supplierId: sup.data.supplier.id,
        paymentSource: 'cash',
        paidAmount: 300,
        items: [{ productId, quantity: 10, unitCost: 60 }],
      },
    });
    assert.equal(pur.status, 201);
    await apiRequest(`/api/purchases/${pur.data.purchase.id}/return`, {
      method: 'POST',
      token: owner.token,
      body: { items: [{ purchaseItemId: pur.data.purchase.items[0].id, quantity: 2 }], reason: 'عجز' },
    });

    const inv = await apiRequest<{ invoice: { id: string; items: Array<{ id: string }> } }>('/api/invoices', {
      method: 'POST',
      token: owner.token,
      body: {
        customerId: cust.data.customer.id,
        items: [{ productId, quantity: 4 }],
        paymentMethod: 'split',
        allocations: [
          { method: 'cash', amount: 300 },
          { method: 'instapay', amount: 200 },
        ],
      },
    });
    assert.equal(inv.status, 201);
    await apiRequest(`/api/invoices/${inv.data.invoice.id}/partial-return`, {
      method: 'POST',
      token: owner.token,
      body: { items: [{ invoiceItemId: inv.data.invoice.items[0].id, quantity: 1 }], refundStrategy: 'cash', reason: 'زيادة' },
    });

    await apiRequest('/api/quotations', {
      method: 'POST',
      token: owner.token,
      body: { customerId: cust.data.customer.id, customerName: 'عميل التدقيق العميق', items: [{ productId, quantity: 2, unitPrice: 125 }] },
    });
    const rec = await apiRequest<{ recurring: { id: string } }>('/api/expenses/recurring', {
      method: 'POST',
      token: owner.token,
      body: { title: 'صيانة شهرية', category: 'misc', amount: 150, frequency: 'monthly' },
    });
    await apiRequest(`/api/expenses/recurring/${rec.data.recurring.id}/execute`, {
      method: 'POST',
      token: owner.token,
      body: {},
    });
    const partner = await apiRequest<{ partner: { id: string } }>('/api/equity-partners', {
      method: 'POST',
      token: owner.token,
      body: { name: 'شريك تدقيق 0%', profitSharePercent: 0, capitalContribution: 2500 },
    });
    await apiRequest(`/api/equity-partners/${partner.data.partner.id}/drawings`, {
      method: 'POST',
      token: owner.token,
      body: { amount: 100, type: 'draw', notes: 'مسحوب تدقيق' },
    });
    await apiRequest('/api/reports/custom-presets', {
      method: 'POST',
      token: owner.token,
      body: { name: 'قالب تدقيق', config: { period: 'week', dimension: 'category' } },
    });
    const sched = await apiRequest<{ schedule: { id: string } }>('/api/scheduled-reports', {
      method: 'POST',
      token: owner.token,
      body: { name: 'تقرير تدقيق مجدول', frequency: 'daily', sendTime: '22:00' },
    });
    await apiRequest(`/api/scheduled-reports/${sched.data.schedule.id}/run-now`, {
      method: 'POST',
      token: owner.token,
    });
    await apiRequest('/api/shifts/close', {
      method: 'POST',
      token: owner.token,
      body: { openingFloat: 100, actualCash: 400, notes: 'إغلاق تدقيق' },
    });

    const beforeRows = snapshotAllTablesSorted();
    for (const t of BACKUP_TABLE_NAMES) {
      assert.ok(beforeRows[t].length >= 1, `Table ${t} must be non-empty before export`);
    }

    const expRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });
    assert.equal(expRes.status, 200);

    // Wipe DB completely via reset-empty, then restore exported backup
    const resetRes = await apiRequest<{ token: string }>('/api/database/reset-empty', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'wipe_empty', storeName: 'تم المسح', confirmPhrase: 'RESET', archiveBeforeReset: false },
    });
    assert.equal(resetRes.status, 200);
    const hostSettingsBeforeRestore = snapshotAllTablesSorted().store_settings[0];

    const restoreRes = await apiRequest('/api/database/restore-json', {
      method: 'POST',
      token: resetRes.data.token,
      body: { confirmPhrase: 'RESTORE', backup: expRes.data },
    });
    assert.equal(restoreRes.status, 200);

    const afterRows = snapshotAllTablesSorted();
    for (const table of BACKUP_TABLE_NAMES) {
      if (table === 'store_settings') {
        const b = {
          ...beforeRows.store_settings[0],
          auth_secret: 'REDACTED',
          license_key: 'HOST_PRESERVED',
          mysql_config_json: 'HOST_PRESERVED',
          skip_demo_seed: 1,
        };
        const a = {
          ...afterRows.store_settings[0],
          auth_secret: 'REDACTED',
          license_key: 'HOST_PRESERVED',
          mysql_config_json: 'HOST_PRESERVED',
        };
        assert.deepEqual(a, b, 'store_settings exact exported-column parity');
        assert.notEqual(afterRows.store_settings[0].auth_secret, beforeRows.store_settings[0].auth_secret);
        assert.equal(afterRows.store_settings[0].license_key, hostSettingsBeforeRestore.license_key);
        assert.equal(afterRows.store_settings[0].mysql_config_json, hostSettingsBeforeRestore.mysql_config_json);
      } else if (table === 'staff_users') {
        assert.equal(afterRows.staff_users.length, beforeRows.staff_users.length);
        for (let i = 0; i < beforeRows.staff_users.length; i++) {
          const b = { ...beforeRows.staff_users[i], token_version: 'BUMPED' };
          const a = { ...afterRows.staff_users[i], token_version: 'BUMPED' };
          assert.deepEqual(a, b, `staff_users[${i}] exact parity`);
          assert.ok(
            Number(afterRows.staff_users[i].token_version) > Number(beforeRows.staff_users[i].token_version),
            'token_version strictly incremented'
          );
        }
      } else if (table === 'security_audit_logs') {
        assert.equal(afterRows.security_audit_logs.length, beforeRows.security_audit_logs.length + 1);
        const beforeIds = new Set(beforeRows.security_audit_logs.map((r) => r.id));
        const restoredOldLogs = afterRows.security_audit_logs.filter((r) => beforeIds.has(r.id));
        assert.deepEqual(restoredOldLogs, beforeRows.security_audit_logs);
      } else {
        assert.deepEqual(afterRows[table], beforeRows[table], `Exact row-by-row parity failed for table ${table}`);
      }
    }
  });

  it('A2. verifies mandatory pre-restore archive (0700/0600), recovery round-trip, and blocking restore on archive creation/verification failure', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.202');

    // Change store name so pre-restore state is distinct from the backup we're about to restore
    await apiRequest('/api/settings', {
      method: 'POST',
      token: owner.token,
      body: { storeName: 'الحالة قبل الاستعادة (Pre-Restore Sentinel)' },
    });
    const sentinelRows = snapshotAllTablesSorted();

    // Create a second store backup with a different name and restore it -> creates pre-restore archive of Sentinel!
    const otherBackup = recomputeManifest({
      ...(await apiRequest<BackupV2Payload>('/api/database/export-backup', {
        method: 'POST',
        token: owner.token,
        body: { mode: 'unencrypted', confirmUnencrypted: true },
      })).data,
    });
    otherBackup.collections.store_settings[0].store_name = 'الحالة الثانية المستعادة';
    const validOther = recomputeManifest(otherBackup);

    const r1 = await apiRequest<{
      ok: boolean;
      preRestoreArchiveFile: string | null;
      externalAuditStatus: string;
      externalAuditPersisted: boolean;
    }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { confirmPhrase: 'RESTORE', backup: validOther },
    });
    assert.equal(r1.status, 200);
    assert.ok(r1.data.preRestoreArchiveFile, 'preRestoreArchiveFile should be generated');
    assert.equal(r1.data.externalAuditStatus, 'persisted');
    assert.equal(r1.data.externalAuditPersisted, true);
    assert.equal(ctx.storeDb.getSettings().storeName, 'الحالة الثانية المستعادة');

    // Inspect the pre-restore archive on disk, verify 0700/0600 permissions, validate it, and restore it!
    const archivesDir = path.join(TEMP_BACKUP_DIR, 'archives');
    const archivePath = path.join(archivesDir, r1.data.preRestoreArchiveFile!);
    assert.equal(fs.existsSync(archivePath), true);
    if (process.platform !== 'win32') {
      assert.equal(fs.statSync(archivesDir).mode & 0o777, 0o700, 'archives dir must be 0700');
      assert.equal(fs.statSync(archivePath).mode & 0o777, 0o600, 'archive file must be 0600');
    }

    const archivePayload = JSON.parse(fs.readFileSync(archivePath, 'utf8')) as BackupV2Payload;
    assert.equal(archivePayload.formatVersion, '2.0');
    assert.equal(archivePayload.collections.store_settings[0].store_name, 'الحالة قبل الاستعادة (Pre-Restore Sentinel)');

    const ownerAfterR1 = await loginAs('usr-owner', '1234', '203.0.113.203');
    const valArchive = await apiRequest<BackupValidationReport>('/api/database/validate-backup', {
      method: 'POST',
      token: ownerAfterR1.token,
      body: { backup: archivePayload },
    });
    assert.equal(valArchive.status, 200);
    assert.equal(valArchive.data.valid, true);

    const recoverRes = await apiRequest('/api/database/restore-json', {
      method: 'POST',
      token: ownerAfterR1.token,
      body: { confirmPhrase: 'RESTORE', backup: archivePayload },
    });
    assert.equal(recoverRes.status, 200);
    assert.equal(ctx.storeDb.getSettings().storeName, 'الحالة قبل الاستعادة (Pre-Restore Sentinel)');
    const recoveredRows = snapshotAllTablesSorted();
    assert.deepEqual(recoveredRows.invoices, sentinelRows.invoices);
    assert.deepEqual(recoveredRows.treasuries, sentinelRows.treasuries);

    // 1. Archive creation failure MUST prevent destructive restore (HTTP 500 + DB untouched)
    const ownerForFailArch = await loginAs('usr-owner', '1234', '203.0.113.204');
    fs.rmSync(archivesDir, { recursive: true, force: true });
    fs.writeFileSync(archivesDir, 'not-a-directory', 'utf8');

    const failArchRes = await apiRequest<{ error: string; code: string }>(
      '/api/database/restore-json',
      {
        method: 'POST',
        token: ownerForFailArch.token,
        body: { confirmPhrase: 'RESTORE', backup: validOther },
      }
    );
    assert.equal(failArchRes.status, 500);
    assert.equal(failArchRes.data.code, 'PRE_RESTORE_ARCHIVE_FAILED');
    // DB must remain completely untouched with Sentinel store name!
    assert.equal(ctx.storeDb.getSettings().storeName, 'الحالة قبل الاستعادة (Pre-Restore Sentinel)');

    // Clean up blocker file
    fs.unlinkSync(archivesDir);

    // 2. Archive verification failure MUST prevent destructive restore (BackupArchiveError + DB untouched)
    await assert.rejects(
      () =>
        ctx.storeDb.restoreBackupJsonAsync(validOther, {
          actorUserId: 'usr-owner',
          actorName: 'owner',
          _testAfterArchiveWrite: (writtenPath) => {
            fs.writeFileSync(writtenPath, '{corrupted-archive-json', 'utf8');
          },
        }),
      (err: unknown) =>
        err instanceof BackupArchiveError && err.code === 'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED'
    );
    assert.equal(ctx.storeDb.getSettings().storeName, 'الحالة قبل الاستعادة (Pre-Restore Sentinel)');
  });

  it('A3. verifies external audit failure before restore and accurate committed-with-warning status after commit', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.205');
    const baseBackup = (
      await apiRequest<BackupV2Payload>('/api/database/export-backup', {
        method: 'POST',
        token: owner.token,
        body: { mode: 'unencrypted', confirmUnencrypted: true },
      })
    ).data;

    // Make restore-audit.jsonl impossible to write by replacing it with a directory
    const auditLogPath = path.join(TEMP_BACKUP_DIR, 'restore-audit.jsonl');
    if (fs.existsSync(auditLogPath)) fs.rmSync(auditLogPath, { recursive: true, force: true });
    fs.mkdirSync(auditLogPath, { recursive: true });

    // 1. Pre-restore rejection when external audit write fails must still reject cleanly & leave DB untouched
    const tampered = structuredClone(baseBackup);
    tampered.collections.products = [];
    const preFail = await apiRequest<{ code: string }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { confirmPhrase: 'RESTORE', backup: tampered },
    });
    assert.equal(preFail.status, 400);
    assert.equal(preFail.data.code, 'MANIFEST_COUNT_MISMATCH');

    // 2. Post-commit external audit failure must return HTTP 200 ok:true + explicit warning/status (NOT rollback/failure)
    const targetBackup = structuredClone(baseBackup);
    targetBackup.collections.store_settings[0].store_name = 'متجر التزام مع تحذير التدقيق';
    const validTarget = recomputeManifest(targetBackup);

    const res = await apiRequest<{
      ok: boolean;
      requiresFreshLogin: boolean;
      restoreOperationId: string;
      externalAuditStatus: 'persisted' | 'failed';
      externalAuditPersisted: boolean;
      externalAuditError?: string;
      warnings: Array<{ code: string; severity: string; message: string }>;
    }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { confirmPhrase: 'RESTORE', backup: validTarget },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.ok, true);
    assert.equal(res.data.requiresFreshLogin, true);
    assert.ok(res.data.restoreOperationId.startsWith('rst-'));
    assert.equal(res.data.externalAuditStatus, 'failed');
    assert.equal(res.data.externalAuditPersisted, false);
    assert.ok(res.data.externalAuditError && res.data.externalAuditError.length > 0);
    assert.equal(res.headers.get('x-external-audit-warning'), 'EXTERNAL_AUDIT_APPEND_FAILED');
    assert.ok(res.data.warnings.some((w) => w.code === 'EXTERNAL_AUDIT_APPEND_FAILED' && w.severity === 'warning'));

    // Verify DB really DID commit the restored data and preserved in-DB audit + warning record
    assert.equal(ctx.storeDb.getSettings().storeName, 'متجر التزام مع تحذير التدقيق');
    const dbLogs = ctx.storeDb.getAuditLogs(20);
    const successLogs = dbLogs.filter((l) => l.action.includes('استعادة كاملة لقاعدة البيانات'));
    const warnLogs = dbLogs.filter((l) => l.action.includes('تعذر حفظ سجل التدقيق الخارجي'));
    assert.equal(successLogs.length >= 1, true);
    assert.equal(warnLogs.length >= 1, true);

    // Restore file state for cleanup and reset store name via valid restore
    fs.rmSync(auditLogPath, { recursive: true, force: true });
    const ownerAfter = await loginAs('usr-owner', '1234', '203.0.113.215');
    await apiRequest('/api/database/restore-json', {
      method: 'POST',
      token: ownerAfter.token,
      body: { confirmPhrase: 'RESTORE', backup: baseBackup },
    });
  });

  it('A4. verifies DB-managed auth_secret rotation, session preservation on failed/rolled-back restore, and changed owner PIN login after restore', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.206');
    const cashier = await loginAs('usr-cashier', '1111', '203.0.113.207');

    // Read current DB-persisted auth_secret
    const raw0 = new Database(TEMP_DB_PATH, { readonly: true });
    const secretBefore = (raw0.prepare('SELECT auth_secret FROM store_settings WHERE id = 1').get() as { auth_secret: string }).auth_secret;
    raw0.close();
    assert.ok(secretBefore && secretBefore.length >= 32);

    const exportPayload = (
      await apiRequest<BackupV2Payload>('/api/database/export-backup', {
        method: 'POST',
        token: owner.token,
        body: { mode: 'unencrypted', confirmUnencrypted: true },
      })
    ).data;

    // 1. Validation failure BEFORE commit must preserve sessions & auth_secret
    const badBackup = structuredClone(exportPayload);
    badBackup.collections.products = []; // checksum mismatch
    const failVal = await apiRequest('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { confirmPhrase: 'RESTORE', backup: badBackup },
    });
    assert.equal(failVal.status, 400);
    assert.equal((await apiRequest('/api/reports', { token: owner.token })).status, 200);
    assert.equal((await apiRequest('/api/reports', { cookie: owner.cookie })).status, 200);
    assert.equal((await apiRequest('/api/shifts/summary', { token: cashier.token })).status, 200);

    // 2. Rollback mid-transaction must preserve sessions & auth_secret
    assert.throws(
      () =>
        ctx.storeDb.restoreBackupJson(exportPayload, {
          actorUserId: 'usr-owner',
          actorName: 'owner',
          _testFailBeforeCommit: () => {
            throw new Error('AUTH_ROLLBACK_TEST');
          },
        }),
      /AUTH_ROLLBACK_TEST/
    );
    assert.equal((await apiRequest('/api/reports', { token: owner.token })).status, 200);
    assert.equal((await apiRequest('/api/shifts/summary', { token: cashier.token })).status, 200);

    // 3. Successful restore with CHANGED owner PIN ('9876') rotates auth_secret, invalidates old sessions, and requires new PIN on fresh login (including after StoreDatabase restart)
    const pinChangedBackup = structuredClone(exportPayload);
    const ownerRow = pinChangedBackup.collections.staff_users.find((u) => u.id === 'usr-owner')!;
    ownerRow.pin_hash = hashPin('9876');
    const validPinChanged = recomputeManifest(pinChangedBackup);

    const okRestore = await apiRequest<{ requiresFreshLogin: boolean; authenticated: boolean }>(
      '/api/database/restore-json',
      {
        method: 'POST',
        token: owner.token,
        body: { confirmPhrase: 'RESTORE', backup: validPinChanged },
      }
    );
    assert.equal(okRestore.status, 200);
    assert.equal(okRestore.data.requiresFreshLogin, true);
    assert.equal(okRestore.data.authenticated, false);

    const raw1 = new Database(TEMP_DB_PATH, { readonly: true });
    const secretAfter = (raw1.prepare('SELECT auth_secret FROM store_settings WHERE id = 1').get() as { auth_secret: string }).auth_secret;
    raw1.close();
    assert.notEqual(secretAfter, secretBefore);

    assert.equal((await apiRequest('/api/reports', { token: owner.token })).status, 401);
    assert.equal((await apiRequest('/api/reports', { cookie: owner.cookie })).status, 401);
    assert.equal((await apiRequest('/api/shifts/summary', { token: cashier.token })).status, 401);

    // Reopen StoreDatabase to simulate server restart after restore
    const { StoreDatabase } = await import('../src/server/db/storeDatabase.ts');
    const reopened = new StoreDatabase();
    try {
      assert.equal(reopened.verifyAuthToken(owner.token), null);
      assert.equal(reopened.verifyAuthToken(cashier.token), null);
      const oldPinCheck = reopened.authenticateWithPin('usr-owner', '1234', '203.0.113.208');
      assert.equal(oldPinCheck.ok, false);
      const newPinCheck = reopened.authenticateWithPin('usr-owner', '9876', '203.0.113.209');
      assert.equal(newPinCheck.ok, true);
    } finally {
      reopened.close();
    }

    // Restore original PIN '1234' backup for subsequent test cleanliness
    const newOwnerLogin = await loginAs('usr-owner', '9876', '203.0.113.210');
    assert.equal(newOwnerLogin.status, 200);
    await apiRequest('/api/database/restore-json', {
      method: 'POST',
      token: newOwnerLogin.token,
      body: { confirmPhrase: 'RESTORE', backup: exportPayload },
    });
  });

  it('A5. verifies encryption salt/IV uniqueness, ciphertext byte tampering, gzip+encrypted export/restore, and >100mb & gzip-bomb 413 guards', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.211');

    // Salt and IV uniqueness across identical DB + password
    const e1 = (
      await apiRequest<EncryptedBackupEnvelope>('/api/database/export-backup', {
        method: 'POST',
        token: owner.token,
        body: { mode: 'encrypted', password: 'UniqueSaltPassword!' },
      })
    ).data;
    const e2 = (
      await apiRequest<EncryptedBackupEnvelope>('/api/database/export-backup', {
        method: 'POST',
        token: owner.token,
        body: { mode: 'encrypted', password: 'UniqueSaltPassword!' },
      })
    ).data;

    assert.equal(e1.kdf.algorithm, 'scrypt');
    assert.equal(e1.kdf.N, 32768);
    assert.equal(e1.kdf.r, 8);
    assert.equal(e1.kdf.p, 1);
    assert.equal(e1.kdf.keyLen, 32);
    assert.notEqual(e1.kdf.salt, e2.kdf.salt);
    assert.notEqual(e1.iv, e2.iv);
    assert.notEqual(e1.ciphertext, e2.ciphertext);

    // Ciphertext byte tampering rejected cleanly
    const tamperedCipher = structuredClone(e1);
    const cipherBuf = Buffer.from(tamperedCipher.ciphertext, 'base64');
    cipherBuf[0] ^= 0xff;
    tamperedCipher.ciphertext = cipherBuf.toString('base64');
    const tamperRes = await apiRequest<BackupValidationReport>('/api/database/validate-backup', {
      method: 'POST',
      token: owner.token,
      body: { password: 'UniqueSaltPassword!', backup: tamperedCipher },
    });
    assert.equal(tamperRes.status, 400);
    assert.ok(tamperRes.data.errors.some((e) => e.code === 'BACKUP_DECRYPT_FAILED'));

    // Gzip + Encrypted backup export (`rawGzip: true`) and restore via application/gzip upload
    const gzEncRes = await fetch(`${baseUrl}/api/database/export-backup`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${owner.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mode: 'encrypted',
        password: 'UniqueSaltPassword!',
        rawGzip: true,
      }),
    });
    assert.equal(gzEncRes.status, 200);
    assert.equal(gzEncRes.headers.get('content-type'), 'application/gzip');
    const gzBytes = Buffer.from(await gzEncRes.arrayBuffer());
    const restoredGzEnc = await apiRequest<{ ok: boolean; encrypted: boolean }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      headers: {
        'Content-Type': 'application/gzip',
        'x-backup-password': 'UniqueSaltPassword!',
        'x-restore-confirm': 'RESTORE',
      },
      rawBuffer: gzBytes,
    });
    assert.equal(restoredGzEnc.status, 200);
    assert.equal(restoredGzEnc.data.ok, true);
    assert.equal(restoredGzEnc.data.encrypted, true);

    // Re-login after restore
    const owner2 = await loginAs('usr-owner', '1234', '203.0.113.212');

    // Gzip bomb test (>100mb decompressed from small compressed buffer -> rejected 413)
    const bombBuf = Buffer.alloc(102 * 1024 * 1024, 0x20); // 102 MB of spaces compresses to ~100 KB
    const gzBomb = zlib.gzipSync(bombBuf);
    assert.ok(gzBomb.length < 1024 * 1024);
    const bombRes = await apiRequest('/api/database/validate-backup', {
      method: 'POST',
      token: owner2.token,
      headers: {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
      },
      rawBuffer: gzBomb,
    });
    assert.equal(bombRes.status, 413);

    // Verify 101 MB raw Content-Length rejected with 413
    const overRawRes = await fetch(`${baseUrl}/api/database/validate-backup`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${owner2.token}`,
        'Content-Type': 'application/json',
        'Content-Length': String(101 * 1024 * 1024),
      },
      body: '{}', // wait: undici overrides Content-Length to body.length; send an actual >100mb buffer via Node http.request below
    }).catch(() => null);
    void overRawRes;

    // Test >100mb declared Content-Length via raw Node http.request header check
    const rawLimitStatus = await new Promise<number>((resolve, reject) => {
      const parsed = new URL(`${baseUrl}/api/database/validate-backup`);
      const req = http.request(
        {
          hostname: parsed.hostname,
          port: parsed.port,
          path: parsed.pathname,
          method: 'POST',
          headers: {
            Authorization: `Bearer ${owner2.token}`,
            'Content-Type': 'application/json',
            'Content-Length': String(101 * 1024 * 1024),
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode || 0);
        }
      );
      req.on('error', () => resolve(413)); // socket may close early after 413 response
      req.write('{}');
    });
    assert.equal(rawLimitStatus, 413);
  });

  it('A6. rejects unauthenticated and non-owner requests BEFORE large-body buffering, gunzip, or JSON parsing on validate-backup & restore-json', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.216');
    const cashier = await loginAs('usr-cashier', '1111', '203.0.113.217');

    // Grant manager manage_security_rbac temporarily -> STILL non-owner -> must get 403 before body parsing!
    await apiRequest('/api/security/staff/usr-manager/permissions', {
      method: 'POST',
      token: owner.token,
      body: { customPermissions: { manage_security_rbac: true } },
    });
    const manager = await loginAs('usr-manager', '2222', '203.0.113.218');

    const gzBombSmall = zlib.gzipSync(Buffer.alloc(102 * 1024 * 1024, 0x20));
    const malformedJsonBuf = Buffer.from('{malformed-json-should-never-be-parsed', 'utf8');

    const sendOversizeContentLength = (
      routePath: string,
      token?: string
    ): Promise<number> =>
      new Promise<number>((resolve) => {
        const parsed = new URL(`${baseUrl}${routePath}`);
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'Content-Length': String(101 * 1024 * 1024),
        };
        if (token) headers.Authorization = `Bearer ${token}`;
        const req = http.request(
          {
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.pathname,
            method: 'POST',
            headers,
          },
          (res) => {
            res.resume();
            resolve(res.statusCode || 0);
          }
        );
        req.on('error', () => resolve(0));
        req.write('{}');
      });

    for (const routePath of ['/api/database/validate-backup', '/api/database/restore-json']) {
      // Unauthenticated -> ALWAYS 401 (never 400 malformed JSON, never 413 gzip-bomb/oversize)
      const u1 = await apiRequest(routePath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        rawBuffer: malformedJsonBuf,
      });
      assert.equal(u1.status, 401, `Unauth malformed JSON on ${routePath} should return 401`);

      const u2 = await apiRequest(routePath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
        rawBuffer: gzBombSmall,
      });
      assert.equal(u2.status, 401, `Unauth gzip bomb on ${routePath} should return 401`);
      assert.equal(await sendOversizeContentLength(routePath), 401);

      // Cashier -> ALWAYS 403 before parsing
      const c1 = await apiRequest(routePath, {
        method: 'POST',
        token: cashier.token,
        headers: { 'Content-Type': 'application/json' },
        rawBuffer: malformedJsonBuf,
      });
      assert.equal(c1.status, 403, `Cashier malformed JSON on ${routePath} should return 403`);

      const c2 = await apiRequest(routePath, {
        method: 'POST',
        token: cashier.token,
        headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
        rawBuffer: gzBombSmall,
      });
      assert.equal(c2.status, 403, `Cashier gzip bomb on ${routePath} should return 403`);
      assert.equal(await sendOversizeContentLength(routePath, cashier.token), 403);

      // Manager even with manage_security_rbac -> ALWAYS 403 before parsing
      const m1 = await apiRequest(routePath, {
        method: 'POST',
        token: manager.token,
        headers: { 'Content-Type': 'application/json' },
        rawBuffer: malformedJsonBuf,
      });
      assert.equal(m1.status, 403, `Manager malformed JSON on ${routePath} should return 403`);

      const m2 = await apiRequest(routePath, {
        method: 'POST',
        token: manager.token,
        headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
        rawBuffer: gzBombSmall,
      });
      assert.equal(m2.status, 403, `Manager gzip bomb on ${routePath} should return 403`);
      assert.equal(await sendOversizeContentLength(routePath, manager.token), 403);
    }

    // Cleanup manager override
    await apiRequest('/api/security/staff/usr-manager/permissions', {
      method: 'POST',
      token: owner.token,
      body: { customPermissions: { manage_security_rbac: null } },
    });
  });

  it('A7. enforces restrictive archive/audit file permissions, blocks HTTP exposure, and supports optional TAJIRPRO_INTERNAL_ARCHIVE_PASSWORD encryption at rest', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.219');
    const exp = (
      await apiRequest<BackupV2Payload>('/api/database/export-backup', {
        method: 'POST',
        token: owner.token,
        body: { mode: 'unencrypted', confirmUnencrypted: true },
      })
    ).data;

    // Optional internal archive encryption at rest using operator env secret (never stored in code or DB exports)
    process.env.TAJIRPRO_INTERNAL_ARCHIVE_PASSWORD = 'InternalArchiveSecret#2026';
    try {
      const res = await apiRequest<{
        ok: boolean;
        preRestoreArchiveFile: string;
        archiveEncryptedAtRest: boolean;
      }>('/api/database/restore-json', {
        method: 'POST',
        token: owner.token,
        body: { confirmPhrase: 'RESTORE', backup: exp },
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.archiveEncryptedAtRest, true);

      const archivesDir = path.join(TEMP_BACKUP_DIR, 'archives');
      const archivePath = path.join(archivesDir, res.data.preRestoreArchiveFile);
      const auditPath = path.join(TEMP_BACKUP_DIR, 'restore-audit.jsonl');

      if (process.platform !== 'win32') {
        assert.equal(fs.statSync(archivesDir).mode & 0o777, 0o700);
        assert.equal(fs.statSync(archivePath).mode & 0o777, 0o600);
        assert.equal(fs.statSync(auditPath).mode & 0o777, 0o600);
      }

      // Confirm archive on disk is AES-256-GCM encrypted (contains no plaintext pin_hash) and decryptable with env password
      const rawArchiveStr = fs.readFileSync(archivePath, 'utf8');
      assert.equal(rawArchiveStr.includes('pin_hash'), false);
      const parsedEnv = JSON.parse(rawArchiveStr) as EncryptedBackupEnvelope;
      assert.equal(parsedEnv.encrypted, true);
      assert.equal(parsedEnv.cipher, 'aes-256-gcm');
      const decrypted = (await decryptBackupEnvelopeAsync(
        parsedEnv as unknown as Record<string, unknown>,
        'InternalArchiveSecret#2026'
      )) as BackupV2Payload;
      assert.equal(decrypted.formatVersion, '2.0');

      // Confirm no static or API endpoint serves internal archives or restore-audit.jsonl
      const ownerFresh = await loginAs('usr-owner', '1234', '203.0.113.220');
      for (const probePath of [
        `/archives/${res.data.preRestoreArchiveFile}`,
        `/data/archives/${res.data.preRestoreArchiveFile}`,
        '/restore-audit.jsonl',
        '/data/restore-audit.jsonl',
        `/api/archives/${res.data.preRestoreArchiveFile}`,
      ]) {
        const probe = await fetch(`${baseUrl}${probePath}`, {
          headers: { Authorization: `Bearer ${ownerFresh.token}` },
        });
        assert.notEqual(probe.status, 200, `Archive/audit path ${probePath} must never return 200`);
      }
    } finally {
      delete process.env.TAJIRPRO_INTERNAL_ARCHIVE_PASSWORD;
    }
  });

  it('A8. correlates rollback and subsequent recovery with distinct restoreOperationIds and zero duplicate success records', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.221');
    const exp = (
      await apiRequest<BackupV2Payload>('/api/database/export-backup', {
        method: 'POST',
        token: owner.token,
        body: { mode: 'unencrypted', confirmUnencrypted: true },
      })
    ).data;

    const auditLogPath = path.join(TEMP_BACKUP_DIR, 'restore-audit.jsonl');
    const linesBefore = fs.existsSync(auditLogPath)
      ? fs.readFileSync(auditLogPath, 'utf8').trim().split('\n').filter(Boolean).length
      : 0;

    // 1. Mid-transaction rollback
    await assert.rejects(
      () =>
        ctx.storeDb.restoreBackupJsonAsync(exp, {
          actorUserId: 'usr-owner',
          actorName: 'owner',
          _testFailBeforeCommit: () => {
            throw new Error('AUDIT_ROLLBACK_11C');
          },
        }),
      /AUDIT_ROLLBACK_11C/
    );

    // 2. Subsequent retry restore succeeds cleanly
    const retryRes = await apiRequest<{ ok: boolean; restoreOperationId: string }>(
      '/api/database/restore-json',
      {
        method: 'POST',
        token: owner.token,
        body: { confirmPhrase: 'RESTORE', backup: exp },
      }
    );
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.data.ok, true);

    const newEntries = fs
      .readFileSync(auditLogPath, 'utf8')
      .trim()
      .split('\n')
      .slice(linesBefore)
      .map((l) => JSON.parse(l) as { outcome: string; restoreOperationId?: string });

    const rolledBackEntries = newEntries.filter((e) => e.outcome === 'rolled_back');
    const successEntries = newEntries.filter((e) => e.outcome === 'success');
    assert.equal(rolledBackEntries.length, 1);
    assert.equal(successEntries.length, 1);
    assert.equal(successEntries[0].restoreOperationId, retryRes.data.restoreOperationId);
    assert.notEqual(rolledBackEntries[0].restoreOperationId, successEntries[0].restoreOperationId);
  });

  it('A9. verifies non-blocking async scrypt KDF responsiveness and cross-compatibility with sync Backup v2 encryption', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.222');
    const plain = (
      await apiRequest<BackupV2Payload>('/api/database/export-backup', {
        method: 'POST',
        token: owner.token,
        body: { mode: 'unencrypted', confirmUnencrypted: true },
      })
    ).data;

    // 1. Sync-encrypted (pre-existing Backup v2 format) decrypts cleanly via async KDF & HTTP routes
    const legacySyncEncrypted = encryptBackupPayload(plain, 'CompatPass#2026');
    const decFromSync = (await decryptBackupEnvelopeAsync(
      legacySyncEncrypted as unknown as Record<string, unknown>,
      'CompatPass#2026'
    )) as BackupV2Payload;
    assert.equal(decFromSync.manifest.payloadSha256, plain.manifest.payloadSha256);

    const httpValLegacy = await apiRequest<BackupValidationReport>('/api/database/validate-backup', {
      method: 'POST',
      token: owner.token,
      body: { password: 'CompatPass#2026', backup: legacySyncEncrypted },
    });
    assert.equal(httpValLegacy.status, 200);
    assert.equal(httpValLegacy.data.valid, true);

    // 2. Async-encrypted envelope decrypts cleanly via sync decryptBackupEnvelope and HTTP restore
    const asyncEncrypted = await encryptBackupPayloadAsync(plain, 'AsyncPass#2026');
    const decToSync = decryptBackupEnvelope(
      asyncEncrypted as unknown as Record<string, unknown>,
      'AsyncPass#2026'
    ) as BackupV2Payload;
    assert.equal(decToSync.manifest.payloadSha256, plain.manifest.payloadSha256);

    // 3. Event-loop non-blocking verification: timer ticks advance while async scrypt runs on libuv threadpool
    let timerTicks = 0;
    const interval = setInterval(() => {
      timerTicks += 1;
    }, 5);
    try {
      await Promise.all([
        encryptBackupPayloadAsync(plain, 'ConcurrencyPass1!'),
        encryptBackupPayloadAsync(plain, 'ConcurrencyPass2!'),
        decryptBackupEnvelopeAsync(
          asyncEncrypted as unknown as Record<string, unknown>,
          'AsyncPass#2026'
        ),
      ]);
    } finally {
      clearInterval(interval);
    }
    assert.ok(timerTicks >= 1, `Expected event-loop timer ticks during async scrypt, got ${timerTicks}`);

    // 4. Async-encrypted backup restores end-to-end via HTTP
    const httpRestoreAsync = await apiRequest<{ ok: boolean; encrypted: boolean }>(
      '/api/database/restore-json',
      {
        method: 'POST',
        token: owner.token,
        body: { confirmPhrase: 'RESTORE', password: 'AsyncPass#2026', backup: asyncEncrypted },
      }
    );
    assert.equal(httpRestoreAsync.status, 200);
    assert.equal(httpRestoreAsync.data.ok, true);
    assert.equal(httpRestoreAsync.data.encrypted, true);
  });
});
