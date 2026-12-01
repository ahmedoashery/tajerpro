import type Database from 'better-sqlite3';
import type { InventoryCostingService } from './inventoryCostingService.ts';
import type {
  Customer,
  DataImportSummary,
  ExpenseCategory,
  PriceTier,
  Product,
  ProductImportOptions,
  StockMovement,
  StoreActivityId,
  StoreExpense,
  StoreSettings,
  Supplier,
  TreasuryAccount,
} from '../../shared/types.ts';
import {
  type BackupValidationReport,
  type BackupV2Payload,
  type EncryptedBackupEnvelope,
  type ExportBackupOptions,
  type RestoreBackupOptions,
  type RestoreBackupResult,
  BackupValidationError,
  executeAtomicFullRestore,
  executeAtomicFullRestoreAsync,
  exportFullBackup,
  exportFullBackupAsync,
  validateAndPrepareBackup,
  validateAndPrepareBackupAsync,
} from './backupService.ts';

export interface DataExchangeDeps {
  inventoryCosting: InventoryCostingService;
  getSettings: () => StoreSettings;
  getAllProducts: () => Product[];
  createProduct: (input: Record<string, unknown>) => { product: Product; movement: StockMovement };
  updateProductPriceOrInfo: (productId: string, patch: Record<string, unknown>) => unknown;
  getCustomers: () => Customer[];
  addCustomer: (input: {
    name: string;
    phone: string;
    openingBalance?: number;
    creditLimit?: number;
    defaultPriceTier?: Exclude<PriceTier, 'custom'>;
    defaultDiscountPercent?: number;
    notes?: string;
  }) => Customer;
  updateCustomer: (id: string, patch: Record<string, unknown>) => Customer;
  getSuppliers: () => Supplier[];
  addSupplier: (input: { name: string; phone: string; category: string; openingBalance?: number; notes?: string }) => Supplier;
  updateSupplier: (id: string, patch: Record<string, unknown>) => Supplier;
  getTreasuries: () => TreasuryAccount[];
  createExpense: (input: {
    title: string;
    category: ExpenseCategory;
    amount: number;
    paymentSource?: 'cash_drawer' | 'bank_instapay' | 'wallet';
    treasuryId?: string | null;
    receiptRef?: string;
    createdAt?: string;
    actorName: string;
    notes?: string;
  }) => StoreExpense;
  getBackupBaseDir: () => string;
  verifyLedgerChainIntact: () => boolean;
  onAfterRestoreCommit: () => void;
  logAudit: (input: {
    actorUserId: string;
    actorName: string;
    action: string;
    category: 'auth' | 'security' | 'settings' | 'data' | 'rbac';
    target?: string;
    details?: string;
  }) => void;
}

function pickVal(r: Record<string, unknown>, keys: string[]) {
  for (const k of keys) {
    if (r[k] !== undefined && r[k] !== null && String(r[k]).trim() !== '') return r[k];
  }
  return undefined;
}

function parseTierLabel(val: unknown): Exclude<PriceTier, 'custom'> | undefined {
  if (!val) return undefined;
  const s = String(val).trim().toLowerCase();
  if (s === 'wholesale' || s === 'جملة') return 'wholesale';
  if (s === 'half_wholesale' || s === 'نصف جملة') return 'half_wholesale';
  if (s === 'retail' || s === 'قطاعي') return 'retail';
  return undefined;
}

/**
 * DataExchangeRepository handles JSON Backup/Restore and Excel/CSV Batch Imports.
 */
export class DataExchangeRepository {
  private readonly db: Database.Database;
  private readonly deps: DataExchangeDeps;
  private restoreInProgress = false;

  constructor(db: Database.Database, deps: DataExchangeDeps) {
    this.db = db;
    this.deps = deps;
  }

  public exportBackupJson(
    options: ExportBackupOptions,
    actor: { id: string; name: string }
  ): BackupV2Payload | EncryptedBackupEnvelope {
    return exportFullBackup(this.db, options, actor, {
      ledgerChainIntact: this.deps.verifyLedgerChainIntact(),
    });
  }

