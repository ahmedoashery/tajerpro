import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { InventoryCostingService } from '../src/server/db/inventoryCostingService.ts';

const createCostingDb = (): Database.Database => {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE products (
      id TEXT PRIMARY KEY,
      activity_id TEXT NOT NULL
    );
    CREATE TABLE activity_inventory_policies (
      activity_id TEXT PRIMARY KEY,
      valuation_method TEXT NOT NULL DEFAULT 'FIFO',
      default_issue_policy TEXT NOT NULL DEFAULT 'FIFO',
      locked_at TEXT,
      policy_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE inventory_cost_layers (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      activity_id TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_id TEXT NOT NULL,
      source_line_id TEXT,
      batch_id TEXT,
      received_at TEXT NOT NULL,
      sequence_no INTEGER NOT NULL DEFAULT 0,
      original_qty REAL NOT NULL,
      remaining_qty REAL NOT NULL,
      unit_cost REAL NOT NULL,
      original_value REAL NOT NULL,
      remaining_value REAL NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE inventory_cost_transactions (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      activity_id TEXT NOT NULL,
      movement_type TEXT NOT NULL,
      source_type TEXT NOT NULL,
      source_id TEXT NOT NULL,
      quantity_delta REAL NOT NULL,
      value_delta REAL NOT NULL,
      unit_cost REAL NOT NULL DEFAULT 0,
      actor_name TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE invoice_items (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      activity_id TEXT NOT NULL,
      quantity REAL NOT NULL,
      unit_cost_at_sale REAL NOT NULL
    );
    CREATE TABLE inventory_cost_allocations (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL,
      invoice_item_id TEXT NOT NULL,
      layer_id TEXT,
      quantity REAL NOT NULL,
      unit_cost REAL NOT NULL,
      total_cost REAL NOT NULL,
      valuation_method TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    INSERT INTO products (id, activity_id) VALUES ('p-1', 'grocery');
  `);
  return db;
};

describe('InventoryCostingService', () => {
  it('consumes FIFO layers and persists exact sale allocations', () => {
    const db = createCostingDb();
    try {
      const costing = new InventoryCostingService(db);
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'purchase_line',
        sourceId: 'purchase-line-1',
        quantity: 5,
        unitCost: 10,
        receivedAt: '2026-01-01T00:00:00.000Z',
      });
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'purchase_line',
        sourceId: 'purchase-line-2',
        quantity: 5,
        unitCost: 20,
        receivedAt: '2026-01-02T00:00:00.000Z',
      });

      const result = costing.consumeForSale({
        productId: 'p-1',
        activityId: 'grocery',
        quantity: 6,
        invoiceId: 'inv-1',
        invoiceItemId: 'item-1',
      });

      assert.equal(result.valuationMethod, 'FIFO');
      assert.equal(result.totalCost, 70);
      assert.equal(result.allocations.length, 2);
      assert.equal(result.allocations[0].quantity, 5);
      assert.equal(result.allocations[1].quantity, 1);
      assert.deepEqual(costing.getProductCostBalance('p-1'), {
        quantity: 4,
        value: 80,
        averageUnitCost: 20,
      });
    } finally {
      db.close();
    }
  });

  it('uses moving weighted average and preserves pool quantity and value', () => {
    const db = createCostingDb();
    try {
      const costing = new InventoryCostingService(db);
      costing.setActivityPolicy({
        activityId: 'grocery',
        valuationMethod: 'MOVING_AVERAGE',
        defaultIssuePolicy: 'FIFO',
      });
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'purchase_line',
        sourceId: 'purchase-line-1',
        quantity: 5,
        unitCost: 10,
        receivedAt: '2026-01-01T00:00:00.000Z',
      });
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'purchase_line',
        sourceId: 'purchase-line-2',
        quantity: 5,
        unitCost: 20,
        receivedAt: '2026-01-02T00:00:00.000Z',
      });

      const firstSale = costing.consumeForSale({
        productId: 'p-1',
        activityId: 'grocery',
        quantity: 4,
        invoiceId: 'inv-1',
        invoiceItemId: 'item-1',
      });
      assert.equal(firstSale.unitCost, 15);
      assert.equal(firstSale.totalCost, 60);
      assert.equal(firstSale.allocations.length, 1);
      assert.equal(firstSale.allocations[0].layerId, null);
      assert.deepEqual(costing.getProductCostBalance('p-1'), {
        quantity: 6,
        value: 90,
        averageUnitCost: 15,
      });

      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'purchase_line',
        sourceId: 'purchase-line-3',
        quantity: 4,
        unitCost: 30,
        receivedAt: '2026-01-03T00:00:00.000Z',
      });
      assert.equal(costing.getProductCostBalance('p-1').averageUnitCost, 21);
    } finally {
      db.close();
    }
  });

  it('restores exact FIFO cost layers when a sale is returned or edited', () => {
    const db = createCostingDb();
    try {
      const costing = new InventoryCostingService(db);
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'purchase_line',
        sourceId: 'purchase-1',
        sourceLineId: 'line-1',
        quantity: 5,
        unitCost: 10,
        receivedAt: '2026-01-01T00:00:00.000Z',
      });
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'purchase_line',
        sourceId: 'purchase-2',
        sourceLineId: 'line-2',
        quantity: 5,
        unitCost: 20,
        receivedAt: '2026-01-02T00:00:00.000Z',
      });
      db.prepare(`
        INSERT INTO invoice_items (id, invoice_id, product_id, activity_id, quantity, unit_cost_at_sale)
        VALUES ('item-1', 'inv-1', 'p-1', 'grocery', 6, 11.666667)
      `).run();
      const sale = costing.consumeForSale({
        productId: 'p-1',
        activityId: 'grocery',
        quantity: 6,
        invoiceId: 'inv-1',
        invoiceItemId: 'item-1',
      });
      costing.persistSaleAllocations(sale.allocations);
      assert.equal(costing.getProductCostBalance('p-1').quantity, 4);

      costing.restoreSaleCost('inv-1', new Map([['item-1', 6]]), 'tester', 'edit_reversal');
      assert.deepEqual(costing.getProductCostBalance('p-1'), {
        quantity: 10,
        value: 150,
        averageUnitCost: 15,
      });
    } finally {
      db.close();
    }
  });

  it('uses the configured valuation method for stock-out adjustments', () => {
    const db = createCostingDb();
    try {
      const costing = new InventoryCostingService(db);
      costing.setActivityPolicy({
        activityId: 'grocery',
        valuationMethod: 'MOVING_AVERAGE',
        defaultIssuePolicy: 'FIFO',
      });
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'opening',
        sourceId: 'opening-1',
        quantity: 3,
        unitCost: 12,
      });
      const result = costing.consumeForStockOut({
        productId: 'p-1',
        activityId: 'grocery',
        quantity: 1,
        sourceType: 'STOCK_ADJUSTMENT_DECREASE',
        sourceId: 'adjust-1',
      });
      assert.equal(result.totalCost, 12);
      assert.deepEqual(costing.getProductCostBalance('p-1'), {
        quantity: 2,
        value: 24,
        averageUnitCost: 12,
      });
    } finally {
      db.close();
    }
  });

  it('ties supplier returns to the original purchase receipt layer', () => {
    const db = createCostingDb();
    try {
      const costing = new InventoryCostingService(db);
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'purchase_line',
        sourceId: 'purchase-1',
        sourceLineId: 'line-1',
        quantity: 5,
        unitCost: 10,
      });
      const returned = costing.consumePurchaseReceiptForReturn({
        productId: 'p-1',
        activityId: 'grocery',
        purchaseId: 'purchase-1',
        purchaseItemId: 'line-1',
        quantity: 2,
        returnId: 'return-1',
      });
      assert.equal(returned?.totalCost, 20);
      assert.deepEqual(costing.getProductCostBalance('p-1'), {
        quantity: 3,
        value: 30,
        averageUnitCost: 10,
      });
      assert.throws(
        () => costing.reverseUnconsumedPurchaseReceipt({
          productId: 'p-1',
          activityId: 'grocery',
          purchaseId: 'purchase-1',
          purchaseItemId: 'line-1',
        }),
        /تم استهلاك جزء/
      );
    } finally {
      db.close();
    }
  });

  it('reverses an unconsumed purchase receipt before editing the purchase', () => {
    const db = createCostingDb();
    try {
      const costing = new InventoryCostingService(db);
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'purchase_line',
        sourceId: 'purchase-1',
        sourceLineId: 'line-1',
        quantity: 5,
        unitCost: 10,
      });
      assert.equal(costing.reverseUnconsumedPurchaseReceipt({
        productId: 'p-1',
        activityId: 'grocery',
        purchaseId: 'purchase-1',
        purchaseItemId: 'line-1',
      }), true);
      assert.deepEqual(costing.getProductCostBalance('p-1'), {
        quantity: 0,
        value: 0,
        averageUnitCost: 0,
      });
    } finally {
      db.close();
    }
  });

  it('blocks a sale when documented cost-layer quantity is insufficient', () => {
    const db = createCostingDb();
    try {
      const costing = new InventoryCostingService(db);
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'opening',
        sourceId: 'opening-p-1',
        quantity: 2,
        unitCost: 12,
      });
      assert.throws(
        () => costing.consumeForSale({
          productId: 'p-1',
          activityId: 'grocery',
          quantity: 3,
          invoiceId: 'inv-1',
          invoiceItemId: 'item-1',
        }),
        /الكمية المتاحة ذات التكلفة الموثقة/
      );
      assert.equal(costing.getProductCostBalance('p-1').quantity, 2);
    } finally {
      db.close();
    }
  });

  it('locks the activity policy after the first receipt', () => {
    const db = createCostingDb();
    try {
      const costing = new InventoryCostingService(db);
      costing.receiveStock({
        productId: 'p-1',
        activityId: 'grocery',
        sourceType: 'opening',
        sourceId: 'opening-p-1',
        quantity: 2,
        unitCost: 12,
      });
      assert.throws(
        () => costing.setActivityPolicy({
          activityId: 'grocery',
          valuationMethod: 'MOVING_AVERAGE',
          defaultIssuePolicy: 'FEFO',
        }),
        /مقفلة/
      );
    } finally {
      db.close();
    }
  });
});
