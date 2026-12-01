import {
  AlertTriangle,
  Database,
  PanelRight,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  User,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  LicenseStatus,
  StaffUser,
  StoreActivityProfile,
  StoreSettings,
} from '../shared/types';
import { ROLE_LABELS } from '../utils/formatters';
import type { NavTabId } from './Sidebar';

export type StatusBarItemKey =
  | 'sync'
  | 'storeName'
  | 'activity'
  | 'user'
  | 'lowStock'
  | 'sidebar'
  | 'database'
  | 'license'
  | 'tabs'
  | 'clock';

export type StatusBarPrefs = Record<StatusBarItemKey, boolean>;

const STORAGE_KEY = 'tajirpro_statusbar_prefs_v1';

const DEFAULT_STATUSBAR_PREFS: StatusBarPrefs = {
  sync: true,
  storeName: false,
  activity: true,
  user: true,
  lowStock: true,
  sidebar: true,
  database: true,
  license: true,
  tabs: true,
  clock: true,
};

const STATUSBAR_LABELS: Array<{ key: StatusBarItemKey; label: string }> = [
  { key: 'sync', label: 'حالة الاتصال والمزامنة' },
  { key: 'storeName', label: 'اسم المحل / المنشأة' },
  { key: 'activity', label: 'النشاط التجاري الحالي' },
  { key: 'user', label: 'الموظف الحالي وتبديل الحساب' },
  { key: 'lowStock', label: 'تنبيه الأصناف المنخفضة' },
  { key: 'sidebar', label: 'حالة الشريط الجانبي' },
  { key: 'database', label: 'محرك قاعدة البيانات' },
  { key: 'license', label: 'حالة الترخيص والأيام' },
  { key: 'tabs', label: 'عدد التبويبات المفتوحة' },
  { key: 'clock', label: 'الساعة المباشرة' },
];

function loadStatusBarPrefs(): StatusBarPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATUSBAR_PREFS;
    const parsed = JSON.parse(raw) as Partial<StatusBarPrefs>;
    return { ...DEFAULT_STATUSBAR_PREFS, ...parsed };
  } catch {
    return DEFAULT_STATUSBAR_PREFS;
  }
}

interface StatusBarProps {
  wsConnected: boolean;
  serverlessHttp?: boolean;
  connectedTerminals: number;
  settings: StoreSettings;
  activeActivity: StoreActivityProfile;
  currentUser: StaffUser;
  license: LicenseStatus;
  lowStockTotal: number;
  openTabCount: number;
  sidebarVisible: boolean;
  onOpenTab: (viewId: NavTabId) => void;
  onOpenUserSwitch: () => void;
  onToggleSidebar: () => void;
  onOpenServerConfig?: (tab: 'database' | 'license') => void;
}

