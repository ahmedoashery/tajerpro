import {
  BookOpen,
  ChevronDown,
  FileSpreadsheet,
  FolderKanban,
  Layers,
  Settings,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReportSubTab, RolePermissionsMap, StaffUser } from '../shared/types';
import { getEffectivePermissions } from '../utils/formatters';
import type { HelpModalTab } from './HelpCenterModal';
import type { NavTabId } from './Sidebar';
import { APP_THEMES, type AppThemeId } from '../utils/themes';

export type QuickMenuKey = 'file' | 'registration' | 'reports' | 'coding' | 'settings';

export type SettingsTargetTab =
  | 'store_activity'
  | 'appearance'
  | 'pos_policies'
  | 'treasuries'
  | 'templates'
  | 'payments'
  | 'data_xlsx'
  | 'server_license';

export type PartnersTargetTab = 'customers' | 'suppliers' | 'epayments';

export type InventoryTargetModal = 'add_product' | 'batches' | 'promotions' | 'stocktake' | 'movements';

interface QuickMenuItem {
  label?: string;
  shortcut?: string;
  disabled?: boolean;
  divider?: boolean;
  section?: string;
  onClick?: () => void;
}

interface SystemQuickMenuBarProps {
  currentUser: StaffUser;
  rolePermissions: RolePermissionsMap;
  sidebarVisible: boolean;
  darkMode: boolean;
  appTheme: AppThemeId;
  onSelectTheme: (themeId: AppThemeId) => void;
  onOpenTab: (viewId: NavTabId, options?: { forceNew?: boolean }) => void;
  onOpenInventoryModal: (modal: InventoryTargetModal) => void;
  onOpenPartnersTab: (tab: PartnersTargetTab) => void;
  onOpenReportsTab: (tab: ReportSubTab) => void;
  onOpenSettingsTab: (tab: SettingsTargetTab) => void;
  onOpenQuotations?: () => void;
  onOpenShiftClosing: () => void;
  onOpenStoreProfile: () => void;
  onOpenServerConfig: () => void;
  onOpenUserSwitch: () => void;
  onLockScreen: () => void;
  onPrintCurrent: () => void;
  onDownloadBackup: () => void;
  onCloseUnpinnedTabs: () => void;
  onOpenCommandPalette: () => void;
  onToggleSidebar: () => void;
  onToggleDark: () => void;
  onOpenHelp: (tab: HelpModalTab) => void;
  onOpenSetupWizard?: (mode: 'empty_only' | 'new_instance_setup') => void;
}