  public async exportBackupJsonAsync(
    options: ExportBackupOptions,
    actor: { id: string; name: string }
  ): Promise<BackupV2Payload | EncryptedBackupEnvelope> {
    return exportFullBackupAsync(this.db, options, actor, {
      ledgerChainIntact: this.deps.verifyLedgerChainIntact(),
    });
  }

  public validateBackupJson(
    rawInput: unknown,
    options: { password?: string; recomputeLedgerChainOnCrossMachine?: boolean } = {}
  ): BackupValidationReport {
    try {
      const prepared = validateAndPrepareBackup(rawInput, options);
      return prepared.report;
    } catch (err) {
      if (err instanceof BackupValidationError) {
        return err.report;
      }
      throw err;
    }
  }

  public async validateBackupJsonAsync(
    rawInput: unknown,
    options: { password?: string; recomputeLedgerChainOnCrossMachine?: boolean } = {}
  ): Promise<BackupValidationReport> {
    try {
      const prepared = await validateAndPrepareBackupAsync(rawInput, options);
      return prepared.report;
    } catch (err) {
      if (err instanceof BackupValidationError) {
        return err.report;
      }
      throw err;
    }
  }

  public importProductsBatch(
    rows: Array<Record<string, unknown>>,
    actorName = 'استيراد Excel',
    options?: ProductImportOptions
  ): DataImportSummary {
    const settings = this.deps.getSettings();
    const duplicateMode = options?.duplicateMode === 'skip' ? 'skip' : 'update';
    const stockUpdateMode =
      options?.stockUpdateMode === 'add' || options?.stockUpdateMode === 'ignore'
        ? options.stockUpdateMode
        : 'replace';

    const summary: DataImportSummary = {
      entity: 'products',
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: [],
    };
    const existingAll = this.deps.getAllProducts();
    const byBarcode = new Map(existingAll.map((p) => [p.barcode.trim(), p]));
    const bySku = new Map(existingAll.map((p) => [p.sku.trim().toLowerCase(), p]));
    const byId = new Map(existingAll.map((p) => [p.id, p]));

    const suppliersList = this.deps.getSuppliers();
    const supplierById = new Map(suppliersList.map((s) => [s.id, s]));
    const supplierByName = new Map(suppliersList.map((s) => [s.name.trim().toLowerCase(), s]));

    const parseOptionalNum = (val: unknown): number | undefined => {
      if (val === undefined || val === null) return undefined;
      const cleaned = String(val).replace(/,/g, '').trim();
      if (!cleaned) return undefined;
      const n = Number(cleaned);
      return Number.isFinite(n) ? n : NaN;
    };

    const tx = this.db.transaction(() => {
      rows.forEach((row, idx) => {
        try {
          const idVal = String(pickVal(row, ['id']) || '').trim();
          const barcode = String(pickVal(row, ['barcode', 'الباركود', 'Barcode']) || '').trim();
          const sku = String(pickVal(row, ['sku', 'الكود', 'رمز الصنف', 'SKU']) || '').trim();
          const name = String(pickVal(row, ['name', 'الاسم', 'اسم الصنف', 'الصنف']) || '').trim();

          const matched =
            (idVal ? byId.get(idVal) : undefined) ||
            (barcode ? byBarcode.get(barcode) : undefined) ||
            (sku ? bySku.get(sku.toLowerCase()) : undefined);

          if (!matched && !name) {
            summary.skipped += 1;
            return;
          }
          const category = String(
            pickVal(row, ['category', 'القسم', 'الفئة', 'التصنيف']) || (matched ? matched.category : 'عام')
          ).trim();
          const unit = String(
            pickVal(row, ['unit', 'الوحدة']) || (matched ? matched.unit : 'قطعة')
          ).trim();
          const attributeValue = String(
            pickVal(row, ['attributeValue', 'المقاس / الصفة', 'المواصفات', 'الصفة']) ||
              (matched ? matched.attributeValue : '')
          ).trim();

          const costParsed = parseOptionalNum(
            pickVal(row, [
              'currentCostPrice',
              'costPrice',
              'سعر الشراء',
              'سعر الشراء (التكلفة)',
              'سعر التكلفة',
              'التكلفة',
              'شراء',
            ])
          );
          const saleParsed = parseOptionalNum(
            pickVal(row, [
              'currentSalePrice',
              'salePrice',
              'سعر البيع',
              'سعر البيع (قطاعي)',
              'سعر القطاعي',
              'قطاعي',
              'السعر',
            ])
          );
          const halfParsed = parseOptionalNum(
            pickVal(row, ['halfWholesalePrice', 'سعر نصف الجملة', 'سعر نصف جملة', 'نصف جملة', 'نص جملة'])
          );
          const wholeParsed = parseOptionalNum(
            pickVal(row, ['wholesalePrice', 'سعر الجملة', 'سعر جملة', 'جملة'])
          );
          const stockParsed = parseOptionalNum(
            pickVal(row, ['stockQty', 'الكمية', 'الرصيد', 'الرصيد الافتتاحي', 'المخزون'])
          );
          const minParsed = parseOptionalNum(
            pickVal(row, ['minStockAlert', 'حد الطلب', 'الحد الأدنى'])
          );
          const maxParsed = parseOptionalNum(
            pickVal(row, ['maxStockLimit', 'الحد الأقصى'])
          );

          const costPrice = costParsed ?? 0;
          const salePrice = saleParsed ?? 0;
          const stockQty = stockParsed ?? 0;
          const minAlert = minParsed ?? 5;
          const maxLimit = maxParsed ?? 60;

          const activityId = String(
            pickVal(row, ['activityId', 'النشاط']) || settings.activityId
          ) as StoreActivityId;

          const supplierRaw = String(
            pickVal(row, ['supplierId', 'supplierName', 'المورد', 'اسم المورد']) || ''
          ).trim();
          const resolvedSupplier = supplierRaw
            ? supplierById.get(supplierRaw) || supplierByName.get(supplierRaw.toLowerCase())
            : undefined;

          if (
            !Number.isFinite(salePrice) ||
            salePrice < 0 ||
            !Number.isFinite(costPrice) ||
            costPrice < 0 ||
            (halfParsed !== undefined && (!Number.isFinite(halfParsed) || halfParsed < 0)) ||
            (wholeParsed !== undefined && (!Number.isFinite(wholeParsed) || wholeParsed < 0)) ||
            !Number.isFinite(stockQty)
          ) {
            summary.errors.push(`صف ${idx + 2}: قيمة سعر أو كمية غير صالحة للصنف "${name || matched?.name || barcode || sku}"`);
            summary.skipped += 1;
            return;
          }

          if (matched) {
            if (duplicateMode === 'skip') {
              summary.skipped += 1;
              return;
            }
            this.deps.updateProductPriceOrInfo(matched.id, {
              name: name || matched.name,
              category,
              unit,
              attributeValue,
              barcode: barcode || matched.barcode,
              currentCostPrice: costParsed !== undefined && costPrice >= 0 ? costPrice : matched.currentCostPrice,
              currentSalePrice: saleParsed !== undefined && salePrice > 0 ? salePrice : matched.currentSalePrice,
              halfWholesalePrice:
                halfParsed !== undefined && halfParsed > 0 ? halfParsed : matched.halfWholesalePrice,
              wholesalePrice:
                wholeParsed !== undefined && wholeParsed > 0 ? wholeParsed : matched.wholesalePrice,
              minStockAlert: minParsed !== undefined ? Math.max(0, minAlert) : matched.minStockAlert,
              maxStockLimit: maxParsed !== undefined ? Math.max(0, maxLimit) : matched.maxStockLimit,
              reason: 'تحديث جماعي عبر ملف Excel / CSV',
              actorName,
            });
            if (sku && sku.toLowerCase() !== matched.sku.toLowerCase() && !bySku.has(sku.toLowerCase())) {
              this.db.prepare('UPDATE products SET sku = ?, updated_at = ? WHERE id = ?').run(sku, new Date().toISOString(), matched.id);
            }
            if (resolvedSupplier) {
              this.db.prepare('UPDATE products SET supplier_id = ?, updated_at = ? WHERE id = ?').run(resolvedSupplier.id, new Date().toISOString(), matched.id);
            }
            if (stockUpdateMode !== 'ignore' && stockParsed !== undefined) {
              const targetQty =
                stockUpdateMode === 'add'
                  ? Number((matched.stockQty + Math.max(0, stockQty)).toFixed(3))
                  : Math.max(0, stockQty);
              const delta = Number((targetQty - matched.stockQty).toFixed(3));
              if (Math.abs(delta) >= 0.001) {
                const trackedBatchQty = this.db.prepare(
                  'SELECT COALESCE(SUM(qty), 0) AS qty FROM product_batches WHERE product_id = ? AND qty > 0'
                ).get(matched.id) as { qty: number };
                if (Number(trackedBatchQty.qty || 0) > 0) {
                  throw new Error(`الصنف "${matched.name}" له تشغيلات مسجلة؛ لا يمكن تعديل رصيده من استيراد عام دون خريطة تشغيلات.`);
                }
                const stockNow = new Date().toISOString();
                const applyImportedStock = this.db.transaction(() => {
                  if (delta > 0) {
                    const importedCost = Number(costParsed !== undefined ? costPrice : matched.currentCostPrice);
                    if (!Number.isFinite(importedCost) || importedCost <= 0) {
                      throw new Error(`لا يمكن زيادة رصيد "${matched.name}" من ملف الاستيراد دون تكلفة موثقة موجبة.`);
                    }
                    this.deps.inventoryCosting.receiveStock({
                      productId: matched.id,
                      activityId: matched.activityId,
                      sourceType: 'excel_stock_increase',
                      sourceId: `excel:${stockNow}:${matched.id}`,
                      quantity: delta,
                      unitCost: importedCost,
                      receivedAt: stockNow,
                      actorName,
                      notes: 'زيادة مخزون عبر استيراد Excel / CSV',
                    });
                  } else {
                    this.deps.inventoryCosting.consumeForStockOut({
                      productId: matched.id,
                      activityId: matched.activityId,
                      quantity: Math.abs(delta),
                      sourceType: 'EXCEL_STOCK_DECREASE',
                      sourceId: `excel:${stockNow}:${matched.id}`,
                      actorName,
                      notes: 'خفض مخزون عبر استيراد Excel / CSV',
                      createdAt: stockNow,
                    });
                  }
                  this.db
                    .prepare('UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?')
                    .run(targetQty, stockNow, matched.id);
                });
                applyImportedStock();
              }
            }
            summary.updated += 1;
          } else {
            const created = this.deps.createProduct({
              name,
              sku: sku || undefined,
              barcode: barcode || undefined,
              category,
              unit,
              attributeValue,
              currentCostPrice: costPrice,
              currentSalePrice: salePrice,
              halfWholesalePrice:
                halfParsed !== undefined && halfParsed > 0 ? halfParsed : undefined,
              wholesalePrice:
                wholeParsed !== undefined && wholeParsed > 0 ? wholeParsed : undefined,
              stockQty: Math.max(0, stockQty),
              minStockAlert: Math.max(0, minAlert),
              maxStockLimit: Math.max(0, maxLimit),
              supplierId: resolvedSupplier?.id || null,
              actorName,
              terminalName: 'استيراد Excel / CSV',
            });
            if (activityId !== settings.activityId) {
              const activityNow = new Date().toISOString();
              this.deps.inventoryCosting.getActivityPolicy(activityId);
              this.db.transaction(() => {
                this.db
                  .prepare('UPDATE products SET activity_id = ? WHERE id = ?')
                  .run(activityId, created.product.id);
                this.db
                  .prepare('UPDATE inventory_cost_layers SET activity_id = ? WHERE product_id = ?')
                  .run(activityId, created.product.id);
                this.db
                  .prepare('UPDATE inventory_cost_transactions SET activity_id = ? WHERE product_id = ?')
                  .run(activityId, created.product.id);
                this.db.prepare(`
                  UPDATE activity_inventory_policies
                  SET locked_at = COALESCE(locked_at, ?), updated_at = ?
                  WHERE activity_id = ?
                `).run(activityNow, activityNow, activityId);
              })();
            }
            byBarcode.set(created.product.barcode, created.product);
            bySku.set(created.product.sku.toLowerCase(), created.product);
            summary.inserted += 1;
          }
        } catch (err) {
          summary.errors.push(
            `صف ${idx + 2}: ${err instanceof Error ? err.message : 'خطأ غير متوقع'}`
          );
          summary.skipped += 1;
        }
      });
    });
    tx();
    return summary;
  }