export function StatusBar({
  wsConnected,
  serverlessHttp = false,
  connectedTerminals,
  settings,
  activeActivity,
  currentUser,
  license,
  lowStockTotal,
  openTabCount,
  sidebarVisible,
  onOpenTab,
  onOpenUserSwitch,
  onToggleSidebar,
  onOpenServerConfig,
}: StatusBarProps) {
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
  );
  const [prefs, setPrefs] = useState<StatusBarPrefs>(loadStatusBarPrefs);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ bottom: number; left: number }>({
    bottom: 38,
    left: 12,
  });

  const btnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota errors
    }
  }, [prefs]);

  useEffect(() => {
    if (!customizerOpen) return;
    const syncPosition = () => {
      const el = btnRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - 272));
      setPopoverPos({
        bottom: window.innerHeight - rect.top + 6,
        left,
      });
    };
    syncPosition();

    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!btnRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setCustomizerOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCustomizerOpen(false);
    };

    window.addEventListener('resize', syncPosition);
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('resize', syncPosition);
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [customizerOpen]);

  const togglePref = (key: StatusBarItemKey) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetPrefs = () => {
    setPrefs(DEFAULT_STATUSBAR_PREFS);
  };

  const segments = useMemo(() => {
    const list: Array<{ id: StatusBarItemKey; node: ReactNode }> = [];

    if (prefs.sync) {
      list.push({
        id: 'sync',
        node: (
          <span className="inline-flex shrink-0 items-center gap-1.5 font-medium">
            {wsConnected || serverlessHttp ? (
              <Wifi className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span className="hidden sm:inline">
              {wsConnected
                ? `مزامنة لحظية (${connectedTerminals})`
                : serverlessHttp
                  ? 'متصل (HTTPS)'
                  : 'غير متصل بالخادم'}
            </span>
            <span className="sm:hidden">
              {wsConnected ? `متصل (${connectedTerminals})` : serverlessHttp ? 'متصل' : 'أوفلاين'}
            </span>
          </span>
        ),
      });
    }

    if (prefs.storeName) {
      list.push({
        id: 'storeName',
        node: (
          <button
            type="button"
            onClick={() => onOpenTab('dashboard')}
            className="inline-flex shrink-0 items-center gap-1 hover:text-slate-900 dark:hover:text-white"
          >
            <Store className="h-3 w-3 shrink-0 text-slate-400" />
            <strong className="text-slate-800 dark:text-slate-200">{settings.storeName}</strong>
          </button>
        ),
      });
    }

    if (prefs.activity) {
      list.push({
        id: 'activity',
        node: (
          <button
            type="button"
            onClick={() => onOpenTab('dashboard')}
            className="inline-flex shrink-0 items-center gap-1 hover:text-slate-900 dark:hover:text-white"
          >
            <span className="hidden md:inline text-slate-400">النشاط:</span>
            <strong className="text-slate-800 dark:text-slate-200">{activeActivity.nameAr}</strong>
          </button>
        ),
      });
    }

    if (prefs.user) {
      list.push({
        id: 'user',
        node: (
          <button
            type="button"
            onClick={onOpenUserSwitch}
            className="inline-flex shrink-0 items-center gap-1 hover:text-slate-900 dark:hover:text-white"
          >
            <User className="h-3 w-3 shrink-0" />
            <span>
              {currentUser.name}
              <span className="hidden md:inline text-slate-400"> ({ROLE_LABELS[currentUser.role]})</span>
            </span>
          </button>
        ),
      });
    }

    if (prefs.lowStock && lowStockTotal > 0) {
      list.push({
        id: 'lowStock',
        node: (
          <button
            type="button"
            onClick={() => onOpenTab('inventory')}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300"
          >
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span className="font-mono-num">{lowStockTotal} نواقص</span>
          </button>
        ),
      });
    }

    if (prefs.sidebar) {
      list.push({
        id: 'sidebar',
        node: (
          <button
            type="button"
            onClick={onToggleSidebar}
            className="hidden lg:inline-flex shrink-0 items-center gap-1 hover:text-slate-900 dark:hover:text-white"
          >
            <PanelRight className="h-3 w-3 shrink-0" />
            <span>الجانبي: {sidebarVisible ? 'ظاهر' : 'مخفي'}</span>
          </button>
        ),
      });
    }

    if (prefs.database) {
      list.push({
        id: 'database',
        node: (
          <button
            type="button"
            onClick={() =>
              onOpenServerConfig ? onOpenServerConfig('database') : onOpenTab('security_license')
            }
            className="inline-flex shrink-0 items-center gap-1 hover:text-slate-900 dark:hover:text-white"
          >
            <Database className="h-3 w-3 shrink-0" />
            <span className="hidden sm:inline">
              {settings.dbDriver === 'mysql' ? 'MySQL خارجي' : 'SQLite محلي'}
            </span>
            <span className="sm:hidden">{settings.dbDriver === 'mysql' ? 'MySQL' : 'SQLite'}</span>
          </button>
        ),
      });
    }

    if (prefs.license) {
      list.push({
        id: 'license',
        node: (
          <button
            type="button"
            onClick={() =>
              onOpenServerConfig ? onOpenServerConfig('license') : onOpenTab('security_license')
            }
            className={`inline-flex shrink-0 items-center gap-1 font-medium ${
              license.valid
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            <ShieldCheck className="h-3 w-3 shrink-0" />
            <span className="font-mono-num">
              {license.valid ? `ساري (${license.daysRemaining}ي)` : 'غير مرخص'}
            </span>
          </button>
        ),
      });
    }

    if (prefs.tabs) {
      list.push({
        id: 'tabs',
        node: (
          <span className="hidden sm:inline shrink-0 font-mono-num text-slate-500 dark:text-slate-400">
            {openTabCount} تبويب
          </span>
        ),
      });
    }

    return list;
  }, [
    prefs,
    wsConnected,
    serverlessHttp,
    connectedTerminals,
    settings.storeName,
    settings.dbDriver,
    activeActivity.nameAr,
    currentUser.name,
    currentUser.role,
    lowStockTotal,
    sidebarVisible,
    license.valid,
    license.daysRemaining,
    openTabCount,
    onOpenTab,
    onOpenUserSwitch,
    onToggleSidebar,
    onOpenServerConfig,
  ]);

  return (
    <footer className="no-print relative flex h-8 shrink-0 flex-nowrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-2.5 sm:px-3 text-[11px] text-slate-600 select-none whitespace-nowrap overflow-hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
      {/* Strictly single-line horizontally scrollable status track */}
      <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar">
        {segments.length === 0 ? (
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            شريط الحالة مخصص (جميع العناصر مخفية)
          </span>
        ) : (
          segments.map((seg, i) => (
            <Fragment key={seg.id}>
              {i > 0 && <span className="h-3 w-px shrink-0 bg-slate-200 dark:bg-slate-700/80" />}
              {seg.node}
            </Fragment>
          ))
        )}
      </div>

      {/* Pinned End Controls (Clock + Customize Toggle) */}
      <div className="flex shrink-0 flex-nowrap items-center gap-2 border-r border-slate-200 pr-2 dark:border-slate-800">
        {prefs.clock && (
          <span className="font-mono-num text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {clockText}
          </span>
        )}

        <button
          ref={btnRef}
          type="button"
          onClick={() => setCustomizerOpen((o) => !o)}
          title="تخصيص عناصر شريط الحالة"
          className={`inline-flex h-6 shrink-0 items-center gap-1 rounded px-1.5 text-[11px] font-medium transition-colors ${
            customizerOpen
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
          }`}
        >
          <SlidersHorizontal className="h-3 w-3 shrink-0" />
          <span className="hidden md:inline">تخصيص الشريط</span>
        </button>
      </div>

      {customizerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ bottom: popoverPos.bottom, left: popoverPos.left, zIndex: 80 }}
            className="fixed w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/60 text-xs"
          >
            <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <span className="font-display font-bold text-slate-900 dark:text-slate-100">
                تخصيص شريط الحالة
              </span>
              <button
                type="button"
                onClick={resetPrefs}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
              >
                <RotateCcw className="h-3 w-3" />
                <span>افتراضي</span>
              </button>
            </div>

            <div className="max-h-64 space-y-1 overflow-y-auto">
              {STATUSBAR_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/80"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[item.key])}
                    onChange={() => togglePref(item.key)}
                    className="h-3.5 w-3.5 rounded accent-emerald-600"
                  />
                </label>
              ))}
            </div>
          </div>,
          document.body
        )}
    </footer>
  );
}