export function SystemQuickMenuBar({
  currentUser,
  rolePermissions,
  sidebarVisible,
  darkMode,
  appTheme,
  onSelectTheme,
  onOpenTab,
  onOpenInventoryModal,
  onOpenPartnersTab,
  onOpenReportsTab,
  onOpenSettingsTab,
  onOpenStoreProfile,
  onOpenServerConfig,
  onOpenUserSwitch,
  onLockScreen,
  onPrintCurrent,
  onDownloadBackup,
  onCloseUnpinnedTabs,
  onOpenCommandPalette,
  onToggleSidebar,
  onToggleDark,
  onOpenHelp,
  onOpenSetupWizard,
}: SystemQuickMenuBarProps) {
  const [openMenu, setOpenMenu] = useState<QuickMenuKey | null>(null);
  const [dropdownCoords, setDropdownCoords] = useState<{ top: number; left: number; width: number }>({
    top: 38,
    left: 16,
    width: 280,
  });

  const barRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<QuickMenuKey, HTMLButtonElement | null>>({
    file: null,
    registration: null,
    coding: null,
    reports: null,
    settings: null,
  });

  const perms = getEffectivePermissions(currentUser, rolePermissions);
  const canSettingsOrData = Boolean(perms.manage_settings || perms.manage_data_xlsx);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  const openDropdownFor = (key: QuickMenuKey) => {
    const btn = btnRefs.current[key];
    if (btn) {
      const rect = btn.getBoundingClientRect();
      const dropdownWidth = Math.min(288, window.innerWidth - 16);
      // In RTL, align dropdown right edge with button right edge while clamping inside viewport
      const desiredLeft = rect.right - dropdownWidth;
      const clampedLeft = Math.max(8, Math.min(desiredLeft, window.innerWidth - dropdownWidth - 8));
      setDropdownCoords({
        top: rect.bottom + 2,
        left: clampedLeft,
        width: dropdownWidth,
      });
    }
    setOpenMenu(key);
  };

  const toggleMenu = (key: QuickMenuKey) => {
    if (openMenu === key) {
      setOpenMenu(null);
    } else {
      openDropdownFor(key);
    }
  };

  const runAction = (fn: () => void) => {
    setOpenMenu(null);
    fn();
  };

  const menus: Array<{
    key: QuickMenuKey;
    label: string;
    icon: typeof FolderKanban;
    items: QuickMenuItem[];
  }> = [
    {
      key: 'file',
      label: 'ملف',
      icon: FolderKanban,
      items: [
        { label: 'الرئيسية وملخص النشاط', shortcut: 'Alt+1', onClick: () => onOpenTab('dashboard') },
        { label: 'فتح كاشير جديد', shortcut: 'Ctrl+Shift+N', disabled: !perms.pos_sell, onClick: () => onOpenTab('pos', { forceNew: true }) },
        { label: 'تبديل المستخدم', shortcut: 'Ctrl+U', divider: true, onClick: onOpenUserSwitch },
        { label: 'قفل الشاشة / تسجيل الخروج', onClick: onLockScreen },
        { label: 'طباعة الشاشة الحالية', shortcut: 'Ctrl+P', divider: true, onClick: onPrintCurrent },
        { label: 'نسخة احتياطية للبيانات', disabled: !perms.manage_data_xlsx, onClick: onDownloadBackup },
        { label: 'إغلاق التبويبات غير المثبتة', divider: true, onClick: onCloseUnpinnedTabs },
      ],
    },
    {
      key: 'registration',
      label: 'تسجيل',
      icon: Layers,
      items: [
        { section: 'المخازن' },
        { label: 'بيع سريع (الكاشير)', shortcut: 'F2', disabled: !perms.pos_sell, onClick: () => onOpenTab('pos') },
        { label: 'فاتورة بيع', shortcut: 'F3', disabled: !perms.pos_sell, onClick: () => onOpenTab('sales_invoice') },
        { label: 'مرتجع بيع', disabled: !perms.invoice_return, onClick: () => onOpenTab('invoices') },
        { label: 'شراء', disabled: !perms.manage_purchases, onClick: () => onOpenTab('purchases') },
        { label: 'مرتجع شراء', disabled: !perms.manage_purchases, onClick: () => onOpenTab('purchases') },
        { label: 'تحويل بين مخازن (يحتاج ربط شاشة التحويل)', disabled: true, onClick: () => undefined },
        { label: 'محضر جرد', disabled: !perms.edit_prices_stock, onClick: () => onOpenInventoryModal('stocktake') },
        { label: 'تسوية أصناف بالإضافة / بالخصم (تحتاج شاشة التسوية)', disabled: true, onClick: () => undefined },
        { section: 'النقدية', divider: true },
        { label: 'قبض / تحصيل', disabled: !perms.manage_partners, onClick: () => onOpenPartnersTab('epayments') },
        { label: 'صرف / مصروف', disabled: !perms.manage_expenses, onClick: () => onOpenTab('expenses') },
        { label: 'تحويل نقدية بين خزائن (يحتاج ربط شاشة التحويل)', disabled: true, onClick: () => undefined },
      ],
    },
    {
      key: 'reports',
      label: 'تقارير',
      icon: FileSpreadsheet,
      items: [
        { label: 'نظرة عامة على النشاط', shortcut: 'Alt+5', disabled: !perms.view_reports, onClick: () => onOpenReportsTab('executive_overview') },
        { label: 'الأرباح والخسائر', disabled: !perms.view_reports, onClick: () => onOpenReportsTab('profit_loss') },
        { label: 'المبيعات والأرباح', divider: true, disabled: !perms.view_reports, onClick: () => onOpenReportsTab('sales_profit') },
        { label: 'أرباح الأصناف', disabled: !perms.view_reports, onClick: () => onOpenReportsTab('product_profit') },
        { label: 'تقرير المشتريات (سيتم ربطه في مرحلة التقارير)', disabled: true, onClick: () => undefined },
        { label: 'استعلام صنف وجرد المخزون', divider: true, disabled: !perms.view_reports, onClick: () => onOpenReportsTab('item_inquiry') },
        { label: 'حالة المخزون وتقييمه', disabled: !perms.view_reports, onClick: () => onOpenReportsTab('inventory_health') },
        { label: 'الشركاء وحصص الأرباح', divider: true, disabled: !perms.view_reports, onClick: () => onOpenReportsTab('equity_partners') },
        { label: 'التقارير المخصصة والمجدولة', disabled: !perms.view_reports, onClick: () => onOpenReportsTab('custom_report') },
      ],
    },
    {
      key: 'coding',
      label: 'تكويد',
      icon: Layers,
      items: [
        { label: 'مخزن', onClick: () => onOpenTab('inventory') },
        { label: 'صنف', divider: true, disabled: !perms.edit_prices_stock, onClick: () => onOpenInventoryModal('add_product') },
        { label: 'خزينة (نقدية / بنك / محفظة)', divider: true, disabled: !canSettingsOrData, onClick: () => onOpenSettingsTab('treasuries') },
        { section: 'الحسابات' },
        { label: 'العملاء', disabled: !perms.manage_partners, onClick: () => onOpenPartnersTab('customers') },
        { label: 'الموردون', disabled: !perms.manage_partners, onClick: () => onOpenPartnersTab('suppliers') },
        { label: 'الشركاء والمستثمرون', disabled: !perms.view_reports, onClick: () => onOpenReportsTab('equity_partners') },
        { label: 'مصروف', divider: true, disabled: !perms.manage_expenses, onClick: () => onOpenTab('expenses') },
      ],
    },
    {
      key: 'settings',
      label: 'إعدادات',
      icon: Settings,
      items: [
        { label: 'بيانات النشاط وبيانات الطباعة', disabled: !perms.manage_settings, onClick: onOpenStoreProfile },
        { label: 'النشاط التجاري والبيانات العامة', disabled: !canSettingsOrData, onClick: () => onOpenSettingsTab('store_activity') },
        { label: 'المظهر والثيمات والخطوط', divider: true, disabled: !canSettingsOrData, onClick: () => onOpenSettingsTab('appearance') },
        { label: 'سياسات التشغيل والكاشير', disabled: !canSettingsOrData, onClick: () => onOpenSettingsTab('pos_policies') },
        { label: 'الخزائن ووسائل الدفع', divider: true, disabled: !canSettingsOrData, onClick: () => onOpenSettingsTab('treasuries') },
        { label: 'قوالب الطباعة', disabled: !canSettingsOrData, onClick: () => onOpenSettingsTab('templates') },
        { label: 'استيراد وتصدير Excel', divider: true, disabled: !canSettingsOrData, onClick: () => onOpenSettingsTab('data_xlsx') },
        { label: 'المستخدمون والصلاحيات', disabled: !perms.manage_security_rbac, onClick: () => onOpenTab('security_license') },
        { label: 'الخادم وقواعد البيانات', disabled: !perms.manage_security_rbac, onClick: onOpenServerConfig },
        ...(onOpenSetupWizard ? [{ label: 'مسح البيانات / إعداد نسخة جديدة', divider: true, disabled: !perms.manage_security_rbac, onClick: () => onOpenSetupWizard('new_instance_setup') }] : []),
        { section: 'المساعدة والمظهر', divider: true },
        { label: 'دليل استخدام النظام', onClick: () => onOpenHelp('guide') },
        { label: 'اختصارات لوحة المفاتيح', onClick: () => onOpenHelp('shortcuts') },
        { label: 'البحث الشامل والأوامر السريعة', shortcut: 'Ctrl+K', onClick: onOpenCommandPalette },
        { label: sidebarVisible ? 'إخفاء الشريط الجانبي' : 'إظهار الشريط الجانبي', shortcut: 'Ctrl+B', onClick: onToggleSidebar },
        { label: darkMode ? 'التبديل للوضع الفاتح' : 'التبديل للوضع الداكن', onClick: onToggleDark },
        ...APP_THEMES.map((theme, index) => ({ label: `${appTheme === theme.id ? '✓ ' : ''}ثيم: ${theme.shortNameAr}`, divider: index === 0, onClick: () => onSelectTheme(theme.id) })),
        { label: 'حول تاجر برو ومعلومات الترخيص', divider: true, onClick: () => onOpenHelp('about') },
      ],
    },
  ];

  const activeMenuObj = openMenu ? menus.find((m) => m.key === openMenu) : null;

  return (
    <div
      ref={barRef}
      className="no-print flex min-h-[40px] lg:min-h-[34px] items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/95 px-2 sm:px-3 text-xs select-none dark:border-slate-800 dark:bg-slate-950"
      role="menubar"
      aria-label="القائمة السريعة لتقسيم استخدام النظام"
    >
      <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar py-0.5">
        {menus.map((menu) => {
          const Icon = menu.icon;
          const isOpen = openMenu === menu.key;
          return (
            <button
              key={menu.key}
              ref={(el) => {
                btnRefs.current[menu.key] = el;
              }}
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={isOpen}
              onClick={() => toggleMenu(menu.key)}
              onMouseEnter={() => {
                if (openMenu !== null && openMenu !== menu.key) {
                  openDropdownFor(menu.key);
                }
              }}
              className={`inline-flex min-h-[36px] lg:min-h-[28px] items-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1 font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isOpen
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 shrink-0 ${isOpen ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`} />
              <span>{menu.label}</span>
              <ChevronDown className={`h-3 w-3 shrink-0 transition-transform ${isOpen ? 'rotate-180' : 'opacity-60'}`} />
            </button>
          );
        })}
      </div>

      <div className="hidden xl:flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
        <BookOpen className="h-3.5 w-3.5 text-slate-400" />
        <span>التقسيم السريع للنظام</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">F2 الكاشير</span>
        <span aria-hidden="true">/</span>
        <span className="font-mono-num">Ctrl+K بحث</span>
      </div>

      {activeMenuObj && (
        <div
          role="menu"
          style={{
            top: dropdownCoords.top,
            left: dropdownCoords.left,
            width: dropdownCoords.width,
          }}
          className="fixed z-50 rounded-lg border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="px-3.5 py-1 text-[11px] font-bold text-slate-400 dark:text-slate-500">
            قائمة {activeMenuObj.label}
          </div>
          {activeMenuObj.items.map((item, idx) => (
            <div key={idx}>
              {item.divider && <div className="my-1 border-t border-slate-100 dark:border-slate-800" />}
              {item.section && <div className="px-3.5 pt-2 pb-1 text-[10px] font-bold tracking-wide text-emerald-700 dark:text-emerald-400">{item.section}</div>}
              {item.label && <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => { if (item.onClick) runAction(item.onClick); }}
                className="flex w-full min-h-[38px] lg:min-h-[32px] items-center justify-between gap-3 px-3.5 py-1.5 text-right text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-emerald-300"
              >
                <span className="truncate">{item.label}</span>
                {item.shortcut && (
                  <span className="font-mono-num text-[11px] text-slate-400 shrink-0" dir="ltr">
                    {item.shortcut}
                  </span>
                )}
              </button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
