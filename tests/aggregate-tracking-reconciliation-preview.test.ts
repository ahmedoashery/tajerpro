import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { SchemaManager } from '../src/server/db/schemaManager.ts';
import { PurchasesAndStocktakeRepository } from '../src/server/db/purchasesAndStocktakeRepo.ts';

function createRepository() {
  const db = new Database(':memory:');
  new SchemaManager(db).initialize();
  const repo = new PurchasesAndStocktakeRepository(db, {} as never);
  return { db, repo };
}

function insertProduct(db: Database.Database, id: string, stockQty: number) {
  db.prepare(`
    INSERT INTO products (
      id, sku, barcode, name, category, unit, activity_id,
      current_cost_price, current_sale_price, stock_qty, updated_at
    ) VALUES (?, ?, ?, ?, 'General', 'piece', 'grocery', 5, 10, ?, '2026-01-01T00:00:00.000Z')
  `).run(id, `SKU-${id}`, `BAR-${id}`, `Product ${id}`, stockQty);
}

function insertCostLayer(db: Database.Database, id: string, productId: string, qty: number, unitCost = 5) {
  db.prepare(`
    INSERT INTO inventory_cost_layers (
      id, product_id, activity_id, source_type, source_id, source_line_id, batch_id,
      received_at, sequence_no, original_qty, remaining_qty, unit_cost,
      original_value, remaining_value, created_at
    ) VALUES (?, ?, 'grocery', 'test_receipt', ?, NULL, NULL,
      '2026-01-01T00:00:00.000Z', 1, ?, ?, ?, ?, ?, '2026-01-01T00:00:00.000Z')
  `).run(id, productId, id, qty, qty, unitCost, qty * unitCost, qty * unitCost);
}

