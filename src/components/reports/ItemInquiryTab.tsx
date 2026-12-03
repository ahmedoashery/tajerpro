import { Fragment, useEffect, useMemo, useState } from 'react';
import { Copy, Eye, Package, Search, X } from 'lucide-react';
import { useDataTablePrefs, type DataTableColumnSpec } from '../../hooks/useDataTablePrefs';
import type { Product } from '../../shared/types';
import { formatEGP, formatNum } from '../../utils/formatters';
import { DataTableCustomizer } from '../ui/DataTableCustomizer';
import { ResizableColumnTh } from '../ui/ExcelColumnFilter';
import { RowContextMenu, type RowContextMenuState } from '../ui/RowContextMenu';

interface ItemInquiryTabProps {
  products: Product[];
  canViewProfits: boolean;
  requestedSearch?: { query: string; seq: number } | null;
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

const DEFAULT_COLUMNS: ColumnKey[] = [
  'sku', 'barcode', 'category', 'unit', 'stockQty', 'currentSalePrice', 'wholesalePrice',
];

export function ItemInquiryTab({ products, canViewProfits, requestedSearch }: ItemInquiryTabProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<RowContextMenuState<Product> | null>(null);
  const [sort, setSort] = useState<{ key: ColumnKey | 'name'; direction: 'asc' | 'desc' }>({
    key: 'name',
    direction: 'asc',
  });

  useEffect(() => {
    if (requestedSearch?.seq && requestedSearch.query) {
      setSearch(requestedSearch.query);
      setCategory('all');
    }
  }, [requestedSearch]);

  const availableDefs = useMemo(
    () => COLUMN_DEFS.filter((column) => !column.private || canViewProfits),
    [canViewProfits]
  );

  const tableSpecs: DataTableColumnSpec[] = useMemo(
    () => [
      { key: 'name', label: 'الصنف', locked: true, minWidth: 180 },
      ...availableDefs.map((col) => ({
        key: col.key,
        label: col.label,
        defaultVisible: DEFAULT_COLUMNS.includes(col.key),
        minWidth: 96,
      })),
      { key: 'details', label: 'التفاصيل', locked: true, minWidth: 84 },
    ],
    [availableDefs]
  );

  const tablePrefs = useDataTablePrefs('report_item_inquiry', tableSpecs);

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

  const toggleSort = (key: ColumnKey | 'name') => {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  };
  const visibleDefs = availableDefs.filter((column) => tablePrefs.isVisible(column.key));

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
            <DataTableCustomizer
              controller={tablePrefs}
              compact
              title="تخصيص حقول وأعمدة الاستعلام"
            />
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-auto">
          <table className="w-full min-w-[980px] text-right text-xs sm:text-sm">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              <tr>
                <ResizableColumnTh
                  width={tablePrefs.getWidth('name')}
                  minWidth={180}
                  onWidthChange={(w) => tablePrefs.setWidth('name', w)}
                  className="sticky right-0 z-20 bg-slate-50 px-3 py-3 dark:bg-slate-950"
                >
                  <button type="button" onClick={() => toggleSort('name')} className="flex items-center gap-1">الصنف {sort.key === 'name' && (sort.direction === 'asc' ? '↑' : '↓')}</button>
                </ResizableColumnTh>
                {visibleDefs.map((column) => (
                  <ResizableColumnTh
                    key={column.key}
                    width={tablePrefs.getWidth(column.key)}
                    minWidth={96}
                    onWidthChange={(w) => tablePrefs.setWidth(column.key, w)}
                    className="whitespace-nowrap px-3 py-3"
                  >
                    <button type="button" onClick={() => toggleSort(column.key)} className="flex items-center gap-1">
                      {column.label}{sort.key === column.key && (sort.direction === 'asc' ? '↑' : '↓')}
                    </button>
                  </ResizableColumnTh>
                ))}
                <ResizableColumnTh
                  width={tablePrefs.getWidth('details')}
                  minWidth={84}
                  onWidthChange={(w) => tablePrefs.setWidth('details', w)}
                  className="px-3 py-3"
                >
                  التفاصيل
                </ResizableColumnTh>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredProducts.map((product) => (
                <Fragment key={product.id}>
                  <tr
                    onClick={() => setSelectedProductId((current) => current === product.id ? null : product.id)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setContextMenu({ x: e.clientX, y: e.clientY, data: product });
                    }}
                    className="cursor-pointer hover:bg-[var(--theme-accent-soft)] dark:hover:bg-slate-800/40"
                  >
                    <td className="sticky right-0 bg-white px-3 py-3 font-semibold text-slate-900 dark:bg-slate-900 dark:text-white">
                      <span className="inline-flex items-center gap-2"><Package className="h-3.5 w-3.5 text-[var(--theme-accent)]" />{product.name}</span>
                    </td>
                    {visibleDefs.map((column) => (
                      <td key={column.key} className="whitespace-nowrap px-3 py-3 font-mono-num text-slate-700 dark:text-slate-300">
                        {renderValue(product, column.key)}
                      </td>
                    ))}
                    <td className="px-3 py-3 text-[var(--theme-accent-ink)]">{selectedProductId === product.id ? 'إخفاء' : 'عرض'}</td>
                  </tr>
                  {selectedProductId === product.id && (
                    <tr className="bg-slate-50/80 dark:bg-slate-950/60">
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
      <p className="text-xs text-slate-500 dark:text-slate-400">اضغط على أي صنف لعرض جميع بياناته أو انقر بالزر الأيمن لخيارات النسخ والتصفية. يمكنك تخصيص الحقول الظاهرة وعرض الأعمدة وحفظ اختيارك تلقائياً.</p>

      {contextMenu && (
        <RowContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title={contextMenu.data.name}
          subtitle={`${contextMenu.data.category || 'عام'} · المتاح ${formatNum(contextMenu.data.stockQty)} ${contextMenu.data.unit}`}
          onClose={() => setContextMenu(null)}
          items={[
            {
              id: 'toggle-details',
              label: selectedProductId === contextMenu.data.id ? 'إخفاء بطاقة التفاصيل' : 'عرض بطاقة التفاصيل الكاملة',
              icon: <Eye className="h-3.5 w-3.5" />,
              onClick: () =>
                setSelectedProductId((cur) => (cur === contextMenu.data.id ? null : contextMenu.data.id)),
            },
            {
              id: 'copy-name',
              label: 'نسخ اسم الصنف',
              icon: <Copy className="h-3.5 w-3.5" />,
              onClick: () => navigator.clipboard?.writeText(contextMenu.data.name).catch(() => undefined),
            },
            ...(contextMenu.data.sku
              ? [
                  {
                    id: 'copy-sku',
                    label: 'نسخ كود الصنف (SKU)',
                    icon: <Copy className="h-3.5 w-3.5" />,
                    onClick: () =>
                      navigator.clipboard?.writeText(contextMenu.data.sku).catch(() => undefined),
                  },
                ]
              : []),
            ...(contextMenu.data.barcode
              ? [
                  {
                    id: 'copy-barcode',
                    label: 'نسخ الباركود',
                    icon: <Copy className="h-3.5 w-3.5" />,
                    onClick: () =>
                      navigator.clipboard?.writeText(contextMenu.data.barcode).catch(() => undefined),
                  },
                ]
              : []),
            ...(contextMenu.data.category
              ? [
                  {
                    id: 'filter-category',
                    label: `تصفية بتصنيف: ${contextMenu.data.category}`,
                    icon: <Search className="h-3.5 w-3.5" />,
                    dividerBefore: true,
                    onClick: () => setCategory(contextMenu.data.category),
                  },
                ]
              : []),
          ]}
        />
      )}
    </section>
  );
}
