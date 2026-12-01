import { Check, Moon, Palette, SlidersHorizontal, Sun, Type } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  APP_THEMES,
  type AppFontScale,
  type AppThemeId,
} from '../../utils/themes';

interface ThemeSwitcherPopoverProps {
  themeId: AppThemeId;
  fontScale: AppFontScale;
  darkMode: boolean;
  onSelectTheme: (themeId: AppThemeId) => void;
  onChangeFontScale: (scale: AppFontScale) => void;
  onToggleDark: () => void;
  onOpenAppearanceSettings?: () => void;
  compact?: boolean;
}

export function ThemeSwitcherPopover({
  themeId,
  fontScale,
  darkMode,
  onSelectTheme,
  onChangeFontScale,
  onToggleDark,
  onOpenAppearanceSettings,
  compact = false,
}: ThemeSwitcherPopoverProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 44, left: 16 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const activeTheme = APP_THEMES.find((t) => t.id === themeId) || APP_THEMES[0];

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const btn = btnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const panelWidth = Math.min(356, window.innerWidth - 16);
      const desiredLeft = rect.left;
      const clampedLeft = Math.max(8, Math.min(desiredLeft, window.innerWidth - panelWidth - 8));
      setCoords({
        top: Math.min(rect.bottom + 6, window.innerHeight - 420),
        left: clampedLeft,
      });
    };
    updatePosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!btnRef.current?.contains(target) && !panelRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="تغيير ثيم الواجهة وحجم الخط ووضوح البيانات"
        className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'h-8 px-2.5' : 'min-h-[36px] lg:min-h-[28px]'
        } ${
          open
            ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300'
            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
        }`}
      >
        <Palette className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span
          className="h-2.5 w-2.5 rounded-sm border border-black/15 shrink-0"
          style={{ backgroundColor: activeTheme.preview.accent }}
          aria-hidden="true"
        />
        <span className={compact ? 'inline' : 'hidden sm:inline'}>{activeTheme.shortNameAr}</span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            style={{ top: coords.top, left: coords.left, zIndex: 90 }}
            className="no-print fixed w-[min(356px,calc(100vw-16px))] rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/70 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <div>
                <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  الثيمات ووضوح العرض
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  اختر التصميم الأنسب لقراءة البيانات والجداول
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleDark}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {darkMode ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-500" />
                    <span>نهاري</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-slate-600" />
                    <span>ليلي</span>
                  </>
                )}
              </button>
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto pl-0.5">
              {APP_THEMES.map((t) => {
                const selected = t.id === themeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTheme(t.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg border p-2 text-right transition-colors ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/35'
                        : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div
                      className="h-11 w-14 shrink-0 overflow-hidden border"
                      style={{
                        backgroundColor: t.preview.canvas,
                        borderColor: t.preview.border,
                        borderRadius: t.preview.sharpCorners ? '2px' : '6px',
                      }}
                    >
                      <div
                        className="h-2.5 w-full"
                        style={{ backgroundColor: t.preview.header }}
                      />
                      <div className="p-1 space-y-1">
                        <div
                          className="h-2 w-full border"
                          style={{
                            backgroundColor: t.preview.surface,
                            borderColor: t.preview.border,
                            borderRadius: t.preview.sharpCorners ? '1px' : '3px',
                          }}
                        />
                        <div
                          className="grid grid-cols-3 gap-px h-3.5 overflow-hidden border"
                          style={{
                            backgroundColor: t.preview.gridLines ? t.preview.border : t.preview.surface,
                            borderColor: t.preview.border,
                          }}
                        >
                          <div style={{ backgroundColor: t.preview.surface }} />
                          <div style={{ backgroundColor: t.preview.surface }} />
                          <div style={{ backgroundColor: t.preview.accent, opacity: 0.85 }} />
                        </div>
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                          {t.shortNameAr}
                        </span>
                        <span className="shrink-0 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {t.badgeAr}
                        </span>
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {t.nameAr}
                      </div>
                    </div>

                    {selected && (
                      <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <Type className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>وضوح وحجم الخط</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeFontScale('standard')}
                  className={`rounded-md border py-1.5 text-[11px] font-bold transition-colors ${
                    fontScale === 'standard'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  قياسي متوازن
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFontScale('clear_plus')}
                  className={`rounded-md border py-1.5 text-[11px] font-bold transition-colors ${
                    fontScale === 'clear_plus'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  خط أكبر (وضوح+)
                </button>
              </div>
            </div>

            {onOpenAppearanceSettings && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAppearanceSettings();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>معاينة شاملة وإعدادات المظهر</span>
              </button>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
