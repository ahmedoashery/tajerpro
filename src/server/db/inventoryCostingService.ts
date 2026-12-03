import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  ActivityInventoryPolicy,
  InventoryCostAllocation,
  InventoryValuationMethod,
  StoreActivityId,
} from '../../shared/types.ts';

type CostLayerRow = {
  id: string;
  product_id: string;
  activity_id: string;
  source_type: string;
  source_id: string;
  source_line_id: string | null;
  batch_id: string | null;
  received_at: string;
  sequence_no: number;
  original_qty: number;
  remaining_qty: number;
  unit_cost: number;
  original_value: number;
  remaining_value: number;
};

export interface ReceiveInventoryCostInput {
  productId: string;
  activityId: StoreActivityId;
  sourceType: string;
  sourceId: string;
  sourceLineId?: string | null;
  batchId?: string | null;
  quantity: number;
  unitCost: number;
  receivedAt?: string;
  actorName?: string;
  notes?: string;
}

export interface ConsumeInventoryCostInput {
  productId: string;
  activityId: StoreActivityId;
  quantity: number;
  invoiceId: string;
  invoiceItemId: string;
  actorName?: string;
  createdAt?: string;
}

export interface InventoryCostConsumption {
  valuationMethod: InventoryValuationMethod;
  quantity: number;
  unitCost: number;
  totalCost: number;
  allocations: InventoryCostAllocation[];
}

const COST_SCALE = 6;
const roundCost = (value: number): number => Number(value.toFixed(COST_SCALE));
const makeId = (prefix: string): string => `${prefix}-${crypto.randomBytes(10).toString('hex')}`;

/**
 * Inventory valuation engine.
 *
 * Callers must execute receive/consume/return operations inside the same
 * better-sqlite3 transaction as their stock, invoice, batch, and payment writes.
 * This service deliberately does not open nested transactions.
 */
