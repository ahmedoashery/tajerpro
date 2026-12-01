import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Columns3, Package, Search, X } from 'lucide-react';
import type { Product } from '../../shared/types';
import { formatEGP, formatNum } from '../../utils/formatters';

interface ItemInquiryTabProps {
  products: Product[];
  canViewProfits: boolean;
}

type ColumnKey =
  | 'sku' | 'barcode' | 'category' | 'unit' | 'attributeValue'
  | 'stockQty' | 'minStockAlert' | 'maxStockLimit'
  | 'currentSalePrice' | 'halfWholesalePrice' | 'wholesalePrice' | 'currentCostPrice';

const COLUMN_DEFS: Array<{ key: ColumnKey; label: string; private?: boolean }> = [
  { key: 'sku', label: 'كود الصنف' },
  { key: 'barcode', label: 'الباركود' },
  { key: 'category', label: 'التصنيف' },
  { key: 'unit', label: 'الوحدة' },
  { key: 'attributeValue', label: 'المواصفة' },
  { key: 'stockQty', label: 'الرصيد الحالي' },
  { key: 'minStockAlert', label: 'حد التنبيه' },
  { key: 'maxStockLimit', label: 'الحد الأقصى' },
  { key: 'currentSalePrice', label: 'سعر البيع' },
  { key: 'halfWholesalePrice', label: 'نصف جملة' },
  { key: 'wholesalePrice', label: 'سعر الجملة' },
  { key: 'currentCostPrice', label: 'التكلفة', private: true },
];

const STORAGE_KEY = 'tajirpro_item_inquiry_columns_v1';
const DEFAULT_COLUMNS: ColumnKey[] = [
  'sku', 'barcode', 'category', 'unit', 'stockQty', 'currentSalePrice', 'wholesalePrice',
];

