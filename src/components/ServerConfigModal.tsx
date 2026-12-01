import {
  Activity,
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { normalizeServerUrl } from '../hooks/useStoreSync';
import type {
  IntegrityReport,
  LicenseStatus,
  ServerRuntimeInfo,
  StoreSettings,
} from '../shared/types';
import { downloadProtectedArchive } from '../utils/exportUtils';
import { SearchableSelect } from './ui/SearchableSelect';

export type ServerConfigTab = 'server' | 'database' | 'license' | 'diagnostics';

interface ServerConfigModalProps {
  open: boolean;
  initialTab?: ServerConfigTab;
  loginMode?: boolean;
  authToken?: string;
  onClose: () => void;
  serverUrl: string;
  onChangeServerUrl: (url: string) => void;
  settings: StoreSettings | null;
  license?: LicenseStatus | null;
  canManageSecurity: boolean;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onSaved: (msg: string) => void;
  onOpenSetupWizard?: (mode: 'empty_only' | 'new_instance_setup') => void;
}

export function ServerConfigModal({
  open,
  initialTab = 'server',
  loginMode = false,
  authToken,
  onClose,
  serverUrl,
  onChangeServerUrl,
  settings,
  license,
  canManageSecurity,
  apiFetch,
  onSaved,
  onOpenSetupWizard,
}: ServerConfigModalProps) {
  const [tab, setTab] = useState<ServerConfigTab>(
    loginMode && initialTab !== 'server' && initialTab !== 'database' ? 'database' : initialTab
  );

  // Tab 1: Server Endpoint & Health
  const [endpointMode, setEndpointMode] = useState<'same_origin' | 'custom'>(
    serverUrl ? 'custom' : 'same_origin'
  );
  const [customUrl, setCustomUrl] = useState(serverUrl || 'http://192.168.1.10:3000');
  const [pingResult, setPingResult] = useState<{
    ok: boolean;
    latencyMs: number;
    storeName?: string;
    dbDriver?: string;
    message: string;
  } | null>(null);
  const [pinging, setPinging] = useState(false);

  // Tab 2: Database Server Connection & Database Dropdown
  const [dbDriver, setDbDriver] = useState<'sqlite' | 'mysql'>(settings?.dbDriver || 'sqlite');
  const [mysqlForm, setMysqlForm] = useState({
    host: settings?.mysqlConfig.host || '127.0.0.1',
    port: settings?.mysqlConfig.port || 3306,
    database: settings?.mysqlConfig.database || 'tajirpro_pos',
    user: settings?.mysqlConfig.user || 'tajirpro_user',
    password: '',
    ssl: Boolean(settings?.mysqlConfig.ssl),
    connectionLimit: settings?.mysqlConfig.connectionLimit || 10,
    connected: Boolean(settings?.mysqlConfig.connected),
  });
  const [showMysqlPassword, setShowMysqlPassword] = useState(false);
  const [availableDatabases, setAvailableDatabases] = useState<string[]>([]);
  const [fetchingDatabases, setFetchingDatabases] = useState(false);
  const [databasesServerVersion, setDatabasesServerVersion] = useState<string>('');
  const [adminPinOverride, setAdminPinOverride] = useState('');
  const [dbMsg, setDbMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingMysql, setTestingMysql] = useState(false);
  const [provisioningMysql, setProvisioningMysql] = useState(false);
  const [savingDb, setSavingDb] = useState(false);

  // Tab 3: License & Security Control
  const [licenseInput, setLicenseInput] = useState('');
  const [generatedKey, setGeneratedKey] = useState('');
  const [licenseMsg, setLicenseMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [activatingLicense, setActivatingLicense] = useState(false);

  // Tab 4: Runtime Diagnostics
  const [runtimeInfo, setRuntimeInfo] = useState<ServerRuntimeInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [integrity, setIntegrity] = useState<IntegrityReport | null>(null);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [downloadingArchive, setDownloadingArchive] = useState<string | null>(null);

  const loadRuntimeInfo = useCallback(async () => {
    if (loginMode || !canManageSecurity) return;
    setLoadingInfo(true);
    try {
      const info = await apiFetch<ServerRuntimeInfo>('/api/server/info');
      setRuntimeInfo(info);
    } catch {
      // ignore if unreachable or unauthenticated pre-login
    } finally {
      setLoadingInfo(false);
    }
  }, [apiFetch, canManageSecurity, loginMode]);

  useEffect(() => {
    if (!open) return;
    const resolvedTab =
      loginMode && initialTab !== 'server' && initialTab !== 'database' ? 'database' : initialTab;
    setTab(resolvedTab);
    setEndpointMode(serverUrl ? 'custom' : 'same_origin');
    if (serverUrl) setCustomUrl(serverUrl);
    if (settings) {
      setDbDriver(settings.dbDriver);
      setMysqlForm((prev) => ({
        ...prev,
        host: settings.mysqlConfig.host,
        port: settings.mysqlConfig.port,
        database: settings.mysqlConfig.database,
        user: settings.mysqlConfig.user || prev.user || 'root',
        ssl: Boolean(settings.mysqlConfig.ssl),
        connectionLimit: settings.mysqlConfig.connectionLimit || 10,
        connected: Boolean(settings.mysqlConfig.connected),
      }));
    }
    setAvailableDatabases([]);
    setDatabasesServerVersion('');
    setShowMysqlPassword(false);
    setDbMsg(null);
    setLicenseMsg(null);
    setPingResult(null);
    if (!loginMode && canManageSecurity) {
      loadRuntimeInfo();
    }
  }, [open, initialTab, loginMode, canManageSecurity, serverUrl, settings, loadRuntimeInfo]);

  const databaseDropdownOptions = useMemo(() => {
    if (dbDriver === 'sqlite') {
      const baseList = availableDatabases.length > 0 ? availableDatabases : ['tajirpro.db'];
      return baseList.map((name) => ({
        value: name,
        label: name,
        sublabel: 'قاعدة SQLite محلية (ملف مضمن)',
      }));
    }
    const merged = Array.from(
      new Set(
        [...availableDatabases, mysqlForm.database].filter((d) => Boolean(d && d.trim()))
      )
    );
    return merged.map((name) => ({
      value: name,
      label: name,
      sublabel: availableDatabases.includes(name)
        ? 'قاعدة بيانات مكتشفة على السيرفر'
        : 'القاعدة المسجلة حالياً في الإعدادات',
    }));
  }, [dbDriver, availableDatabases, mysqlForm.database]);

  if (!open) return null;

  const targetBase = endpointMode === 'same_origin' ? '' : normalizeServerUrl(customUrl);

  const authHeaders = (): Record<string, string> => {
    const h: Record<string, string> = {};
    if (adminPinOverride.trim()) {
      h['x-admin-pin'] = adminPinOverride.trim();
    }
    return h;
  };

  const handleTestServerHealth = async () => {
    setPinging(true);
    setPingResult(null);
    const url = targetBase ? `${targetBase}/api/health` : '/api/health';
    const t0 = performance.now();
    try {
      const res = await fetch(url);
      const latencyMs = Math.max(1, Math.round(performance.now() - t0));
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        throw new Error(`HTTP ${res.status} (${url})`);
      }
      const data = (await res.json()) as {
        ok: boolean;
        storeName: string;
        dbDriver: string;
      };
      setPingResult({
        ok: true,
        latencyMs,
        storeName: data.storeName,
        dbDriver: data.dbDriver,
        message: `الخادم متصل ويعمل بكفاءة (${latencyMs}ms) — المتجر: ${data.storeName}`,
      });
    } catch (err) {
      setPingResult({
        ok: false,
        latencyMs: Math.round(performance.now() - t0),
        message:
          err instanceof Error
            ? `تعذر الوصول للخادم (${err.message})`
            : 'تعذر الوصول لعنوان الخادم المحدد',
      });
    } finally {
      setPinging(false);
    }
  };

  const handleApplyServerEndpoint = () => {
    const nextUrl = endpointMode === 'same_origin' ? '' : normalizeServerUrl(customUrl);
    onChangeServerUrl(nextUrl);
    onSaved(
      nextUrl
        ? `تم توجيه النظام إلى الخادم: ${nextUrl}`
        : 'تم ضبط الاتصال على الخادم المحلي الافتراضي (Same-Origin)'
    );
    onClose();
  };

  const handleFetchDatabases = async () => {
    setFetchingDatabases(true);
    setDbMsg(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        driver: 'sqlite' | 'mysql';
        databases: string[];
        serverVersion?: string;
        message: string;
      }>('/api/database/list-databases', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          dbDriver,
          host: mysqlForm.host,
          port: mysqlForm.port,
          user: mysqlForm.user,
          password: mysqlForm.password,
          ssl: mysqlForm.ssl,
        }),
      });
      setAvailableDatabases(res.databases || []);
      setDatabasesServerVersion(res.serverVersion || '');
      if (res.driver === 'mysql' && res.databases?.length) {
        if (!res.databases.includes(mysqlForm.database)) {
          setMysqlForm((p) => ({ ...p, database: res.databases[0], connected: true }));
        } else {
          setMysqlForm((p) => ({ ...p, connected: true }));
        }
      }
      setDbMsg({ ok: res.ok, text: res.message });
    } catch (err) {
      setDbMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر جلب قائمة قواعد البيانات من السيرفر',
      });
    } finally {
      setFetchingDatabases(false);
    }
  };

  const handleTestMysql = async () => {
    setTestingMysql(true);
    setDbMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/database/test-mysql', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(mysqlForm),
      });
      setDbMsg({ ok: res.ok, text: res.message });
      if (res.ok) {
        setMysqlForm((p) => ({ ...p, connected: true }));
      }
    } catch (err) {
      setDbMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'فشل اختبار الاتصال بـ MySQL',
      });
    } finally {
      setTestingMysql(false);
    }
  };

  const handleProvisionMysql = async () => {
    setProvisioningMysql(true);
    setDbMsg(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/database/provision-mysql', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(mysqlForm),
      });
      setDbMsg({ ok: res.ok, text: res.message });
    } catch (err) {
      setDbMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر إنشاء الجداول في MySQL',
      });
    } finally {
      setProvisioningMysql(false);
    }
  };

  const handleSaveDatabaseConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDb(true);
    setDbMsg(null);
    try {
      let nextConnected = mysqlForm.connected;
      if (dbDriver === 'mysql') {
        const testRes = await apiFetch<{ ok: boolean; message: string }>('/api/database/test-mysql', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify(mysqlForm),
        });
        if (!testRes.ok) {
          setDbMsg({ ok: false, text: testRes.message });
          return;
        }
        nextConnected = true;
      }
      await apiFetch('/api/database/config', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          dbDriver,
          mysqlConfig: { ...mysqlForm, connected: nextConnected },
        }),
      });
      setDbMsg({ ok: true, text: 'تم اعتماد قاعدة البيانات وحفظ إعدادات السيرفر بنجاح.' });
      if (!loginMode) {
        loadRuntimeInfo();
      }
      onSaved(
        dbDriver === 'mysql'
          ? `تم اعتماد قاعدة MySQL (${mysqlForm.database}) وبدء النظام بنجاح`
          : 'تم اعتماد قاعدة البيانات المحلية (SQLite WAL) بنجاح'
      );
      if (loginMode) {
        onClose();
      }
    } catch (err) {
      setDbMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر حفظ إعدادات قاعدة البيانات',
      });
    } finally {
      setSavingDb(false);
    }
  };

  const handleIssueDemoLicense = async (tier: 'pro' | 'enterprise') => {
    setLicenseMsg(null);
    try {
      const res = await apiFetch<{ licenseKey: string }>('/api/security/license/issue-demo', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          tier,
          durationDays: 365,
          maxTerminals: tier === 'enterprise' ? 25 : 5,
        }),
      });
      setGeneratedKey(res.licenseKey);
      setLicenseInput(res.licenseKey);
      setLicenseMsg({ ok: true, text: `تم توليد مفتاح ${tier.toUpperCase()} سنوي موقع برقم بصمة الجهاز.` });
    } catch (err) {
      setLicenseMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر توليد المفتاح — تأكد من إدخال رمز PIN المالك',
      });
    }
  };

  const handleActivateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    setActivatingLicense(true);
    setLicenseMsg(null);
    try {
      await apiFetch('/api/security/license/activate', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ licenseKey: licenseInput }),
      });
      setLicenseMsg({ ok: true, text: 'تم التحقق من التوقيع الرقمي Ed25519 وتفعيل الترخيص بنجاح.' });
      onSaved('تم تفعيل الترخيص الموثق للنظام بنجاح');
    } catch (err) {
      setLicenseMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'فشل تفعيل الترخيص',
      });
    } finally {
      setActivatingLicense(false);
    }
  };

  const handleDownloadArchive = async (endpointPath: string, filename: string) => {
    setDownloadingArchive(filename);
    setDbMsg(null);
    try {
      await downloadProtectedArchive(serverUrl, endpointPath, filename, authToken);
      onSaved(`تم تنزيل حزمة المشروع (${filename}) بنجاح`);
    } catch (err) {
      setDbMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر تنزيل الملف — تأكد من تسجيل الدخول بحساب المالك',
      });
    } finally {
      setDownloadingArchive(null);
    }
  };

  const handleBackupDownload = async () => {
    const data = await apiFetch('/api/database/export-backup');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tajirpro-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onSaved('تم تنزيل نسخة احتياطية كاملة بصيغة JSON');
  };

  const handleCheckIntegrity = async () => {
    const res = await apiFetch<IntegrityReport>('/api/security/integrity');
    setIntegrity(res);
  };

  const handleResetDemo = async () => {
    setResettingDemo(true);
    setDbMsg(null);
    try {
      await apiFetch('/api/database/reset-demo', {
        method: 'POST',
        headers: authHeaders(),
      });
      onSaved('تمت استعادة البيانات الافتراضية المؤقتة للتجربة');
      loadRuntimeInfo();
    } catch (err) {
      setDbMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'تعذر إعادة ضبط بيانات التجربة',
      });
    } finally {
      setResettingDemo(false);
    }
  };

  const renderAdminPinPrompt = () =>
    !canManageSecurity ? (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/30 space-y-2">
        <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
          <KeyRound className="h-3.5 w-3.5" />
          <span>التفويض الأمني (مطلوب قبل الدخول أو للصلاحيات المقيدة)</span>
        </div>
        <input
          type="password"
          value={adminPinOverride}
          onChange={(e) => setAdminPinOverride(e.target.value)}
          placeholder="أدخل رمز PIN المالك لاعتماد التعديلات الحساسة"
          className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono-num text-xs text-slate-900 dark:border-amber-800 dark:bg-slate-950 dark:text-slate-100"
        />
      </div>
    ) : null;

  return (
    <div className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5 max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Server className="h-4 w-4 text-emerald-600" />
              <span>
                {loginMode
                  ? 'التحكم في سيرفر قاعدة البيانات وبدء النظام'
                  : 'التحكم الكامل في الخادم وقواعد البيانات والترخيص'}
              </span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {loginMode
                ? 'استعرض وعدّل بيانات الاتصال بسيرفر قاعدة البيانات واختر القاعدة المطلوبة من القائمة المنسدلة لبدء النظام.'
                : 'إدارة عنوان الخادم (محلي / شبكة LAN / سحابي)، محرك SQLite أو MySQL 8.0، وتفعيل التراخيص المشفرة'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 text-xs">
          <button
            type="button"
            onClick={() => setTab('database')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'database'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <Database className="h-3.5 w-3.5 text-emerald-600" />
            <span>سيرفر قاعدة البيانات (SQLite / MySQL)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('server')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === 'server'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <Globe className="h-3.5 w-3.5 text-emerald-600" />
            <span>عنوان الخادم والربط</span>
          </button>
          {!loginMode && (
            <>
              <button
                type="button"
                onClick={() => setTab('license')}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab === 'license'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>الترخيص والتشفير</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('diagnostics')}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab === 'diagnostics'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                <Activity className="h-3.5 w-3.5 text-emerald-600" />
                <span>التشخيص والصيانة</span>
              </button>
            </>
          )}
        </div>

        {/* Tab 1: Server Endpoint & Health */}
        {tab === 'server' && (
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                وضع الاتصال بالخادم (Server Endpoint)
              </label>
              <SearchableSelect
                value={endpointMode}
                onChange={(val) => setEndpointMode(val as 'same_origin' | 'custom')}
                options={[
                  {
                    value: 'same_origin',
                    label: 'الخادم المحلي الحالي (Same-Origin)',
                    sublabel: window.location.origin,
                  },
                  {
                    value: 'custom',
                    label: 'خادم شبكة محلية (LAN) أو سحابي مخصص',
                    sublabel: 'ربط عدة أجهزة كاشير بخادم رئيسي واحد',
                  },
                ]}
                searchPlaceholder="ابحث في أوضاع الاتصال..."
              />
            </div>

            {endpointMode === 'custom' && (
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">عنوان الخادم (HTTP/HTTPS URL)</label>
                <input
                  dir="ltr"
                  type="url"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="http://192.168.1.10:3000"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono-num text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  يتم استخدام نفس العنوان تلقائياً لمزامنة المخزون اللحظية عبر WebSocket.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleTestServerHealth}
                disabled={pinging}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${pinging ? 'animate-spin' : ''}`} />
                <span>فحص اتصال وسرعة استجابة الخادم</span>
              </button>

              <button
                type="button"
                onClick={handleApplyServerEndpoint}
                className="rounded-lg bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                اعتماد عنوان الخادم وإعادة المزامنة
              </button>
            </div>

            {pingResult && (
              <div
                className={`rounded-lg border p-3 text-xs font-medium ${
                  pingResult.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300'
                }`}
              >
                {pingResult.message}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Database Server Connection & Database Selection Dropdown */}
        {tab === 'database' && (
          <form onSubmit={handleSaveDatabaseConfig} className="space-y-4 text-xs">
            {renderAdminPinPrompt()}

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                محرك قاعدة البيانات النشط
              </label>
              <SearchableSelect
                value={dbDriver}
                onChange={(val) => {
                  setDbDriver(val as 'sqlite' | 'mysql');
                  setAvailableDatabases([]);
                  setDbMsg(null);
                }}
                options={[
                  {
                    value: 'sqlite',
                    label: 'قاعدة بيانات محلية فورية (SQLite WAL)',
                    sublabel: 'تعمل محلياً بدون خادم إضافي وبسرعة فائقة',
                  },
                  {
                    value: 'mysql',
                    label: 'خادم قواعد بيانات خارجي / شبكي (MySQL 8.0)',
                    sublabel: 'للفروع المتعددة والخوادم المركزية',
                  },
                ]}
              />
            </div>

            {dbDriver === 'mysql' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 font-bold text-slate-800 dark:text-slate-200">
                  <span>بيانات الاتصال بسيرفر MySQL</span>
                  {databasesServerVersion && (
                    <span className="font-mono-num text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      إصدار السيرفر: {databasesServerVersion}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">المضيف (Host / IP)</label>
                  <input
                    dir="ltr"
                    value={mysqlForm.host}
                    onChange={(e) => setMysqlForm({ ...mysqlForm, host: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">المنفذ (Port)</label>
                  <input
                    dir="ltr"
                    type="number"
                    value={mysqlForm.port}
                    onChange={(e) => setMysqlForm({ ...mysqlForm, port: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">اسم المستخدم (User)</label>
                  <input
                    dir="ltr"
                    value={mysqlForm.user}
                    onChange={(e) => setMysqlForm({ ...mysqlForm, user: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">كلمة المرور (Password)</label>
                  <div className="relative">
                    <input
                      dir="ltr"
                      type={showMysqlPassword ? 'text' : 'password'}
                      value={mysqlForm.password}
                      onChange={(e) => setMysqlForm({ ...mysqlForm, password: e.target.value })}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 pl-9 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMysqlPassword((s) => !s)}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title={showMysqlPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    >
                      {showMysqlPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-semibold text-slate-700 dark:text-slate-200">
                      اختيار قاعدة البيانات من السيرفر
                    </label>
                    <button
                      type="button"
                      onClick={handleFetchDatabases}
                      disabled={fetchingDatabases}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                    >
                      <RefreshCw className={`h-3 w-3 ${fetchingDatabases ? 'animate-spin' : ''}`} />
                      <span>{fetchingDatabases ? 'جاري جلب القواعد...' : 'جلب قواعد البيانات المتاحة'}</span>
                    </button>
                  </div>
                  <SearchableSelect
                    value={mysqlForm.database}
                    onChange={(val) => setMysqlForm({ ...mysqlForm, database: val })}
                    options={databaseDropdownOptions}
                    placeholder="اختر قاعدة البيانات من القائمة..."
                    searchPlaceholder="ابحث باسم قاعدة البيانات..."
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">حد الاتصالات (Pool Limit)</label>
                  <input
                    dir="ltr"
                    type="number"
                    min={1}
                    max={100}
                    value={mysqlForm.connectionLimit}
                    onChange={(e) =>
                      setMysqlForm({ ...mysqlForm, connectionLimit: Number(e.target.value) || 10 })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <label className="flex items-center gap-2 pt-5 cursor-pointer text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={mysqlForm.ssl}
                    onChange={(e) => setMysqlForm({ ...mysqlForm, ssl: e.target.checked })}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span className="font-medium">تفعيل اتصال مشفر SSL/TLS</span>
                </label>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    اختيار قاعدة البيانات المحلية (SQLite)
                  </span>
                  <button
                    type="button"
                    onClick={handleFetchDatabases}
                    disabled={fetchingDatabases}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                  >
                    <RefreshCw className={`h-3 w-3 ${fetchingDatabases ? 'animate-spin' : ''}`} />
                    <span>{fetchingDatabases ? 'جاري التحديث...' : 'تحديث قائمة القواعد المحلية'}</span>
                  </button>
                </div>
                <SearchableSelect
                  value={databaseDropdownOptions[0]?.value || 'tajirpro.db'}
                  onChange={() => {}}
                  options={databaseDropdownOptions}
                  placeholder="اختر قاعدة البيانات المحلية..."
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {dbDriver === 'mysql' && (
                <>
                  <button
                    type="button"
                    onClick={handleTestMysql}
                    disabled={testingMysql}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {testingMysql ? 'جاري الاختبار...' : 'اختبار الاتصال بالسيرفر'}
                  </button>

                  {!loginMode && (
                    <button
                      type="button"
                      onClick={handleProvisionMysql}
                      disabled={provisioningMysql}
                      className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/50 whitespace-nowrap shrink-0"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      <span>{provisioningMysql ? 'جاري التهيئة...' : 'تهيئة قاعدة البيانات المختارة'}</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="submit"
                disabled={savingDb}
                className="mr-auto rounded-lg bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {savingDb
                  ? 'جاري الاعتماد...'
                  : loginMode
                    ? 'اعتماد قاعدة البيانات وبدء النظام'
                    : 'حفظ واعتماد إعدادات القاعدة'}
              </button>
            </div>

            {dbMsg && (
              <div
                className={`rounded-lg border p-3 font-medium ${
                  dbMsg.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300'
                }`}
              >
                {dbMsg.text}
              </div>
            )}
          </form>
        )}

        {/* Tab 3: Cryptographic License & Security Control */}
        {!loginMode && tab === 'license' && (
          <div className="space-y-4 text-xs">
            {renderAdminPinPrompt()}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950 space-y-1.5">
                <div className="text-slate-500">حالة الترخيص الحالية</div>
                <div
                  className={`text-sm font-bold flex items-center gap-1.5 ${
                    license?.valid ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {license?.valid ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <ShieldAlert className="h-4 w-4" />
                  )}
                  <span>{license?.valid ? 'ترخيص موثق ساري' : license?.reason || 'غير مفعل'}</span>
                </div>
                {license?.payload && (
                  <div className="font-mono-num text-[11px] text-slate-600 dark:text-slate-400">
                    الباقة: {license.payload.tier.toUpperCase()} · متبقي {license.daysRemaining} يوم · حتى{' '}
                    {license.payload.maxTerminals} أجهزة
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950 space-y-1.5">
                <div className="text-slate-500">بصمة الجهاز المرتبط (Machine ID)</div>
                <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white break-all">
                  {license?.machineFingerprint || '—'}
                </div>
                <div className="text-[11px] text-emerald-600 font-semibold">
                  {license?.signatureVerified
                    ? 'التوقيع الرقمي Ed25519 سليم ومطابق 100%'
                    : 'بانتظار مفتاح موقع صالح'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleIssueDemoLicense('pro')}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
                <span>توليد مفتاح PRO (5 أجهزة)</span>
              </button>
              <button
                type="button"
                onClick={() => handleIssueDemoLicense('enterprise')}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/50 whitespace-nowrap shrink-0"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>توليد مفتاح Enterprise (25 جهاز)</span>
              </button>
              <button
                type="button"
                onClick={handleCheckIntegrity}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>فحص سلسلة الفواتير SHA-256</span>
              </button>
            </div>

            <form onSubmit={handleActivateLicense} className="space-y-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-200">
                تفعيل مفتاح ترخيص موقع (TP1....)
              </label>
              <textarea
                rows={3}
                dir="ltr"
                value={licenseInput}
                onChange={(e) => setLicenseInput(e.target.value)}
                placeholder={generatedKey || 'TP1....'}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono-num text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={!licenseInput.trim() || activatingLicense}
                className="rounded-lg bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {activatingLicense ? 'جاري التحقق...' : 'التحقق من التوقيع وتفعيل الترخيص'}
              </button>
            </form>

            {licenseMsg && (
              <div
                className={`rounded-lg border p-3 font-medium ${
                  licenseMsg.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300'
                }`}
              >
                {licenseMsg.text}
              </div>
            )}

            {integrity && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {integrity.chainIntact
                    ? `جميع الفواتير سليمة ومؤمنة (${integrity.validInvoices} / ${integrity.totalInvoicesChecked} فاتورة)`
                    : `تم رصد اختلاف في ${integrity.brokenInvoiceIds.length} فواتير`}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Runtime Diagnostics & Maintenance */}
        {!loginMode && tab === 'diagnostics' && (
          <div className="space-y-4 text-xs">
            {renderAdminPinPrompt()}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="text-slate-500">محرك القاعدة النشط</div>
                <div className="mt-1 font-mono-num text-sm font-bold text-emerald-600">
                  {runtimeInfo?.dbDriver === 'mysql' ? 'MySQL 8.0' : 'SQLite WAL'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="text-slate-500">حجم ملف SQLite المحلي</div>
                <div className="mt-1 font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                  {runtimeInfo ? `${runtimeInfo.sqliteSizeKb} KB` : '—'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="text-slate-500">إصدار Node.js / وقت التشغيل</div>
                <div className="mt-1 font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                  {runtimeInfo ? `${runtimeInfo.nodeVersion} · ${runtimeInfo.uptimeSec}s` : '—'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="text-slate-500">الأصناف / الفواتير</div>
                <div className="mt-1 font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                  {runtimeInfo ? `${runtimeInfo.productCount} صنف · ${runtimeInfo.invoiceCount} فاتورة` : '—'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="text-slate-500">وضع التزامن (WAL)</div>
                <div className="mt-1 font-semibold text-emerald-600">
                  {runtimeInfo?.sqliteWal ? 'مفعل (سريع وآمن)' : 'قياسي'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="text-slate-500">الأجهزة المتصلة الآن</div>
                <div className="mt-1 font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                  {runtimeInfo?.connectedTerminals ?? '—'} جهاز
                </div>
              </div>
            </div>

            {runtimeInfo && (
              <div className="rounded-lg border border-slate-200 px-3 py-2 font-mono-num text-[11px] text-slate-500 dark:border-slate-800">
                مسار القاعدة المحلية: <span dir="ltr">{runtimeInfo.sqlitePath}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadRuntimeInfo}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingInfo ? 'animate-spin' : ''}`} />
                <span>تحديث القراءات</span>
              </button>

              <button
                type="button"
                onClick={handleCheckIntegrity}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>فحص سلامة سلسلة الفواتير (SHA-256)</span>
              </button>

              <button
                type="button"
                onClick={handleBackupDownload}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>تنزيل نسخة احتياطية JSON</span>
              </button>

              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resettingDemo}
                className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${resettingDemo ? 'animate-spin' : ''}`} />
                <span>استعادة البيانات التجريبية</span>
              </button>

              {onOpenSetupWizard && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSetupWizard('empty_only');
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>مسح البيانات (نسخة فارغة)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSetupWizard('new_instance_setup');
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>معالج إنشاء نسخة جديدة</span>
                  </button>
                </>
              )}
            </div>

            {canManageSecurity && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/20 space-y-2.5">
                <div className="font-bold text-slate-900 dark:text-white">
                  تنزيل حزمة المشروع للتشغيل التلقائي محلياً أو النشر على Vercel (مصرح للمالك فقط)
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  بعد فك الضغط، انقر نقراً مزدوجاً على <span dir="ltr" className="font-mono-num font-bold">START-WINDOWS.bat</span> أو{' '}
                  <span dir="ltr" className="font-mono-num font-bold">START-MAC-LINUX.command</span> ليتم تثبيت الحزم وتشغيل الخادم وفتح المتصفح تلقائياً.
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(downloadingArchive)}
                    onClick={() => handleDownloadArchive('/api/download/full-project.zip', 'tajirpro-full-project.zip')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>تنزيل المشروع الكامل للتشغيل التلقائي (ZIP)</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(downloadingArchive)}
                    onClick={() => handleDownloadArchive('/api/download/nuxt-project.zip', 'tajirpro-nuxt-prisma-mysql.zip')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-600" />
                    <span>تنزيل نسخة Nuxt + Prisma + MySQL لـ Vercel (ZIP)</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(downloadingArchive)}
                    onClick={() => handleDownloadArchive('/api/download/windows7-project.zip', 'tajirpro-windows7.zip')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-2 font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5 text-sky-600" />
                    <span>نسخة Windows 7 (Node 12/13) (ZIP)</span>
                  </button>
                </div>
              </div>
            )}

            {integrity && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {integrity.chainIntact
                    ? `جميع الفواتير سليمة ومؤمنة (${integrity.validInvoices} / ${integrity.totalInvoicesChecked} فاتورة)`
                    : `تم رصد اختلاف في ${integrity.brokenInvoiceIds.length} فواتير`}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
