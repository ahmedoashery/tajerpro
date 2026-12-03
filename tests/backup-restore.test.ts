import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import Database from 'better-sqlite3';
import type { StoreAppContext } from '../src/server/createApp.ts';
import {
  BACKUP_TABLE_NAMES,
  type BackupTableName,
  type BackupValidationReport,
  type BackupV2Payload,
  type EncryptedBackupEnvelope,
  canonicalJsonStringify,
  sha256Hex,
  validateAndPrepareBackup,
} from '../src/server/db/backupService.ts';
import { computeInvoiceChainHash, hashPin } from '../src/server/security/licenseEngine.ts';
import type { BootstrapSnapshot } from '../src/shared/types.ts';

const ORIGINAL_ENV = {
  SQLITE_PATH: process.env.SQLITE_PATH,
  TAJIRPRO_KEYS_DIR: process.env.TAJIRPRO_KEYS_DIR,
  TAJIRPRO_BACKUP_DIR: process.env.TAJIRPRO_BACKUP_DIR,
  SESSION_AUTH_SECRET: process.env.SESSION_AUTH_SECRET,
  LICENSE_INSTALL_SECRET: process.env.LICENSE_INSTALL_SECRET,
};

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEMP_DB_PATH = path.join(os.tmpdir(), `tajirpro-backup-v2-test-${RUN_ID}.db`);
const TEMP_KEYS_DIR = path.join(os.tmpdir(), `tajirpro-backup-v2-keys-${RUN_ID}`);
const TEMP_BACKUP_DIR = path.join(os.tmpdir(), `tajirpro-backup-v2-dir-${RUN_ID}`);

process.env.SQLITE_PATH = TEMP_DB_PATH;
process.env.TAJIRPRO_KEYS_DIR = TEMP_KEYS_DIR;
process.env.TAJIRPRO_BACKUP_DIR = TEMP_BACKUP_DIR;
process.env.SESSION_AUTH_SECRET = 'test-only-backup-suite-secret-32chars';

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
  ip = '203.0.113.10'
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

function getSqliteTableCounts(): Record<string, number> {
  const raw = new Database(TEMP_DB_PATH, { readonly: true });
  try {
    const tables = (
      raw
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .all() as Array<{ name: string }>
    ).map((r) => r.name);

    const out: Record<string, number> = {};
    for (const t of tables) {
      const row = raw.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get() as { c: number };
      out[t] = Number(row.c);
    }
    return out;
  } finally {
    raw.close();
  }
}