export function ItemInquiryTab({ products, canViewProfits }: ItemInquiryTabProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState<ColumnKey[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed)) {
        return parsed.filter((key): key is ColumnKey =>
          COLUMN_DEFS.some((column) => column.key === key)
        );
      }
    } catch {
      // Use safe defaults when browser storage is unavailable or invalid.
    }
    return DEFAULT_COLUMNS;
  });
  const [sort, setSort] = useState<{ key: ColumnKey | 'name'; direction: 'asc' | 'desc' }>({
    key: 'name',
    direction: 'asc',
  });

  const categories = useMemo(
    () => [...new Set(products.map((product) => product.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar')),
    [products]
  );
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return products
      .filter((product) => category === 'all' || product.category === category)
      .filter((product) => !query || [
        product.name, product.sku, product.barcode, product.category, product.unit, product.attributeValue,
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)))
      .sort((a, b) => {
        const left = sort.key === 'name' ? a.name : a[sort.key];
        const right = sort.key === 'name' ? b.name : b[sort.key];
        const comparison = typeof left === 'number' && typeof right === 'number'
          ? left - right
          : String(left ?? '').localeCompare(String(right ?? ''), 'ar', { numeric: true });
        return sort.direction === 'asc' ? comparison : -comparison;
      });
  }, [products, category, search, sort]);

  const toggleColumn = (key: ColumnKey) => {
    setVisibleColumns((current) => {
      const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage is optional */ }
      return next;
    });
  };
  const toggleSort = (key: ColumnKey | 'name') => {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  };
  const visibleDefs = COLUMN_DEFS.filter((column) =>
    visibleColumns.includes(column.key) && (!column.private || canViewProfits)
  );

  const renderValue = (product: Product, key: ColumnKey) => {
    const value = product[key];
    if (key === 'currentCostPrice' && !canViewProfits) return '—';
    if (['currentSalePrice', 'halfWholesalePrice', 'wholesalePrice', 'currentCostPrice'].includes(key)) {
      return formatEGP(Number(value || 0));
    }
    if (['stockQty', 'minStockAlert', 'maxStockLimit'].includes(key)) return formatNum(Number(value || 0));
    return String(value || '—');
  };

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ابحث بالاسم أو الكود أو الباركود أو التصنيف أو المواصفة..."
                aria-label="البحث في الأصناف"
                className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-9 pl-8 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} aria-label="مسح البحث"
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <select value={category} onChange={(event) => setCategory(event.target.value)}
              aria-label="تصفية حسب التصنيف"
              className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
              <option value="all">كل التصنيفات</option>
              {categories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">{formatNum(filteredProducts.length)} صنف</span>
            <div className="relative">
              <button type="button" onClick={() => setColumnsOpen((open) => !open)}
                aria-expanded={columnsOpen}
                className="flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                <Columns3 className="h-4 w-4" /> تخصيص الحقول
                {columnsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
              {columnsOpen && (
                <div className="absolute left-0 z-30 mt-2 max-h-80 w-60 overflow-auto rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">إظهار أو إخفاء الحقول</div>
                  {COLUMN_DEFS.filter((column) => !column.private || canViewProfits).map((column) => (
                    <label key={column.key} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800">
                      <input type="checkbox" checked={visibleColumns.includes(column.key)}
                        onChange={() => toggleColumn(column.key)} className="accent-emerald-600" />
                      {column.label}
                    </label>
                  ))}
                  <button type="button" onClick={() => {
                    setVisibleColumns(DEFAULT_COLUMNS);
                    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_COLUMNS)); } catch { /* optional */ }
                  }} className="mt-2 w-full rounded-md border border-slate-200 px-2 py-2 text-xs font-semibold dark:border-slate-700">استعادة الافتراضي</button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-auto">
          <table className="w-full min-w-[980px] text-right text-xs sm:text-sm">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              <tr>
                <th className="sticky right-0 z-20 bg-slate-50 px-3 py-3 dark:bg-slate-950">
                  <button type="button" onClick={() => toggleSort('name')} className="flex items-center gap-1">الصنف {sort.key === 'name' && (sort.direction === 'asc' ? '↑' : '↓')}</button>
                </th>
                {visibleDefs.map((column) => (
                  <th key={column.key} className="whitespace-nowrap px-3 py-3">
                    <button type="button" onClick={() => toggleSort(column.key)} className="flex items-center gap-1">
                      {column.label}{sort.key === column.key && (sort.direction === 'asc' ? '↑' : '↓')}
                    </button>
                  </th>
                ))}
                <th className="px-3 py-3">التفاصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredProducts.map((product) => (
                <Fragment key={product.id}>
                  <tr key={product.id} className="cursor-pointer hover:bg-emerald-50/60 dark:hover:bg-emerald-500/5"
                    onClick={() => setSelectedProductId((current) => current === product.id ? null : product.id)}>
                    <td className="sticky right-0 bg-white px-3 py-3 font-semibold text-slate-900 dark:bg-slate-900 dark:text-white">
                      <span className="inline-flex items-center gap-2"><Package className="h-3.5 w-3.5 text-emerald-600" />{product.name}</span>
                    </td>
                    {visibleDefs.map((column) => (
                      <td key={column.key} className="whitespace-nowrap px-3 py-3 font-mono-num text-slate-700 dark:text-slate-300">
                        {renderValue(product, column.key)}
                      </td>
                    ))}
                    <td className="px-3 py-3 text-emerald-700 dark:text-emerald-400">{selectedProductId === product.id ? 'إخفاء' : 'عرض'}</td>
                  </tr>
                  {selectedProductId === product.id && (
                    <tr key={product.id + '-details'} className="bg-slate-50/80 dark:bg-slate-950/60">
                      <td colSpan={visibleDefs.length + 2} className="px-4 py-4">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                          {[
                            ['اسم الصنف', product.name], ['الكود', product.sku], ['الباركود', product.barcode],
                            ['التصنيف', product.category], ['الوحدة', product.unit], ['المواصفة', product.attributeValue],
                            ['النشاط', product.activityId], ['الرصيد الحالي', formatNum(product.stockQty)],
                            ['حد التنبيه', formatNum(product.minStockAlert)], ['الحد الأقصى', formatNum(product.maxStockLimit)],
                            ['سعر البيع', formatEGP(product.currentSalePrice)], ['نصف جملة', formatEGP(product.halfWholesalePrice)],
                            ['سعر الجملة', formatEGP(product.wholesalePrice)],
                            ...(canViewProfits ? [['التكلفة', formatEGP(product.currentCostPrice)]] : []),
                          ].map(([label, value]) => (
                            <div key={label} className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
                              <div className="mt-1 break-words text-sm font-semibold text-slate-900 dark:text-white">{value || '—'}</div>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {filteredProducts.length === 0 && (
                <tr><td colSpan={visibleDefs.length + 2} className="px-4 py-12 text-center text-sm text-slate-500">لا توجد أصناف مطابقة لبحثك.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">اضغط على أي صنف لعرض جميع بياناته. يمكنك تخصيص الحقول الظاهرة وحفظ اختيارك تلقائياً على هذا الجهاز.</p>
    </section>
  );
}