export class InventoryCostingService {
  private readonly db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  public getActivityPolicy(activityId: StoreActivityId): ActivityInventoryPolicy {
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT OR IGNORE INTO activity_inventory_policies
        (activity_id, valuation_method, default_issue_policy, locked_at, policy_version, created_at, updated_at)
      VALUES (?, 'FIFO', 'FEFO', NULL, 1, ?, ?)
    `).run(activityId, now, now);

    const row = this.db.prepare(
      'SELECT * FROM activity_inventory_policies WHERE activity_id = ?'
    ).get(activityId) as {
      activity_id: string;
      valuation_method: InventoryValuationMethod;
      default_issue_policy: 'FEFO' | 'FIFO' | 'MANUAL';
      locked_at: string | null;
      policy_version: number;
      created_at: string;
      updated_at: string;
    };

    return {
      activityId: row.activity_id as StoreActivityId,
      valuationMethod: row.valuation_method,
      defaultIssuePolicy: row.default_issue_policy,
      lockedAt: row.locked_at,
      policyVersion: Number(row.policy_version),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public setActivityPolicy(input: {
    activityId: StoreActivityId;
    valuationMethod: InventoryValuationMethod;
    defaultIssuePolicy: 'FEFO' | 'FIFO' | 'MANUAL';
  }): ActivityInventoryPolicy {
    const current = this.getActivityPolicy(input.activityId);
    if (current.lockedAt) {
      throw new Error('سياسة تقييم المخزون مقفلة: لا يمكن تغيير طريقة تقييم المخزون بعد بدء الحركات. يلزم إجراء تحويل معتمد.');
    }

    const hasPostedMovement = Boolean(this.db.prepare(`
      SELECT 1 FROM inventory_cost_transactions
      WHERE activity_id = ? LIMIT 1
    `).get(input.activityId));

    if (hasPostedMovement) {
      throw new Error('طريقة تقييم المخزون مقفلة لوجود حركات مخزنية سابقة.');
    }

    const now = new Date().toISOString();
    this.db.prepare(`
      UPDATE activity_inventory_policies
      SET valuation_method = ?, default_issue_policy = ?,
          locked_at = CASE WHEN ? THEN COALESCE(locked_at, ?) ELSE locked_at END,
          policy_version = policy_version + 1, updated_at = ?
      WHERE activity_id = ?
    `).run(
      input.valuationMethod,
      input.defaultIssuePolicy,
      hasPostedMovement ? 1 : 0,
      now,
      now,
      input.activityId
    );

    return this.getActivityPolicy(input.activityId);
  }

  public receiveStock(input: ReceiveInventoryCostInput): string {
    const quantity = Number(input.quantity);
    const unitCost = Number(input.unitCost);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error('كمية الوارد لإنشاء طبقة التكلفة يجب أن تكون أكبر من صفر.');
    }
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      throw new Error('تكلفة الوارد غير صالحة.');
    }

    const product = this.db.prepare(
      'SELECT id, activity_id FROM products WHERE id = ?'
    ).get(input.productId) as { id: string; activity_id: string } | undefined;
    if (!product) throw new Error('الصنف غير موجود.');
    if (product.activity_id !== input.activityId) {
      throw new Error('النشاط التجاري للصنف لا يطابق نشاط طبقة التكلفة.');
    }

    const policy = this.getActivityPolicy(input.activityId);
    const now = input.receivedAt || new Date().toISOString();
    const id = makeId('icl');
    const value = roundCost(quantity * unitCost);

    this.db.prepare(`
      INSERT INTO inventory_cost_layers (
        id, product_id, activity_id, source_type, source_id, source_line_id, batch_id,
        received_at, sequence_no, original_qty, remaining_qty, unit_cost,
        original_value, remaining_value, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE((
        SELECT MAX(sequence_no) + 1 FROM inventory_cost_layers WHERE product_id = ?
      ), 1), ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.productId,
      input.activityId,
      input.sourceType,
      input.sourceId,
      input.sourceLineId || null,
      input.batchId || null,
      now,
      input.productId,
      quantity,
      quantity,
      unitCost,
      value,
      value,
      now
    );

    this.db.prepare(`
      INSERT INTO inventory_cost_transactions (
        id, product_id, activity_id, movement_type, source_type, source_id,
        quantity_delta, value_delta, unit_cost, actor_name, notes, created_at
      ) VALUES (?, ?, ?, 'RECEIPT', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      makeId('ict'),
      input.productId,
      input.activityId,
      input.sourceType,
      input.sourceId,
      quantity,
      value,
      unitCost,
      input.actorName || '',
      input.notes || '',
      now
    );
    this.db.prepare(`
      UPDATE activity_inventory_policies
      SET locked_at = COALESCE(locked_at, ?), updated_at = ?
      WHERE activity_id = ?
    `).run(now, now, input.activityId);

    return id;
  }

  public consumeForSale(input: ConsumeInventoryCostInput): InventoryCostConsumption {
    const quantity = Number(input.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error('كمية الصرف لحساب التكلفة غير صالحة.');
    }

    const policy = this.getActivityPolicy(input.activityId);
    const layers = this.db.prepare(`
      SELECT * FROM inventory_cost_layers
      WHERE product_id = ? AND activity_id = ? AND remaining_qty > 0.0000001
      ORDER BY received_at ASC, sequence_no ASC, id ASC
    `).all(input.productId, input.activityId) as CostLayerRow[];

    const availableQty = roundCost(layers.reduce((sum, layer) => sum + Number(layer.remaining_qty), 0));
    const availableValue = roundCost(layers.reduce((sum, layer) => sum + Number(layer.remaining_value), 0));
    if (availableQty + 0.0000001 < quantity) {
      throw new Error(
        `لا يمكن اعتماد البيع: الكمية المتاحة ذات التكلفة الموثقة ${availableQty} أقل من الكمية المطلوبة ${quantity}. راجع المخزون الافتتاحي وطبقات التكلفة.`
      );
    }

    const now = input.createdAt || new Date().toISOString();
    const allocations: InventoryCostAllocation[] = [];
    let totalCost = 0;
    let unitCost = 0;

    if (policy.valuationMethod === 'FIFO') {
      let remaining = quantity;
      const updateLayer = this.db.prepare(`
        UPDATE inventory_cost_layers
        SET remaining_qty = ?, remaining_value = ?
        WHERE id = ?
      `);
      for (const layer of layers) {
        if (remaining <= 0.0000001) break;
        const take = Math.min(remaining, Number(layer.remaining_qty));
        const cost = roundCost(take * Number(layer.unit_cost));
        const nextQty = roundCost(Number(layer.remaining_qty) - take);
        const nextValue = roundCost(Math.max(0, Number(layer.remaining_value) - cost));
        updateLayer.run(nextQty, nextValue, layer.id);
        allocations.push({
          id: makeId('ica'),
          invoiceId: input.invoiceId,
          invoiceItemId: input.invoiceItemId,
          layerId: layer.id,
          quantity: take,
          unitCost: Number(layer.unit_cost),
          totalCost: cost,
          valuationMethod: 'FIFO',
          createdAt: now,
        });
        totalCost = roundCost(totalCost + cost);
        remaining = roundCost(remaining - take);
      }

      if (remaining > 0.0000001) {
        throw new Error('تعذر استهلاك طبقات التكلفة بالكامل؛ تم إلغاء العملية.');
      }
      unitCost = roundCost(totalCost / quantity);
    } else {
      if (availableQty <= 0) throw new Error('لا توجد تكلفة مخزون متاحة.');
      unitCost = roundCost(availableValue / availableQty);
      totalCost = roundCost(unitCost * quantity);

      // Reduce the cost pool proportionally while preserving the weighted average.
      let qtyLeft = quantity;
      let valueLeft = totalCost;
      const updateLayer = this.db.prepare(`
        UPDATE inventory_cost_layers
        SET remaining_qty = ?, remaining_value = ?
        WHERE id = ?
      `);
      for (let index = 0; index < layers.length; index += 1) {
        const layer = layers[index];
        const isLast = index === layers.length - 1;
        const take = isLast
          ? qtyLeft
          : roundCost(quantity * (Number(layer.remaining_qty) / availableQty));
        const boundedTake = Math.min(Number(layer.remaining_qty), Math.max(0, take));
        const valueTake = isLast
          ? valueLeft
          : roundCost(Number(layer.remaining_value) * (boundedTake / Number(layer.remaining_qty)));
        updateLayer.run(
          roundCost(Number(layer.remaining_qty) - boundedTake),
          roundCost(Math.max(0, Number(layer.remaining_value) - valueTake)),
          layer.id
        );
        qtyLeft = roundCost(qtyLeft - boundedTake);
        valueLeft = roundCost(valueLeft - valueTake);
      }

      const allocationId = makeId('ica');
      allocations.push({
        id: allocationId,
        invoiceId: input.invoiceId,
        invoiceItemId: input.invoiceItemId,
        layerId: null,
        quantity,
        unitCost,
        totalCost,
        valuationMethod: 'MOVING_AVERAGE',
        createdAt: now,
      });
    }

    this.db.prepare(`
      INSERT INTO inventory_cost_transactions (
        id, product_id, activity_id, movement_type, source_type, source_id,
        quantity_delta, value_delta, unit_cost, actor_name, notes, created_at
      ) VALUES (?, ?, ?, 'SALE_ISSUE', 'invoice', ?, ?, ?, ?, ?, '', ?)
    `).run(
      makeId('ict'),
      input.productId,
      input.activityId,
      input.invoiceId,
      -quantity,
      -totalCost,
      unitCost,
      input.actorName || '',
      now
    );
    this.db.prepare(`
      UPDATE activity_inventory_policies
      SET locked_at = COALESCE(locked_at, ?), updated_at = ?
      WHERE activity_id = ?
    `).run(now, now, input.activityId);

    return {
      valuationMethod: policy.valuationMethod,
      quantity,
      unitCost,
      totalCost,
      allocations,
    };
  }

  public consumePurchaseReceiptForReturn(input: {
    productId: string;
    activityId: StoreActivityId;
    purchaseId: string;
    purchaseItemId: string;
    quantity: number;
    returnId: string;
    actorName?: string;
    createdAt?: string;
  }): { totalCost: number; unitCost: number } | null {
    const quantity = Number(input.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error('كمية مرتجع المورد غير صالحة.');
    }
    const layer = this.db.prepare(`
      SELECT id, remaining_qty, remaining_value, unit_cost
      FROM inventory_cost_layers
      WHERE product_id = ? AND source_type = 'purchase_line'
        AND source_id = ? AND source_line_id = ?
      LIMIT 1
    `).get(input.productId, input.purchaseId, input.purchaseItemId) as {
      id: string;
      remaining_qty: number;
      remaining_value: number;
      unit_cost: number;
    } | undefined;
    if (!layer) return null;
    if (Number(layer.remaining_qty) + 0.0001 < quantity) {
      throw new Error('لا يمكن إرجاع الكمية للمورد من هذه الفاتورة: جزء من توريدها تم صرفه أو بيعه بالفعل.');
    }

    const policy = this.getActivityPolicy(input.activityId);
    const carryingUnitCost = policy.valuationMethod === 'FIFO'
      ? Number(layer.unit_cost)
      : Number(layer.remaining_qty) > 0
        ? Number(layer.remaining_value) / Number(layer.remaining_qty)
        : Number(layer.unit_cost);
    const totalCost = roundCost(quantity * carryingUnitCost);
    const nextQty = roundCost(Number(layer.remaining_qty) - quantity);
    const nextValue = roundCost(Math.max(0, Number(layer.remaining_value) - totalCost));
    const now = input.createdAt || new Date().toISOString();
    this.db.prepare(`
      UPDATE inventory_cost_layers
      SET remaining_qty = ?, remaining_value = ?
      WHERE id = ?
    `).run(nextQty, nextValue, layer.id);
    this.db.prepare(`
      INSERT INTO inventory_cost_transactions (
        id, product_id, activity_id, movement_type, source_type, source_id,
        quantity_delta, value_delta, unit_cost, actor_name, notes, created_at
      ) VALUES (?, ?, ?, 'PURCHASE_RETURN', 'purchase_return', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      makeId('ict'),
      input.productId,
      input.activityId,
      `${input.returnId}:${input.purchaseItemId}`,
      -quantity,
      -totalCost,
      carryingUnitCost,
      input.actorName || '',
      'مرتجع مرتبط بطبقة التوريد الأصلية',
      now
    );
    return { totalCost, unitCost: carryingUnitCost };
  }

  public reverseUnconsumedPurchaseReceipt(input: {
    productId: string;
    activityId: StoreActivityId;
    purchaseId: string;
    purchaseItemId: string;
    actorName?: string;
    createdAt?: string;
  }): boolean {
    const layer = this.db.prepare(`
      SELECT id, original_qty, remaining_qty, unit_cost, remaining_value
      FROM inventory_cost_layers
      WHERE product_id = ? AND source_type = 'purchase_line'
        AND source_id = ? AND source_line_id = ?
      LIMIT 1
    `).get(input.productId, input.purchaseId, input.purchaseItemId) as {
      id: string;
      original_qty: number;
      remaining_qty: number;
      unit_cost: number;
      remaining_value: number;
    } | undefined;
    if (!layer) return false;
    if (Number(layer.remaining_qty) + 0.0001 < Number(layer.original_qty)) {
      throw new Error('لا يمكن تعديل فاتورة التوريد: تم استهلاك جزء من طبقة تكلفة هذا الصنف. استخدم مرتجع مشتريات أو تسوية معتمدة بدلاً من تعديل المصدر التاريخي.');
    }

    const now = input.createdAt || new Date().toISOString();
    const qty = Number(layer.remaining_qty);
    const value = Number(layer.remaining_value);
    this.db.prepare(`
      UPDATE inventory_cost_layers
      SET remaining_qty = 0, remaining_value = 0
      WHERE id = ?
    `).run(layer.id);
    this.db.prepare(`
      INSERT INTO inventory_cost_transactions (
        id, product_id, activity_id, movement_type, source_type, source_id,
        quantity_delta, value_delta, unit_cost, actor_name, notes, created_at
      ) VALUES (?, ?, ?, 'PURCHASE_EDIT_REVERSAL', 'purchase_edit', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      makeId('ict'),
      input.productId,
      input.activityId,
      `${input.purchaseId}:${input.purchaseItemId}`,
      -qty,
      -value,
      Number(layer.unit_cost),
      input.actorName || '',
      'عكس طبقة توريد غير مستهلكة بسبب تعديل فاتورة المشتريات',
      now
    );
    return true;
  }

  public consumeForStockOut(input: {
    productId: string;
    activityId: StoreActivityId;
    quantity: number;
    sourceType: string;
    sourceId: string;
    actorName?: string;
    notes?: string;
    createdAt?: string;
  }): { quantity: number; unitCost: number; totalCost: number; valuationMethod: InventoryValuationMethod } {
    const quantity = Number(input.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error('كمية الصرف المخزني غير صالحة.');
    }
    const policy = this.getActivityPolicy(input.activityId);
    const layers = this.db.prepare(`
      SELECT * FROM inventory_cost_layers
      WHERE product_id = ? AND activity_id = ? AND remaining_qty > 0.0000001
      ORDER BY received_at ASC, sequence_no ASC, id ASC
    `).all(input.productId, input.activityId) as CostLayerRow[];
    const availableQty = roundCost(layers.reduce((sum, layer) => sum + Number(layer.remaining_qty), 0));
    const availableValue = roundCost(layers.reduce((sum, layer) => sum + Number(layer.remaining_value), 0));
    if (availableQty + 0.0000001 < quantity) {
      throw new Error(`لا يمكن اعتماد الصرف: الرصيد ذو التكلفة الموثقة (${availableQty}) أقل من الكمية المطلوبة (${quantity}).`);
    }

    const now = input.createdAt || new Date().toISOString();
    let totalCost = 0;
    let unitCost = 0;
    if (policy.valuationMethod === 'FIFO') {
      let remaining = quantity;
      for (const layer of layers) {
        if (remaining <= 0.0000001) break;
        const take = Math.min(remaining, Number(layer.remaining_qty));
        const value = roundCost(take * Number(layer.unit_cost));
        this.db.prepare(`
          UPDATE inventory_cost_layers
          SET remaining_qty = ?, remaining_value = ?
          WHERE id = ?
        `).run(
          roundCost(Number(layer.remaining_qty) - take),
          roundCost(Math.max(0, Number(layer.remaining_value) - value)),
          layer.id
        );
        totalCost = roundCost(totalCost + value);
        remaining = roundCost(remaining - take);
      }
      if (remaining > 0.0000001) throw new Error('تعذر استهلاك طبقات التكلفة بالكامل.');
      unitCost = roundCost(totalCost / quantity);
    } else {
      unitCost = roundCost(availableValue / availableQty);
      totalCost = roundCost(unitCost * quantity);
      let qtyLeft = quantity;
      let valueLeft = totalCost;
      for (let index = 0; index < layers.length; index += 1) {
        const layer = layers[index];
        const isLast = index === layers.length - 1;
        const take = isLast
          ? qtyLeft
          : roundCost(quantity * (Number(layer.remaining_qty) / availableQty));
        const boundedTake = Math.min(Number(layer.remaining_qty), Math.max(0, take));
        const valueTake = isLast
          ? valueLeft
          : roundCost(Number(layer.remaining_value) * (boundedTake / Number(layer.remaining_qty)));
        this.db.prepare(`
          UPDATE inventory_cost_layers
          SET remaining_qty = ?, remaining_value = ?
          WHERE id = ?
        `).run(
          roundCost(Number(layer.remaining_qty) - boundedTake),
          roundCost(Math.max(0, Number(layer.remaining_value) - valueTake)),
          layer.id
        );
        qtyLeft = roundCost(qtyLeft - boundedTake);
        valueLeft = roundCost(valueLeft - valueTake);
      }
    }

    this.db.prepare(`
      INSERT INTO inventory_cost_transactions (
        id, product_id, activity_id, movement_type, source_type, source_id,
        quantity_delta, value_delta, unit_cost, actor_name, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      makeId('ict'),
      input.productId,
      input.activityId,
      input.sourceType,
      input.sourceType,
      input.sourceId,
      -quantity,
      -totalCost,
      unitCost,
      input.actorName || '',
      input.notes || '',
      now
    );

    this.db.prepare(`
      UPDATE activity_inventory_policies
      SET locked_at = COALESCE(locked_at, ?), updated_at = ?
      WHERE activity_id = ?
    `).run(now, now, input.activityId);

    return { quantity, unitCost, totalCost, valuationMethod: policy.valuationMethod };
  }

  public restoreSaleCost(
    invoiceId: string,
    quantitiesByItem: Map<string, number>,
    actorName: string,
    sourceTag: 'edit_reversal' | 'customer_return'
  ): void {
    const items = this.db.prepare(`
      SELECT id, product_id, activity_id, quantity, unit_cost_at_sale
      FROM invoice_items WHERE invoice_id = ?
    `).all(invoiceId) as Array<{
      id: string;
      product_id: string;
      activity_id: string;
      quantity: number;
      unit_cost_at_sale: number;
    }>;

    for (const item of items) {
      const restoreQty = Number(quantitiesByItem.get(item.id) || 0);
      if (restoreQty <= 0.0000001) continue;
      const originalQty = Number(item.quantity);
      if (restoreQty > originalQty + 0.0001) {
        throw new Error('كمية عكس تكلفة البيع تتجاوز كمية بند الفاتورة.');
      }

      const allocations = this.db.prepare(`
        SELECT layer_id, quantity, unit_cost, total_cost, valuation_method
        FROM inventory_cost_allocations
        WHERE invoice_item_id = ?
        ORDER BY rowid ASC
      `).all(item.id) as Array<{
        layer_id: string | null;
        quantity: number;
        unit_cost: number;
        total_cost: number;
        valuation_method: InventoryValuationMethod;
      }>;

      const ratio = restoreQty / originalQty;
      let restoredValue = 0;
      if (allocations.length > 0 && allocations[0].valuation_method === 'FIFO') {
        for (const allocation of allocations) {
          const qty = roundCost(Number(allocation.quantity) * ratio);
          const value = roundCost(Number(allocation.total_cost) * ratio);
          if (qty <= 0) continue;
          if (!allocation.layer_id) throw new Error('طبقة تكلفة FIFO الأصلية غير محددة؛ تعذر عكس التكلفة بأمان.');
          const layer = this.db.prepare(
            'SELECT remaining_qty, remaining_value FROM inventory_cost_layers WHERE id = ?'
          ).get(allocation.layer_id) as { remaining_qty: number; remaining_value: number } | undefined;
          if (!layer) throw new Error('طبقة التكلفة الأصلية غير موجودة؛ تم إلغاء عكس الفاتورة.');
          this.db.prepare(`
            UPDATE inventory_cost_layers
            SET remaining_qty = ?, remaining_value = ?
            WHERE id = ?
          `).run(
            roundCost(Number(layer.remaining_qty) + qty),
            roundCost(Number(layer.remaining_value) + value),
            allocation.layer_id
          );
          restoredValue = roundCost(restoredValue + value);
        }
      } else {
        const unitCost = allocations.length > 0
          ? Number(allocations[0].unit_cost)
          : Number(item.unit_cost_at_sale || 0);
        restoredValue = roundCost(restoreQty * unitCost);
        const now = new Date().toISOString();
        this.db.prepare(`
          INSERT INTO inventory_cost_layers (
            id, product_id, activity_id, source_type, source_id, source_line_id, batch_id,
            received_at, sequence_no, original_qty, remaining_qty, unit_cost,
            original_value, remaining_value, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 0, ?, ?, ?, ?, ?, ?)
        `).run(
          makeId('icl'),
          item.product_id,
          item.activity_id,
          allocations.length > 0 ? 'sale_return_average' : 'legacy_sale_reversal',
          `${invoiceId}:${item.id}:${sourceTag}:${makeId('src')}`,
          item.id,
          now,
          restoreQty,
          restoreQty,
          unitCost,
          restoredValue,
          restoredValue,
          now
        );
      }

      const now = new Date().toISOString();
      this.db.prepare(`
        INSERT INTO inventory_cost_transactions (
          id, product_id, activity_id, movement_type, source_type, source_id,
          quantity_delta, value_delta, unit_cost, actor_name, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        makeId('ict'),
        item.product_id,
        item.activity_id,
        sourceTag === 'customer_return' ? 'SALE_RETURN' : 'SALE_EDIT_REVERSAL',
        'invoice',
        invoiceId,
        restoreQty,
        restoredValue,
        restoreQty > 0 ? roundCost(restoredValue / restoreQty) : 0,
        actorName,
        sourceTag === 'customer_return' ? 'إعادة تكلفة بضاعة مرتجعة بالتكلفة الأصلية' : 'عكس تخصيص تكلفة فاتورة معدلة',
        now
      );
    }
  }

  public persistSaleAllocations(allocations: InventoryCostAllocation[]): void {
    const insert = this.db.prepare(`
      INSERT INTO inventory_cost_allocations
        (id, invoice_id, invoice_item_id, layer_id, quantity, unit_cost, total_cost, valuation_method, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const allocation of allocations) {
      insert.run(
        allocation.id,
        allocation.invoiceId,
        allocation.invoiceItemId,
        allocation.layerId,
        allocation.quantity,
        allocation.unitCost,
        allocation.totalCost,
        allocation.valuationMethod,
        allocation.createdAt
      );
    }
  }

  public getProductCostBalance(productId: string): { quantity: number; value: number; averageUnitCost: number } {
    const row = this.db.prepare(`
      SELECT COALESCE(SUM(remaining_qty), 0) AS quantity,
             COALESCE(SUM(remaining_value), 0) AS value
      FROM inventory_cost_layers
      WHERE product_id = ?
    `).get(productId) as { quantity: number; value: number };
    const quantity = roundCost(Number(row.quantity || 0));
    const value = roundCost(Number(row.value || 0));
    return {
      quantity,
      value,
      averageUnitCost: quantity > 0 ? roundCost(value / quantity) : 0,
    };
  }
}
