import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Vault,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  DatabaseResetResult,
  StoreActivityId,
  StoreActivityProfile,
  StoreSettings,
} from '../shared/types';
import { formatEGP } from '../utils/formatters';

export type SetupWizardMode = 'empty_only' | 'new_instance_setup';

interface SystemSetupWizardModalProps {
  open: boolean;
  initialMode?: SetupWizardMode;
  onClose: () => void;
  settings: StoreSettings | null;
  activities: StoreActivityProfile[];
  currentUserName?: string;
  canManageSecurity: boolean;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onCompleted: (result: DatabaseResetResult) => void;
}

const VALID_CONFIRMS = new Set(['RESET', 'EMPTY', 'مسح', 'تأكيد']);

export function SystemSetupWizardModal({
  open,
  initialMode = 'new_instance_setup',
  onClose,
  settings,
  activities,
  currentUserName,
  canManageSecurity,
  apiFetch,
  onCompleted,
}: SystemSetupWizardModalProps) {
  const [mode, setMode] = useState<SetupWizardMode>(initialMode);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);

  // Shared Security / Archive State
  const [adminPin, setAdminPin] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [archiveBeforeReset, setArchiveBeforeReset] = useState(true);
  const [downloadingBackup, setDownloadingBackup] = useState(false);

  // Empty-Only PIN override
  const [emptyOwnerPin, setEmptyOwnerPin] = useState('');

  // New Instance Setup Wizard Fields
  const [storeName, setStoreName] = useState('');
  const [activityId, setActivityId] = useState<StoreActivityId>('grocery');
  const [useCustomActivity, setUseCustomActivity] = useState(false);
  const [customActivityName, setCustomActivityName] = useState('');
  const [customActivitySubtitle, setCustomActivitySubtitle] = useState('');
  const [customCategoriesText, setCustomCategoriesText] = useState('');
  const [customUnitsText, setCustomUnitsText] = useState('');
  const [customAttributeLabel, setCustomAttributeLabel] = useState('الصفة / المقاس');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [vatPercent, setVatPercent] = useState('0');
  const [receiptFooter, setReceiptFooter] = useState('شكراً لتعاملكم معنا — أهلاً بكم دائماً');

  const [mainTreasuryName, setMainTreasuryName] = useState('الخزينة الرئيسية');
  const [openingCashBalance, setOpeningCashBalance] = useState('0');
  const [requireLoginOnStart, setRequireLoginOnStart] = useState(true);
  const [autoPrintAfterSale, setAutoPrintAfterSale] = useState(true);
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);

  const [ownerName, setOwnerName] = useState('');
  const [ownerPin, setOwnerPin] = useState('');
  const [cleanStaffOnly, setCleanStaffOnly] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [completedResult, setCompletedResult] = useState<DatabaseResetResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setWizardStep(1);
    setAdminPin('');
    setConfirmPhrase('');
    setArchiveBeforeReset(true);
    setEmptyOwnerPin('');
    setStoreName(initialMode === 'new_instance_setup' ? '' : settings?.storeName || '');
    setActivityId(settings?.activityId || activities[0]?.id || 'grocery');
    setUseCustomActivity(false);
    setCustomActivityName('');
    setCustomActivitySubtitle('');
    setCustomCategoriesText('');
    setCustomUnitsText('');
    setCustomAttributeLabel('الصفة / المقاس');
    setPhone(initialMode === 'new_instance_setup' ? '' : settings?.phone || '');
    setAddress(initialMode === 'new_instance_setup' ? '' : settings?.address || '');
    setTaxNumber('');
    setVatPercent(String(settings?.vatPercent ?? 0));
    setReceiptFooter('شكراً لتعاملكم معنا — أهلاً بكم دائماً');
    setMainTreasuryName('الخزينة الرئيسية');
    setOpeningCashBalance('0');
    setRequireLoginOnStart(settings?.requireLoginOnStart ?? true);
    setAutoPrintAfterSale(settings?.autoPrintAfterSale ?? true);
    setAllowNegativeStock(false);
    setOwnerName(currentUserName || 'صاحب المحل');
    setOwnerPin('');
    setCleanStaffOnly(true);
    setErrMsg(null);
    setCompletedResult(null);
  }, [open, initialMode, settings, activities, currentUserName]);

  if (!open) return null;

  const isConfirmValid = VALID_CONFIRMS.has(confirmPhrase.trim().toUpperCase());
  const selectedActivity = activities.find((a) => a.id === activityId) || activities[0];

  const handleDownloadPreWipeBackup = async () => {
    setDownloadingBackup(true);
    setErrMsg(null);
    try {
      const headers: Record<string, string> = {};
      if (adminPin.trim()) headers['x-admin-pin'] = adminPin.trim();
      const data = await apiFetch('/api/database/export-backup', { headers });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tajirpro-pre-reset-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrMsg(
        err instanceof Error
          ? err.message
          : 'تعذر تصدير النسخة الاحتياطية (تأكد من صلاحية المالك أو إدخال PIN)'
      );
    } finally {
      setDownloadingBackup(false);
    }
  };

  const executeReset = async (targetMode: SetupWizardMode) => {
    setErrMsg(null);

    if (!canManageSecurity && !adminPin.trim()) {
      setErrMsg('يرجى إدخال رمز PIN المالك الحالي لاعتماد عملية مسح أو إعادة تهيئة القاعدة.');
      return;
    }

    if (!isConfirmValid && !adminPin.trim()) {
      setErrMsg('يرجى كتابة كلمة التأكيد (مسح أو RESET) في الخانة المخصصة.');
      return;
    }

    const pinToUse = targetMode === 'empty_only' ? emptyOwnerPin.trim() : ownerPin.trim();
    if (pinToUse && !/^\d{4,12}$/.test(pinToUse)) {
      setErrMsg('الرمز السري (PIN) الجديد يجب أن يكون من 4 إلى 12 رقماً.');
      return;
    }

    if (targetMode === 'new_instance_setup') {
      if (!storeName.trim()) {
        setErrMsg('يرجى إدخال اسم المنشأة / المتجر الجديد في الخطوة الأولى.');
        setWizardStep(1);
        return;
      }
      if (useCustomActivity && !customActivityName.trim()) {
        setErrMsg('يرجى إدخال اسم النشاط التجاري المخصص أو اختيار نشاط من القائمة.');
        setWizardStep(1);
        return;
      }
      const openBal = Number(openingCashBalance || 0);
      if (!Number.isFinite(openBal) || openBal < 0) {
        setErrMsg('الرصيد الافتتاحي للخزينة يجب أن يكون رقماً غير سالب.');
        setWizardStep(2);
        return;
      }
      const vatNum = Number(vatPercent || 0);
      if (!Number.isFinite(vatNum) || vatNum < 0 || vatNum > 30) {
        setErrMsg('نسبة الضريبة يجب أن تكون بين 0% و 30%.');
        setWizardStep(1);
        return;
      }
    }

    const customCategories = customCategoriesText
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const customUnits = customUnitsText
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    setSubmitting(true);
    try {
      const headers: Record<string, string> = {};
      if (adminPin.trim()) {
        headers['x-admin-pin'] = adminPin.trim();
      }
      const payload =
        targetMode === 'empty_only'
          ? {
              mode: 'empty_only',
              confirmPhrase: confirmPhrase.trim() || 'RESET',
              ownerPin: emptyOwnerPin.trim() || undefined,
              archiveBeforeReset,
            }
          : {
              mode: 'new_instance_setup',
              confirmPhrase: confirmPhrase.trim() || 'RESET',
              storeName: storeName.trim(),
              activityId: useCustomActivity ? undefined : activityId,
              customActivityName: useCustomActivity ? customActivityName.trim() : undefined,
              customActivitySubtitle: useCustomActivity
                ? customActivitySubtitle.trim() || undefined
                : undefined,
              customCategories:
                useCustomActivity && customCategories.length > 0 ? customCategories : undefined,
              customUnits: useCustomActivity && customUnits.length > 0 ? customUnits : undefined,
              customAttributeLabel: useCustomActivity
                ? customAttributeLabel.trim() || undefined
                : undefined,
              phone: phone.trim(),
              address: address.trim(),
              taxNumber: taxNumber.trim(),
              vatPercent: Number(vatPercent || 0),
              receiptFooter: receiptFooter.trim(),
              mainTreasuryName: mainTreasuryName.trim() || 'الخزينة الرئيسية',
              openingCashBalance: Number(openingCashBalance || 0),
              requireLoginOnStart,
              autoPrintAfterSale,
              allowNegativeStock,
              ownerName: ownerName.trim() || 'صاحب المحل',
              ownerPin: ownerPin.trim() || undefined,
              cleanStaffOnly,
              archiveBeforeReset,
            };

      const res = await apiFetch<DatabaseResetResult>('/api/database/reset-empty', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      setCompletedResult(res);
      onCompleted(res);
    } catch (err) {
      setErrMsg(
        err instanceof Error ? err.message : 'تعذر تنفيذ مسح البيانات وإعادة التهيئة'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-[2px]">
      <div className="flex w-full max-w-3xl max-h-[92dvh] flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-emerald-600" />
              <span>تصفير البيانات وإعداد نسخة نظام جديدة</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              امسح البيانات التجريبية أو القديمة لإعادة قاعدة البيانات إلى نسخة فارغة، أو أنشئ متجراً جديداً عبر معالج الإعداد.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="إغلاق"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs (Rectangular, zero pills) */}
        {!completedResult && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-3 dark:border-slate-800 dark:bg-slate-950/50 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('empty_only');
                setErrMsg(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 font-bold transition-colors ${
                mode === 'empty_only'
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>مسح البيانات (إعادة لنسخة فارغة تماماً)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('new_instance_setup');
                setErrMsg(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 font-bold transition-colors ${
                mode === 'new_instance_setup'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>إنشاء نسخة جديدة وبدء إعداد النظام</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 text-xs space-y-4">
          {/* Completion Success Screen */}
          {completedResult && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200 space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                  <span>
                    {completedResult.mode === 'new_instance_setup'
                      ? 'تم إنشاء النسخة الجديدة وإعداد النظام بنجاح!'
                      : 'تم مسح جميع البيانات وإعادة قاعدة البيانات لنسخة فارغة نظيفة!'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed">
                  الأصناف: <strong className="font-mono-num">0</strong> · الفواتير:{' '}
                  <strong className="font-mono-num">0</strong> · المشتريات:{' '}
                  <strong className="font-mono-num">0</strong> · العملاء والموردون:{' '}
                  <strong className="font-mono-num">0</strong> · ولن تعود أي بيانات تجريبية عند إعادة تشغيل الخادم.
                </p>
                {completedResult.archiveFileName && (
                  <div className="flex items-center gap-1.5 pt-1 text-[11px] font-semibold">
                    <Archive className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      تم حفظ نسخة أرشيف احتياطية على الخادم باسم:{' '}
                      <code dir="ltr" className="font-mono-num">
                        {completedResult.archiveFileName}
                      </code>
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {completedResult.mode === 'empty_only' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompletedResult(null);
                      setMode('new_instance_setup');
                      setWizardStep(1);
                      setConfirmPhrase('');
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2 font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>بدء معالج إعداد النسخة الفارغة الآن</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-emerald-600 px-6 py-2 font-bold text-white hover:bg-emerald-700"
                >
                  متابعة العمل بالنظام النظيف
                </button>
              </div>
            </div>
          )}

          {/* MODE 1: Empty Only */}
          {!completedResult && mode === 'empty_only' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                  <span>تحذير: تصفير كامل ونهائي لبيانات قاعدة البيانات</span>
                </div>
                <p className="leading-relaxed">
                  سيتم حذف جميع <strong>الأصناف والمخزون، التشغيلات والعروض، الفواتير والمرتجعات، عروض الأسعار، المشتريات، العملاء، الموردين، المصروفات، الورديات، الشركاء، وسجلات التدقيق القديمة</strong> وإيقاف التوليد التلقائي للبيانات التجريبية.
                </p>
                <p className="text-[11px] font-semibold">
                  سيتبقى فقط: حساب المالك الأساسي + خزينة نقدية رئيسية واحدة برصيد 0 + قوالب الطباعة الافتراضية.
                </p>
              </div>

              {!canManageSecurity && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/30 space-y-1.5">
                  <label className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>رمز PIN المالك الحالي (مطلوب لاعتماد التصفير قبل تسجيل الدخول)</span>
                  </label>
                  <input
                    type="password"
                    value={adminPin}
                    onChange={(e) => setAdminPin(e.target.value)}
                    placeholder="أدخل رمز PIN المالك الحالي"
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono-num text-xs dark:border-amber-800 dark:bg-slate-950"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50 space-y-2.5">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Archive className="h-4 w-4 text-emerald-600" />
                    <span>الأمان والنسخ الاحتياطي قبل المسح</span>
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={archiveBeforeReset}
                      onChange={(e) => setArchiveBeforeReset(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <span className="text-slate-700 dark:text-slate-300">
                      حفظ أرشيف JSON تلقائي على الخادم داخل <code dir="ltr">data/archives</code> قبل المسح
                    </span>
                  </label>
                  <button
                    type="button"
                    disabled={downloadingBackup}
                    onClick={handleDownloadPreWipeBackup}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-600" />
                    <span>
                      {downloadingBackup
                        ? 'جاري تجهيز الملف...'
                        : 'تنزيل نسخة احتياطية JSON على جهازك أولاً'}
                    </span>
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50 space-y-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      رمز PIN جديد للمالك (اختياري)
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      value={emptyOwnerPin}
                      onChange={(e) => setEmptyOwnerPin(e.target.value)}
                      placeholder="اتركه فارغاً للإبقاء على الرمز الحالي"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono-num dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-rose-700 dark:text-rose-300 mb-1">
                      اكتب كلمة التأكيد (<code dir="ltr">مسح</code> أو <code dir="ltr">RESET</code>) *
                    </label>
                    <input
                      type="text"
                      value={confirmPhrase}
                      onChange={(e) => setConfirmPhrase(e.target.value)}
                      placeholder="اكتب: مسح أو RESET"
                      className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 font-mono-num font-bold focus:border-rose-600 focus:outline-none dark:border-rose-800 dark:bg-slate-900"
                    />
                  </div>
                </div>
              </div>

              {errMsg && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                  {errMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold dark:border-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={submitting || (!isConfirmValid && !adminPin.trim())}
                  onClick={() => executeReset('empty_only')}
                  className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-5 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{submitting ? 'جاري مسح البيانات...' : 'تأكيد مسح البيانات وإعادة نسخة فارغة'}</span>
                </button>
              </div>
            </div>
          )}

          {/* MODE 2: New Clean Instance & Setup Wizard (4 Steps) */}
          {!completedResult && mode === 'new_instance_setup' && (
            <div className="space-y-5">
              {/* Stepper */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 1 as const, label: '1. المنشأة والنشاط', icon: Building2 },
                  { id: 2 as const, label: '2. الخزينة والسياسات', icon: Vault },
                  { id: 3 as const, label: '3. المالك والأمان', icon: ShieldCheck },
                  { id: 4 as const, label: '4. المراجعة والتأكيد', icon: CheckCircle2 },
                ].map((s) => {
                  const Icon = s.icon;
                  const active = wizardStep === s.id;
                  const done = wizardStep > s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setWizardStep(s.id);
                        setErrMsg(null);
                      }}
                      className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-right font-semibold transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : done
                          ? 'border-emerald-200 bg-white text-emerald-700 dark:border-emerald-900/40 dark:bg-slate-900 dark:text-emerald-400'
                          : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-950'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{s.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Step 1: Store & Commercial Activity */}
              {wizardStep === 1 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        اسم المتجر / المنشأة الجديدة *
                      </label>
                      <input
                        type="text"
                        required
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        placeholder="مثال: متجر الفتح الحديث"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        رقم الهاتف
                      </label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="01000000000"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono-num text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        العنوان التفصيلي
                      </label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="المحافظة — الشارع — رقم المحل"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        الرقم الضريبي / السجل التجاري
                      </label>
                      <input
                        type="text"
                        value={taxNumber}
                        onChange={(e) => setTaxNumber(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono-num text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        نسبة ضريبة القيمة المضافة %
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        step={0.5}
                        value={vatPercent}
                        onChange={(e) => setVatPercent(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono-num text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        تذييل الفواتير والإيصالات
                      </label>
                      <input
                        type="text"
                        value={receiptFooter}
                        onChange={(e) => setReceiptFooter(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div>
                        <div className="font-bold text-slate-700 dark:text-slate-200">
                          اختر نوع النشاط التجاري (يُثبّت عند إنشاء قاعدة البيانات)
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          يحدد الأقسام والوحدات والسمات الأساسية ولا يُغيّر عشوائياً بعد التأسيس.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUseCustomActivity((v) => !v)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                          useCustomActivity
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        }`}
                      >
                        {useCustomActivity
                          ? 'العودة لاختيار من القائمة'
                          : '+ نشاط تجاري مخصص (غير موجود بالقائمة)'}
                      </button>
                    </div>

                    {useCustomActivity ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/20 space-y-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                              اسم النشاط المخصص *
                            </label>
                            <input
                              type="text"
                              value={customActivityName}
                              onChange={(e) => setCustomActivityName(e.target.value)}
                              placeholder="مثال: قطع غيار سيارات / مكتبة / عطارة / مستلزمات طبية"
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                              وصف مختصر للنشاط (اختياري)
                            </label>
                            <input
                              type="text"
                              value={customActivitySubtitle}
                              onChange={(e) => setCustomActivitySubtitle(e.target.value)}
                              placeholder="مثال: تجارة الجملة والتجزئة والخدمات"
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                              الأقسام الافتراضية (مفصولة بفاصلة)
                            </label>
                            <input
                              type="text"
                              value={customCategoriesText}
                              onChange={(e) => setCustomCategoriesText(e.target.value)}
                              placeholder="مثال: فلاتر، زيوت، إكسسوارات، عام"
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                              وحدات البيع الافتراضية (مفصولة بفاصلة)
                            </label>
                            <input
                              type="text"
                              value={customUnitsText}
                              onChange={(e) => setCustomUnitsText(e.target.value)}
                              placeholder="مثال: قطعة، طقم، علبة، كرتونة"
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                              تسمية السمة الإضافية للأصناف (مثال: المقاس / الموديل / رقم التشغيل)
                            </label>
                            <input
                              type="text"
                              value={customAttributeLabel}
                              onChange={(e) => setCustomAttributeLabel(e.target.value)}
                              placeholder="الصفة / المقاس"
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {activities.map((act) => {
                          const selected = activityId === act.id;
                          return (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => setActivityId(act.id)}
                              className={`rounded-lg border p-3 text-right transition-colors ${
                                selected
                                  ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/30'
                                  : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 font-bold text-slate-900 dark:text-white">
                                <span>{act.nameAr}</span>
                                {selected && (
                                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                                    مختار
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {act.subtitleAr}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Step 2: Opening Cash & POS Policies */}
              {wizardStep === 2 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        اسم الخزينة النقدية الرئيسية
                      </label>
                      <input
                        type="text"
                        value={mainTreasuryName}
                        onChange={(e) => setMainTreasuryName(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        الرصيد الافتتاحي بالدرج (ج.م)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={openingCashBalance}
                        onChange={(e) => setOpeningCashBalance(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono-num font-bold dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="font-bold text-slate-800 dark:text-slate-200">
                      سياسات التشغيل والأمان الافتراضية
                    </div>
                    {[
                      {
                        checked: requireLoginOnStart,
                        set: setRequireLoginOnStart,
                        title: 'إلزام تسجيل الدخول برمز PIN عند تشغيل النظام',
                        desc: 'يفتح بوابة التحقق الآمن أولاً لحماية المبيعات والتقارير.',
                      },
                      {
                        checked: autoPrintAfterSale,
                        set: setAutoPrintAfterSale,
                        title: 'فتح نافذة طباعة الإيصال تلقائياً بعد إتمام البيع',
                        desc: 'يسرّع إصدار فواتير الكاشير فور السداد.',
                      },
                      {
                        checked: allowNegativeStock,
                        set: setAllowNegativeStock,
                        title: 'السماح بالبيع بالسالب عند نفاد الرصيد الدفتري',
                        desc: 'يعطل إيقاف البيع إذا كان الرصيد الدفتري صفراً مؤقتاً.',
                      },
                    ].map((opt, idx) => (
                      <label
                        key={idx}
                        className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                      >
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{opt.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">{opt.desc}</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={opt.checked}
                          onChange={(e) => opt.set(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-emerald-600 shrink-0"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Step 3: Owner Account & Security */}
              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        اسم صاحب المحل / المدير العام
                      </label>
                      <input
                        type="text"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="صاحب المحل"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        رمز PIN الجديد للمالك (4-12 رقماً — اختياري)
                      </label>
                      <input
                        type="password"
                        dir="ltr"
                        value={ownerPin}
                        onChange={(e) => setOwnerPin(e.target.value)}
                        placeholder="اتركه فارغاً للإبقاء على الرمز الحالي"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono-num focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  <label className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        البدء بحساب المالك فقط وتصفية حسابات الموظفين التجريبية
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        يوصى به لبدء نظام إنتاجي حقيقي ثم إضافة الموظفين وصلاحياتهم من شاشة الصلاحيات.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={cleanStaffOnly}
                      onChange={(e) => setCleanStaffOnly(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-emerald-600 shrink-0"
                    />
                  </label>
                </div>
              )}

              {/* Step 4: Review & Final Confirm */}
              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50 space-y-2">
                    <div className="font-bold text-slate-900 dark:text-white">
                      ملخص النسخة الجديدة قبل الاعتماد
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-200">
                      <div>
                        اسم المنشأة: <strong className="text-emerald-700 dark:text-emerald-400">{storeName || '— غير مدخل —'}</strong>
                      </div>
                      <div>
                        النشاط التجاري:{' '}
                        <strong>
                          {useCustomActivity
                            ? customActivityName.trim() || 'نشاط مخصص'
                            : selectedActivity?.nameAr || activityId}
                        </strong>
                      </div>
                      <div>
                        الخزينة الافتتاحية: <strong>{mainTreasuryName || 'الخزينة الرئيسية'}</strong> (
                        <span className="font-mono-num font-bold">
                          {formatEGP(Number(openingCashBalance || 0))}
                        </span>
                        )
                      </div>
                      <div>
                        نسبة الضريبة: <strong className="font-mono-num">{vatPercent || 0}%</strong>
                      </div>
                      <div>
                        حساب المالك: <strong>{ownerName || 'صاحب المحل'}</strong>
                      </div>
                      <div>
                        رمز الدخول الجديد: <strong>{ownerPin.trim() ? 'سيتم تعيين الرمز الجديد' : 'الإبقاء على الرمز الحالي'}</strong>
                      </div>
                    </div>
                  </div>

                  {!canManageSecurity && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/30 space-y-1.5">
                      <label className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>رمز PIN المالك الحالي (مطلوب قبل تسجيل الدخول)</span>
                      </label>
                      <input
                        type="password"
                        value={adminPin}
                        onChange={(e) => setAdminPin(e.target.value)}
                        placeholder="أدخل رمز PIN المالك الحالي"
                        className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono-num text-xs dark:border-amber-800 dark:bg-slate-950"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800 space-y-2.5">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={archiveBeforeReset}
                          onChange={(e) => setArchiveBeforeReset(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-emerald-600"
                        />
                        <span>أرشفة البيانات السابقة تلقائياً على الخادم قبل المسح</span>
                      </label>
                      <button
                        type="button"
                        disabled={downloadingBackup}
                        onClick={handleDownloadPreWipeBackup}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Download className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{downloadingBackup ? 'جاري التنزيل...' : 'تنزيل نسخة احتياطية JSON قبل البدء'}</span>
                      </button>
                    </div>

                    <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20 space-y-1.5">
                      <label className="block font-bold text-amber-900 dark:text-amber-200">
                        اكتب كلمة التأكيد (<code dir="ltr">مسح</code> أو <code dir="ltr">RESET</code>) *
                      </label>
                      <input
                        type="text"
                        value={confirmPhrase}
                        onChange={(e) => setConfirmPhrase(e.target.value)}
                        placeholder="اكتب: مسح أو RESET"
                        className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono-num font-bold focus:border-emerald-600 focus:outline-none dark:border-amber-800 dark:bg-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}

              {errMsg && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                  {errMsg}
                </div>
              )}

              {/* Step Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    wizardStep > 1
                      ? setWizardStep((s) => (s - 1) as 1 | 2 | 3 | 4)
                      : onClose()
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  {wizardStep > 1 ? (
                    <>
                      <ArrowRight className="h-3.5 w-3.5" />
                      <span>السابق</span>
                    </>
                  ) : (
                    <span>إلغاء</span>
                  )}
                </button>

                {wizardStep < 4 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (wizardStep === 1 && !storeName.trim()) {
                        setErrMsg('يرجى كتابة اسم المتجر / المنشأة الجديدة أولاً.');
                        return;
                      }
                      if (wizardStep === 1 && useCustomActivity && !customActivityName.trim()) {
                        setErrMsg('يرجى كتابة اسم النشاط التجاري المخصص أو اختيار نشاط من القائمة.');
                        return;
                      }
                      setErrMsg(null);
                      setWizardStep((s) => (s + 1) as 1 | 2 | 3 | 4);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 font-bold text-white hover:bg-emerald-700"
                  >
                    <span>التالي</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting || (!isConfirmValid && !adminPin.trim())}
                    onClick={() => executeReset('new_instance_setup')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>{submitting ? 'جاري التهيئة...' : 'اعتماد النسخة الجديدة وتصفير البيانات'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