  public importCustomersBatch(rows: Array<Record<string, unknown>>): DataImportSummary {
    const summary: DataImportSummary = {
      entity: 'customers',
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: [],
    };
    const existing = this.deps.getCustomers();
    const byPhone = new Map(existing.filter((c) => c.phone).map((c) => [c.phone.trim(), c]));
    const byName = new Map(existing.map((c) => [c.name.trim(), c]));

    const parseOptionalNum = (val: unknown): number | undefined => {
      if (val === undefined || val === null) return undefined;
      const cleaned = String(val).replace(/,/g, '').trim();
      if (!cleaned) return undefined;
      const n = Number(cleaned);
      return Number.isFinite(n) ? n : NaN;
    };

    const tx = this.db.transaction(() => {
      rows.forEach((row, idx) => {
        try {
          const name = String(pickVal(row, ['name', 'الاسم', 'اسم العميل']) || '').trim();
          if (!name) {
            summary.skipped += 1;
            return;
          }
          const phone = String(
            pickVal(row, ['phone', 'الهاتف', 'رقم الهاتف', 'الموبايل']) || ''
          ).trim();
          const openingParsed = parseOptionalNum(
            pickVal(row, [
              'openingBalance',
              'الرصيد الافتتاحي',
              'رصيد أول المدة',
              'رصيد اول المدة',
              'رصيد سابق',
              'الرصيد المستحق',
              'balanceDue',
            ])
          );
          if (openingParsed !== undefined && !Number.isFinite(openingParsed)) {
            throw new Error(`قيمة الرصيد الافتتاحي غير صالحة للعميل "${name}"`);
          }
          const creditLimit = Number(pickVal(row, ['creditLimit', 'الحد الائتماني']) ?? 0);
          const defaultPriceTier = parseTierLabel(
            pickVal(row, ['defaultPriceTier', 'شريحة التسعير', 'السعر الافتراضي'])
          );
          const defaultDiscountRaw = pickVal(row, ['defaultDiscountPercent', 'نسبة الخصم الافتراضية', 'الخصم %']);
          const defaultDiscountPercent =
            defaultDiscountRaw !== undefined ? Number(defaultDiscountRaw) : undefined;
          const notes = String(pickVal(row, ['notes', 'ملاحظات']) || '').trim();
          const matched = (phone ? byPhone.get(phone) : undefined) || byName.get(name);
          if (matched) {
            const patch: Record<string, unknown> = {
              name,
              phone: phone || matched.phone,
              creditLimit,
              defaultPriceTier,
              defaultDiscountPercent,
              notes,
            };
            if (openingParsed !== undefined) {
              patch.openingBalance = openingParsed;
            }
            this.deps.updateCustomer(matched.id, patch);
            summary.updated += 1;
          } else {
            const created = this.deps.addCustomer({
              name,
              phone,
              openingBalance: openingParsed ?? 0,
              creditLimit,
              defaultPriceTier,
              defaultDiscountPercent,
              notes,
            });
            if (phone) byPhone.set(phone, created);
            byName.set(name, created);
            summary.inserted += 1;
          }
        } catch (err) {
          summary.errors.push(`صف ${idx + 2}: ${err instanceof Error ? err.message : 'خطأ'}`);
          summary.skipped += 1;
        }
      });
    });
    tx();
    return summary;
  }

