import { Check, Moon, Palette, Sun, Type } from 'lucide-react';
import {
  APP_THEMES,
  type AppFontScale,
  type AppThemeId,
} from '../../utils/themes';

interface AppearanceSettingsTabProps {
  appTheme: AppThemeId;
  fontScale: AppFontScale;
  darkMode: boolean;
  onSelectTheme: (themeId: AppThemeId) => void;
  onChangeFontScale: (scale: AppFontScale) => void;
  onToggleDark: () => void;
}

export function AppearanceSettingsTab({
  appTheme,
  fontScale,
  darkMode,
  onSelectTheme,
  onChangeFontScale,
  onToggleDark,
}: AppearanceSettingsTabProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Palette className="h-4 w-4 text-emerald-600" />
                <span>ثيمات الواجهة المجهزة مسبقاً</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                اختر النمط البصري الأنسب لعملك (بما في ذلك الثيم الكلاسيكي لوضوح البيانات وثيم إكسيل للجداول المحاسبية).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {APP_THEMES.map((themeDef) => {
              const isActive = appTheme === themeDef.id;
              return (
                <button
                  key={themeDef.id}
                  type="button"
                  onClick={() => onSelectTheme(themeDef.id)}
                  className={`group flex flex-col justify-between rounded-xl border p-3.5 text-right transition-all ${
                    isActive
                      ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20 dark:border-emerald-500 dark:bg-emerald-950/30'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-3 w-full">
                    {/* Realistic Mini App Preview */}
                    <div
                      className="h-24 w-full overflow-hidden border"
                      style={{
                        backgroundColor: themeDef.preview.canvas,
                        borderColor: themeDef.preview.border,
                        borderRadius: themeDef.preview.sharpCorners ? '2px' : '8px',
                      }}
                    >
                      <div
                        className="flex h-5 items-center justify-between px-2"
                        style={{ backgroundColor: themeDef.preview.header }}
                      >
                        <span className="text-[9px] font-bold text-white">تاجر برو</span>
                        <div className="flex gap-1">
                          <span className="h-1.5 w-3 bg-white/70 rounded-xs" />
                          <span className="h-1.5 w-3 bg-white/40 rounded-xs" />
                        </div>
                      </div>
                      <div className="p-2 space-y-1.5">
                        <div className="grid grid-cols-3 gap-1.5">
                          {[0, 1, 2].map((k) => (
                            <div
                              key={k}
                              className="h-5 border px-1 flex items-center justify-between"
                              style={{
                                backgroundColor: themeDef.preview.surface,
                                borderColor: themeDef.preview.border,
                                borderRadius: themeDef.preview.sharpCorners ? '1px' : '4px',
                              }}
                            >
                              <span
                                className="h-1.5 w-5 rounded-xs"
                                style={{ backgroundColor: themeDef.preview.text, opacity: 0.25 }}
                              />
                              <span
                                className="h-1.5 w-3 rounded-xs"
                                style={{ backgroundColor: themeDef.preview.accent }}
                              />
                            </div>
                          ))}
                        </div>
                        {/* Mini Spreadsheet Table */}
                        <div
                          className="overflow-hidden border"
                          style={{
                            backgroundColor: themeDef.preview.surface,
                            borderColor: themeDef.preview.border,
                            borderRadius: themeDef.preview.sharpCorners ? '1px' : '4px',
                          }}
                        >
                          <div
                            className="grid grid-cols-4 h-3 border-b"
                            style={{
                              backgroundColor: themeDef.preview.gridLines
                                ? '#e6f2ea'
                                : themeDef.preview.canvas,
                              borderColor: themeDef.preview.border,
                            }}
                          >
                            {[0, 1, 2, 3].map((c) => (
                              <div
                                key={c}
                                className={themeDef.preview.gridLines ? 'border-l' : ''}
                                style={{ borderColor: themeDef.preview.border }}
                              />
                            ))}
                          </div>
                          <div className="grid grid-cols-4 h-3">
                            {[0, 1, 2, 3].map((c) => (
                              <div
                                key={c}
                                className={themeDef.preview.gridLines ? 'border-l' : ''}
                                style={{ borderColor: themeDef.preview.border }}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {isActive && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                        <span>{themeDef.nameAr}</span>
                      </span>
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold ${
                          isActive
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {isActive ? 'مفعّل حالياً' : themeDef.badgeAr}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {themeDef.descriptionAr}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          {/* Light / Dark Mode Control */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
              {darkMode ? <Moon className="h-4 w-4 text-emerald-500" /> : <Sun className="h-4 w-4 text-amber-500" />}
              <span>وضع الإضاءة (النهاري / الليلي)</span>
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => darkMode && onToggleDark()}
                className={`flex flex-col items-center gap-1.5 rounded-lg border p-3 text-xs font-bold transition-colors ${
                  !darkMode
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Sun className="h-5 w-5 text-amber-500" />
                <span>الوضع النهاري</span>
              </button>
              <button
                type="button"
                onClick={() => !darkMode && onToggleDark()}
                className={`flex flex-col items-center gap-1.5 rounded-lg border p-3 text-xs font-bold transition-colors ${
                  darkMode
                    ? 'border-emerald-500 bg-emerald-950/40 text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Moon className="h-5 w-5 text-sky-500" />
                <span>الوضع الليلي</span>
              </button>
            </div>
          </div>

          {/* Font Clarity Scale */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <Type className="h-4 w-4 text-emerald-600" />
              <span>حجم ووضوح الخطوط والأرقام</span>
            </h2>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              اختر وضع التكبير المريح لوضوح أعلى في قراءة الفواتير والتقارير والجداول الطويلة.
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onChangeFontScale('standard')}
                className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs font-bold transition-colors ${
                  fontScale === 'standard'
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <span>الحجم القياسي المتوازن</span>
                <span className="font-mono-num text-[11px] opacity-85">16px</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeFontScale('clear_plus')}
                className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs font-bold transition-colors ${
                  fontScale === 'clear_plus'
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <span>خط مكبّر لوضوح البيانات (وضوح+)</span>
                <span className="font-mono-num text-[11px] opacity-85">17.5px</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live Preview Sandbox Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              معاينة فورية لوضوح الجداول والبيانات بالثيم الحالي
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              جرب التبديل بين "الثيم الكلاسيكي" و"ثيم إكسيل" وشاهد تغير حدود الخلايا والخطوط والألوان مباشرة.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectTheme('emerald_modern')}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            إعادة للافتراضي
          </button>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-right text-xs">
            <thead>
              <tr>
                <th className="px-3 py-2.5">كود الصنف</th>
                <th className="px-3 py-2.5">اسم الصنف التجاري</th>
                <th className="px-3 py-2.5">الرصيد المتاح</th>
                <th className="px-3 py-2.5">سعر البيع</th>
                <th className="px-3 py-2.5">صافي الهامش</th>
                <th className="px-3 py-2.5">الحالة</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-3 py-2 font-mono-num">SKU-1001</td>
                <td className="px-3 py-2 font-semibold">زيت طعام ممتاز 1 لتر</td>
                <td className="px-3 py-2 font-mono-num">145 زجاجة</td>
                <td className="px-3 py-2 font-mono-num font-bold">85.00 ج.م</td>
                <td className="px-3 py-2 font-mono-num font-bold text-emerald-600 dark:text-emerald-400">+14.50 ج.م</td>
                <td className="px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-400">متوفر</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-mono-num">SKU-1002</td>
                <td className="px-3 py-2 font-semibold">أرز مصري فاخر 5 كجم</td>
                <td className="px-3 py-2 font-mono-num">48 شيكارة</td>
                <td className="px-3 py-2 font-mono-num font-bold">165.00 ج.م</td>
                <td className="px-3 py-2 font-mono-num font-bold text-emerald-600 dark:text-emerald-400">+22.00 ج.م</td>
                <td className="px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-400">متوفر</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-mono-num">SKU-1003</td>
                <td className="px-3 py-2 font-semibold">سكر أبيض ناعم 1 كجم</td>
                <td className="px-3 py-2 font-mono-num text-amber-600 dark:text-amber-400 font-bold">6 كجم</td>
                <td className="px-3 py-2 font-mono-num font-bold">38.00 ج.م</td>
                <td className="px-3 py-2 font-mono-num font-bold text-emerald-600 dark:text-emerald-400">+5.50 ج.م</td>
                <td className="px-3 py-2 font-semibold text-amber-600 dark:text-amber-400">حد الطلب</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
