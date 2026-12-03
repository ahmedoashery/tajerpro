import {
  CheckSquare,
  Columns3,
  Eye,
  EyeOff,
  Filter,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DataTablePrefsController } from '../../hooks/useDataTablePrefs';

interface DataTableCustomizerProps {
  controller: DataTablePrefsController;
  title?: string;
  compact?: boolean;
  className?: string;
}

export function DataTableCustomizer({
  controller,
  title = 'تخصيص عرض الجدول',
  compact = false,
  className = '',
}: DataTableCustomizerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 80,
    left: 16,
    width: 390,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updateCoords = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const popWidth = Math.min(410, window.innerWidth - 16);
    const estHeight = Math.min(520, window.innerHeight - 24);
    let left = rect.right - popWidth;
    if (left < 8) left = rect.left;
    if (left + popWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - popWidth - 8);
    }
    let top = rect.bottom + 6;
    if (top + estHeight > window.innerHeight - 8) {
      top = Math.max(8, rect.top - estHeight - 6);
    }
    setCoords({ top, left, width: popWidth });
  };

  useEffect(() => {
    if (!open) {
      setSearch('');
      return;
    }
    updateCoords();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleRepos = () => updateCoords();
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleRepos);
    window.addEventListener('scroll', handleRepos, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleRepos);
      window.removeEventListener('scroll', handleRepos, true);
    };
  }, [open]);

  const filteredSpecs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return controller.specs;
    return controller.specs.filter((s) => s.label.toLowerCase().includes(q));
  }, [controller.specs, search]);

  const badgeCount =
    controller.hiddenColumnsCount +
    controller.hiddenFiltersCount +
    controller.customWidthsCount;

  const panel =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            dir="rtl"
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="no-print fixed z-[95] rounded-2xl border border-slate-200 bg-white p-3.5 text-right shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                  <Columns3 className="h-4 w-4 text-[var(--theme-accent)]" />
                  <span>{title}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  إظهار/إخفاء الأعمدة، تشغيل فلاتر كل عمود، أو تحجيم العرض بالسحب أو الأزرار
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                title="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Bulk Quick Controls */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={controller.showAllColumns}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Eye className="h-3 w-3 text-[var(--theme-accent)]" />
                <span>إظهار كل الأعمدة</span>
              </button>
              {controller.filterableCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={controller.showAllFilters}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Filter className="h-3 w-3 text-[var(--theme-accent)]" />
                    <span>إظهار الفلاتر</span>
                  </button>
                  <button
                    type="button"
                    onClick={controller.hideAllFilters}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <EyeOff className="h-3 w-3 text-slate-400" />
                    <span>إخفاء الفلاتر</span>
                  </button>
                </>
              )}
              {controller.hasCustomizations && (
                <button
                  type="button"
                  onClick={controller.resetPrefs}
                  className="mr-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>استعادة الافتراضي</span>
                </button>
              )}
            </div>

            {controller.specs.length > 7 && (
              <div className="relative mt-2.5">
                <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ابحث عن اسم العمود..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-6 text-xs focus:border-[var(--theme-accent)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            {/* Column Header Legend */}
            <div className="mt-2.5 grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b border-slate-100 px-1.5 pb-1 text-[10px] font-bold text-slate-400 dark:border-slate-800">
              <span>العمود</span>
              {controller.filterableCount > 0 ? <span className="w-12 text-center">الفلتر</span> : <span />}
              <span className="w-24 text-center">العرض (px)</span>
            </div>

            {/* Columns List */}
            <div className="mt-1 max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSpecs.map((spec) => {
                const visible = controller.isVisible(spec.key);
                const filterShown = controller.isFilterShown(spec.key);
                const width = controller.getWidth(spec.key);
                const hasCustomWidth = typeof controller.prefs.widths[spec.key] === 'number';
                const minW = spec.minWidth ?? 56;
                const stepBase = width ?? spec.defaultWidth ?? 140;

                return (
                  <div
                    key={spec.key}
                    className="grid grid-cols-[1fr_auto_auto] items-center gap-2 px-1.5 py-2 hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    {/* Visibility Toggle + Name */}
                    <button
                      type="button"
                      disabled={spec.locked}
                      onClick={() => controller.toggleVisible(spec.key)}
                      className={`flex min-w-0 items-center gap-2 text-right text-xs ${
                        spec.locked
                          ? 'cursor-default text-slate-700 dark:text-slate-200'
                          : 'cursor-pointer text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {spec.locked ? (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      ) : visible ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-[var(--theme-accent)]" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <span className={`truncate font-medium ${!visible ? 'text-slate-400 line-through' : ''}`}>
                        {spec.label}
                      </span>
                    </button>

                    {/* Filter Icon Toggle */}
                    <div className="flex w-12 items-center justify-center">
                      {spec.filterable ? (
                        <button
                          type="button"
                          onClick={() => controller.toggleFilter(spec.key)}
                          disabled={!visible}
                          title={filterShown ? `إخفاء فلتر عمود ${spec.label}` : `إظهار فلتر عمود ${spec.label}`}
                          className={`inline-flex h-6 w-8 items-center justify-center rounded-md border text-[11px] transition-colors disabled:opacity-35 ${
                            filterShown
                              ? 'border-[var(--theme-accent)] bg-[var(--theme-accent-soft)] text-[var(--theme-accent-ink)]'
                              : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900'
                          }`}
                        >
                          <Filter className="h-3 w-3" />
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-300 dark:text-slate-600">—</span>
                      )}
                    </div>

                    {/* Width Adjuster */}
                    <div className="flex w-24 items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => controller.setWidth(spec.key, Math.max(minW, stepBase - 20))}
                        title="تصغير العرض 20px"
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (hasCustomWidth) controller.setWidth(spec.key, undefined);
                        }}
                        title={hasCustomWidth ? 'اضغط لإعادة العرض التلقائي' : 'اسحب الحد الأيسر لرأس العمود أو استخدم +/-'}
                        className={`min-w-[38px] rounded px-1 py-0.5 text-center font-mono-num text-[10px] font-semibold ${
                          hasCustomWidth
                            ? 'bg-[var(--theme-accent-soft)] text-[var(--theme-accent-ink)]'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {width ? `${width}` : 'تلقائي'}
                      </button>
                      <button
                        type="button"
                        onClick={() => controller.setWidth(spec.key, Math.min(680, stepBase + 20))}
                        title="تكبير العرض 20px"
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>
                الأعمدة الظاهرة: <strong className="font-mono-num text-slate-800 dark:text-white">{controller.visibleColumnsCount}/{controller.totalColumns}</strong>
              </span>
              {controller.filterableCount > 0 && (
                <span>
                  الفلاتر: <strong className="font-mono-num text-slate-800 dark:text-white">{controller.visibleFiltersCount}/{controller.filterableCount}</strong>
                </span>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="تخصيص الأعمدة والفلاتر وعرض الأعمدة"
        className={`no-print inline-flex items-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${
          compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
        } ${
          open || controller.hasCustomizations
            ? 'border-[var(--theme-accent)] bg-[var(--theme-accent-soft)] text-[var(--theme-accent-ink)]'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
        } ${className}`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--theme-accent)]" />
        <span>تخصيص العرض</span>
        {badgeCount > 0 && (
          <span className="rounded-md bg-[var(--theme-accent)] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-white">
            {badgeCount}
          </span>
        )}
      </button>
      {panel}
    </>
  );
}