  public importSuppliersBatch(rows: Array<Record<string, unknown>>): DataImportSummary {
    const summary: DataImportSummary = {
      entity: 'suppliers',
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: [],
    };
    const existing = this.deps.getSuppliers();
    const byPhone = new Map(existing.filter((s) => s.phone).map((s) => [s.phone.trim(), s]));
    const byName = new Map(existing.map((s) => [s.name.trim(), s]));

    const parseOptionalNum = (val: unknown): number | undefined => {
      if (val === undefined || val === null) return undefined;
      const cleaned = String(val).replace(/,/g, '').trim();
      if (!cleaned) return undefined;
      const n = Number(cleaned);
      return Number.isFinite(n) ? n : NaN;
    };

    const tx = this.db.transaction(() => {
      rows.forEach((row, idx) => {
        try {
          const name = String(pickVal(row, ['name', 'الاسم', 'اسم المورد']) || '').trim();
          if (!name) {
            summary.skipped += 1;
            return;
          }
          const phone = String(pickVal(row, ['phone', 'الهاتف', 'رقم الهاتف']) || '').trim();
          const category = String(
            pickVal(row, ['category', 'النشاط / التخصص', 'القسم']) || 'توريد عام'
          ).trim();
          const openingParsed = parseOptionalNum(
            pickVal(row, [
              'openingBalance',
              'الرصيد الافتتاحي',
              'رصيد أول المدة',
              'رصيد اول المدة',
              'رصيد سابق',
              'الرصيد المستحق',
              'balanceDue',
            ])
          );
          if (openingParsed !== undefined && !Number.isFinite(openingParsed)) {
            throw new Error(`قيمة الرصيد الافتتاحي غير صالحة للمورد "${name}"`);
          }
          const notes = String(pickVal(row, ['notes', 'ملاحظات']) || '').trim();
          const matched = (phone ? byPhone.get(phone) : undefined) || byName.get(name);
          if (matched) {
            const patch: Record<string, unknown> = {
              name,
              phone: phone || matched.phone,
              category,
              notes,
            };
            if (openingParsed !== undefined) {
              patch.openingBalance = openingParsed;
            }
            this.deps.updateSupplier(matched.id, patch);
            summary.updated += 1;
          } else {
            const created = this.deps.addSupplier({
              name,
              phone,
              category,
              openingBalance: openingParsed ?? 0,
              notes,
            });
            if (phone) byPhone.set(phone, created);
            byName.set(name, created);
            summary.inserted += 1;
          }
        } catch (err) {
          summary.errors.push(`صف ${idx + 2}: ${err instanceof Error ? err.message : 'خطأ'}`);
          summary.skipped += 1;
        }
      });
    });
    tx();
    return summary;
  }

