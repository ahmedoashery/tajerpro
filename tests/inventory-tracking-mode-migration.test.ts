import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { SchemaManager } from '../src/server/db/schemaManager.ts';

describe('inventory tracking mode migration', () => {
  it('adds the mode to an existing database without changing stock or creating batch records', () => {
    const db = new Database(':memory:');
    try {
      // Simulate the products table created by the previous application version.
      db.exec(`
        CREATE TABLE products (
          id TEXT PRIMARY KEY,
          sku TEXT NOT NULL,
          barcode TEXT NOT NULL,
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          unit TEXT NOT NULL,
          attribute_value TEXT NOT NULL DEFAULT '',
          activity_id TEXT NOT NULL,
          current_cost_price REAL NOT NULL,
          current_sale_price REAL NOT NULL,
          half_wholesale_price REAL NOT NULL DEFAULT 0,
          wholesale_price REAL NOT NULL DEFAULT 0,
          stock_qty REAL NOT NULL DEFAULT 0,
          min_stock_alert REAL NOT NULL DEFAULT 5,
          max_stock_limit REAL NOT NULL DEFAULT 60,
          supplier_id TEXT,
          updated_at TEXT NOT NULL
        );

        INSERT INTO products (
          id, sku, barcode, name, category, unit, attribute_value, activity_id,
          current_cost_price, current_sale_price, half_wholesale_price, wholesale_price,
          stock_qty, min_stock_alert, max_stock_limit, supplier_id, updated_at
        ) VALUES (
          'legacy-product', 'SKU-1', '6220000000000', 'Legacy product', 'General', 'piece', '',
          'grocery', 12, 20, 18, 16, 7, 2, 30, NULL, '2026-01-01T00:00:00.000Z'
        );
      `);

      const manager = new SchemaManager(db);
      manager.initialize();

      const product = db.prepare(
        'SELECT stock_qty, inventory_tracking_mode FROM products WHERE id = ?'
      ).get('legacy-product') as { stock_qty: number; inventory_tracking_mode: string };

      assert.equal(product.stock_qty, 7);
      assert.equal(product.inventory_tracking_mode, 'legacy');

      const batchCount = (db.prepare(
        'SELECT COUNT(*) AS count FROM product_batches WHERE product_id = ?'
      ).get('legacy-product') as { count: number }).count;
      assert.equal(batchCount, 0);

      const openingLayerCount = (db.prepare(
        "SELECT COUNT(*) AS count FROM inventory_cost_layers WHERE product_id = ? AND source_type = 'legacy_opening'"
      ).get('legacy-product') as { count: number }).count;
      assert.equal(openingLayerCount, 1);

      // Re-running initialization must not alter the mode or duplicate the opening layer.
      manager.initialize();

      const repeatedProduct = db.prepare(
        'SELECT stock_qty, inventory_tracking_mode FROM products WHERE id = ?'
      ).get('legacy-product') as { stock_qty: number; inventory_tracking_mode: string };
      assert.equal(repeatedProduct.stock_qty, 7);
      assert.equal(repeatedProduct.inventory_tracking_mode, 'legacy');

      const repeatedOpeningLayerCount = (db.prepare(
        "SELECT COUNT(*) AS count FROM inventory_cost_layers WHERE product_id = ? AND source_type = 'legacy_opening'"
      ).get('legacy-product') as { count: number }).count;
      assert.equal(repeatedOpeningLayerCount, 1);
    } finally {
      db.close();
    }
  });
});