function readDurableAuditEntries(): Array<Record<string, unknown>> {
  const logPath = path.join(TEMP_BACKUP_DIR, 'restore-audit.jsonl');
  if (!fs.existsSync(logPath)) return [];
  const lines = fs
    .readFileSync(logPath, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.map((l) => JSON.parse(l) as Record<string, unknown>);
}

describe('TajirPro Backup & Restore v2 Comprehensive Test Suite (Item 1.1B)', () => {
  before(async () => {
    const { createStoreApp } = await import('../src/server/createApp.ts');
    ctx = createStoreApp({ httpServer: null });
    httpServer = http.createServer(ctx.app);
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
    const addr = httpServer.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral HTTP test port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (httpServer) {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
    if (ctx?.storeDb) {
      ctx.storeDb.close();
    }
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

  it('1. includes every table in sqlite_master (all 31 tables) including empty collections', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.11');
    assert.equal(owner.status, 200);

    const sqliteTables = Object.keys(getSqliteTableCounts()).sort();
    assert.deepEqual(sqliteTables, [...BACKUP_TABLE_NAMES].sort());
    assert.equal(sqliteTables.length, BACKUP_TABLE_NAMES.length);

    const expRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });
    assert.equal(expRes.status, 200);

    const exportedTables = Object.keys(expRes.data.collections).sort();
    assert.deepEqual(exportedTables, sqliteTables);
    assert.deepEqual(Object.keys(expRes.data.manifest.collections).sort(), sqliteTables);
    assert.ok(Array.isArray(expRes.data.collections.invoice_returns));
    assert.equal(expRes.data.collections.invoice_returns.length, 0);
  });

  it('2. exports and restores >250 stock_movements and >150 security_audit_logs with zero truncation', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.12');
    const prod = ctx.storeDb.getAllProducts()[0];
    assert.ok(prod);

    // Insert 265 stock movements and 165 audit logs directly through SQLite
    const raw = new Database(TEMP_DB_PATH);
    const insMove = raw.prepare(
      `INSERT INTO stock_movements (id, product_id, product_name, delta_qty, after_qty, reason, terminal_name, actor_name, created_at)
       VALUES (?, ?, ?, 1, 10, 'حركة اختبار حجم كبير', 'T1', 'tester', ?)`
    );
    const insAudit = raw.prepare(
      `INSERT INTO security_audit_logs (id, timestamp, actor_user_id, actor_name, action, category, target, details)
       VALUES (?, ?, 'usr-owner', 'owner', 'سجل تدقيق حجم كبير', 'data', 'test', 'bulk')`
    );
    raw.transaction(() => {
      const baseMs = Date.now() - 1_000_000;
      for (let i = 0; i < 265; i++) {
        insMove.run(`mov-bulk-${i}`, prod.id, prod.name, new Date(baseMs + i * 1000).toISOString());
      }
      for (let i = 0; i < 165; i++) {
        insAudit.run(`aud-bulk-${i}`, new Date(baseMs + i * 1000).toISOString());
      }
    })();
    raw.close();

    const beforeCounts = getSqliteTableCounts();
    assert.ok(beforeCounts.stock_movements > 250);
    assert.ok(beforeCounts.security_audit_logs > 150);

    const expRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });
    assert.equal(expRes.status, 200);
    assert.equal(expRes.data.collections.stock_movements.length, beforeCounts.stock_movements);
    assert.equal(expRes.data.collections.security_audit_logs.length, beforeCounts.security_audit_logs);

    // Reset DB, restore exported backup, verify zero truncation
    const resetRes = await apiRequest<{ token: string }>('/api/database/reset-empty', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'wipe_empty', confirmPhrase: 'RESET', archiveBeforeReset: false },
    });
    assert.equal(resetRes.status, 200);

    const restoreRes = await apiRequest('/api/database/restore-json', {
      method: 'POST',
      token: resetRes.data.token,
      body: { confirmPhrase: 'RESTORE', backup: expRes.data },
    });
    assert.equal(restoreRes.status, 200);

    const afterCounts = getSqliteTableCounts();
    assert.equal(afterCounts.stock_movements, beforeCounts.stock_movements);
    // security_audit_logs gets +1 restore audit log on top of all exported logs
    assert.equal(afterCounts.security_audit_logs, beforeCounts.security_audit_logs + 1);
  });

  it('3. performs full 31-table round-trip restore preserving financials, inventory, equity, returns, quotations, schedules, and skip_demo_seed=1', async () => {
    // Reset clean then populate every one of the 31 tables via real operations/endpoints
    const owner1 = await loginAs('usr-owner', '1234', '203.0.113.13');
    await apiRequest('/api/database/reset-demo', { method: 'POST', token: owner1.token });
    const owner = await loginAs('usr-owner', '1234', '203.0.113.14');

    // Update store settings to sentinel
    await apiRequest('/api/settings', {
      method: 'POST',
      token: owner.token,
      body: { storeName: 'متجر الدورة الكاملة 31 جدول', vatPercent: 14 },
    });

    // Supplier & Product & Price Update (price_history + stock_movements)
    const sup = await apiRequest<{ supplier: { id: string } }>('/api/suppliers', {
      method: 'POST',
      token: owner.token,
      body: { name: 'مورد الاختبار الشامل', phone: '0100001111', category: 'جملة' },
    });
    const cust = await apiRequest<{ customer: { id: string } }>('/api/customers', {
      method: 'POST',
      token: owner.token,
      body: { name: 'عميل الاختبار الشامل', phone: '0111112222', creditLimit: 10000 },
    });
    const prod = await apiRequest<{ product: { id: string } }>('/api/products', {
      method: 'POST',
      token: owner.token,
      body: {
        name: 'صنف الاختبار الشامل',
        category: 'مواد غذائية',
        unit: 'قطعة',
        currentCostPrice: 40,
        currentSalePrice: 100,
        stockQty: 50,
        minStockAlert: 5,
        supplierId: sup.data.supplier.id,
      },
    });
    const productId = prod.data.product.id;

    // Bulk price update -> product_price_history
    await apiRequest('/api/products/bulk-price', {
      method: 'POST',
      token: owner.token,
      body: { productIds: [productId], mode: 'percent', direction: 'increase', value: 10 },
    });

    // Batch & Promotion
    await apiRequest('/api/batches', {
      method: 'POST',
      token: owner.token,
      body: { productId, batchCode: 'B-31TBL', qty: 20, costPrice: 40, supplierId: sup.data.supplier.id },
    });
    await apiRequest('/api/promotions', {
      method: 'POST',
      token: owner.token,
      body: { name: 'عرض شامل', ruleType: 'percent', value: 5, minSubtotal: 50 },
    });

    // Purchase + Purchase Return (populates purchase_orders, purchase_items, purchase_returns, purchase_return_items)
    const pur = await apiRequest<{ purchase: { id: string; items: Array<{ id: string }> } }>('/api/purchases', {
      method: 'POST',
      token: owner.token,
      body: {
        supplierId: sup.data.supplier.id,
        paymentSource: 'cash',
        paidAmount: 200,
        items: [{ productId, quantity: 10, unitCost: 40, newSalePrice: 110 }],
      },
    });
    assert.equal(pur.status, 201);
    const purItemId = pur.data.purchase.items[0].id;
    const purRet = await apiRequest(`/api/purchases/${pur.data.purchase.id}/return`, {
      method: 'POST',
      token: owner.token,
      body: {
        items: [{ purchaseItemId: purItemId, quantity: 2 }],
        reason: 'تلف جزئي',
      },
    });
    assert.equal(purRet.status, 201);

    // Split Sale Invoice + Partial Return (populates invoices, invoice_items, invoice_payment_allocations, payment_transactions, invoice_returns, invoice_return_items)
    const inv = await apiRequest<{ invoice: { id: string; items: Array<{ id: string }> } }>('/api/invoices', {
      method: 'POST',
      token: owner.token,
      body: {
        customerId: cust.data.customer.id,
        items: [{ productId, quantity: 5 }],
        paymentMethod: 'split',
        allocations: [
          { method: 'cash', amount: 300 },
          { method: 'instapay', amount: 250 },
        ],
      },
    });
    assert.equal(inv.status, 201);
    const invItemId = inv.data.invoice.items[0].id;
    const invRet = await apiRequest(`/api/invoices/${inv.data.invoice.id}/partial-return`, {
      method: 'POST',
      token: owner.token,
      body: {
        items: [{ invoiceItemId: invItemId, quantity: 1 }],
        refundStrategy: 'cash',
        reason: 'استرجاع قطعة',
      },
    });
    assert.equal(invRet.status, 200);

    // Quotation
    const quot = await apiRequest('/api/quotations', {
      method: 'POST',
      token: owner.token,
      body: {
        customerId: cust.data.customer.id,
        customerName: 'عميل الاختبار الشامل',
        items: [{ productId, quantity: 3, unitPrice: 110 }],
      },
    });
    assert.equal(quot.status, 201);

    // Recurring Expense + Execute
    const rec = await apiRequest<{ recurring: { id: string } }>('/api/expenses/recurring', {
      method: 'POST',
      token: owner.token,
      body: { title: 'إنترنت شهري', category: 'utilities', amount: 300, frequency: 'monthly' },
    });
    assert.equal(rec.status, 201);
    await apiRequest(`/api/expenses/recurring/${rec.data.recurring.id}/execute`, {
      method: 'POST',
      token: owner.token,
      body: {},
    });

    // Equity Partner (0% share since seeded partners already sum to 100%) + Drawing
    const partner = await apiRequest<{ partner: { id: string } }>('/api/equity-partners', {
      method: 'POST',
      token: owner.token,
      body: { name: 'شريك اختبار 31', profitSharePercent: 0, capitalContribution: 5000 },
    });
    assert.equal(partner.status, 201);
    await apiRequest(`/api/equity-partners/${partner.data.partner.id}/drawings`, {
      method: 'POST',
      token: owner.token,
      body: { amount: 250, type: 'draw', notes: 'سحب اختبار' },
    });

    // Custom report preset
    await apiRequest('/api/reports/custom-presets', {
      method: 'POST',
      token: owner.token,
      body: { name: 'تقرير شامل محفوظ', config: { period: 'month', dimension: 'product' } },
    });

    // Scheduled report + run-now -> scheduled_report_digests
    const sched = await apiRequest<{ schedule: { id: string } }>('/api/scheduled-reports', {
      method: 'POST',
      token: owner.token,
      body: { name: 'جدولة يومية اختبار', frequency: 'daily', sendTime: '20:00' },
    });
    assert.equal(sched.status, 201);
    const runSched = await apiRequest(`/api/scheduled-reports/${sched.data.schedule.id}/run-now`, {
      method: 'POST',
      token: owner.token,
    });
    assert.equal(runSched.status, 201);

    // Shift closure
    const shift = await apiRequest('/api/shifts/close', {
      method: 'POST',
      token: owner.token,
      body: { openingFloat: 500, actualCash: 800, notes: 'تقفيل وردية 31 جدول' },
    });
    assert.equal(shift.status, 201);

    // Assert operational SQLite tables are populated before export (migration issues is empty when stock is healthy)
    const countsBefore = getSqliteTableCounts();
    for (const tableName of BACKUP_TABLE_NAMES) {
      if (tableName === 'inventory_cost_migration_issues') continue;
      assert.ok(countsBefore[tableName] >= 1, `Expected table ${tableName} to be populated (>=1 row), got ${countsBefore[tableName]}`);
    }

    const expRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });
    assert.equal(expRes.status, 200);
    const backup = expRes.data;

    // Reset to empty with a different store name, then restore
    const resetRes = await apiRequest<{ token: string }>('/api/database/reset-empty', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'wipe_empty', storeName: 'ممسوح', confirmPhrase: 'RESET', archiveBeforeReset: false },
    });
    assert.equal(resetRes.status, 200);

    const restoreRes = await apiRequest<{ ok: boolean; tableCounts: Record<string, number> }>(
      '/api/database/restore-json',
      {
        method: 'POST',
        token: resetRes.data.token,
        body: { confirmPhrase: 'RESTORE', backup },
      }
    );
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.data.ok, true);

    const countsAfter = getSqliteTableCounts();
    for (const tableName of BACKUP_TABLE_NAMES) {
      if (tableName === 'security_audit_logs') {
        assert.equal(countsAfter[tableName], countsBefore[tableName] + 1);
      } else {
        assert.equal(
          countsAfter[tableName],
          countsBefore[tableName],
          `Mismatch restored row count for ${tableName}`
        );
      }
    }

    const integrity = ctx.storeDb.verifyLedgerIntegrity();
    assert.equal(integrity.chainIntact, true);

    // Simulate process restart by instantiating fresh StoreDatabase against the restored SQLite DB
    const { StoreDatabase } = await import('../src/server/db/storeDatabase.ts');
    const reopened = new StoreDatabase();
    try {
      assert.equal(reopened.getSettings().storeName, 'متجر الدورة الكاملة 31 جدول');
      assert.equal(reopened.verifyLedgerIntegrity().chainIntact, true);
      const raw = new Database(TEMP_DB_PATH, { readonly: true });
      const skipSeedRow = raw.prepare('SELECT skip_demo_seed FROM store_settings WHERE id = 1').get() as {
        skip_demo_seed: number;
      };
      raw.close();
      assert.equal(skipSeedRow.skip_demo_seed, 1);
    } finally {
      reopened.close();
    }
  });

  it('4. supports AES-256-GCM encrypted & gzip backups, redacts secrets, preserves host config, and keeps 15mb limit on general routes', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.15');

    // Unencrypted export without explicit confirmation must fail
    const unconfirmedGet = await apiRequest<{ code?: string }>('/api/database/export-backup', {
      token: owner.token,
    });
    assert.equal(unconfirmedGet.status, 400);
    assert.equal(unconfirmedGet.data.code, 'BACKUP_EXPORT_MODE_REQUIRED');

    const unconfirmedPost = await apiRequest('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: false },
    });
    assert.equal(unconfirmedPost.status, 400);

    // Export AES-256-GCM encrypted backup
    const encRes = await apiRequest<EncryptedBackupEnvelope>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'encrypted', password: 'StrongBackupPassword#2026' },
    });
    assert.equal(encRes.status, 200);
    assert.equal(encRes.data.encrypted, true);
    assert.equal(encRes.data.cipher, 'aes-256-gcm');
    assert.equal(encRes.data.kdf.algorithm, 'scrypt');

    // Verify plaintext export redacts auth_secret, license_key, mysql_config_json
    const plainRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });
    assert.equal(plainRes.status, 200);
    const exportedSettings = plainRes.data.collections.store_settings[0];
    assert.equal(exportedSettings.auth_secret, undefined);
    assert.equal(exportedSettings.license_key, undefined);
    assert.equal(exportedSettings.mysql_config_json, undefined);
    assert.ok(plainRes.data.metadata.securityWarning);

    // Alter target host mysql_config_json and license_key to sentinel values, then restore encrypted backup and verify preserved!
    const rawHost = new Database(TEMP_DB_PATH);
    const sentinelMysql = JSON.stringify({
      host: '10.20.30.40',
      port: 3307,
      database: 'host_preserved_db',
      user: 'host_user',
      connected: false,
      ssl: false,
      connectionLimit: 10,
      dbDriver: 'sqlite',
    });
    const hostRowBefore = rawHost
      .prepare('SELECT license_key FROM store_settings WHERE id = 1')
      .get() as { license_key: string };
    rawHost
      .prepare('UPDATE store_settings SET mysql_config_json = ? WHERE id = 1')
      .run(sentinelMysql);
    rawHost.close();

    // Test gzip upload on /api/database/restore-json
    const gzipPayload = zlib.gzipSync(
      Buffer.from(
        JSON.stringify({
          confirmPhrase: 'RESTORE',
          password: 'StrongBackupPassword#2026',
          backup: encRes.data,
        }),
        'utf8'
      )
    );
    const gzRestore = await apiRequest<{ ok: boolean; encrypted: boolean }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      headers: {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
      },
      rawBuffer: gzipPayload,
    });
    assert.equal(gzRestore.status, 200);
    assert.equal(gzRestore.data.ok, true);
    assert.equal(gzRestore.data.encrypted, true);

    const rawAfter = new Database(TEMP_DB_PATH, { readonly: true });
    const hostRowAfter = rawAfter
      .prepare('SELECT license_key, mysql_config_json FROM store_settings WHERE id = 1')
      .get() as { license_key: string; mysql_config_json: string };
    rawAfter.close();
    assert.equal(hostRowAfter.license_key, hostRowBefore.license_key);
    assert.equal(hostRowAfter.mysql_config_json, sentinelMysql);

    // Verify general route enforces 15mb limit (413) while validate-backup accepts >15mb JSON
    const owner2 = await loginAs('usr-owner', '1234', '203.0.113.16');
    const padStr = 'A'.repeat(16 * 1024 * 1024);
    const generalOversize = await apiRequest('/api/settings', {
      method: 'POST',
      token: owner2.token,
      rawBuffer: Buffer.from(JSON.stringify({ storeName: padStr }), 'utf8'),
      headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(generalOversize.status, 413);

    // Craft >15mb valid v2 backup via audit log details padding and dry-run validate on /api/database/validate-backup
    const bigBackup = structuredClone(plainRes.data);
    bigBackup.collections.security_audit_logs.push({
      id: 'aud-16mb-test',
      timestamp: new Date().toISOString(),
      actor_user_id: 'system',
      actor_name: 'test',
      action: 'large_payload_check',
      category: 'data',
      target: 'size',
      details: padStr,
    });
    const bigValidBackup = recomputeManifest(bigBackup);
    const bigBuf = Buffer.from(JSON.stringify({ backup: bigValidBackup }), 'utf8');
    assert.ok(bigBuf.length > 15 * 1024 * 1024);

    const bigValidateRes = await apiRequest<BackupValidationReport>('/api/database/validate-backup', {
      method: 'POST',
      token: owner2.token,
      headers: { 'Content-Type': 'application/json' },
      rawBuffer: bigBuf,
    });
    assert.equal(bigValidateRes.status, 200);
    assert.equal(bigValidateRes.data.valid, true);
  });

  it('5. rejects wrong password, corrupted ciphertext/authTag/AAD, altered payload checksum, unsupported versions, and bad manifest counts', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.17');

    const encRes = await apiRequest<EncryptedBackupEnvelope>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'encrypted', password: 'CorrectPassword123' },
    });
    const plainRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });

    // Wrong password
    const wrongPass = await apiRequest<BackupValidationReport>('/api/database/validate-backup', {
      method: 'POST',
      token: owner.token,
      body: { password: 'WrongPassword999', backup: encRes.data },
    });
    assert.equal(wrongPass.status, 400);
    assert.ok(wrongPass.data.errors.some((e) => e.code === 'BACKUP_DECRYPT_FAILED'));

    // Altered authTag
    const badTag = structuredClone(encRes.data);
    const tagBuf = Buffer.from(badTag.authTag, 'base64');
    tagBuf[0] ^= 0xff;
    badTag.authTag = tagBuf.toString('base64');
    const badTagRes = await apiRequest<BackupValidationReport>('/api/database/validate-backup', {
      method: 'POST',
      token: owner.token,
      body: { password: 'CorrectPassword123', backup: badTag },
    });
    assert.equal(badTagRes.status, 400);
    assert.ok(badTagRes.data.errors.some((e) => e.code === 'BACKUP_DECRYPT_FAILED'));

    // Altered AAD
    const badAad = structuredClone(encRes.data);
    badAad.aad = 'tampered:aad';
    assert.equal(
      (
        await apiRequest('/api/database/validate-backup', {
          method: 'POST',
          token: owner.token,
          body: { password: 'CorrectPassword123', backup: badAad },
        })
      ).status,
      400
    );

    // Altered plaintext payload without updating checksum -> MANIFEST_CHECKSUM_MISMATCH
    const tamperedPlain = structuredClone(plainRes.data);
    tamperedPlain.collections.products[0].name = 'تم التلاعب بالاسم';
    const tamperedRes = await apiRequest<BackupValidationReport>('/api/database/validate-backup', {
      method: 'POST',
      token: owner.token,
      body: { backup: tamperedPlain },
    });
    assert.equal(tamperedRes.status, 400);
    assert.ok(tamperedRes.data.errors.some((e) => e.code === 'MANIFEST_CHECKSUM_MISMATCH'));

    // Unsupported formatVersion
    const badVer = structuredClone(plainRes.data) as unknown as Record<string, unknown>;
    badVer.formatVersion = '3.0';
    const badVerRes = await apiRequest<BackupValidationReport>('/api/database/validate-backup', {
      method: 'POST',
      token: owner.token,
      body: { backup: badVer },
    });
    assert.equal(badVerRes.status, 400);
    assert.ok(badVerRes.data.errors.some((e) => e.code === 'UNSUPPORTED_FORMAT_VERSION'));

    // Unsupported schemaVersion
    const badSchema = structuredClone(plainRes.data);
    badSchema.schemaVersion = 99;
    const badSchemaRes = await apiRequest<BackupValidationReport>('/api/database/validate-backup', {
      method: 'POST',
      token: owner.token,
      body: { backup: badSchema },
    });
    assert.equal(badSchemaRes.status, 400);
    assert.ok(badSchemaRes.data.errors.some((e) => e.code === 'UNSUPPORTED_SCHEMA_VERSION'));

    // Invalid manifest count
    const badCount = structuredClone(plainRes.data);
    badCount.manifest.collections.products.count += 1;
    const badCountRes = await apiRequest<BackupValidationReport>('/api/database/validate-backup', {
      method: 'POST',
      token: owner.token,
      body: { backup: badCount },
    });
    assert.equal(badCountRes.status, 400);
    assert.ok(badCountRes.data.errors.some((e) => e.code === 'MANIFEST_COUNT_MISMATCH'));
  });

  it('6 & 7. rejects duplicate PKs, duplicate unique keys, orphan mandatory references, invalid field types, broken invoice chains, and leaves DB unchanged', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.18');
    const plainRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });
    const base = plainRes.data;
    const countsBefore = getSqliteTableCounts();
    const storeNameBefore = ctx.storeDb.getSettings().storeName;

    // 6a. Duplicate PK in products
    const dupPk = structuredClone(base);
    dupPk.collections.store_settings[0].store_name = 'SHOULD_NOT_APPLY';
    dupPk.collections.products.push(structuredClone(dupPk.collections.products[0]));
    const dupPkRes = await apiRequest<{ code?: string; validation?: BackupValidationReport }>(
      '/api/database/restore-json',
      { method: 'POST', token: owner.token, body: { confirmPhrase: 'RESTORE', backup: recomputeManifest(dupPk) } }
    );
    assert.equal(dupPkRes.status, 400);
    assert.equal(dupPkRes.data.code, 'DUPLICATE_PRIMARY_KEY');

    // 6b. Duplicate unique invoice_number
    const dupInvNum = structuredClone(base);
    const cloneInv = structuredClone(dupInvNum.collections.invoices[0]);
    cloneInv.id = 'inv-dup-num-test';
    dupInvNum.collections.invoices.push(cloneInv);
    const dupInvNumRes = await apiRequest<{ code?: string }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { confirmPhrase: 'RESTORE', backup: recomputeManifest(dupInvNum) },
    });
    assert.equal(dupInvNumRes.status, 400);
    assert.equal(dupInvNumRes.data.code, 'DUPLICATE_UNIQUE_VALUE');

    // 6c. Orphan mandatory reference in purchase_orders.supplier_id & invoice_items.invoice_id
    const orphanRef = structuredClone(base);
    orphanRef.collections.purchase_orders[0].supplier_id = 'sup-nonexistent-999';
    orphanRef.collections.invoice_items[0].invoice_id = 'inv-nonexistent-999';
    const orphanRes = await apiRequest<{ code?: string; validation?: BackupValidationReport }>(
      '/api/database/restore-json',
      { method: 'POST', token: owner.token, body: { confirmPhrase: 'RESTORE', backup: recomputeManifest(orphanRef) } }
    );
    assert.equal(orphanRes.status, 400);
    assert.equal(orphanRes.data.code, 'ORPHAN_MANDATORY_REFERENCE');
    assert.ok((orphanRes.data.validation?.errors.length || 0) >= 2);

    // 6d. Invalid field type
    const badType = structuredClone(base);
    badType.collections.products[0].current_sale_price = 'not-a-number';
    const badTypeRes = await apiRequest<{ code?: string }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { confirmPhrase: 'RESTORE', backup: recomputeManifest(badType) },
    });
    assert.equal(badTypeRes.status, 400);
    assert.equal(badTypeRes.data.code, 'INVALID_FIELD_TYPE');

    // 6e. Broken invoice chain links
    const brokenChain = structuredClone(base);
    brokenChain.collections.invoices[0].prev_hash = 'f'.repeat(64);
    const brokenChainRes = await apiRequest<{ code?: string }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { confirmPhrase: 'RESTORE', backup: recomputeManifest(brokenChain) },
    });
    assert.equal(brokenChainRes.status, 400);
    assert.equal(brokenChainRes.data.code, 'BROKEN_INVOICE_CHAIN');

    // 7. Target DB left 100% untouched (except expected rejection audit log entries in security_audit_logs)
    const countsAfter = getSqliteTableCounts();
    for (const t of BACKUP_TABLE_NAMES) {
      if (t !== 'security_audit_logs') {
        assert.equal(countsAfter[t], countsBefore[t], `Table ${t} mutated during rejected restore`);
      }
    }
    assert.equal(ctx.storeDb.getSettings().storeName, storeNameBefore);
  });

  it('8. rolls back entire transaction cleanly on mid-transaction failure and logs durable rollback audit', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.19');
    const plainRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });
    const modifiedBackup = structuredClone(plainRes.data);
    modifiedBackup.collections.store_settings[0].store_name = 'MUST_ROLLBACK_STORE';
    const validModified = recomputeManifest(modifiedBackup);

    const beforeCounts = getSqliteTableCounts();
    const beforeStoreName = ctx.storeDb.getSettings().storeName;

    assert.throws(
      () =>
        ctx.storeDb.restoreBackupJson(validModified, {
          actorUserId: 'usr-owner',
          actorName: 'owner',
          _testFailBeforeCommit: () => {
            throw new Error('SIMULATED_MID_TX_DISK_FAULT');
          },
        }),
      /SIMULATED_MID_TX_DISK_FAULT/
    );

    const afterCounts = getSqliteTableCounts();
    for (const t of BACKUP_TABLE_NAMES) {
      if (t === 'security_audit_logs') {
        assert.equal(afterCounts[t], beforeCounts[t] + 1);
      } else {
        assert.equal(afterCounts[t], beforeCounts[t], `Table ${t} was not rolled back`);
      }
    }
    assert.equal(ctx.storeDb.getSettings().storeName, beforeStoreName);

    const durableEntries = readDurableAuditEntries();
    assert.ok(durableEntries.some((e) => e.outcome === 'rolled_back' && e.code === 'ATOMIC_RESTORE_ROLLED_BACK'));
  });

  it('9. enforces owner-only access (rejects cashier/manager with overrides), step-up confirmation, and supports custom owner IDs without hardcoding usr-owner', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.20');
    const cashier = await loginAs('usr-cashier', '1111', '203.0.113.21');

    // Temporarily grant manage_security_rbac to manager -> STILL rejected (403) on export & restore!
    await apiRequest('/api/security/staff/usr-manager/permissions', {
      method: 'POST',
      token: owner.token,
      body: { customPermissions: { manage_security_rbac: true, manage_data_xlsx: true } },
    });
    const manager = await loginAs('usr-manager', '2222', '203.0.113.22');

    assert.equal(
      (
        await apiRequest('/api/database/export-backup', {
          method: 'POST',
          token: cashier.token,
          body: { mode: 'unencrypted', confirmUnencrypted: true },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiRequest('/api/database/export-backup', {
          method: 'POST',
          token: manager.token,
          body: { mode: 'unencrypted', confirmUnencrypted: true },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiRequest('/api/database/restore-json', {
          method: 'POST',
          token: manager.token,
          body: { confirmPhrase: 'RESTORE', backup: {} },
        })
      ).status,
      403
    );

    // Clean manager override
    await apiRequest('/api/security/staff/usr-manager/permissions', {
      method: 'POST',
      token: owner.token,
      body: { customPermissions: { manage_security_rbac: null, manage_data_xlsx: null } },
    });

    const exportRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });

    // Missing step-up confirmation rejected with 400 STEP_UP_CONFIRMATION_REQUIRED
    const missingStepUp = await apiRequest<{ code?: string }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { backup: exportRes.data },
    });
    assert.equal(missingStepUp.status, 400);
    assert.equal(missingStepUp.data.code, 'STEP_UP_CONFIRMATION_REQUIRED');

    // Non-hardcoded owner account (without 'usr-owner' existing at all!) works cleanly
    const customOwnerBackup = structuredClone(exportRes.data);
    customOwnerBackup.collections.staff_users = [
      {
        id: 'usr-custom-founder',
        name: 'مؤسس المتجر',
        role: 'owner',
        pin_hash: hashPin('5678'),
        active: 1,
        last_login_at: null,
        token_version: 1,
        custom_permissions_json: '{}',
      },
    ];
    // Update shift_closures historical reference or keep as historical warning (allowed)
    const customPayload = recomputeManifest(customOwnerBackup);

    const restoreCustom = await apiRequest('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      headers: { 'x-admin-pin': '1234' },
      body: { backup: customPayload },
    });
    assert.equal(restoreCustom.status, 200);

    // Log in with custom owner ID 'usr-custom-founder' (not 'usr-owner')
    const customLogin = await loginAs('usr-custom-founder', '5678', '203.0.113.23');
    assert.equal(customLogin.status, 200);

    const customExport = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: customLogin.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });
    assert.equal(customExport.status, 200);
    assert.equal(customExport.data.metadata.exportedByUserId, 'usr-custom-founder');

    // Restore original staff backup back so subsequent tests have default usr-owner/usr-cashier/usr-manager
    const restoreBack = await apiRequest('/api/database/restore-json', {
      method: 'POST',
      token: customLogin.token,
      body: { confirmPhrase: 'RESTORE', backup: exportRes.data },
    });
    assert.equal(restoreBack.status, 200);
  });

  it('10. invalidates ALL active Bearer and Cookie sessions on restore and requires fresh login', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.24');
    const cashier = await loginAs('usr-cashier', '1111', '203.0.113.25');
    assert.ok(owner.cookie.startsWith('tajirpro_session='));
    assert.ok(cashier.cookie.startsWith('tajirpro_session='));

    const expRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });

    const restoreRes = await apiRequest<{
      ok: boolean;
      requiresFreshLogin: boolean;
      authenticated: boolean;
      token?: string;
    }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { confirmPhrase: 'RESTORE', backup: expRes.data },
    });
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.data.requiresFreshLogin, true);
    assert.equal(restoreRes.data.authenticated, false);
    assert.equal(restoreRes.data.token, undefined);
    assert.match(restoreRes.headers.get('set-cookie') || '', /Max-Age=0/);

    // Old Bearer tokens and old HttpOnly cookies for ALL users are now rejected (401)
    assert.equal((await apiRequest('/api/reports', { token: owner.token })).status, 401);
    assert.equal((await apiRequest('/api/reports', { cookie: owner.cookie })).status, 401);
    assert.equal((await apiRequest('/api/shifts/summary', { token: cashier.token })).status, 401);
    assert.equal((await apiRequest('/api/shifts/summary', { cookie: cashier.cookie })).status, 401);

    // Fresh owner login with restored PIN works
    const freshOwner = await loginAs('usr-owner', '1234', '203.0.113.26');
    assert.equal(freshOwner.status, 200);
    assert.equal((await apiRequest('/api/reports', { token: freshOwner.token })).status, 200);
  });

  it('11. enforces explicit owner confirmation for cross-machine invoice chain re-sealing, rejects broken chains even with flag, and preserves financials & chain evidence', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.27');
    const expRes = await apiRequest<BackupV2Payload>('/api/database/export-backup', {
      method: 'POST',
      token: owner.token,
      body: { mode: 'unencrypted', confirmUnencrypted: true },
    });

    // Re-sign backup's invoice chain using foreign Machine A installSalt while keeping original financial figures intact
    const foreignSalt = 'foreign-machine-a-install-salt-00112233445566778899';
    process.env.LICENSE_INSTALL_SECRET = foreignSalt;
    const crossMachineBackup = structuredClone(expRes.data);
    crossMachineBackup.collections.invoices.sort((a, b) => {
      const ca = String(a.created_at);
      const cb = String(b.created_at);
      return ca !== cb ? ca.localeCompare(cb) : String(a.id).localeCompare(String(b.id));
    });
    let prev = '0'.repeat(64);
    for (const inv of crossMachineBackup.collections.invoices) {
      inv.prev_hash = prev;
      inv.row_hash = computeInvoiceChainHash({
        id: String(inv.id),
        invoiceNumber: String(inv.invoice_number),
        createdAt: String(inv.created_at),
        grandTotal: Number(inv.grand_total),
        totalCostAtSale: Number(inv.total_cost_at_sale),
        totalProfit: Number(inv.total_profit),
        status: String(inv.status),
        prevHash: prev,
      });
      prev = String(inv.row_hash);
    }
    const origFirstPrev = String(crossMachineBackup.collections.invoices[0].prev_hash);
    const origLastRow = prev;
    const origTotals = crossMachineBackup.collections.invoices.map((i) => ({
      id: i.id,
      invoice_number: i.invoice_number,
      created_at: i.created_at,
      grand_total: i.grand_total,
      total_profit: i.total_profit,
    }));
    const validForeignBackup = recomputeManifest(crossMachineBackup);

    // Switch target host to Machine B installSalt
    process.env.LICENSE_INSTALL_SECRET = 'target-machine-b-install-salt-aabbccddeeff00112233';

    // Without recomputeLedgerChainOnCrossMachine -> rejected with CROSS_MACHINE_CHAIN_CONFIRMATION_REQUIRED
    const unconfirmedCross = await apiRequest<{ code?: string }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { confirmPhrase: 'RESTORE', backup: validForeignBackup },
    });
    assert.equal(unconfirmedCross.status, 400);
    assert.equal(unconfirmedCross.data.code, 'CROSS_MACHINE_CHAIN_CONFIRMATION_REQUIRED');

    // Broken original link MUST STILL be rejected even when recomputeLedgerChainOnCrossMachine=true
    const brokenForeign = structuredClone(validForeignBackup);
    brokenForeign.collections.invoices[brokenForeign.collections.invoices.length - 1].prev_hash = 'a'.repeat(64);
    const brokenFlagRes = await apiRequest<{ code?: string }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: {
        confirmPhrase: 'RESTORE',
        recomputeLedgerChainOnCrossMachine: true,
        backup: recomputeManifest(brokenForeign),
      },
    });
    assert.equal(brokenFlagRes.status, 400);
    assert.equal(brokenFlagRes.data.code, 'BROKEN_INVOICE_CHAIN');

    // Confirmed cross-machine re-seal succeeds, preserves all financials, passes target integrity, and records evidence
    const confirmedCross = await apiRequest<{
      ok: boolean;
      crossMachineResealed: boolean;
      chainEvidence: {
        originalFirstPrevHash: string;
        originalLastRowHash: string;
        resealed: boolean;
      };
    }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: {
        confirmPhrase: 'RESTORE',
        recomputeLedgerChainOnCrossMachine: true,
        backup: validForeignBackup,
      },
    });
    assert.equal(confirmedCross.status, 200);
    assert.equal(confirmedCross.data.crossMachineResealed, true);
    assert.equal(confirmedCross.data.chainEvidence.resealed, true);
    assert.equal(confirmedCross.data.chainEvidence.originalFirstPrevHash, origFirstPrev);
    assert.equal(confirmedCross.data.chainEvidence.originalLastRowHash, origLastRow);

    assert.equal(ctx.storeDb.verifyLedgerIntegrity().chainIntact, true);
    const restoredInvoices = ctx.storeDb
      .getInvoices()
      .sort((a, b) => (a.createdAt !== b.createdAt ? a.createdAt.localeCompare(b.createdAt) : a.id.localeCompare(b.id)))
      .map((i) => ({
        id: i.id,
        invoice_number: i.invoiceNumber,
        created_at: i.createdAt,
        grand_total: i.grandTotal,
        total_profit: i.totalProfit,
      }));
    const sortedOrig = [...origTotals].sort((a, b) =>
      String(a.created_at) !== String(b.created_at)
        ? String(a.created_at).localeCompare(String(b.created_at))
        : String(a.id).localeCompare(String(b.id))
    );
    assert.deepEqual(restoredInvoices, sortedOrig);

    // Audit log in DB retains original chain evidence
    const reSealAudit = ctx.storeDb
      .getAuditLogs(20)
      .find((a) => a.action.includes('إعادة ختم سلسلة تكامل الفواتير'));
    assert.ok(reSealAudit);
    const parsedDetails = JSON.parse(reSealAudit.details) as Record<string, unknown>;
    assert.equal(parsedDetails.originalLastRowHash, origLastRow);

    restoreEnvVar('LICENSE_INSTALL_SECRET');
  });

  it('12. explicitly rejects legacy v1 backup payloads on full restore endpoint', async () => {
    const owner = await loginAs('usr-owner', '1234', '203.0.113.28');
    const legacyV1 = {
      exportedAt: new Date().toISOString(),
      settings: { storeName: 'Old v1 Store' },
      products: [],
      customers: [],
      suppliers: [],
      invoices: [],
    };
    const res = await apiRequest<{ code?: string }>('/api/database/restore-json', {
      method: 'POST',
      token: owner.token,
      body: { confirmPhrase: 'RESTORE', backup: legacyV1 },
    });
    assert.equal(res.status, 400);
    assert.equal(res.data.code, 'LEGACY_V1_UNSUPPORTED');
  });

  it('13. records successful, rejected, and rolled-back backup operations in both security_audit_logs and durable restore-audit.jsonl', async () => {
    const entries = readDurableAuditEntries();
    assert.ok(entries.some((e) => e.outcome === 'export_success'));
    assert.ok(entries.some((e) => e.outcome === 'export_rejected'));
    assert.ok(entries.some((e) => e.outcome === 'rejected'));
    assert.ok(entries.some((e) => e.outcome === 'rolled_back'));
    assert.ok(entries.some((e) => e.outcome === 'success'));

    const owner = await loginAs('usr-owner', '1234', '203.0.113.29');
    const logsRes = await apiRequest<{ auditLogs: Array<{ action: string; category: string }> }>(
      '/api/security/audit-logs',
      { token: owner.token }
    );
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.data.auditLogs.some((l) => l.action.includes('استعادة كاملة لقاعدة البيانات')));
  });
});
