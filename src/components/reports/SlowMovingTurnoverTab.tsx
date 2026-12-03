import { Copy, Search, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useDataTablePrefs, type DataTableColumnSpec } from '../../hooks/useDataTablePrefs';
import { useInfiniteScroll } from '../../hooks/useInfiniteScroll';
import type { ReportsPayload, SlowMovingProductRow, StoreActivityProfile } from '../../shared/types';
import { formatEGP, formatNum } from '../../utils/formatters';
import { DataTableCustomizer } from '../ui/DataTableCustomizer';
import { InfiniteTableFooter, ResizableColumnTh } from '../ui/ExcelColumnFilter';
import { RowContextMenu, type RowContextMenuState } from '../ui/RowContextMenu';

interface SlowMovingTurnoverTabProps {
  report: ReportsPayload;
  activities: StoreActivityProfile[];
  canViewProfits: boolean;
}

export function SlowMovingTurnoverTab({
  report,
  activities,
  canViewProfits,
}: SlowMovingTurnoverTabProps) {
  const sm = report.slowMovingReport;
  const [abcFilter, setAbcFilter] = useState<'all' | 'A' | 'B' | 'C'>('all');
  const [healthFilter, setHealthFilter] = useState<'all' | SlowMovingProductRow['healthTag']>('all');
  const [search, setSearch] = useState('');
  const [contextMenu, setContextMenu] = useState<RowContextMenuState<SlowMovingProductRow> | null>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);

  const activityNameMap = useMemo(
    () => new Map(activities.map((a) => [a.id, a.nameAr])),
    [activities]
  );

  const tableSpecs: DataTableColumnSpec[] = useMemo(
    () => [
      { key: 'productName', label: 'الصنف', locked: true, minWidth: 160 },
      { key: 'activityId', label: 'النشاط', minWidth: 110 },
      { key: 'abcClass', label: 'فئة ABC', minWidth: 90 },
      { key: 'stockQty', label: 'المخزون المتاح', minWidth: 115 },
      { key: 'qtySoldLast90d', label: 'المباع (90 يوم)', minWidth: 115 },
      { key: 'turnoverRate', label: 'معدل الدوران', minWidth: 105 },
      { key: 'daysSinceLastSale', label: 'منذ آخر بيع', minWidth: 110 },
      ...(canViewProfits ? [{ key: 'stockCostValue', label: 'رأس المال المحتجز', minWidth: 130 }] : []),
      { key: 'healthTag', label: 'التصنيف الحركي', minWidth: 115 },
    ],
    [canViewProfits]
  );
  const tablePrefs = useDataTablePrefs('report_slow_moving', tableSpecs);

  const filteredRows = useMemo(() => {
    const rows = sm?.rows || [];
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (abcFilter !== 'all' && r.abcClass !== abcFilter) return false;
      if (healthFilter !== 'all' && r.healthTag !== healthFilter) return false;
      if (q && !r.productName.toLowerCase().includes(q) && !r.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [sm?.rows, abcFilter, healthFilter, search]);

  const scroll = useInfiniteScroll(filteredRows, {
    batchSize: 18,
    rootRef: tableScrollRef,
    resetKey: `sm-${abcFilter}-${healthFilter}-${search}`,
  });

  if (!sm) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        لا تتوفر بيانات تحليل دوران المخزون حالياً.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">أصناف راكدة تماماً (45+ يوم بدون بيع)</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-rose-600 dark:text-rose-400">
            {sm.deadStockCount} صنف
          </div>
          <div className="mt-1 text-xs text-slate-500">تحتاج تخفيض سعر أو تصفية عاجلة</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">أصناف بطيئة الحركة (21+ يوم)</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">
            {sm.slowStockCount} صنف
          </div>
          <div className="mt-1 text-xs text-slate-500">يُفضل تقليل كميات التوريد منها</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">رأس المال المجمد في البضاعة الراكدة/البطيئة</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-slate-900 dark:text-white">
            {canViewProfits ? formatEGP(sm.tiedUpCapital) : 'مقيد بالصلاحية'}
          </div>
          <div className="mt-1 text-xs text-slate-500">تكلفة شراء محتجزة على الأرفف</div>
        </div>
      </div>

      {/* Responsive Filters */}
      <div className="no-print grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="lg:col-span-8 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                ['all', 'كل التصنيف'],
                ['A', 'فئة A (80% من الإيراد)'],
                ['B', 'فئة B'],
                ['C', 'فئة C'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setAbcFilter(k)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  abcFilter === k
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'الكل'],
                ['dead', 'راكد'],
                ['slow', 'بطيء'],
                ['normal', 'متوازن'],
                ['fast', 'سريع الدوران'],
              ] as const
            ).map(([hId, hLbl]) => (
              <button
                key={hId}
                type="button"
                onClick={() => setHealthFilter(hId)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  healthFilter === hId
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {hLbl}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 flex items-center gap-2 w-full">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باسم الصنف أو القسم..."
              className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 py-2 pr-8 pl-7 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <DataTableCustomizer controller={tablePrefs} compact />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div ref={tableScrollRef} className="overflow-auto max-h-[460px]">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              <tr>
                {tablePrefs.isVisible('productName') && (
                  <ResizableColumnTh
                    width={tablePrefs.getWidth('productName')}
                    minWidth={160}
                    onWidthChange={(w) => tablePrefs.setWidth('productName', w)}
                    className="px-4 py-3"
                  >
                    الصنف
                  </ResizableColumnTh>
                )}
                {tablePrefs.isVisible('activityId') && (
                  <ResizableColumnTh
                    width={tablePrefs.getWidth('activityId')}
                    minWidth={110}
                    onWidthChange={(w) => tablePrefs.setWidth('activityId', w)}
                    className="px-4 py-3"
                  >
                    النشاط
                  </ResizableColumnTh>
                )}
                {tablePrefs.isVisible('abcClass') && (
                  <ResizableColumnTh
                    width={tablePrefs.getWidth('abcClass')}
                    minWidth={90}
                    onWidthChange={(w) => tablePrefs.setWidth('abcClass', w)}
                    className="px-4 py-3 text-center"
                  >
                    فئة ABC
                  </ResizableColumnTh>
                )}
                {tablePrefs.isVisible('stockQty') && (
                  <ResizableColumnTh
                    width={tablePrefs.getWidth('stockQty')}
                    minWidth={115}
                    onWidthChange={(w) => tablePrefs.setWidth('stockQty', w)}
                    className="px-4 py-3 text-center"
                  >
                    المخزون المتاح
                  </ResizableColumnTh>
                )}
                {tablePrefs.isVisible('qtySoldLast90d') && (
                  <ResizableColumnTh
                    width={tablePrefs.getWidth('qtySoldLast90d')}
                    minWidth={115}
                    onWidthChange={(w) => tablePrefs.setWidth('qtySoldLast90d', w)}
                    className="px-4 py-3 text-center"
                  >
                    المباع (90 يوم)
                  </ResizableColumnTh>
                )}
                {tablePrefs.isVisible('turnoverRate') && (
                  <ResizableColumnTh
                    width={tablePrefs.getWidth('turnoverRate')}
                    minWidth={105}
                    onWidthChange={(w) => tablePrefs.setWidth('turnoverRate', w)}
                    className="px-4 py-3 text-center"
                  >
                    معدل الدوران
                  </ResizableColumnTh>
                )}
                {tablePrefs.isVisible('daysSinceLastSale') && (
                  <ResizableColumnTh
                    width={tablePrefs.getWidth('daysSinceLastSale')}
                    minWidth={110}
                    onWidthChange={(w) => tablePrefs.setWidth('daysSinceLastSale', w)}
                    className="px-4 py-3 text-center"
                  >
                    منذ آخر بيع
                  </ResizableColumnTh>
                )}
                {canViewProfits && tablePrefs.isVisible('stockCostValue') && (
                  <ResizableColumnTh
                    width={tablePrefs.getWidth('stockCostValue')}
                    minWidth={130}
                    onWidthChange={(w) => tablePrefs.setWidth('stockCostValue', w)}
                    className="px-4 py-3"
                  >
                    رأس المال المحتجز
                  </ResizableColumnTh>
                )}
                {tablePrefs.isVisible('healthTag') && (
                  <ResizableColumnTh
                    width={tablePrefs.getWidth('healthTag')}
                    minWidth={115}
                    onWidthChange={(w) => tablePrefs.setWidth('healthTag', w)}
                    className="px-4 py-3"
                  >
                    التصنيف الحركي
                  </ResizableColumnTh>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {scroll.visibleItems.map((row) => (
                <tr
                  key={row.productId}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({ x: e.clientX, y: e.clientY, data: row });
                  }}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  {tablePrefs.isVisible('productName') && (
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{row.productName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.category}</div>
                    </td>
                  )}
                  {tablePrefs.isVisible('activityId') && (
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {activityNameMap.get(row.activityId) || row.activityId}
                    </td>
                  )}
                  {tablePrefs.isVisible('abcClass') && (
                    <td className="px-4 py-3 text-center font-mono-num font-bold text-slate-800 dark:text-slate-200">
                      {row.abcClass}
                    </td>
                  )}
                  {tablePrefs.isVisible('stockQty') && (
                    <td className="px-4 py-3 text-center font-mono-num text-slate-800 dark:text-slate-200">
                      {formatNum(row.stockQty)} {row.unit}
                    </td>
                  )}
                  {tablePrefs.isVisible('qtySoldLast90d') && (
                    <td className="px-4 py-3 text-center font-mono-num text-slate-800 dark:text-slate-200">{formatNum(row.qtySoldLast90d)}</td>
                  )}
                  {tablePrefs.isVisible('turnoverRate') && (
                    <td className="px-4 py-3 text-center font-mono-num text-slate-800 dark:text-slate-200">{row.turnoverRate}×</td>
                  )}
                  {tablePrefs.isVisible('daysSinceLastSale') && (
                    <td className="px-4 py-3 text-center font-mono-num text-xs text-slate-600 dark:text-slate-300">
                      {row.daysSinceLastSale === null ? 'لم يُبع مطلقاً' : `${row.daysSinceLastSale} يوم`}
                    </td>
                  )}
                  {canViewProfits && tablePrefs.isVisible('stockCostValue') && (
                    <td className="px-4 py-3 font-mono-num font-semibold text-slate-900 dark:text-slate-100">{formatEGP(row.stockCostValue)}</td>
                  )}
                  {tablePrefs.isVisible('healthTag') && (
                    <td className="px-4 py-3 text-xs font-bold">
                      {row.healthTag === 'dead' && <span className="text-rose-600 dark:text-rose-400">راكد</span>}
                      {row.healthTag === 'slow' && <span className="text-amber-600 dark:text-amber-400">بطيء الحركة</span>}
                      {row.healthTag === 'normal' && <span className="text-slate-600 dark:text-slate-300">متوازن</span>}
                      {row.healthTag === 'fast' && <span className="text-emerald-600 dark:text-emerald-400">سريع الدوران</span>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <InfiniteTableFooter
          visibleCount={scroll.visibleCount}
          totalCount={scroll.totalCount}
          hasMore={scroll.hasMore}
          onLoadMore={scroll.loadMore}
          sentinelRef={scroll.sentinelRef}
        />
      </div>

      {contextMenu && (
        <RowContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title={contextMenu.data.productName}
          subtitle={`فئة ${contextMenu.data.abcClass} · المتاح ${formatNum(contextMenu.data.stockQty)} ${contextMenu.data.unit}`}
          onClose={() => setContextMenu(null)}
          items={[
            {
              id: 'copy-name',
              label: 'نسخ اسم الصنف',
              icon: <Copy className="h-3.5 w-3.5" />,
              onClick: () => {
                navigator.clipboard?.writeText(contextMenu.data.productName).catch(() => undefined);
              },
            },
            {
              id: 'filter-name',
              label: 'تصفية الجدول بهذا الصنف',
              icon: <Search className="h-3.5 w-3.5" />,
              onClick: () => setSearch(contextMenu.data.productName),
            },
          ]}
        />
      )}
    </div>
  );
}