  public importExpensesBatch(
    rows: Array<Record<string, unknown>>,
    actorName = 'استيراد Excel'
  ): DataImportSummary {
    const summary: DataImportSummary = {
      entity: 'expenses',
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: [],
    };

    const tx = this.db.transaction(() => {
      rows.forEach((row, idx) => {
        try {
          const title = String(pickVal(row, ['title', 'البيان', 'بند المصروف']) || '').trim();
          const amount = Number(pickVal(row, ['amount', 'المبلغ']) ?? 0);
          if (!title || !Number.isFinite(amount) || amount <= 0) {
            summary.skipped += 1;
            return;
          }
          const category = String(
            pickVal(row, ['category', 'الفئة', 'التصنيف']) || 'misc'
          ) as ExpenseCategory;
          const paymentSource = String(
            pickVal(row, ['paymentSource', 'جهة الصرف']) || 'cash_drawer'
          ) as 'cash_drawer' | 'bank_instapay' | 'wallet';
          const receiptRef = String(
            pickVal(row, ['receiptRef', 'رقم الإيصال', 'المرجع']) || ''
          ).trim();
          const createdAtRaw = pickVal(row, ['createdAt', 'التاريخ', 'تاريخ المصروف']);
          const createdAt = createdAtRaw ? String(createdAtRaw) : undefined;
          const treasuryNameRaw = String(pickVal(row, ['treasuryName', 'الخزينة']) || '').trim();
          const matchedTreasury = treasuryNameRaw
            ? this.deps.getTreasuries().find((t) => t.name === treasuryNameRaw)
            : undefined;
          const notes = String(pickVal(row, ['notes', 'ملاحظات']) || '').trim();
          this.deps.createExpense({
            title,
            category,
            amount,
            paymentSource,
            treasuryId: matchedTreasury?.id || null,
            receiptRef,
            createdAt,
            actorName,
            notes,
          });
          summary.inserted += 1;
        } catch (err) {
          summary.errors.push(`صف ${idx + 2}: ${err instanceof Error ? err.message : 'خطأ'}`);
          summary.skipped += 1;
        }
      });
    });
    tx();
    return summary;
  }

