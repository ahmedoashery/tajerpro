import {
  AlertTriangle,
  Building2,
  CreditCard,
  PackagePlus,
  Plus,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type {
  Customer,
  PaymentGatewayConfig,
  PaymentMethod,
  PriceTier,
  Product,
  StoreActivityProfile,
  Supplier,
  TreasuryAccount,
} from '../../shared/types';
import { formatEGP as formatMoney } from '../../utils/formatters';

type ApiFetchFn = <T>(url: string, options?: RequestInit) => Promise<T>;

/* ============================================================================
 * 1) Quick Add Customer Modal (from Invoice / POS without losing draft)
 * ============================================================================ */
interface QuickAddCustomerModalProps {
  open: boolean;
  onClose: () => void;
  apiFetch: ApiFetchFn;
  onCreated: (customer: Customer) => void;
}

export function QuickAddCustomerModal({
  open,
  onClose,
  apiFetch,
  onCreated,
}: QuickAddCustomerModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('5000');
  const [defaultPriceTier, setDefaultPriceTier] = useState<Exclude<PriceTier, 'custom'>>('retail');
  const [defaultDiscountPercent, setDefaultDiscountPercent] = useState('0');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setPhone('');
    setOpeningBalance('0');
    setCreditLimit('5000');
    setDefaultPriceTier('retail');
    setDefaultDiscountPercent('0');
    setNotes('');
    setErr(null);
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErr('يرجى إدخال اسم العميل.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      const res = await apiFetch<{ customer: Customer }>('/api/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          openingBalance: Number(openingBalance || 0),
          creditLimit: Number(creditLimit || 0),
          defaultPriceTier,
          defaultDiscountPercent: Number(defaultDiscountPercent || 0),
          notes: notes.trim(),
        }),
      });
      onCreated(res.customer);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'تعذر إضافة العميل');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                إضافة عميل جديد سريعاً
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                يتم حفظ العميل واختياره مباشرة دون فقدان بيانات الفاتورة الحالية
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {err && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
              {err}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                اسم العميل <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: شركة النور للتجارة"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                رقم الهاتف
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                الرصيد الافتتاحي (ج.م)
              </label>
              <input
                type="number"
                step="0.01"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                الحد الائتماني (ج.م)
              </label>
              <input
                type="number"
                min="0"
                step="50"
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                شريحة التسعير الافتراضية
              </label>
              <select
                value={defaultPriceTier}
                onChange={(e) => setDefaultPriceTier(e.target.value as Exclude<PriceTier, 'custom'>)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="retail">قطاعي</option>
                <option value="half_wholesale">نصف جملة</option>
                <option value="wholesale">جملة</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                خصم افتراضي (%)
              </label>
              <input
                type="number"
                min="0"
                max="80"
                step="0.5"
                value={defaultDiscountPercent}
                onChange={(e) => setDefaultDiscountPercent(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              ملاحظات
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="عنوان / ملاحظات تعامل..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white shadow hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? 'جاري الحفظ...' : 'حفظ واختيار العميل'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2) Quick Add Supplier Modal (from Purchases / Invoice without losing draft)
 * ============================================================================ */
interface QuickAddSupplierModalProps {
  open: boolean;
  onClose: () => void;
  apiFetch: ApiFetchFn;
  onCreated: (supplier: Supplier) => void;
}

export function QuickAddSupplierModal({
  open,
  onClose,
  apiFetch,
  onCreated,
}: QuickAddSupplierModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState('توريد عام');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setPhone('');
    setCategory('توريد عام');
    setOpeningBalance('0');
    setNotes('');
    setErr(null);
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErr('يرجى إدخال اسم المورد.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      const res = await apiFetch<{ supplier: Supplier }>('/api/suppliers', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          category: category.trim() || 'توريد عام',
          openingBalance: Number(openingBalance || 0),
          notes: notes.trim(),
        }),
      });
      onCreated(res.supplier);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'تعذر إضافة المورد');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                إضافة مورد جديد سريعاً
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                يُحفظ المورد ويُحدد مباشرة في الفاتورة الحالية
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {err && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
              {err}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              اسم المورد / الشركة <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: شركة التوزيع المتحدة"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                رقم الهاتف
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="011..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                الرصيد الافتتاحي للمورد (ج.م)
              </label>
              <input
                type="number"
                step="0.01"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              التخصص / التصنيف
            </label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="ألبان / إلكترونيات / جملة..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              ملاحظات
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-amber-600 px-5 py-2 text-xs font-extrabold text-white shadow hover:bg-amber-700 disabled:opacity-60"
            >
              {submitting ? 'جاري الحفظ...' : 'حفظ واختيار المورد'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3) Quick Add Product Modal (inside Sales Invoice / POS / Purchases)
 * ============================================================================ */
interface QuickAddProductModalProps {
  open: boolean;
  onClose: () => void;
  activeActivity: StoreActivityProfile;
  suppliers: Supplier[];
  apiFetch: ApiFetchFn;
  onCreated: (product: Product) => void;
}

export function QuickAddProductModal({
  open,
  onClose,
  activeActivity,
  suppliers,
  apiFetch,
  onCreated,
}: QuickAddProductModalProps) {
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState(activeActivity.categories[0] || 'عام');
  const [unit, setUnit] = useState(activeActivity.defaultUnits[0] || 'قطعة');
  const [costPrice, setCostPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [halfWholesalePrice, setHalfWholesalePrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [stockQty, setStockQty] = useState('10');
  const [minStockAlert, setMinStockAlert] = useState('3');
  const [supplierId, setSupplierId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setBarcode('');
    setCategory(activeActivity.categories[0] || 'عام');
    setUnit(activeActivity.defaultUnits[0] || 'قطعة');
    setCostPrice('');
    setSalePrice('');
    setHalfWholesalePrice('');
    setWholesalePrice('');
    setStockQty('10');
    setMinStockAlert('3');
    setSupplierId('');
    setErr(null);
  }, [open, activeActivity]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErr('يرجى إدخال اسم الصنف.');
      return;
    }
    const cost = Number(costPrice || 0);
    const sale = Number(salePrice || 0);
    if (!Number.isFinite(cost) || cost < 0 || !Number.isFinite(sale) || sale <= 0) {
      setErr('يرجى إدخال سعر بيع وشراء صحيحين.');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      const res = await apiFetch<{ product: Product }>('/api/products', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          barcode: barcode.trim() || undefined,
          category: category.trim() || 'عام',
          unit: unit.trim() || 'قطعة',
          currentCostPrice: cost,
          currentSalePrice: sale,
          halfWholesalePrice: Number(halfWholesalePrice) > 0 ? Number(halfWholesalePrice) : undefined,
          wholesalePrice: Number(wholesalePrice) > 0 ? Number(wholesalePrice) : undefined,
          stockQty: Math.max(0, Number(stockQty || 0)),
          minStockAlert: Math.max(0, Number(minStockAlert || 0)),
          supplierId: supplierId || null,
          terminalName: 'إضافة سريعة من الفاتورة',
        }),
      });
      onCreated(res.product);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'تعذر إضافة الصنف');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                إضافة صنف جديد سريعاً
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                أضف الصنف وأدرجه مباشرة داخل الفاتورة المفتوحة دون الخروج منها
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {err && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
              {err}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                اسم الصنف <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: عصير مانجو 1 لتر"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                الباركود (اختياري)
              </label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="يُولّد تلقائياً إذا تُرك فارغاً"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                المورد (اختياري)
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="">بدون تحديد مورد</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                القسم / التصنيف
              </label>
              <input
                list="quick-product-cats"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <datalist id="quick-product-cats">
                {activeActivity.categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                الوحدة
              </label>
              <input
                list="quick-product-units"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <datalist id="quick-product-units">
                {activeActivity.defaultUnits.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                سعر الشراء / التكلفة (ج.م) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                سعر البيع قطاعي (ج.م) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                سعر نصف جملة (اختياري)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={halfWholesalePrice}
                onChange={(e) => setHalfWholesalePrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                سعر الجملة (اختياري)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={wholesalePrice}
                onChange={(e) => setWholesalePrice(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                الرصيد الافتتاحي بالمخزن
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                حد التنبيه للنواقص
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={minStockAlert}
                onChange={(e) => setMinStockAlert(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono-num text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-sky-600 px-5 py-2 text-xs font-extrabold text-white shadow hover:bg-sky-700 disabled:opacity-60"
            >
              {submitting ? 'جاري الإضافة...' : 'حفظ وإدراج بالفاتورة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ============================================================================
 * 4) Split Payment Modal (Multi-Treasury + Optional Auto-Credit for Customers)
 * ============================================================================ */
export interface SplitAllocationDraft {
  id: string;
  treasuryId: string;
  method: Exclude<PaymentMethod, 'split'>;
  amount: string;
  referenceCode: string;
}

interface SplitPaymentModalProps {
  open: boolean;
  onClose: () => void;
  totalDue: number;
  treasuries: TreasuryAccount[];
  paymentConfig: PaymentGatewayConfig;
  hasRegisteredCustomer: boolean;
  customerName?: string;
  initialAllocations: SplitAllocationDraft[];
  onConfirm: (allocations: SplitAllocationDraft[]) => void;
}

export function SplitPaymentModal({
  open,
  onClose,
  totalDue,
  treasuries,
  paymentConfig,
  hasRegisteredCustomer,
  customerName,
  initialAllocations,
  onConfirm,
}: SplitPaymentModalProps) {
  const activeTreasuries = treasuries.filter((t) => t.active);
  const [rows, setRows] = useState<SplitAllocationDraft[]>([]);

  const mapTreasuryTypeToMethod = (
    tType: TreasuryAccount['type']
  ): Exclude<PaymentMethod, 'split' | 'credit'> => {
    if (tType === 'instapay') return 'instapay';
    if (tType === 'wallet') return 'vodafone_cash';
    if (tType === 'bank_pos') return 'card';
    return 'cash';
  };

  useEffect(() => {
    if (!open) return;
    if (initialAllocations.length > 0) {
      setRows(
        initialAllocations.map((r) => ({ ...r }))
      );
      return;
    }
    const defaultCash =
      activeTreasuries.find((t) => t.type === 'cash_drawer' && t.isDefault) ||
      activeTreasuries.find((t) => t.type === 'cash_drawer') ||
      activeTreasuries[0];
    setRows([
      {
        id: 'sp-1',
        treasuryId: defaultCash?.id || '',
        method: defaultCash ? mapTreasuryTypeToMethod(defaultCash.type) : 'cash',
        amount: totalDue > 0 ? totalDue.toFixed(2) : '0',
        referenceCode: '',
      },
    ]);
  }, [open, initialAllocations, totalDue]);

  if (!open) return null;

  const allocatedTotal = Number(
    rows.reduce((s, r) => s + Math.max(0, Number(r.amount || 0)), 0).toFixed(2)
  );
  const unallocated = Number((totalDue - allocatedTotal).toFixed(2));
  const creditTotal = Number(
    rows
      .filter((r) => r.method === 'credit')
      .reduce((s, r) => s + Math.max(0, Number(r.amount || 0)), 0)
      .toFixed(2)
  );
  const cardFeeEstimate = Number(
    rows
      .filter((r) => r.method === 'card')
      .reduce(
        (s, r) => s + (Math.max(0, Number(r.amount || 0)) * (paymentConfig.cardFeePercent || 0)) / 100,
        0
      )
      .toFixed(2)
  );

  const hasCreditError = creditTotal > 0 && !hasRegisteredCustomer;
  const sumMatches = Math.abs(unallocated) <= 0.05 && totalDue >= 0;

  const addRow = () => {
    const fallbackTr =
      activeTreasuries.find((t) => !rows.some((r) => r.treasuryId === t.id)) ||
      activeTreasuries[0];
    setRows((prev) => [
      ...prev,
      {
        id: `sp-${Date.now()}-${prev.length + 1}`,
        treasuryId: fallbackTr?.id || '',
        method: fallbackTr ? mapTreasuryTypeToMethod(fallbackTr.type) : 'cash',
        amount: unallocated > 0 ? unallocated.toFixed(2) : '0',
        referenceCode: '',
      },
    ]);
  };

  const addRemainderAsCredit = () => {
    if (!hasRegisteredCustomer || unallocated <= 0.01) return;
    setRows((prev) => {
      const existingIdx = prev.findIndex((r) => r.method === 'credit');
      if (existingIdx >= 0) {
        return prev.map((r, i) =>
          i === existingIdx
            ? {
                ...r,
                amount: (Number(r.amount || 0) + unallocated).toFixed(2),
              }
            : r
        );
      }
      return [
        ...prev,
        {
          id: `sp-credit-${Date.now()}`,
          treasuryId: '',
          method: 'credit',
          amount: unallocated.toFixed(2),
          referenceCode: 'ترحيل آجل على حساب العميل',
        },
      ];
    });
  };

  const fillRowRemainder = (rowId: string) => {
    const othersSum = rows
      .filter((r) => r.id !== rowId)
      .reduce((s, r) => s + Math.max(0, Number(r.amount || 0)), 0);
    const rem = Math.max(0, Number((totalDue - othersSum).toFixed(2)));
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, amount: rem.toFixed(2) } : r))
    );
  };

  const handleConfirm = () => {
    const clean = rows.filter((r) => Number(r.amount) > 0);
    if (clean.length === 0 && totalDue > 0) return;
    if (!sumMatches || hasCreditError) return;
    onConfirm(clean);
    onClose();
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[115] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                تقسيم دفع الفاتورة وتوزيع الخزائن
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                المطلوب سداده:{' '}
                <span className="font-mono-num font-extrabold text-emerald-700 dark:text-emerald-400">
                  {formatMoney(totalDue)}
                </span>
                {hasRegisteredCustomer && customerName ? ` · العميل: ${customerName}` : ' · عميل نقدي سريع'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] space-y-2.5 overflow-y-auto pr-0.5">
          {rows.map((row, idx) => (
            <div
              key={row.id}
              className="grid grid-cols-1 items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12 dark:border-slate-700 dark:bg-slate-950/70"
            >
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  الطريقة / الخزينة #{idx + 1}
                </label>
                <select
                  value={row.method === 'credit' ? '__CREDIT__' : row.treasuryId}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__CREDIT__') {
                      setRows((prev) =>
                        prev.map((r) =>
                          r.id === row.id ? { ...r, treasuryId: '', method: 'credit' } : r
                        )
                      );
                    } else {
                      const tr = activeTreasuries.find((t) => t.id === val);
                      setRows((prev) =>
                        prev.map((r) =>
                          r.id === row.id
                            ? {
                                ...r,
                                treasuryId: val,
                                method: tr ? mapTreasuryTypeToMethod(tr.type) : 'cash',
                              }
                            : r
                        )
                      );
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {activeTreasuries.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                  {hasRegisteredCustomer && (
                    <option value="__CREDIT__">ترحيل آجل على حساب العميل</option>
                  )}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  المبلغ (ج.م)
                </label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.amount}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) =>
                          r.id === row.id ? { ...r, amount: e.target.value } : r
                        )
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono-num font-bold text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => fillRowRemainder(row.id)}
                    title="إكمال الباقي في هذا السطر"
                    className="shrink-0 rounded-xl border border-slate-200 bg-white px-2 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-slate-800"
                  >
                    الباقي
                  </button>
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  رقم المرجع / العملية (اختياري)
                </label>
                <input
                  type="text"
                  value={row.referenceCode}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((r) =>
                        r.id === row.id ? { ...r, referenceCode: e.target.value } : r
                      )
                    )
                  }
                  placeholder={row.method === 'credit' ? 'ترحيل آجل' : 'AUTH / IPA...'}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end sm:col-span-1">
                <button
                  type="button"
                  disabled={rows.length <= 1}
                  onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                  className="rounded-xl p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-30 dark:text-rose-400 dark:hover:bg-rose-950/60"
                  title="حذف السطر"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addRow}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
          >
            <Plus className="h-3.5 w-3.5" />
            إضافة خزينة / طريقة أخرى
          </button>

          {hasRegisteredCustomer && unallocated > 0.01 && (
            <button
              type="button"
              onClick={addRemainderAsCredit}
              className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
            >
              <CreditCard className="h-3.5 w-3.5" />
              ترحيل الباقي ({formatMoney(unallocated)}) آجل على {customerName || 'العميل'}
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-4 dark:border-slate-700 dark:bg-slate-950">
          <div>
            <div className="text-slate-500 dark:text-slate-400">الموزع حالياً</div>
            <div className="mt-0.5 font-mono-num text-sm font-extrabold text-slate-900 dark:text-white">
              {formatMoney(allocatedTotal)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">الفرق المتبقي</div>
            <div
              className={`mt-0.5 font-mono-num text-sm font-extrabold ${
                Math.abs(unallocated) <= 0.05
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatMoney(unallocated)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">المرحّل آجل</div>
            <div className="mt-0.5 font-mono-num text-sm font-extrabold text-amber-700 dark:text-amber-300">
              {formatMoney(creditTotal)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">عمولة البطاقة</div>
            <div className="mt-0.5 font-mono-num text-sm font-extrabold text-slate-700 dark:text-slate-200">
              {formatMoney(cardFeeEstimate)}
            </div>
          </div>
        </div>

        {hasCreditError && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            لا يمكن ترحيل أي جزء آجل لعميل نقدي سريع. اختر عميلاً مسجلاً أولاً.
          </div>
        )}

        <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={!sumMatches || hasCreditError}
            onClick={handleConfirm}
            className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white shadow hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            اعتماد تقسيم الدفع ({formatMoney(allocatedTotal)})
          </button>
        </div>
      </div>
    </div>
  );
}