describe('aggregate tracking reconciliation preview', () => {
  it('reports a reconciled legacy product as eligible without changing any data', () => {
    const { db, repo } = createRepository();
    try {
      insertProduct(db, 'eligible-product', 10);
      insertCostLayer(db, 'eligible-layer', 'eligible-product', 10);
      db.prepare(`
        INSERT INTO product_batches (
          id, product_id, product_name, batch_code, expiry_date, qty, cost_price,
          supplier_id, purchase_id, created_at
        ) VALUES ('eligible-batch', 'eligible-product', 'Product eligible', 'LOT-1', NULL, 4, 5, NULL, NULL, '2026-01-01T00:00:00.000Z')
      `).run();

      const before = {
        stock: (db.prepare('SELECT stock_qty FROM products WHERE id = ?').get('eligible-product') as { stock_qty: number }).stock_qty,
        mode: (db.prepare('SELECT inventory_tracking_mode FROM products WHERE id = ?').get('eligible-product') as { inventory_tracking_mode: string }).inventory_tracking_mode,
        batches: (db.prepare('SELECT SUM(qty) AS qty FROM product_batches WHERE product_id = ?').get('eligible-product') as { qty: number }).qty,
        layers: (db.prepare('SELECT SUM(remaining_qty) AS qty FROM inventory_cost_layers WHERE product_id = ?').get('eligible-product') as { qty: number }).qty,
      };

      const result = repo.previewAggregateTrackingTransition('eligible-product');
      assert.equal(result.readOnly, true);
      assert.deepEqual(result.summary, { total: 1, eligible: 1, blocked: 0, needsReview: 0 });
      assert.equal(result.items[0].status, 'eligible');
      assert.equal(result.items[0].batchQty, 4);
      assert.equal(result.items[0].historicalBatchAllocationCount, 0);

      const after = {
        stock: (db.prepare('SELECT stock_qty FROM products WHERE id = ?').get('eligible-product') as { stock_qty: number }).stock_qty,
        mode: (db.prepare('SELECT inventory_tracking_mode FROM products WHERE id = ?').get('eligible-product') as { inventory_tracking_mode: string }).inventory_tracking_mode,
        batches: (db.prepare('SELECT SUM(qty) AS qty FROM product_batches WHERE product_id = ?').get('eligible-product') as { qty: number }).qty,
        layers: (db.prepare('SELECT SUM(remaining_qty) AS qty FROM inventory_cost_layers WHERE product_id = ?').get('eligible-product') as { qty: number }).qty,
      };
      assert.deepEqual(after, before);
      assert.equal(after.mode, 'legacy');
    } finally {
      db.close();
    }
  });

  it('blocks products with batch overstock, missing cost coverage, or open migration issues', () => {
    const { db, repo } = createRepository();
    try {
      insertProduct(db, 'blocked-product', 3);
      insertCostLayer(db, 'blocked-layer', 'blocked-product', 2);
      db.prepare(`
        INSERT INTO product_batches (
          id, product_id, product_name, batch_code, expiry_date, qty, cost_price,
          supplier_id, purchase_id, created_at
        ) VALUES ('blocked-batch', 'blocked-product', 'Product blocked', 'LOT-2', NULL, 4, 5, NULL, NULL, '2026-01-01T00:00:00.000Z')
      `).run();
      db.prepare(`
        INSERT INTO inventory_cost_migration_issues (
          id, product_id, issue_code, expected_qty, observed_qty, details, status, created_at
        ) VALUES ('open-issue', 'blocked-product', 'TEST_ISSUE', 3, 4, 'test', 'open', '2026-01-01T00:00:00.000Z')
      `).run();

      const result = repo.previewAggregateTrackingTransition('blocked-product');
      assert.equal(result.summary.blocked, 1);
      assert.equal(result.items[0].status, 'blocked');
      assert.ok(result.items[0].reasons.some((reason) => reason.includes('التشغيلات')));
      assert.ok(result.items[0].reasons.some((reason) => reason.includes('طبقات التكلفة')));
      assert.ok(result.items[0].reasons.some((reason) => reason.includes('ترحيل تكلفة')));
    } finally {
      db.close();
    }
  });

  it('reports remaining stock without a positive cost value for manual review', () => {
    const { db, repo } = createRepository();
    try {
      insertProduct(db, 'review-product', 5);
      insertCostLayer(db, 'review-layer', 'review-product', 5, 5);
      db.prepare('UPDATE inventory_cost_layers SET remaining_value = 0 WHERE id = ?').run('review-layer');

      const result = repo.previewAggregateTrackingTransition('review-product');
      assert.equal(result.summary.needsReview, 1);
      assert.equal(result.items[0].status, 'needs_review');
      assert.ok(result.items[0].reasons.some((reason) => reason.includes('دون قيمة تكلفة موجبة')));
    } finally {
      db.close();
    }
  });

  it('blocks products referenced by an incomplete sales invoice', () => {
    const { db, repo } = createRepository();
    try {
      insertProduct(db, 'pending-product', 5);
      insertCostLayer(db, 'pending-layer', 'pending-product', 5);

      db.prepare(`
        INSERT INTO invoices (
          id, invoice_number, activity_id, created_at, cashier_name, terminal_name,
          customer_name, payment_method, subtotal, grand_total, total_cost_at_sale,
          total_profit, paid_amount, prev_hash, row_hash, status
        ) VALUES (
          'pending-invoice', 'INV-PENDING-1', 'grocery', '2026-01-02T00:00:00.000Z',
          'Cashier', 'Terminal', 'Walk-in', 'cash', 50, 50, 25, 25, 50,
          '', '', 'draft'
        )
      `).run();

      db.prepare(`
        INSERT INTO invoice_items (
          id, invoice_id, product_id, product_name, activity_id, unit, quantity,
          unit_cost_at_sale, unit_sale_price, line_total, line_profit
        ) VALUES (
          'pending-line', 'pending-invoice', 'pending-product', 'Product pending',
          'grocery', 'piece', 5, 5, 10, 50, 25
        )
      `).run();

      const result = repo.previewAggregateTrackingTransition('pending-product');
      assert.equal(result.summary.blocked, 1);
      assert.equal(result.items[0].status, 'blocked');
      assert.equal(result.items[0].pendingInvoiceCount, 1);
      assert.ok(result.items[0].reasons.some((reason) => reason.includes('فواتير بيع غير مكتملة')));
    } finally {
      db.close();
    }
  });


  it('allows zero-stock products with no cost layers and reconciled opening-stock products', () => {
    const { db, repo } = createRepository();
    try {
      insertProduct(db, 'zero-stock-product', 0);
      insertProduct(db, 'opening-stock-product', 7);
      db.prepare(`
        INSERT INTO inventory_cost_layers (
          id, product_id, activity_id, source_type, source_id, source_line_id, batch_id,
          received_at, sequence_no, original_qty, remaining_qty, unit_cost,
          original_value, remaining_value, created_at
        ) VALUES (
          'opening-layer', 'opening-stock-product', 'grocery', 'legacy_opening',
          'opening-stock-product', NULL, NULL, '2026-01-01T00:00:00.000Z', 0,
          7, 7, 4, 28, 28, '2026-01-01T00:00:00.000Z'
        )
      `).run();

      const zeroStock = repo.previewAggregateTrackingTransition('zero-stock-product');
      assert.equal(zeroStock.items[0].status, 'eligible');
      assert.equal(zeroStock.items[0].stockQty, 0);
      assert.equal(zeroStock.items[0].costLayerQty, 0);

      const openingStock = repo.previewAggregateTrackingTransition('opening-stock-product');
      assert.equal(openingStock.items[0].status, 'eligible');
      assert.equal(openingStock.items[0].stockQty, 7);
      assert.equal(openingStock.items[0].batchQty, 0);
      assert.equal(openingStock.items[0].costLayerQty, 7);
      assert.equal(openingStock.items[0].costLayerValue, 28);
    } finally {
      db.close();
    }
  });

});