  public restoreBackupJson(
    rawInput: unknown,
    options: Omit<RestoreBackupOptions, 'backupBaseDir'> = {}
  ): RestoreBackupResult {
    if (this.restoreInProgress) {
      throw new Error('عملية استعادة أخرى قيد التنفيذ حالياً. يرجى الانتظار حتى اكتمالها.');
    }
    this.restoreInProgress = true;
    try {
      return executeAtomicFullRestore(
        this.db,
        rawInput,
        {
          ...options,
          backupBaseDir: this.deps.getBackupBaseDir(),
        },
        {
          onBeforeWriteArchive: () =>
            exportFullBackup(
              this.db,
              { mode: 'unencrypted', confirmUnencrypted: true },
              {
                id: options.actorUserId || 'system',
                name: options.actorName || 'مالك المحل',
              },
              { ledgerChainIntact: this.deps.verifyLedgerChainIntact() }
            ) as BackupV2Payload,
          onAfterCommit: () => this.deps.onAfterRestoreCommit(),
          logFailureInDb: (entry) => this.deps.logAudit(entry),
        }
      );
    } finally {
      this.restoreInProgress = false;
    }
  }

  public async restoreBackupJsonAsync(
    rawInput: unknown,
    options: Omit<RestoreBackupOptions, 'backupBaseDir'> = {}
  ): Promise<RestoreBackupResult> {
    if (this.restoreInProgress) {
      throw new Error('عملية استعادة أخرى قيد التنفيذ حالياً. يرجى الانتظار حتى اكتمالها.');
    }
    this.restoreInProgress = true;
    try {
      return await executeAtomicFullRestoreAsync(
        this.db,
        rawInput,
        {
          ...options,
          backupBaseDir: this.deps.getBackupBaseDir(),
        },
        {
          onBeforeWriteArchive: () =>
            exportFullBackup(
              this.db,
              { mode: 'unencrypted', confirmUnencrypted: true },
              {
                id: options.actorUserId || 'system',
                name: options.actorName || 'مالك المحل',
              },
              { ledgerChainIntact: this.deps.verifyLedgerChainIntact() }
            ) as BackupV2Payload,
          onAfterCommit: () => this.deps.onAfterRestoreCommit(),
          logFailureInDb: (entry) => this.deps.logAudit(entry),
        }
      );
    } finally {
      this.restoreInProgress = false;
    }
  }
}
