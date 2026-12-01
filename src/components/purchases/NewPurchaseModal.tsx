import { AlertTriangle, Building2, Edit3, PackageCheck, PackagePlus, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AutoReorderSupplierGroup,
  Product,
  PurchaseOrder,
  StaffUser,
  StoreActivityProfile,
  Supplier,
  TreasuryAccount,
} from '../../shared/types';
import { formatEGP, formatNum, TREASURY_TYPE_LABELS } from '../../utils/formatters';
import { QuickAddProductModal, QuickAddSupplierModal } from '../modals/QuickEntityAndSplitModals';
import { SearchableSelect } from '../ui/SearchableSelect';

export interface DraftPurchaseItem {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitCost: number;
  newSalePrice: number;
  batchCode?: string;
  expiryDate?: string;
}

const SOURCE_LABELS: Record<'cash' | 'bank_transfer' | 'credit', string> = {
  cash: 'سداد نقدي (درج/خزينة)',
  bank_transfer: 'تحويل بنكي / إنستا باي',
  credit: 'آجل بالكامل على الحساب',
};

interface NewPurchaseModalProps {
  suppliers: Supplier[];
  products: Product[];
  activeTreasuries: TreasuryAccount[];
  activeActivity?: StoreActivityProfile;
  prefillDraft: AutoReorderSupplierGroup | null;
  editingPurchase?: PurchaseOrder | null;
  currentUser: StaffUser;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onClose: () => void;
  onCreated: (purchase: PurchaseOrder, isEdit?: boolean) => void;
  onNotifyError?: (msg: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onEntityCreated?: (msg: string) => void;
}

const FALLBACK_ACTIVITY: StoreActivityProfile = {
  id: 'general',
  nameAr: 'تجارة عامة',
  subtitleAr: 'نشاط تجاري عام',
  categories: ['عام', 'مواد غذائية', 'مستلزمات'],
  defaultUnits: ['قطعة', 'كيلو', 'علبة', 'كرتونة'],
  supportsAttributes: false,
  attributeLabelAr: 'المواصفة',
};

export function NewPurchaseModal({
  suppliers,
  products,
  activeTreasuries,
  activeActivity = FALLBACK_ACTIVITY,
  prefillDraft,
  editingPurchase = null,
  currentUser,
  apiFetch,
  onClose,
  onCreated,
  onNotifyError,
  onDirtyChange,
  onEntityCreated,
}: NewPurchaseModalProps) {
  const [localCreatedSuppliers, setLocalCreatedSuppliers] = useState<Supplier[]>([]);
  const [localCreatedProducts, setLocalCreatedProducts] = useState<Product[]>([]);
  const [showQuickAddSupplier, setShowQuickAddSupplier] = useState(false);
  const [showQuickAddProduct, setShowQuickAddProduct] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const errBannerRef = useRef<HTMLDivElement>(null);

  const effectiveSuppliers = useMemo(() => {
    const map = new Map<string, Supplier>();
    for (const s of suppliers) map.set(s.id, s);
    for (const s of localCreatedSuppliers) map.set(s.id, s);
    return Array.from(map.values());
  }, [suppliers, localCreatedSuppliers]);

  const effectiveProducts = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    for (const p of localCreatedProducts) map.set(p.id, p);
    return Array.from(map.values());
  }, [products, localCreatedProducts]);

  const [supplierId, setSupplierId] = useState<string>(() => {
    if (editingPurchase) return editingPurchase.supplierId;
    if (prefillDraft && suppliers.some((s) => s.id === prefillDraft.supplierId)) {
      return prefillDraft.supplierId;
    }
    return suppliers[0]?.id || '';
  });
  const [supplierInvoiceRef, setSupplierInvoiceRef] = useState(
    () => editingPurchase?.supplierInvoiceRef || ''
  );
  const [paymentSource, setPaymentSource] = useState<'cash' | 'bank_transfer' | 'credit'>(
    () => editingPurchase?.paymentSource || 'cash'
  );
  const [treasuryId, setTreasuryId] = useState<string>(() => {
    if (editingPurchase) {
      if (editingPurchase.paymentSource === 'credit') return '';
      return editingPurchase.treasuryId || '';
    }
    const cashList = activeTreasuries.filter((t) => t.type === 'cash_drawer');
    const def = cashList.find((t) => t.isDefault) || cashList[0];
    return def?.id || '';
  });
  const [paidAmount, setPaidAmount] = useState<string>(() => {
    if (!editingPurchase || editingPurchase.paymentSource === 'credit') return '';
    if (editingPurchase.paidAmount < editingPurchase.grandTotal - 0.01) {
      return String(editingPurchase.paidAmount);
    }
    return '';
  });
  const [notes, setNotes] = useState(() => {
    if (editingPurchase) return editingPurchase.notes || '';
    return prefillDraft ? `أمر شراء تلقائي لسد النواقص — ${prefillDraft.supplierName}` : '';
  });
  const [draftItems, setDraftItems] = useState<DraftPurchaseItem[]>(() => {
    if (editingPurchase) {
      return editingPurchase.items.map((it) => {
        const matchedProd = products.find((p) => p.id === it.productId);
        return {
          productId: it.productId,
          productName: it.productName,
          unit: it.unit,
          quantity: it.quantity,
          unitCost: it.unitCost,
          newSalePrice: it.newSalePrice ?? matchedProd?.currentSalePrice ?? it.unitCost,
          batchCode: it.batchCode || '',
          expiryDate: it.expiryDate || '',
        };
      });
    }
    if (!prefillDraft) return [];
    return prefillDraft.items.map((it) => {
      const matchedProd = products.find((p) => p.id === it.productId);
      return {
        productId: it.productId,
        productName: it.productName,
        unit: it.unit,
        quantity: it.suggestedQty,
        unitCost: it.unitCost,
        newSalePrice: matchedProd?.currentSalePrice ?? it.unitCost,
        batchCode: '',
        expiryDate: '',
      };
    });
  });
  const [pickerProductId, setPickerProductId] = useState<string>(products[0]?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const showValidationError = (msg: string) => {
    setErrMsg(msg);
    onNotifyError?.(msg);
    setTimeout(() => {
      errBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 40);
  };

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        supplierId,
        supplierInvoiceRef: supplierInvoiceRef.trim(),
        paymentSource,
        treasuryId,
        paidAmount: paidAmount.trim(),
        notes: notes.trim(),
        draftItems: draftItems.map((it) => ({
          productId: it.productId,
          quantity: Number(it.quantity || 0),
          unitCost: Number(it.unitCost || 0),
          newSalePrice: Number(it.newSalePrice || 0),
          batchCode: (it.batchCode || '').trim(),
          expiryDate: (it.expiryDate || '').trim(),
        })),
      }),
    [supplierId, supplierInvoiceRef, paymentSource, treasuryId, paidAmount, notes, draftItems]
  );

  const initialSnapshotRef = useRef<string>(currentSnapshot);
  const isDirty = currentSnapshot !== initialSnapshotRef.current;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const handleRequestClose = () => {
    if (!isDirty) {
      onClose();
      return;
    }
    setConfirmDiscardOpen(true);
  };

  const matchingTreasuries = useMemo(() => {
    if (paymentSource === 'credit') return [];
    if (paymentSource === 'cash') {
      return activeTreasuries.filter((t) => t.type === 'cash_drawer');
    }
    return activeTreasuries.filter((t) => t.type !== 'cash_drawer');
  }, [activeTreasuries, paymentSource]);

  useEffect(() => {
    if (paymentSource === 'credit') {
      setTreasuryId('');
      return;
    }
    if (matchingTreasuries.length === 0) {
      setTreasuryId('');
      return;
    }
    if (!matchingTreasuries.some((t) => t.id === treasuryId)) {
      const def = matchingTreasuries.find((t) => t.isDefault) || matchingTreasuries[0];
      setTreasuryId(def.id);
    }
  }, [paymentSource, matchingTreasuries, treasuryId]);

  const draftTotal = useMemo(
    () => Number(draftItems.reduce((s, it) => s + it.quantity * it.unitCost, 0).toFixed(2)),
    [draftItems]
  );

  const negativeMarginItems = useMemo(
    () => draftItems.filter((it) => it.unitCost >= it.newSalePrice || it.newSalePrice <= 0),
    [draftItems]
  );

  const selectedTreasury = useMemo(
    () => matchingTreasuries.find((t) => t.id === treasuryId) || null,
    [matchingTreasuries, treasuryId]
  );

  const computedPaidPreview = useMemo(() => {
    if (paymentSource === 'credit') return 0;
    if (paidAmount === '') return draftTotal;
    const n = Number(paidAmount);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(draftTotal, n));
  }, [paymentSource, paidAmount, draftTotal]);

  const handleAddDraftProduct = (prodId: string, overrideProd?: Product) => {
    const prod = overrideProd || effectiveProducts.find((p) => p.id === prodId);
    if (!prod) return;
    setDraftItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === prod.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          unit: prod.unit,
          quantity: 10,
          unitCost: prod.currentCostPrice,
          newSalePrice: prod.currentSalePrice,
          batchCode: '',
          expiryDate: '',
        },
      ];
    });
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || draftItems.length === 0) {
      showValidationError('يرجى اختيار المورد وإضافة صنف واحد على الأقل.');
      return;
    }
    if (
      draftItems.some(
        (it) =>
          !Number.isFinite(it.quantity) ||
          it.quantity <= 0 ||
          !Number.isFinite(it.unitCost) ||
          it.unitCost < 0
      )
    ) {
      showValidationError('يرجى التحقق من كميات وأسعار الشراء لكل الأصناف.');
      return;
    }
    if (
      paymentSource !== 'credit' &&
      paidAmount !== '' &&
      (!Number.isFinite(Number(paidAmount)) || Number(paidAmount) < 0)
    ) {
      showValidationError('المبلغ المدفوع غير صالح.');
      return;
    }
    setSubmitting(true);
    setErrMsg(null);
    try {
      const computedPaid =
        paymentSource === 'credit'
          ? 0
          : paidAmount === ''
            ? draftTotal
            : Math.max(0, Math.min(draftTotal, Number(paidAmount)));

      const endpoint = editingPurchase ? `/api/purchases/${editingPurchase.id}` : '/api/purchases';
      const method = editingPurchase ? 'PATCH' : 'POST';

      const res = await apiFetch<{ purchase: PurchaseOrder }>(endpoint, {
        method,
        body: JSON.stringify({
          supplierId,
          supplierInvoiceRef,
          paidAmount: computedPaid,
          paymentSource,
          treasuryId: paymentSource !== 'credit' ? treasuryId || null : null,
          notes,
          actorName: currentUser.name,
          terminalName: 'شاشة المشتريات',
          items: draftItems.map((it) => ({
            productId: it.productId,
            quantity: it.quantity,
            unitCost: it.unitCost,
            newSalePrice: it.newSalePrice,
            batchCode: it.batchCode?.trim() || undefined,
            expiryDate: it.expiryDate?.trim() || undefined,
          })),
        }),
      });
      onDirtyChange?.(false);
      onCreated(res.purchase, Boolean(editingPurchase));
    } catch (err) {
      showValidationError(err instanceof Error ? err.message : 'تعذر حفظ فاتورة المشتريات');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <form
        onSubmit={handleCreatePurchase}
        className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            {editingPurchase ? (
              <Edit3 className="h-4 w-4 text-amber-600" />
            ) : (
              <PackageCheck className="h-4 w-4 text-emerald-600" />
            )}
            <span>
              {editingPurchase
                ? `تعديل فاتورة المشتريات ${editingPurchase.purchaseNumber}`
                : 'تسجيل فاتورة مشتريات وتوريد للمخزون'}
            </span>
          </h3>
          <button type="button" onClick={handleRequestClose}>
            <X className="h-4 w-4 text-slate-400" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="font-semibold text-slate-700 dark:text-slate-200">المورد</label>
              <button
                type="button"
                onClick={() => setShowQuickAddSupplier(true)}
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              >
                <Building2 className="h-3 w-3" />
                <span>+ مورد جديد</span>
              </button>
            </div>
            <SearchableSelect
              value={supplierId}
              onChange={setSupplierId}
              options={effectiveSuppliers.map((s) => ({
                value: s.id,
                label: s.name,
                sublabel: `${s.category} · رصيد: ${formatEGP(s.balanceDue)}`,
              }))}
              placeholder="اختر المورد..."
              searchPlaceholder="ابحث باسم المورد..."
            />
          </div>

          <div>
            <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-200">رقم فاتورة المورد (اختياري)</label>
            <input
              value={supplierInvoiceRef}
              onChange={(e) => setSupplierInvoiceRef(e.target.value)}
              placeholder="مثال: INV-5091"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-200">طريقة السداد</label>
            <SearchableSelect
              value={paymentSource}
              onChange={(v) => setPaymentSource(v as 'cash' | 'bank_transfer' | 'credit')}
              options={[
                { value: 'cash', label: SOURCE_LABELS.cash },
                { value: 'bank_transfer', label: SOURCE_LABELS.bank_transfer },
                { value: 'credit', label: SOURCE_LABELS.credit },
              ]}
            />
          </div>
        </div>

        {paymentSource !== 'credit' && matchingTreasuries.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-end rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
            <div>
              <label className="block font-semibold mb-1">الخزينة المسدد منها للمورد</label>
              <SearchableSelect
                value={treasuryId}
                onChange={setTreasuryId}
                options={matchingTreasuries.map((t) => ({
                  value: t.id,
                  label: t.name,
                  sublabel: `${TREASURY_TYPE_LABELS[t.type]} · الرصيد: ${formatEGP(t.currentBalance)}`,
                }))}
                searchPlaceholder="ابحث في الخزائن..."
              />
            </div>
            {selectedTreasury && (
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <div className="text-[11px] text-slate-500">رصيد الخزينة المتاح</div>
                  <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {formatEGP(selectedTreasury.currentBalance)}
                  </div>
                </div>
                <div className="text-left">
                  <div className="text-[11px] text-slate-500">الرصيد بعد السداد</div>
                  <div
                    className={`font-mono-num font-bold ${
                      selectedTreasury.currentBalance - computedPaidPreview < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatEGP(selectedTreasury.currentBalance - computedPaidPreview)}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {negativeMarginItems.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
            <div>
              <strong>تنبيه تسعير: </strong>
              يوجد {negativeMarginItems.length} صنف تكلفة شراؤه تساوي أو تتجاوز سعر البيع المحدد (
              {negativeMarginItems.map((i) => i.productName).join('، ')}). يرجى مراجعة سعر البيع قبل الاعتماد.
            </div>
          </div>
        )}

        {/* Product Line Picker */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[240px]">
              <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-200">إضافة صنف لفاتورة التوريد</label>
              <SearchableSelect
                value={pickerProductId}
                onChange={(val) => {
                  setPickerProductId(val);
                  handleAddDraftProduct(val);
                }}
                options={effectiveProducts.map((p) => ({
                  value: p.id,
                  label: p.name,
                  sublabel: `الرصيد: ${formatNum(p.stockQty)} ${p.unit} · آخر تكلفة: ${formatEGP(p.currentCostPrice)}`,
                }))}
                placeholder="ابحث وأضف صنفاً..."
                searchPlaceholder="ابحث بالاسم أو الباركود..."
              />
            </div>
            <button
              type="button"
              onClick={() => handleAddDraftProduct(pickerProductId)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>إضافة للجدول</span>
            </button>
            <button
              type="button"
              onClick={() => setShowQuickAddProduct(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              <span>+ صنف جديد</span>
            </button>
          </div>

          {draftItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              اختر الأصناف الواردة من القائمة بالأعلى لتحديد الكميات وأسعار الشراء.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-2.5 py-2">الصنف</th>
                    <th className="px-2.5 py-2">الكمية الموردة</th>
                    <th className="px-2.5 py-2">تكلفة الشراء</th>
                    <th className="px-2.5 py-2">سعر البيع الجديد</th>
                    <th className="px-2.5 py-2">كود التشغيلة</th>
                    <th className="px-2.5 py-2">تاريخ الصلاحية</th>
                    <th className="px-2.5 py-2">الإجمالي</th>
                    <th className="px-2.5 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {draftItems.map((it) => {
                    const isLoss = it.unitCost >= it.newSalePrice || it.newSalePrice <= 0;
                    const margin =
                      it.newSalePrice > 0
                        ? (((it.newSalePrice - it.unitCost) / it.newSalePrice) * 100).toFixed(0)
                        : '0';
                    return (
                      <tr key={it.productId} className={isLoss ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''}>
                        <td className="px-2.5 py-2 font-semibold text-slate-900 dark:text-white">{it.productName}</td>
                        <td className="px-2.5 py-2">
                          <input
                            type="number"
                            min={0.01}
                            step="any"
                            value={it.quantity}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((row) =>
                                  row.productId === it.productId
                                    ? { ...row, quantity: Math.max(0.01, Number(e.target.value)) }
                                    : row
                                )
                              )
                            }
                            className="w-20 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </td>
                        <td className="px-2.5 py-2">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={it.unitCost}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((row) =>
                                  row.productId === it.productId
                                    ? { ...row, unitCost: Math.max(0, Number(e.target.value)) }
                                    : row
                                )
                              )
                            }
                            className="w-24 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </td>
                        <td className="px-2.5 py-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={it.newSalePrice}
                              onChange={(e) =>
                                setDraftItems((prev) =>
                                  prev.map((row) =>
                                    row.productId === it.productId
                                      ? { ...row, newSalePrice: Math.max(0, Number(e.target.value)) }
                                      : row
                                  )
                                )
                              }
                              className="w-24 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                            <span
                              className={`font-mono-num text-[11px] font-semibold ${
                                isLoss ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
                              }`}
                            >
                              {margin}%
                            </span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2">
                          <input
                            type="text"
                            value={it.batchCode || ''}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((row) =>
                                  row.productId === it.productId
                                    ? { ...row, batchCode: e.target.value }
                                    : row
                                )
                              )
                            }
                            placeholder="LOT-..."
                            className="w-24 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </td>
                        <td className="px-2.5 py-2">
                          <input
                            type="date"
                            value={it.expiryDate || ''}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((row) =>
                                  row.productId === it.productId
                                    ? { ...row, expiryDate: e.target.value }
                                    : row
                                )
                              )
                            }
                            className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </td>
                        <td className="px-2.5 py-2 font-mono-num font-bold">
                          {formatEGP(it.quantity * it.unitCost)}
                        </td>
                        <td className="px-2.5 py-2">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) => prev.filter((r) => r.productId !== it.productId))
                            }
                            className="text-rose-600 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-slate-500">إجمالي الفاتورة</div>
            <div className="mt-1 font-mono-num text-base font-bold text-slate-900 dark:text-white">
              {formatEGP(draftTotal)}
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-200">المبلغ المدفوع للمورد الآن</label>
            <input
              type="number"
              min={0}
              max={draftTotal}
              step="0.01"
              disabled={paymentSource === 'credit'}
              value={paymentSource === 'credit' ? 0 : paidAmount === '' ? draftTotal : paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono-num text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-200">ملاحظات</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="تفاصيل الشحنة أو المندوب..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        {errMsg && (
          <div
            ref={errBannerRef}
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            <span>{errMsg}</span>
            <button type="button" onClick={() => setErrMsg(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleRequestClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={submitting || draftItems.length === 0}
            className="rounded-lg bg-emerald-600 px-6 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting
              ? 'جاري الحفظ...'
              : editingPurchase
                ? 'حفظ تعديلات فاتورة المشتريات'
                : 'اعتماد فاتورة المشتريات وتوريد المخزون'}
          </button>
        </div>
      </form>

      {confirmDiscardOpen && (
        <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 space-y-4">
            <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
              تغييرات غير محفوظة في فاتورة المشتريات
            </h4>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              قمت بتعديل بيانات في فاتورة التوريد ولم يتم حفظها بعد. هل تريد تجاهل التعديلات وإغلاق النافذة؟
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                متابعة التحرير
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  onDirtyChange?.(false);
                  onClose();
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                تجاهل التعديلات وإغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      <QuickAddSupplierModal
        open={showQuickAddSupplier}
        onClose={() => setShowQuickAddSupplier(false)}
        apiFetch={apiFetch}
        onCreated={(sup) => {
          setLocalCreatedSuppliers((prev) => [sup, ...prev.filter((s) => s.id !== sup.id)]);
          setSupplierId(sup.id);
          onEntityCreated?.(`تمت إضافة المورد (${sup.name}) وتحديده في فاتورة التوريد`);
        }}
      />

      <QuickAddProductModal
        open={showQuickAddProduct}
        onClose={() => setShowQuickAddProduct(false)}
        activeActivity={activeActivity}
        suppliers={effectiveSuppliers}
        apiFetch={apiFetch}
        onCreated={(prod) => {
          setLocalCreatedProducts((prev) => [prod, ...prev.filter((p) => p.id !== prod.id)]);
          setPickerProductId(prod.id);
          handleAddDraftProduct(prod.id, prod);
          onEntityCreated?.(`تمت إضافة الصنف (${prod.name}) وإدراجه في جدول التوريد`);
        }}
      />
    </div>
  );
}
