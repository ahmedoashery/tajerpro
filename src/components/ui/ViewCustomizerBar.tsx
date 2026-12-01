import { Eye, EyeOff, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SectionDefinition } from '../../hooks/useSectionPrefs';

interface ViewCustomizerBarProps {
  sections: SectionDefinition[];
  isVisible: (id: string) => boolean;
  onToggle: (id: string) => void;
  onShowAll: () => void;
  onReset: () => void;
  label?: string;
}

export function ViewCustomizerBar({
  sections,
  isVisible,
  onToggle,
  onShowAll,
  onReset,
  label = 'تخصيص العرض',
}: ViewCustomizerBarProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const hiddenCount = sections.filter((s) => !isVisible(s.id)).length;

  return (
    <div ref={wrapRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition ${
          open || hiddenCount > 0
            ? 'border-emerald-500/70 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
        }`}
        title="إظهار أو إخفاء عناصر هذه الشاشة لتبسيط العرض"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
        {hiddenCount > 0 && (
          <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
            -{hiddenCount}
          </span>
        )}
      </button>

      {open && (
        <div
          dir="rtl"
          className="absolute left-0 top-full z-40 mt-1.5 w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
              إظهار / إخفاء أقسام الشاشة
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onShowAll}
                className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
              >
                إظهار الكل
              </button>
              <button
                type="button"
                onClick={onReset}
                title="إعادة الافتراضي"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-64 space-y-1 overflow-y-auto">
            {sections.map((sec) => {
              const checked = isVisible(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => onToggle(sec.id)}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-right text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span className="truncate">{sec.label}</span>
                  {checked ? (
                    <Eye className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <EyeOff className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
