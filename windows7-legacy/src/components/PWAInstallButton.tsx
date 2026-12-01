import { AppWindow, CheckCircle2, Download, MonitorDown, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({
  compact = false,
  fullWidth = false,
  label = 'تثبيت كبرنامج سطح مكتب',
}: {
  compact?: boolean;
  fullWidth?: boolean;
  label?: string;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <div
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>يعمل الآن في نافذة برنامج سطح مكتب مستقلة</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="تثبيت البرنامج كتطبيق سطح مكتب مستقل بنقرة واحدة"
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap ${
          compact ? 'px-2.5 py-1 text-xs' : 'px-4 py-2 text-xs'
        } ${fullWidth ? 'w-full' : ''}`}
      >
        <MonitorDown className="h-3.5 w-3.5 shrink-0" />
        <span>{compact ? 'تطبيق سطح المكتب' : label}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        title="تثبيت أو فتح النظام كبرنامج سطح مكتب مستقل (PWA / نافذة تطبيق)"
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/50 whitespace-nowrap ${
          compact ? 'px-2.5 py-1 text-xs' : 'px-4 py-2 text-xs'
        } ${fullWidth ? 'w-full' : ''}`}
      >
        {isIOS ? (
          <Smartphone className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        ) : (
          <AppWindow className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        )}
        <span className={compact ? 'hidden sm:inline' : ''}>
          {compact ? 'تطبيق سطح المكتب' : label}
        </span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MonitorDown className="h-4 w-4 text-emerald-600" />
                <span>فتح وتثبيت تاجر برو كبرنامج سطح مكتب (بسرعة وبنقرة واحدة)</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <p>لتثبيت النظام على الآيفون أو الآيباد (iOS Safari):</p>
                <ol className="list-decimal list-inside space-y-1.5 font-medium text-slate-800 dark:text-slate-100">
                  <li className="flex items-center gap-1.5">
                    <span>1. اضغط على زر المشاركة</span>
                    <Share className="inline h-3.5 w-3.5 text-emerald-600" />
                    <span>في شريط Safari.</span>
                  </li>
                  <li>2. اختر &quot;إضافة إلى الشاشة الرئيسية&quot; (Add to Home Screen).</li>
                  <li>3. اضغط &quot;إضافة&quot; ليعمل كتطبيق مستقل.</li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30 space-y-1.5">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                    الطريقة 1 (الأسرع — تثبيت فوري من المتصفح PWA):
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-slate-700 dark:text-slate-200">
                    <li>
                      في متصفح <strong>Chrome</strong> أو <strong>Edge</strong>: اضغط أيقونة الشاشة/التثبيت في أقصى شريط العنوان، أو افتح قائمة المتصفح (⋮ أو ⋯) ← <strong>التطبيقات (Apps)</strong> ← <strong>تثبيت تاجر برو كتطبيق</strong>.
                    </li>
                    <li>
                      سيتم إنشاء أيقونة على <strong>سطح المكتب</strong> وتشغيل النظام في نافذة برنامج مستقلة تماماً بدون أشرطة المتصفح.
                    </li>
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950 space-y-1.5">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Download className="h-3.5 w-3.5 text-emerald-600" />
                    <span>الطريقة 2 (التشغيل المحلي المباشر في نافذة برنامج):</span>
                  </div>
                  <p>
                    عند تنزيل المشروع على جهازك، شغّل ملف{' '}
                    <code dir="ltr" className="font-mono-num font-bold">BUILD-DESKTOP-EXE.bat</code> أو{' '}
                    <code dir="ltr" className="font-mono-num font-bold">OPEN-DESKTOP-APP.bat</code> لإنشاء وتشغيل برنامج{' '}
                    <code dir="ltr" className="font-mono-num font-bold">TajirPro.exe</code> مباشرة بنافذة مستقلة وخادم واحد دون تكرار.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-700"
            >
              حسناً، فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-10 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg dark:bg-amber-700">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>وضع عدم الاتصال — يتم استخدام النسخة المخزنة مؤقتاً</span>
    </div>
  );
}
