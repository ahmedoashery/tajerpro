import {
  Award,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Edit3,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Layers,
  Maximize2,
  MessageCircle,
  PackagePlus,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePrint } from '../context/PrintContext';
import { PRICE_TIER_LABELS, resolveTierUnitPrice } from '../shared/pricingUtils';
import { buildPromotionItemsFromCart, findBestPromotion } from '../shared/promotionEngine';
import type {
  Customer,
  Invoice,
  PaymentGatewayConfig,
  PaymentMethod,
  PriceTier,
  Product,
  SalesQuotation,
  StaffUser,
  StoreActivityProfile,
  StorePromotion,
  StoreSettings,
  Supplier,
  TreasuryAccount,
  TreasuryType,
} from '../shared/types';
import {
  formatDateTimeAr,
  formatEGP,
  formatNum,
  PAYMENT_METHOD_LABELS,
  TREASURY_TYPE_LABELS,
} from '../utils/formatters';
import { matchScaleBarcode } from '../utils/scaleBarcode';
import {
  buildWhatsAppUrl,
  copyTextToClipboard,
  formatInvoiceWhatsAppText,
  formatQuotationWhatsAppText,
} from '../utils/whatsappShare';
import { CameraBarcodeModal } from './CameraBarcodeModal';
import { QuotationsPanel } from './invoices/QuotationsPanel';
import {
  QuickAddCustomerModal,
  QuickAddProductModal,
  SplitPaymentModal,
  type SplitAllocationDraft as ModalSplitAllocationDraft,
} from './modals/QuickEntityAndSplitModals';
import { ManagerOverrideModal } from './pos/ManagerOverrideModal';
import { RowContextMenu, type ContextMenuItem } from './ui/RowContextMenu';
import { SearchableSelect, type SearchableSelectOption } from './ui/SearchableSelect';

interface DesktopSalesInvoiceViewProps {
  products: Product[];
  customers: Customer[];
  suppliers?: Supplier[];
  invoices?: Invoice[];
  treasuries: TreasuryAccount[];
  promotions?: StorePromotion[];
  quotations?: SalesQuotation[];
  requestedMode?: { mode: 'editor' | 'quotations'; seq: number } | null;
  requestedEditInvoice?: { invoice: Invoice; seq: number } | null;
  activeActivity: StoreActivityProfile;
  settings: StoreSettings;
  paymentConfig: PaymentGatewayConfig;
  currentUser: StaffUser;
  canViewCosts?: boolean;
  canManageSettings?: boolean;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onCheckoutSuccess: (invoice: Invoice, isEdit?: boolean) => void;
  onNotifyError?: (msg: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onEntityCreated?: (msg: string) => void;
  onQuotationMutated?: (msg: string) => void;
  onSettingsUpdated?: () => void;
}

interface InvoiceGridRow {
  rowId: string;
  productId: string;
  priceTier: PriceTier;
  quantity: number;
  unitSalePrice: number;
  discountAmount: number;
}

type InvoiceColumnKey =
  | 'select'
  | 'index'
  | 'product'
  | 'stock'
  | 'priceTier'
  | 'quantity'
  | 'unitPrice'
  | 'discount'
  | 'lineNet'
  | 'actions';

type ToggleableInvoiceColumnKey = Exclude<InvoiceColumnKey, 'product'>;

interface SalesInvoiceDisplayPrefs {
  itemDisplay: {
    showRetailPrice: boolean;
    showHalfWholesalePrice: boolean;
    showWholesalePrice: boolean;
    showStockQty: boolean;
    showBarcode: boolean;
    showCategory: boolean;
    showCostPrice: boolean;
  };
  sections: {
    headerCustomer: boolean;
    headerBarcode: boolean;
    headerRefNotes: boolean;
    bulkTierBar: boolean;
    itemsTable: boolean;
    paymentPanel: boolean;
    summaryPanel: boolean;
    quotationsBar: boolean;
  };
  columns: Record<ToggleableInvoiceColumnKey, boolean>;
  columnWidths: Record<InvoiceColumnKey, number>;
}

const PREFS_STORAGE_KEY = 'tajirpro_sales_invoice_prefs_v1';

const DEFAULT_COLUMN_WIDTHS: Record<InvoiceColumnKey, number> = {
  select: 52,
  index: 44,
  product: 340,
  stock: 134,
  priceTier: 136,
  quantity: 108,
  unitPrice: 126,
  discount: 112,
  lineNet: 138,
  actions: 56,
};

const MIN_COLUMN_WIDTHS: Record<InvoiceColumnKey, number> = {
  select: 44,
  index: 40,
  product: 220,
  stock: 100,
  priceTier: 112,
  quantity: 88,
  unitPrice: 98,
  discount: 88,
  lineNet: 110,
  actions: 48,
};

const DEFAULT_DISPLAY_PREFS: SalesInvoiceDisplayPrefs = {
  itemDisplay: {
    showRetailPrice: true,
    showHalfWholesalePrice: true,
    showWholesalePrice: true,
    showStockQty: true,
    showBarcode: true,
    showCategory: false,
    showCostPrice: false,
  },
  sections: {
    headerCustomer: true,
    headerBarcode: true,
    headerRefNotes: true,
    bulkTierBar: true,
    itemsTable: true,
    paymentPanel: true,
    summaryPanel: true,
    quotationsBar: true,
  },
  columns: {
    select: true,
    index: true,
    stock: true,
    priceTier: true,
    quantity: true,
    unitPrice: true,
    discount: true,
    lineNet: true,
    actions: true,
  },
  columnWidths: { ...DEFAULT_COLUMN_WIDTHS },
};

function loadDisplayPrefs(): SalesInvoiceDisplayPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_DISPLAY_PREFS;
    const parsed = JSON.parse(raw) as Partial<SalesInvoiceDisplayPrefs>;
    return {
      itemDisplay: { ...DEFAULT_DISPLAY_PREFS.itemDisplay, ...(parsed.itemDisplay || {}) },
      sections: { ...DEFAULT_DISPLAY_PREFS.sections, ...(parsed.sections || {}) },
      columns: { ...DEFAULT_DISPLAY_PREFS.columns, ...(parsed.columns || {}) },
      columnWidths: { ...DEFAULT_COLUMN_WIDTHS, ...(parsed.columnWidths || {}) },
    };
  } catch {
    return DEFAULT_DISPLAY_PREFS;
  }
}

const METHOD_TO_TREASURY_TYPE: Record<string, TreasuryType> = {
  cash: 'cash_drawer',
  instapay: 'instapay',
  vodafone_cash: 'wallet',
  card: 'bank_pos',
};

function makeEmptyRow(defaultTier: 'retail' | 'half_wholesale' | 'wholesale' = 'retail'): InvoiceGridRow {
  return {
    rowId: `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    productId: '',
    priceTier: defaultTier,
    quantity: 1,
    unitSalePrice: 0,
    discountAmount: 0,
  };
}

const MAX_WALKIN_CHANGE_DISCOUNT = 10;

function serializeInvoiceDraft(params: {
  rows: InvoiceGridRow[];
  customerId: string;
  paymentMethod: PaymentMethod;
  splitAllocations: ModalSplitAllocationDraft[];
  paymentRef: string;
  dueDate: string;
  notes: string;
  invoiceDiscount: number;
  paidAmount: string;
  applyPromotion: boolean;
  redeemPoints: boolean;
  useStoreCredit: boolean;
  activeQuotationId: string | null;
}): string {
  const meaningfulRows = params.rows
    .filter((r) => Boolean(r.productId))
    .map((r) => ({
      productId: r.productId,
      priceTier: r.priceTier,
      quantity: Number(r.quantity || 0),
      unitSalePrice: Number(r.unitSalePrice || 0),
      discountAmount: Number(r.discountAmount || 0),
    }));
  return JSON.stringify({
    rows: meaningfulRows,
    customerId: params.customerId,
    paymentMethod: params.paymentMethod,
    splitAllocations:
      params.paymentMethod === 'split'
        ? params.splitAllocations.map((a) => ({
            treasuryId: a.treasuryId,
            method: a.method,
            amount: Number(Number(a.amount || 0).toFixed(2)),
            referenceCode: a.referenceCode.trim(),
          }))
        : [],
    paymentRef: params.paymentRef.trim(),
    dueDate: params.dueDate,
    notes: params.notes.trim(),
    invoiceDiscount: Number(Number(params.invoiceDiscount || 0).toFixed(2)),
    paidAmount: params.paidAmount.trim(),
    applyPromotion: params.applyPromotion,
    redeemPoints: params.redeemPoints,
    useStoreCredit: params.useStoreCredit,
    activeQuotationId: params.activeQuotationId,
  });
}

const CLEAN_NEW_INVOICE_SNAPSHOT = serializeInvoiceDraft({
  rows: [],
  customerId: '',
  paymentMethod: 'cash',
  splitAllocations: [],
  paymentRef: '',
  dueDate: '',
  notes: '',
  invoiceDiscount: 0,
  paidAmount: '',
  applyPromotion: true,
  redeemPoints: false,
  useStoreCredit: false,
  activeQuotationId: null,
});

export function DesktopSalesInvoiceView({
  products: propProducts,
  customers: propCustomers,
  suppliers = [],
  invoices = [],
  treasuries,
  promotions = [],
  quotations = [],
  requestedMode = null,
  requestedEditInvoice = null,
  activeActivity,
  settings,
  paymentConfig,
  currentUser,
  canViewCosts = false,
  canManageSettings = false,
  apiFetch,
  onCheckoutSuccess,
  onNotifyError,
  onDirtyChange,
  onEntityCreated,
  onQuotationMutated,
  onSettingsUpdated,
}: DesktopSalesInvoiceViewProps) {
  const { printDocument, openPrintPreview } = usePrint();
  const [allowDuplicateItems, setAllowDuplicateItems] = useState<boolean>(
    Boolean(settings.allowDuplicateInvoiceItems)
  );
  const [savingDupSetting, setSavingDupSetting] = useState(false);
  const lastHandledEditSeqRef = useRef<number>(0);
  const [displayPrefs, setDisplayPrefs] = useState<SalesInvoiceDisplayPrefs>(loadDisplayPrefs);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [resizingCol, setResizingCol] = useState<InvoiceColumnKey | null>(null);
  const resizeStateRef = useRef<{ col: InvoiceColumnKey; startX: number; startW: number } | null>(
    null
  );

  // Locally created entities merged immediately so user stays inside invoice flow
  const [localCreatedCustomers, setLocalCreatedCustomers] = useState<Customer[]>([]);
  const [localCreatedProducts, setLocalCreatedProducts] = useState<Product[]>([]);
  const [quickAddCustomerOpen, setQuickAddCustomerOpen] = useState(false);
  const [quickAddProductOpen, setQuickAddProductOpen] = useState(false);
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [rowContextMenu, setRowContextMenu] = useState<{
    x: number;
    y: number;
    row: InvoiceGridRow;
    index: number;
  } | null>(null);

  const customers = useMemo(() => {
    const map = new Map(propCustomers.map((c) => [c.id, c]));
    for (const c of localCreatedCustomers) {
      if (!map.has(c.id)) map.set(c.id, c);
    }
    return Array.from(map.values());
  }, [propCustomers, localCreatedCustomers]);

  const products = useMemo(() => {
    const map = new Map(propProducts.map((p) => [p.id, p]));
    for (const p of localCreatedProducts) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return Array.from(map.values());
  }, [propProducts, localCreatedProducts]);

  // Invoice Navigation (First / Prev / Next / Last)
  const sortedInvoices = useMemo(
    () => [...invoices].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [invoices]
  );
  const [browsingInvoiceId, setBrowsingInvoiceId] = useState<string | null>(null);
  const browsingIndex = useMemo(
    () => (browsingInvoiceId ? sortedInvoices.findIndex((inv) => inv.id === browsingInvoiceId) : -1),
    [sortedInvoices, browsingInvoiceId]
  );
  const browsedInvoice = browsingIndex >= 0 ? sortedInvoices[browsingIndex] : null;

  const [viewMode, setViewMode] = useState<'editor' | 'quotations'>('editor');
  const [validDays, setValidDays] = useState<number>(7);
  const [savingQuotation, setSavingQuotation] = useState<boolean>(false);
  const [savedQuotation, setSavedQuotation] = useState<SalesQuotation | null>(null);
  const [activeQuotationId, setActiveQuotationId] = useState<string | null>(null);
  const [activeQuotationNumber, setActiveQuotationNumber] = useState<string | null>(null);

  const [defaultTier, setDefaultTier] = useState<'retail' | 'half_wholesale' | 'wholesale'>('retail');
  const [tierApplyScope, setTierApplyScope] = useState<'selected' | 'all'>('all');
  const [rows, setRows] = useState<InvoiceGridRow[]>(() => [makeEmptyRow('retail'), makeEmptyRow('retail')]);
  const [selectedRowIds, setSelectedRowIds] = useState<Record<string, boolean>>({});

  const [customerId, setCustomerId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [selectedTreasuryId, setSelectedTreasuryId] = useState<string>('');
  const [splitAllocations, setSplitAllocations] = useState<ModalSplitAllocationDraft[]>([]);
  const [paymentRef, setPaymentRef] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [invoiceDiscount, setInvoiceDiscount] = useState<number>(0);
  const [paidAmount, setPaidAmount] = useState<string>('');

  const [applyPromotion, setApplyPromotion] = useState<boolean>(true);
  const [redeemPoints, setRedeemPoints] = useState<boolean>(false);
  const [useStoreCredit, setUseStoreCredit] = useState<boolean>(false);

  const [barcodeInput, setBarcodeInput] = useState<string>('');
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const errBannerRef = useRef<HTMLDivElement>(null);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editingInvoiceNumber, setEditingInvoiceNumber] = useState<string | null>(null);
  const [editBaselineSnapshot, setEditBaselineSnapshot] = useState<string | null>(null);
  const [pendingDiscardConfirm, setPendingDiscardConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);
  const [savedInvoice, setSavedInvoice] = useState<Invoice | null>(null);
  const [savedInvoiceMeta, setSavedInvoiceMeta] = useState<{
    customerPhone: string;
    customerBalanceDue?: number;
  } | null>(null);
  const [copiedWhatsapp, setCopiedWhatsapp] = useState<boolean>(false);
  const [activeCustomerDiscountPct, setActiveCustomerDiscountPct] = useState<number | null>(null);
  const [overrideModalOpen, setOverrideModalOpen] = useState<boolean>(false);
  const [pendingPrintTarget, setPendingPrintTarget] = useState<'none' | 'a4' | 'thermal'>('none');
  const [overrideApproval, setOverrideApproval] = useState<{
    authorizerName: string;
    maxApprovedDiscount: number;
  } | null>(null);

  const showValidationError = (msg: string) => {
    setErrMsg(msg);
    onNotifyError?.(msg);
    setTimeout(() => {
      errBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 40);
  };

  useEffect(() => {
    if (!savedInvoice) return;
    const timer = setTimeout(() => setSavedInvoice(null), 4500);
    return () => clearTimeout(timer);
  }, [savedInvoice]);

  useEffect(() => {
    if (!infoMsg) return;
    const timer = setTimeout(() => setInfoMsg(null), 4000);
    return () => clearTimeout(timer);
  }, [infoMsg]);

  useEffect(() => {
    setAllowDuplicateItems(Boolean(settings.allowDuplicateInvoiceItems));
  }, [settings.allowDuplicateInvoiceItems]);

  useEffect(() => {
    if (requestedMode) {
      setViewMode(requestedMode.mode);
    }
  }, [requestedMode]);

  useEffect(() => {
    if (!requestedEditInvoice) return;
    if (requestedEditInvoice.seq === lastHandledEditSeqRef.current) return;
    lastHandledEditSeqRef.current = requestedEditInvoice.seq;
    setViewMode('editor');
    handleStartEditBrowsedInvoice(requestedEditInvoice.invoice);
  }, [requestedEditInvoice]);

  const handleToggleAllowDuplicateItems = async (nextVal: boolean) => {
    setAllowDuplicateItems(nextVal);
    if (canManageSettings) {
      setSavingDupSetting(true);
      try {
        await apiFetch('/api/settings', {
          method: 'POST',
          body: JSON.stringify({ allowDuplicateInvoiceItems: nextVal }),
        });
        onSettingsUpdated?.();
      } catch {
        // local session preference still applies if settings persistence fails
      } finally {
        setSavingDupSetting(false);
      }
    }
    setInfoMsg(
      nextVal
        ? 'تم تفعيل تكرار نفس الصنف كسطور مستقلة داخل الفاتورة.'
        : 'تم تفعيل دمج الكمية تلقائياً عند اختيار صنف مكرر داخل الفاتورة.'
    );
  };

  const activeQuotationsCount = useMemo(
    () => quotations.filter((q) => q.status === 'active').length,
    [quotations]
  );

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const activeTreasuries = useMemo(() => treasuries.filter((t) => t.active), [treasuries]);
  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) || null,
    [customers, customerId]
  );

  useEffect(() => {
    setRedeemPoints(false);
    setUseStoreCredit(false);
  }, [customerId]);

  const matchingTreasuries = useMemo(() => {
    const tType = METHOD_TO_TREASURY_TYPE[paymentMethod];
    if (!tType) return [];
    return activeTreasuries.filter((t) => t.type === tType);
  }, [activeTreasuries, paymentMethod]);

  useEffect(() => {
    if (paymentMethod === 'credit' || paymentMethod === 'split') return;
    if (matchingTreasuries.length === 0) {
      setSelectedTreasuryId('');
      return;
    }
    if (!matchingTreasuries.some((t) => t.id === selectedTreasuryId)) {
      const def = matchingTreasuries.find((t) => t.isDefault) || matchingTreasuries[0];
      setSelectedTreasuryId(def.id);
    }
  }, [paymentMethod, matchingTreasuries, selectedTreasuryId]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(displayPrefs));
    } catch {
      // ignore storage errors
    }
  }, [displayPrefs]);

  useEffect(() => {
    if (!resizingCol) return;
    const handleMouseMove = (e: MouseEvent) => {
      const active = resizeStateRef.current;
      if (!active) return;
      // In RTL tables, columns grow toward the left as mouse moves left (clientX decreases)
      const delta = active.startX - e.clientX;
      const minW = MIN_COLUMN_WIDTHS[active.col];
      const maxW = active.col === 'product' ? 680 : 320;
      const nextW = Math.max(minW, Math.min(maxW, Math.round(active.startW + delta)));
      setDisplayPrefs((prev) => ({
        ...prev,
        columnWidths: {
          ...prev.columnWidths,
          [active.col]: nextW,
        },
      }));
    };
    const handleMouseUp = () => {
      resizeStateRef.current = null;
      setResizingCol(null);
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizingCol]);

  const startResizeColumn = (col: InvoiceColumnKey, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    resizeStateRef.current = {
      col,
      startX: e.clientX,
      startW: displayPrefs.columnWidths[col] ?? DEFAULT_COLUMN_WIDTHS[col],
    };
    setResizingCol(col);
  };

  const resetColumnWidth = (col: InvoiceColumnKey) => {
    setDisplayPrefs((prev) => ({
      ...prev,
      columnWidths: {
        ...prev.columnWidths,
        [col]: DEFAULT_COLUMN_WIDTHS[col],
      },
    }));
  };

  const autoFitColumnWidths = () => {
    let maxNameLen = 22;
    let maxStockLen = 10;
    let maxNetLen = 10;
    for (const r of rows) {
      const p = productById.get(r.productId);
      if (!p) continue;
      maxNameLen = Math.max(maxNameLen, p.name.length);
      maxStockLen = Math.max(maxStockLen, `${formatNum(p.stockQty)} ${p.unit}`.length);
      const gross = Number((r.unitSalePrice * r.quantity).toFixed(2));
      const disc = Math.min(gross, Math.max(0, Number(r.discountAmount || 0)));
      maxNetLen = Math.max(maxNetLen, formatEGP(Math.max(0, gross - disc)).length);
    }
    setDisplayPrefs((prev) => ({
      ...prev,
      columnWidths: {
        ...DEFAULT_COLUMN_WIDTHS,
        product: Math.min(560, Math.max(320, maxNameLen * 9 + 70)),
        stock: Math.min(240, Math.max(134, maxStockLen * 8 + 40)),
        lineNet: Math.min(240, Math.max(138, maxNetLen * 9 + 40)),
      },
    }));
    setInfoMsg('تم ضبط عرض الأعمدة تلقائياً لإظهار كامل البيانات.');
  };

  const productOptions = useMemo<SearchableSelectOption[]>(
    () =>
      products.map((p) => {
        const subParts: string[] = [];
        const cfg = displayPrefs.itemDisplay;
        if (cfg.showBarcode && (p.barcode || p.sku)) subParts.push(p.barcode || p.sku);
        if (cfg.showRetailPrice) subParts.push(`بيع ${formatEGP(p.currentSalePrice)}`);
        if (cfg.showHalfWholesalePrice) subParts.push(`نصف جملة ${formatEGP(p.halfWholesalePrice)}`);
        if (cfg.showWholesalePrice) subParts.push(`جملة ${formatEGP(p.wholesalePrice)}`);
        if (cfg.showStockQty) subParts.push(`متاح ${formatNum(p.stockQty)} ${p.unit}`);
        if (cfg.showCategory && p.category) subParts.push(p.category);
        if (canViewCosts && cfg.showCostPrice) subParts.push(`تكلفة ${formatEGP(p.currentCostPrice)}`);
        return {
          value: p.id,
          label: p.name,
          sublabel: subParts.join(' · '),
        };
      }),
    [products, displayPrefs.itemDisplay, canViewCosts]
  );

  const customerOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: '', label: 'عميل نقدي سريع (بدون حساب آجل)' },
      ...customers.map((c) => ({
        value: c.id,
        label: c.name,
        sublabel: `${c.phone}${c.balanceDue > 0 ? ` · متبقي ${formatEGP(c.balanceDue)}` : ''}${Number(c.storeCreditBalance || 0) > 0 ? ` · محفظة ${formatEGP(c.storeCreditBalance || 0)}` : ''}`,
      })),
    ],
    [customers]
  );

  const filledRows = useMemo(
    () =>
      rows.filter((r) => {
        const prod = productById.get(r.productId);
        return Boolean(prod) && r.quantity > 0;
      }),
    [rows, productById]
  );

  const selectedCount = useMemo(
    () => rows.filter((r) => selectedRowIds[r.rowId]).length,
    [rows, selectedRowIds]
  );

  // Automatic scope switch: when rows are checked, default scope helps target them smoothly
  useEffect(() => {
    if (selectedCount > 0 && tierApplyScope === 'all') {
      setTierApplyScope('selected');
    } else if (selectedCount === 0 && tierApplyScope === 'selected') {
      setTierApplyScope('all');
    }
  }, [selectedCount]);

  // Financial Calculations
  const subtotal = useMemo(() => {
    return Number(
      filledRows
        .reduce((sum, r) => sum + Number((r.unitSalePrice * r.quantity).toFixed(2)), 0)
        .toFixed(2)
    );
  }, [filledRows]);

  const itemDiscountsTotal = useMemo(() => {
    return Number(
      filledRows
        .reduce((sum, r) => {
          const gross = Number((r.unitSalePrice * r.quantity).toFixed(2));
          return sum + Math.min(gross, Math.max(0, Number(r.discountAmount || 0)));
        }, 0)
        .toFixed(2)
    );
  }, [filledRows]);

  const afterItemDiscTotal = Number(Math.max(0, subtotal - itemDiscountsTotal).toFixed(2));

  const matchedPromo = useMemo(() => {
    if (!applyPromotion || filledRows.length === 0) {
      return { promotion: null, discountAmount: 0 };
    }
    const itemsForPromo = buildPromotionItemsFromCart(
      filledRows
        .map((r) => {
          const prod = productById.get(r.productId);
          if (!prod) return null;
          const gross = Number((r.unitSalePrice * r.quantity).toFixed(2));
          const clampedDisc = Math.min(gross, Math.max(0, Number(r.discountAmount || 0)));
          return {
            product: prod,
            quantity: r.quantity,
            unitSalePrice: r.unitSalePrice,
            lineTotal: Number(Math.max(0, gross - clampedDisc).toFixed(2)),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
    );
    return findBestPromotion(promotions, itemsForPromo);
  }, [applyPromotion, filledRows, productById, promotions]);

  const promotionDiscount = Math.min(afterItemDiscTotal, matchedPromo.discountAmount);
  const afterPromoTotal = Number(Math.max(0, afterItemDiscTotal - promotionDiscount).toFixed(2));

  useEffect(() => {
    if (activeCustomerDiscountPct === null) return;
    if (activeCustomerDiscountPct <= 0) {
      setInvoiceDiscount(0);
      return;
    }
    setInvoiceDiscount(Number(((afterPromoTotal * activeCustomerDiscountPct) / 100).toFixed(2)));
  }, [activeCustomerDiscountPct, afterPromoTotal]);

  const handleCustomerChange = (nextCustomerId: string) => {
    setCustomerId(nextCustomerId);
    setOverrideApproval(null);
    const cust = customers.find((c) => c.id === nextCustomerId) || null;
    const targetTier: 'retail' | 'half_wholesale' | 'wholesale' =
      cust?.defaultPriceTier === 'wholesale' || cust?.defaultPriceTier === 'half_wholesale'
        ? cust.defaultPriceTier
        : 'retail';
    setDefaultTier(targetTier);
    setRows((prev) =>
      prev.map((r) => {
        if (r.priceTier === 'custom') return r;
        const prod = productById.get(r.productId);
        if (!prod) return { ...r, priceTier: targetTier };
        const nextPrice = resolveTierUnitPrice(prod, targetTier);
        const gross = Number((nextPrice * r.quantity).toFixed(2));
        return {
          ...r,
          priceTier: targetTier,
          unitSalePrice: nextPrice,
          discountAmount: Math.min(r.discountAmount, gross),
        };
      })
    );
    const discPct = Number(cust?.defaultDiscountPercent || 0);
    if (discPct > 0) {
      setActiveCustomerDiscountPct(discPct);
    } else {
      setActiveCustomerDiscountPct(null);
      setInvoiceDiscount(0);
    }
  };

  const clampedInvoiceDiscount = Number(
    Math.min(afterPromoTotal, Math.max(0, Number(invoiceDiscount || 0))).toFixed(2)
  );
  const afterManualDiscTotal = Number(Math.max(0, afterPromoTotal - clampedInvoiceDiscount).toFixed(2));

  const loyaltyCfg = settings.loyaltyConfig || {
    enabled: true,
    earnRateEgpPerPoint: 50,
    pointValueEgp: 1,
    minRedeemPoints: 10,
  };

  const loyaltyStats = useMemo(() => {
    if (!selectedCustomer || !loyaltyCfg.enabled) {
      return { availablePoints: 0, pointsUsed: 0, discountEgp: 0, canRedeem: false };
    }
    const availablePoints = Number(selectedCustomer.loyaltyPoints || 0);
    const canRedeem = availablePoints >= loyaltyCfg.minRedeemPoints && afterManualDiscTotal > 0;
    if (!redeemPoints || !canRedeem) {
      return { availablePoints, pointsUsed: 0, discountEgp: 0, canRedeem };
    }
    const pointVal = Math.max(0.01, Number(loyaltyCfg.pointValueEgp || 1));
    const maxRedeemValue = Number((availablePoints * pointVal).toFixed(2));
    const discountEgp = Number(Math.min(afterManualDiscTotal, maxRedeemValue).toFixed(2));
    const pointsUsed = Number(Math.min(availablePoints, Math.ceil(discountEgp / pointVal)).toFixed(2));
    return { availablePoints, pointsUsed, discountEgp, canRedeem };
  }, [selectedCustomer, loyaltyCfg, redeemPoints, afterManualDiscTotal]);

  const grandTotal = Number(Math.max(0, afterManualDiscTotal - loyaltyStats.discountEgp).toFixed(2));

  const storeCreditApplied = useMemo(() => {
    if (!useStoreCredit || !selectedCustomer || Number(selectedCustomer.storeCreditBalance || 0) <= 0) {
      return 0;
    }
    return Number(Math.min(grandTotal, Number(selectedCustomer.storeCreditBalance || 0)).toFixed(2));
  }, [useStoreCredit, selectedCustomer, grandTotal]);

  const remainingAfterStoreCredit = Number(Math.max(0, grandTotal - storeCreditApplied).toFixed(2));

  const splitTotalEntered = useMemo(
    () => Number(splitAllocations.reduce((s, r) => s + Math.max(0, Number(r.amount || 0)), 0).toFixed(2)),
    [splitAllocations]
  );
  const splitCreditEntered = useMemo(
    () =>
      Number(
        splitAllocations
          .filter((r) => r.method === 'credit')
          .reduce((s, r) => s + Math.max(0, Number(r.amount || 0)), 0)
          .toFixed(2)
      ),
    [splitAllocations]
  );
  const splitPaidCashElec = Number(Math.max(0, splitTotalEntered - splitCreditEntered).toFixed(2));

  const splitCardFeeEstimate = useMemo(() => {
    return Number(
      splitAllocations
        .filter((r) => r.method === 'card')
        .reduce(
          (sum, r) => sum + (Math.max(0, Number(r.amount || 0)) * paymentConfig.cardFeePercent) / 100,
          0
        )
        .toFixed(2)
    );
  }, [splitAllocations, paymentConfig.cardFeePercent]);

  const enteredPaidRaw = paidAmount === '' ? remainingAfterStoreCredit : Number(paidAmount);
  const enteredPaidNum = Number.isFinite(enteredPaidRaw) ? Math.max(0, Number(enteredPaidRaw.toFixed(2))) : 0;

  const actualPaidNow = useMemo(() => {
    if (paymentMethod === 'credit') return 0;
    if (paymentMethod === 'split') return splitPaidCashElec;
    return Number(Math.min(remainingAfterStoreCredit, enteredPaidNum).toFixed(2));
  }, [paymentMethod, splitPaidCashElec, remainingAfterStoreCredit, enteredPaidNum]);

  const unpaidCreditRemainder = useMemo(() => {
    if (paymentMethod === 'credit') return remainingAfterStoreCredit;
    if (paymentMethod === 'split') return splitCreditEntered;
    return Number(Math.max(0, remainingAfterStoreCredit - enteredPaidNum).toFixed(2));
  }, [paymentMethod, remainingAfterStoreCredit, splitCreditEntered, enteredPaidNum]);

  const changeAmount =
    paymentMethod === 'cash'
      ? Number(Math.max(0, enteredPaidNum - remainingAfterStoreCredit).toFixed(2))
      : 0;

  const hasCreditAllocation =
    paymentMethod === 'credit' ||
    splitCreditEntered > 0.01 ||
    (Boolean(customerId) && unpaidCreditRemainder > 0.01);

  const walkInPaymentBlocked =
    !customerId &&
    remainingAfterStoreCredit > 0.01 &&
    (paymentMethod === 'credit' ||
      splitCreditEntered > 0.01 ||
      (paymentMethod !== 'split' && paidAmount !== '' && enteredPaidNum < remainingAfterStoreCredit - 0.01));

  const walkInShortfall =
    !customerId &&
    paymentMethod === 'cash' &&
    remainingAfterStoreCredit > 0.009 &&
    paidAmount !== ''
      ? Number((remainingAfterStoreCredit - enteredPaidNum).toFixed(2))
      : 0;
  const canDiscountWalkInChange =
    walkInShortfall > 0.009 && walkInShortfall <= MAX_WALKIN_CHANGE_DISCOUNT;
  const fractionalChange =
    !customerId && paymentMethod === 'cash' && remainingAfterStoreCredit > 0.009
      ? Number((remainingAfterStoreCredit - Math.floor(remainingAfterStoreCredit)).toFixed(2))
      : 0;

  const currentDraftSnapshot = useMemo(
    () =>
      serializeInvoiceDraft({
        rows,
        customerId,
        paymentMethod,
        splitAllocations,
        paymentRef,
        dueDate,
        notes,
        invoiceDiscount,
        paidAmount,
        applyPromotion,
        redeemPoints,
        useStoreCredit,
        activeQuotationId,
      }),
    [
      rows,
      customerId,
      paymentMethod,
      splitAllocations,
      paymentRef,
      dueDate,
      notes,
      invoiceDiscount,
      paidAmount,
      applyPromotion,
      redeemPoints,
      useStoreCredit,
      activeQuotationId,
    ]
  );

  const isDirty = useMemo(() => {
    if (editingInvoiceId && editBaselineSnapshot !== null) {
      return currentDraftSnapshot !== editBaselineSnapshot;
    }
    return currentDraftSnapshot !== CLEAN_NEW_INVOICE_SNAPSHOT;
  }, [editingInvoiceId, editBaselineSnapshot, currentDraftSnapshot]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const confirmDiscardIfDirty = (
    title: string,
    message: string,
    confirmLabel: string,
    action: () => void
  ) => {
    if (!isDirty) {
      action();
      return;
    }
    setPendingDiscardConfirm({ title, message, confirmLabel, onConfirm: action });
  };

  // If user switches back to walk-in cash customer, clear invalid credit mode
  useEffect(() => {
    if (!customerId && paymentMethod === 'credit') {
      setPaymentMethod('cash');
    }
  }, [customerId, paymentMethod]);

  // Row Mutations
  const handleSelectProductOnRow = (rowId: string, newProductId: string) => {
    setErrMsg(null);
    setInfoMsg(null);
    const prod = productById.get(newProductId);
    if (!prod) {
      setRows((prev) =>
        prev.map((r) =>
          r.rowId === rowId ? { ...r, productId: '', unitSalePrice: 0, discountAmount: 0 } : r
        )
      );
      return;
    }

    let mergedExisting = false;
    setRows((prev) => {
      const targetRow = prev.find((r) => r.rowId === rowId);
      if (!allowDuplicateItems) {
        const existingIdx = prev.findIndex((r) => r.productId === prod.id && r.rowId !== rowId);
        if (existingIdx >= 0) {
          mergedExisting = true;
          const addQty = targetRow && targetRow.quantity > 0 ? targetRow.quantity : 1;
          const nextRows = prev
            .map((r, i) =>
              i === existingIdx
                ? { ...r, quantity: Number((r.quantity + addQty).toFixed(3)) }
                : r
            )
            .filter((r) => r.rowId !== rowId);
          if (nextRows.length === 0 || nextRows[nextRows.length - 1]?.productId) {
            return [...nextRows, makeEmptyRow(defaultTier)];
          }
          return nextRows;
        }
      }

      const updated = prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const tier: PriceTier = r.priceTier === 'custom' ? defaultTier : r.priceTier;
        const unitSalePrice = resolveTierUnitPrice(prod, tier);
        return {
          ...r,
          productId: prod.id,
          priceTier: tier,
          unitSalePrice,
          quantity: r.quantity > 0 ? r.quantity : 1,
          discountAmount: 0,
        };
      });

      // Auto-append a fresh empty row if the last row now has a selected product
      const last = updated[updated.length - 1];
      if (last && last.productId) {
        return [...updated, makeEmptyRow(defaultTier)];
      }
      return updated;
    });

    if (mergedExisting) {
      setInfoMsg(`الصنف "${prod.name}" موجود بالفعل وتمت زيادة كميته (فعّل التكرار لإدراج سطر مستقل).`);
    }
  };

  const handleRowTierChange = (rowId: string, tier: PriceTier) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const prod = productById.get(r.productId);
        if (!prod) return { ...r, priceTier: tier };
        if (tier === 'custom') return { ...r, priceTier: 'custom' };
        const nextPrice = resolveTierUnitPrice(prod, tier);
        const gross = Number((nextPrice * r.quantity).toFixed(2));
        return {
          ...r,
          priceTier: tier,
          unitSalePrice: nextPrice,
          discountAmount: Math.min(r.discountAmount, gross),
        };
      })
    );
  };

  const handleRowQuantityChange = (rowId: string, rawQty: string) => {
    const val = Number(rawQty);
    const qty = Number.isFinite(val) ? Math.max(0, val) : 0;
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const gross = Number((r.unitSalePrice * qty).toFixed(2));
        return {
          ...r,
          quantity: qty,
          discountAmount: Math.min(r.discountAmount, gross),
        };
      })
    );
  };

  const handleRowPriceChange = (rowId: string, rawPrice: string) => {
    const val = Number(rawPrice);
    const price = Number.isFinite(val) ? Math.max(0, Number(val.toFixed(2))) : 0;
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const gross = Number((price * r.quantity).toFixed(2));
        return {
          ...r,
          priceTier: 'custom',
          unitSalePrice: price,
          discountAmount: Math.min(r.discountAmount, gross),
        };
      })
    );
  };

  const handleRowDiscountChange = (rowId: string, rawDisc: string) => {
    const val = Number(rawDisc);
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const gross = Number((r.unitSalePrice * r.quantity).toFixed(2));
        const clamped = Number.isFinite(val) ? Math.min(gross, Math.max(0, Number(val.toFixed(2)))) : 0;
        return { ...r, discountAmount: clamped };
      })
    );
  };

  const handleAddRow = () => {
    setRows((prev) => [...prev, makeEmptyRow(defaultTier)]);
  };

  const handleDeleteRow = (rowId: string) => {
    setSelectedRowIds((prev) => {
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
    setRows((prev) => {
      const next = prev.filter((r) => r.rowId !== rowId);
      return next.length > 0 ? next : [makeEmptyRow(defaultTier)];
    });
  };

  const handleDeleteSelectedRows = () => {
    if (selectedCount === 0) return;
    setRows((prev) => {
      const next = prev.filter((r) => !selectedRowIds[r.rowId]);
      return next.length > 0 ? next : [makeEmptyRow(defaultTier)];
    });
    setSelectedRowIds({});
    setInfoMsg(`تم حذف ${selectedCount} سطر محدد من الفاتورة.`);
  };

  const applyTierBulk = (tier: 'retail' | 'half_wholesale' | 'wholesale') => {
    const targetSelectedOnly = tierApplyScope === 'selected' && selectedCount > 0;
    if (tierApplyScope === 'selected' && selectedCount === 0) {
      showValidationError('يرجى تحديد صف واحد على الأقل لتطبيق السعر على المحدد، أو اختر (كل أصناف الفاتورة).');
      return;
    }
    setErrMsg(null);
    if (!targetSelectedOnly) {
      setDefaultTier(tier);
    }
    let updatedFilledCount = 0;
    setRows((prev) =>
      prev.map((r) => {
        const shouldUpdate = targetSelectedOnly ? Boolean(selectedRowIds[r.rowId]) : true;
        if (!shouldUpdate) return r;
        const prod = productById.get(r.productId);
        if (!prod) return { ...r, priceTier: tier };
        updatedFilledCount += 1;
        const nextPrice = resolveTierUnitPrice(prod, tier);
        const gross = Number((nextPrice * r.quantity).toFixed(2));
        return {
          ...r,
          priceTier: tier,
          unitSalePrice: nextPrice,
          discountAmount: Math.min(r.discountAmount, gross),
        };
      })
    );
    const scopeText = targetSelectedOnly ? 'الأسطر المحددة' : 'جميع أسطر الفاتورة';
    setInfoMsg(
      `تم تطبيق (${PRICE_TIER_LABELS[tier]}) على ${scopeText} (${updatedFilledCount} صنف) وإعادة احتساب الإجمالي.`
    );
  };

  const handleToggleSelectAll = () => {
    if (rows.length === 0) return;
    const allChecked = rows.every((r) => Boolean(selectedRowIds[r.rowId]));
    if (allChecked) {
      setSelectedRowIds({});
    } else {
      const next: Record<string, boolean> = {};
      rows.forEach((r) => {
        next[r.rowId] = true;
      });
      setSelectedRowIds(next);
    }
  };

  const handleBarcodeEntry = (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    setErrMsg(null);

    const scaleMatch = matchScaleBarcode(trimmed, products);
    const matchedProd =
      scaleMatch?.product ||
      products.find((p) => p.barcode.trim() === trimmed || p.sku.trim().toLowerCase() === trimmed.toLowerCase());

    if (!matchedProd) {
      showValidationError(`لم يتم العثور على صنف بالباركود: ${trimmed}`);
      return;
    }

    const addQty = scaleMatch ? scaleMatch.quantity : 1;
    setRows((prev) => {
      // 1) If duplicate items are disabled and already present (and not scale-weighted), increment qty
      if (!scaleMatch && !allowDuplicateItems) {
        const idx = prev.findIndex((r) => r.productId === matchedProd.id);
        if (idx >= 0) {
          return prev.map((r, i) =>
            i === idx ? { ...r, quantity: Number((r.quantity + addQty).toFixed(3)) } : r
          );
        }
      }
      // 2) Fill first empty row
      const emptyIdx = prev.findIndex((r) => !r.productId);
      const unitPrice = resolveTierUnitPrice(matchedProd, defaultTier);
      const filledLine: InvoiceGridRow = {
        rowId:
          emptyIdx >= 0
            ? prev[emptyIdx].rowId
            : `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        productId: matchedProd.id,
        priceTier: defaultTier,
        quantity: addQty,
        unitSalePrice: unitPrice,
        discountAmount: 0,
      };

      const next =
        emptyIdx >= 0
          ? prev.map((r, i) => (i === emptyIdx ? filledLine : r))
          : [...prev, filledLine];

      // Always keep an empty trailing row ready
      if (next[next.length - 1]?.productId) {
        return [...next, makeEmptyRow(defaultTier)];
      }
      return next;
    });

    setBarcodeInput('');
    setInfoMsg(
      scaleMatch
        ? `تم قراءة باركود ميزان (${matchedProd.name} × ${formatNum(addQty)} ${matchedProd.unit})`
        : `تم إدراج "${matchedProd.name}" في جدول الفاتورة`
    );
  };

  const clearDraftInputs = () => {
    setRows([makeEmptyRow('retail'), makeEmptyRow('retail')]);
    setSelectedRowIds({});
    setCustomerId('');
    setDefaultTier('retail');
    setActiveCustomerDiscountPct(null);
    setOverrideApproval(null);
    setPaymentMethod('cash');
    setSplitAllocations([]);
    setPaymentRef('');
    setDueDate('');
    setNotes('');
    setInvoiceDiscount(0);
    setPaidAmount('');
    setRedeemPoints(false);
    setUseStoreCredit(false);
    setActiveQuotationId(null);
    setActiveQuotationNumber(null);
    setBrowsingInvoiceId(null);
    setEditingInvoiceId(null);
    setEditingInvoiceNumber(null);
    setEditBaselineSnapshot(null);
  };

  const resetForm = () => {
    clearDraftInputs();
    setErrMsg(null);
    setInfoMsg(null);
    setSavedInvoice(null);
    setSavedInvoiceMeta(null);
    setSavedQuotation(null);
  };

  const handleRequestNewInvoice = () => {
    confirmDiscardIfDirty(
      'تأكيد بدء فاتورة جديدة',
      editingInvoiceNumber
        ? `توجد تعديلات غير محفوظة على الفاتورة ${editingInvoiceNumber}. هل تريد تجاهلها والبدء في فاتورة جديدة؟`
        : 'توجد بيانات أو أصناف غير محفوظة في الفاتورة الحالية. هل تريد تجاهلها وبدء فاتورة جديدة؟',
      'تجاهل وبدء فاتورة جديدة',
      () => resetForm()
    );
  };

  const navigateToBrowsedInvoice = (targetId: string) => {
    confirmDiscardIfDirty(
      'تغييرات غير محفوظة في الفاتورة الحالية',
      'توجد تعديلات غير محفوظة في المحرر. هل تريد تجاهلها والانتقال لاستعراض الفاتورة المحفوظة؟',
      'تجاهل والانتقال',
      () => {
        if (editingInvoiceId) {
          clearDraftInputs();
        }
        setErrMsg(null);
        setBrowsingInvoiceId(targetId);
      }
    );
  };

  const handleStartEditBrowsedInvoice = (inv: Invoice) => {
    if (inv.status !== 'completed') {
      showValidationError('لا يمكن تعديل فاتورة تم إرجاعها.');
      return;
    }
    const performLoad = () => {
      const mappedRows: InvoiceGridRow[] = (inv.items || []).map((it, idx) => ({
        rowId: `edit-${inv.id}-${idx}-${Date.now().toString(36)}`,
        productId: it.productId,
        priceTier: it.priceTier || 'retail',
        quantity: it.quantity,
        unitSalePrice: it.unitSalePrice,
        discountAmount: it.discountAmount || 0,
      }));
      const nextRows =
        mappedRows.length > 0 ? [...mappedRows, makeEmptyRow('retail')] : [makeEmptyRow('retail')];
      const itemDiscSum = (inv.items || []).reduce(
        (s, it) => s + Number(it.discountAmount || 0),
        0
      );
      const loyaltyDiscEst =
        Number(inv.loyaltyPointsRedeemed || 0) *
        Math.max(0.01, Number(loyaltyCfg.pointValueEgp || 1));
      const manualInvDisc = Math.max(
        0,
        Number(
          (
            Number(inv.discountTotal || 0) -
            itemDiscSum -
            Number(inv.promotionDiscount || 0) -
            loyaltyDiscEst
          ).toFixed(2)
        )
      );

      const allocs = inv.allocations || [];
      const isSplit = inv.paymentMethod === 'split' || allocs.length > 1;
      const nextMethod: PaymentMethod = isSplit ? 'split' : inv.paymentMethod;
      const nextSplitAllocs: ModalSplitAllocationDraft[] = isSplit
        ? allocs.map((a, idx) => ({
            id: `sp-edit-${idx}-${Date.now().toString(36)}`,
            treasuryId: a.treasuryId || '',
            method: a.method,
            amount: String(a.amount),
            referenceCode: a.referenceCode || '',
          }))
        : [];
      const nextTreasuryId = !isSplit ? allocs[0]?.treasuryId || '' : '';
      const nextPaidStr =
        !isSplit && inv.paymentMethod === 'cash' && Number(inv.changeAmount || 0) > 0
          ? String(inv.paidAmount)
          : !isSplit &&
              inv.paymentMethod !== 'credit' &&
              Number(inv.paidAmount || 0) < Number(inv.grandTotal || 0) - 0.01
            ? String(inv.paidAmount)
            : '';

      const nextCustomerId = inv.customerId || '';
      const nextApplyPromo = Number(inv.promotionDiscount || 0) > 0;
      const nextRedeemPts = Number(inv.loyaltyPointsRedeemed || 0) > 0;
      const nextUseStoreCredit = Number(inv.storeCreditUsed || 0) > 0;
      const nextPaymentRef = inv.paymentRef || '';
      const nextDueDate = inv.dueDate || '';
      const nextNotes = inv.notes || '';

      const baseline = serializeInvoiceDraft({
        rows: nextRows,
        customerId: nextCustomerId,
        paymentMethod: nextMethod,
        splitAllocations: nextSplitAllocs,
        paymentRef: nextPaymentRef,
        dueDate: nextDueDate,
        notes: nextNotes,
        invoiceDiscount: manualInvDisc,
        paidAmount: nextPaidStr,
        applyPromotion: nextApplyPromo,
        redeemPoints: nextRedeemPts,
        useStoreCredit: nextUseStoreCredit,
        activeQuotationId: null,
      });

      setErrMsg(null);
      setSavedInvoice(null);
      setSavedQuotation(null);
      setActiveQuotationId(null);
      setActiveQuotationNumber(null);
      setActiveCustomerDiscountPct(null);
      setOverrideApproval(null);
      setSelectedRowIds({});
      setRows(nextRows);
      setCustomerId(nextCustomerId);
      setDefaultTier('retail');
      setPaymentMethod(nextMethod);
      setSelectedTreasuryId(nextTreasuryId);
      setSplitAllocations(nextSplitAllocs);
      setPaymentRef(nextPaymentRef);
      setDueDate(nextDueDate);
      setNotes(nextNotes);
      setInvoiceDiscount(manualInvDisc);
      setPaidAmount(nextPaidStr);
      setApplyPromotion(nextApplyPromo);
      setRedeemPoints(nextRedeemPts);
      setUseStoreCredit(nextUseStoreCredit);

      setEditingInvoiceId(inv.id);
      setEditingInvoiceNumber(inv.invoiceNumber);
      setEditBaselineSnapshot(baseline);
      setBrowsingInvoiceId(null);
      setViewMode('editor');
      setInfoMsg(`وضع تعديل الفاتورة ${inv.invoiceNumber} — قم بتعديل البيانات ثم اضغط حفظ التعديلات.`);
    };

    confirmDiscardIfDirty(
      'تأكيد فتح الفاتورة للتعديل',
      'توجد تعديلات غير محفوظة في المحرر الحالي. هل تريد تجاهلها وتحميل الفاتورة للتعديل؟',
      'تجاهل وتحميل الفاتورة',
      performLoad
    );
  };

  const handleDuplicateRow = (row: InvoiceGridRow) => {
    setRows((prev) => {
      const idx = prev.findIndex((r) => r.rowId === row.rowId);
      const copy: InvoiceGridRow = {
        ...row,
        rowId: `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const handleQuickProductCreated = (prod: Product) => {
    setLocalCreatedProducts((prev) => [prod, ...prev.filter((p) => p.id !== prod.id)]);
    onEntityCreated?.(`تم تكويد الصنف "${prod.name}" وإضافته للفاتورة`);
    setRows((prev) => {
      const emptyIdx = prev.findIndex((r) => !r.productId);
      const unitSalePrice = resolveTierUnitPrice(prod, defaultTier);
      const line: InvoiceGridRow = {
        rowId:
          emptyIdx >= 0
            ? prev[emptyIdx].rowId
            : `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        productId: prod.id,
        priceTier: defaultTier,
        quantity: 1,
        unitSalePrice,
        discountAmount: 0,
      };
      const next =
        emptyIdx >= 0 ? prev.map((r, i) => (i === emptyIdx ? line : r)) : [...prev, line];
      return next[next.length - 1]?.productId ? [...next, makeEmptyRow(defaultTier)] : next;
    });
  };

  const handleQuickCustomerCreated = (cust: Customer) => {
    setLocalCreatedCustomers((prev) => [cust, ...prev.filter((c) => c.id !== cust.id)]);
    onEntityCreated?.(`تم تسجيل العميل "${cust.name}" واختياره في الفاتورة`);
    setCustomerId(cust.id);
    const tier: 'retail' | 'half_wholesale' | 'wholesale' =
      cust.defaultPriceTier === 'wholesale' || cust.defaultPriceTier === 'half_wholesale'
        ? cust.defaultPriceTier
        : 'retail';
    setDefaultTier(tier);
    if ((cust.defaultDiscountPercent || 0) > 0) {
      setActiveCustomerDiscountPct(Number(cust.defaultDiscountPercent));
    } else {
      setActiveCustomerDiscountPct(null);
      setInvoiceDiscount(0);
    }
  };

  const handleSaveAsQuotation = async () => {
    setErrMsg(null);
    setInfoMsg(null);
    if (filledRows.length === 0) {
      showValidationError('يرجى إدراج صنف واحد على الأقل لحفظ عرض السعر.');
      return;
    }

    setSavingQuotation(true);
    try {
      const totalExtraDiscount = Number(
        (clampedInvoiceDiscount + promotionDiscount).toFixed(2)
      );
      const res = await apiFetch<{ quotation: SalesQuotation }>('/api/quotations', {
        method: 'POST',
        body: JSON.stringify({
          items: filledRows.map((r) => ({
            productId: r.productId,
            quantity: r.quantity,
            priceTier: r.priceTier,
            unitSalePrice: r.unitSalePrice,
            discountAmount: r.discountAmount,
          })),
          customerId: customerId || null,
          invoiceDiscount: totalExtraDiscount,
          validDays,
          notes: notes.trim() || 'عرض سعر تجاري مبدئي',
        }),
      });
      setSavedInvoice(null);
      setSavedQuotation(res.quotation);
      setInfoMsg(`تم حفظ عرض السعر ${res.quotation.quotationNumber} بنجاح دون خصم من المخزون.`);
      onQuotationMutated?.(`تم حفظ عرض السعر ${res.quotation.quotationNumber}`);
    } catch (err) {
      showValidationError(err instanceof Error ? err.message : 'تعذر حفظ عرض السعر');
    } finally {
      setSavingQuotation(false);
    }
  };

  const handleLoadQuotationIntoEditor = (qt: SalesQuotation) => {
    const runLoad = () => {
      setErrMsg(null);
      setSavedInvoice(null);
      setSavedQuotation(null);
      setEditingInvoiceId(null);
      setEditingInvoiceNumber(null);
      setEditBaselineSnapshot(null);
      setBrowsingInvoiceId(null);
      setActiveCustomerDiscountPct(null);
      setOverrideApproval(null);

      const mappedRows: InvoiceGridRow[] = qt.items
        .filter((it) => productById.has(it.productId))
        .map((it, idx) => ({
          rowId: `qt-row-${Date.now().toString(36)}-${idx}`,
          productId: it.productId,
          priceTier: it.priceTier || 'retail',
          quantity: it.quantity,
          unitSalePrice: it.unitSalePrice,
          discountAmount: it.discountAmount || 0,
        }));

      if (mappedRows.length === 0) {
        showValidationError(`الأصناف المدرجة في عرض السعر ${qt.quotationNumber} لم تعد متوفرة في الدليل الحالي.`);
        return;
      }

      setRows([...mappedRows, makeEmptyRow(defaultTier)]);
      setSelectedRowIds({});
      setCustomerId(qt.customerId || '');
      setInvoiceDiscount(Number(qt.discountTotal || 0));
      setNotes(qt.notes || `محول من عرض سعر رقم ${qt.quotationNumber}`);
      setActiveQuotationId(qt.id);
      setActiveQuotationNumber(qt.quotationNumber);
      setViewMode('editor');
      setInfoMsg(`تم تحميل عرض السعر ${qt.quotationNumber} إلى المحرر — راجع طريقة السداد ثم اعتمد الفاتورة.`);
    };

    confirmDiscardIfDirty(
      'تأكيد تحميل عرض السعر',
      'توجد تعديلات غير محفوظة في المحرر الحالي. هل تريد استبدالها ببيانات عرض السعر؟',
      'استبدال وتحميل العرض',
      runLoad
    );
  };

  const openSplitPaymentModal = () => {
    setPaymentMethod('split');
    if (splitAllocations.length === 0) {
      const firstCash =
        activeTreasuries.find((t) => t.type === 'cash_drawer' && t.isDefault) || activeTreasuries[0];
      const mapType = (tType?: TreasuryType): Exclude<PaymentMethod, 'split' | 'credit'> => {
        if (tType === 'instapay') return 'instapay';
        if (tType === 'wallet') return 'vodafone_cash';
        if (tType === 'bank_pos') return 'card';
        return 'cash';
      };
      setSplitAllocations([
        {
          id: `sp-${Date.now()}-1`,
          treasuryId: firstCash?.id || '',
          method: mapType(firstCash?.type),
          amount: remainingAfterStoreCredit > 0 ? remainingAfterStoreCredit.toFixed(2) : '0',
          referenceCode: '',
        },
      ]);
    }
    setSplitModalOpen(true);
  };

  const handleSubmitInvoice = async (
    printTarget: 'none' | 'a4' | 'thermal',
    overrideApprovedBypass = false
  ) => {
    setErrMsg(null);
    setInfoMsg(null);

    if (filledRows.length === 0) {
      showValidationError('يرجى اختيار صنف واحد على الأقل من القائمة المنسدلة داخل الجدول.');
      return;
    }

    // Guard: non-owner/manager discounts exceeding 10% require Manager/Owner PIN override
    const requiresOverride =
      currentUser.role !== 'owner' &&
      currentUser.role !== 'manager' &&
      clampedInvoiceDiscount > afterPromoTotal * 0.1 + 0.01;
    const alreadyApproved =
      overrideApprovedBypass ||
      (overrideApproval !== null &&
        clampedInvoiceDiscount <= overrideApproval.maxApprovedDiscount + 0.01);

    if (requiresOverride && !alreadyApproved) {
      setPendingPrintTarget(printTarget);
      setOverrideModalOpen(true);
      return;
    }

    // Validate stock availability client-side before submit when negative stock disabled
    if (!settings.allowNegativeStock) {
      const prevInvQtyByProduct = new Map<string, number>();
      if (editingInvoiceId) {
        const origInv = sortedInvoices.find((i) => i.id === editingInvoiceId);
        for (const it of origInv?.items || []) {
          prevInvQtyByProduct.set(
            it.productId,
            Number(((prevInvQtyByProduct.get(it.productId) || 0) + it.quantity).toFixed(3))
          );
        }
      }
      const qtyByProduct = new Map<string, number>();
      for (const r of filledRows) {
        qtyByProduct.set(r.productId, Number(((qtyByProduct.get(r.productId) || 0) + r.quantity).toFixed(3)));
      }
      for (const [pid, reqQty] of qtyByProduct.entries()) {
        const prod = productById.get(pid);
        const effectiveAvail = (prod?.stockQty || 0) + (prevInvQtyByProduct.get(pid) || 0);
        if (prod && reqQty > effectiveAvail) {
          showValidationError(
            `الكمية المطلوبة من "${prod.name}" (${formatNum(reqQty)}) تتجاوز الرصيد المتاح (${formatNum(effectiveAvail)} ${prod.unit}).`
          );
          return;
        }
      }
    }

    if (walkInPaymentBlocked || ((paymentMethod === 'credit' || splitCreditEntered > 0.01) && !customerId)) {
      if (canDiscountWalkInChange) {
        showValidationError(
          `المدفوع أقل من قيمة الفاتورة بمقدار ${formatEGP(walkInShortfall)} — اضغط "خصم الفكة فقط" أو أكمل السداد.`
        );
      } else if (walkInShortfall > MAX_WALKIN_CHANGE_DISCOUNT) {
        showValidationError(
          `الفارق (${formatEGP(walkInShortfall)}) أكبر من الفكة المسموح خصمها للعميل النقدي (بحد أقصى ${MAX_WALKIN_CHANGE_DISCOUNT} ج.م) — اختر عميلاً مسجلاً للبيع الآجل.`
        );
      } else {
        showValidationError(
          'العميل النقدي السريع يجب أن يسدد كامل قيمة الفاتورة — اختر عميلاً مسجلاً للبيع الآجل أو الجزئي.'
        );
      }
      return;
    }

    let allocationsPayload:
      | Array<{
          treasuryId?: string | null;
          method: Exclude<PaymentMethod, 'split'>;
          amount: number;
          referenceCode?: string;
        }>
      | undefined;

    if (paymentMethod === 'split' && remainingAfterStoreCredit > 0.001) {
      const validRows = splitAllocations.filter((r) => Number(r.amount || 0) > 0);
      if (validRows.length === 0) {
        showValidationError('يرجى فتح نافذة تقسيم الدفع وإدخال دفعة واحدة على الأقل.');
        setSplitModalOpen(true);
        return;
      }
      if (Math.abs(splitTotalEntered - remainingAfterStoreCredit) > 0.05) {
        showValidationError(
          `مجموع الدفعات (${formatEGP(splitTotalEntered)}) لا يطابق الصافي المطلوب (${formatEGP(remainingAfterStoreCredit)}).`
        );
        setSplitModalOpen(true);
        return;
      }
      allocationsPayload = validRows.map((r) => ({
        treasuryId: r.method === 'credit' ? null : r.treasuryId || null,
        method: r.method,
        amount: Number(Number(r.amount).toFixed(2)),
        referenceCode: r.referenceCode.trim(),
      }));
    }

    const custPhoneForReceipt = selectedCustomer?.phone || '';
    const custBalanceBefore = selectedCustomer?.balanceDue;
    const isEditMode = Boolean(editingInvoiceId);
    const targetEndpoint = editingInvoiceId ? `/api/invoices/${editingInvoiceId}` : '/api/invoices';
    const targetMethod = editingInvoiceId ? 'PATCH' : 'POST';

    setSubmitting(true);
    try {
      const res = await apiFetch<{ invoice: Invoice }>(targetEndpoint, {
        method: targetMethod,
        body: JSON.stringify({
          items: filledRows.map((r) => ({
            productId: r.productId,
            quantity: r.quantity,
            discountAmount: r.discountAmount,
            priceTier: r.priceTier,
            unitSalePrice: r.unitSalePrice,
          })),
          customerId: customerId || null,
          paymentMethod,
          treasuryId:
            paymentMethod !== 'credit' && paymentMethod !== 'split' ? selectedTreasuryId || null : null,
          allocations: allocationsPayload,
          paymentRef: paymentRef.trim(),
          invoiceDiscount: clampedInvoiceDiscount,
          paidAmount: paymentMethod === 'credit' ? 0 : paymentMethod === 'split' ? splitPaidCashElec : enteredPaidNum,
          dueDate: hasCreditAllocation ? dueDate || null : null,
          applyPromotion,
          redeemLoyaltyPoints: loyaltyStats.pointsUsed,
          useStoreCredit,
          quotationId: !isEditMode ? activeQuotationId || undefined : undefined,
          notes:
            notes.trim() ||
            (overrideApproval
              ? `فاتورة مكتبية (اعتماد خصم: ${overrideApproval.authorizerName})`
              : activeQuotationNumber
                ? `فاتورة معتمدة من عرض سعر ${activeQuotationNumber}`
                : 'فاتورة مبيعات تفصيلية (جدول الأصناف)'),
          terminalName: `فاتورة مكتبية - ${currentUser.name}`,
        }),
      });

      // Immediately clear form inputs & rows after save while keeping brief auto-dismissing confirmation bar
      clearDraftInputs();
      setSavedQuotation(null);
      setSavedInvoice(res.invoice);
      setSavedInvoiceMeta({
        customerPhone: custPhoneForReceipt,
        customerBalanceDue:
          custBalanceBefore !== undefined ? Number((custBalanceBefore + unpaidCreditRemainder).toFixed(2)) : undefined,
      });
      onCheckoutSuccess(res.invoice, isEditMode);

      if (printTarget === 'a4') {
        printDocument({
          kind: 'invoice_a4',
          invoice: res.invoice,
          settings,
          activityName: activeActivity.nameAr,
          customerBalanceDue: custBalanceBefore !== undefined ? Number((custBalanceBefore + unpaidCreditRemainder).toFixed(2)) : undefined,
        });
      } else if (printTarget === 'thermal') {
        printDocument({ kind: 'invoice_thermal', invoice: res.invoice, settings });
      } else if (settings.autoPrintAfterSale) {
        printDocument({ kind: 'invoice_thermal', invoice: res.invoice, settings });
      }
    } catch (err) {
      showValidationError(err instanceof Error ? err.message : 'تعذر حفظ واعتماد الفاتورة.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Header Title, Navigation (First/Prev/Next/Last), Mode Switcher & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
          {/* Header Title & Navigation */}
          <span>
              {viewMode === 'quotations'
                ? 'عروض الأسعار والفواتير المبدئية'
                : browsedInvoice
                  ? `استعراض الفاتورة المحفوظة ${browsedInvoice.invoiceNumber}`
                  : editingInvoiceNumber
                    ? `تعديل الفاتورة المحفوظة ${editingInvoiceNumber}`
                    : 'فاتورة مبيعات مكتبية (جدول الأصناف)'}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {viewMode === 'quotations'
              ? 'إدارة عروض الأسعار المحفوظة، الطباعة والتصدير، المشاركة عبر واتساب، والتحويل المباشر لفاتورة بيع معتمدة'
              : 'إدراج الأصناف سريعاً مع دعم إضافة العملاء والأصناف وتقسيم الدفع والتنقل بين الفواتير المحفوظة وتعديلها'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Invoice Navigation: First / Prev / Next / Last */}
          {viewMode === 'editor' && sortedInvoices.length > 0 && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => navigateToBrowsedInvoice(sortedInvoices[0].id)}
                disabled={browsingIndex === 0}
                title="الفاتورة الأولى"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 text-[11px] font-bold text-slate-700 hover:bg-white disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-900 whitespace-nowrap"
              >
                <ChevronsRight className="h-3.5 w-3.5" />
                <span>الأولى</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (browsingIndex > 0) {
                    navigateToBrowsedInvoice(sortedInvoices[browsingIndex - 1].id);
                  } else if (browsingIndex === -1) {
                    navigateToBrowsedInvoice(sortedInvoices[sortedInvoices.length - 1].id);
                  }
                }}
                disabled={browsingIndex === 0}
                title="الفاتورة السابقة"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 text-[11px] font-bold text-slate-700 hover:bg-white disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-900 whitespace-nowrap"
              >
                <ChevronRight className="h-3.5 w-3.5" />
                <span>السابق</span>
              </button>
              <span className="px-1.5 font-mono-num text-[11px] font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                {browsingIndex >= 0 ? `${browsingIndex + 1} / ${sortedInvoices.length}` : `${sortedInvoices.length} فاتورة`}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (browsingIndex >= 0 && browsingIndex < sortedInvoices.length - 1) {
                    navigateToBrowsedInvoice(sortedInvoices[browsingIndex + 1].id);
                  }
                }}
                disabled={browsingIndex === -1 || browsingIndex >= sortedInvoices.length - 1}
                title="الفاتورة التالية"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 text-[11px] font-bold text-slate-700 hover:bg-white disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-900 whitespace-nowrap"
              >
                <span>التالي</span>
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => navigateToBrowsedInvoice(sortedInvoices[sortedInvoices.length - 1].id)}
                disabled={browsingIndex === sortedInvoices.length - 1}
                title="الفاتورة الأخيرة"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 text-[11px] font-bold text-slate-700 hover:bg-white disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-900 whitespace-nowrap"
              >
                <span>الأخيرة</span>
                <ChevronsLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('editor')}
              className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'editor'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              محرر الفاتورة
            </button>
            <button
              type="button"
              onClick={() => setViewMode('quotations')}
              className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'quotations'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <FileText className="h-3.5 w-3.5 text-emerald-600" />
              <span>عروض الأسعار ({formatNum(activeQuotationsCount)})</span>
            </button>
          </div>

          {viewMode === 'editor' && (
            <>
              <button
                type="button"
                onClick={() => setQuickAddProductOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/50 whitespace-nowrap"
              >
                <PackagePlus className="h-4 w-4" />
                <span>+ صنف جديد</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBrowsingInvoiceId(null);
                  handleAddRow();
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة سطر</span>
              </button>

              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                <Camera className="h-4 w-4 text-emerald-600" />
                <span>مسح باركود</span>
              </button>

              <button
                type="button"
                onClick={handleRequestNewInvoice}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>فاتورة جديدة</span>
              </button>

              <button
                type="button"
                onClick={() => setCustomizerOpen((o) => !o)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  customizerOpen
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>تخصيص العرض والأعمدة</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sales Invoice Layout, Row Display, Section Visibility & Column Resize Controls */}
      {viewMode === 'editor' && customizerOpen && (
        <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm dark:border-emerald-900/50 dark:bg-slate-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>تخصيص عرض فاتورة المبيعات</span>
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                تحكم في البيانات الظاهرة داخل سطر الصنف، إظهار أو إخفاء أجزاء الفاتورة، وإظهار وتحجيم العواميد (يمكنك أيضاً سحب حدود رأس العمود مباشرة)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={autoFitColumnWidths}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Maximize2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>ملاءمة تلقائية للأعمدة</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDisplayPrefs({
                    ...DEFAULT_DISPLAY_PREFS,
                    columnWidths: { ...DEFAULT_COLUMN_WIDTHS },
                  });
                  setInfoMsg('تم استعادة الإعدادات الافتراضية لعرض الفاتورة ومقاسات الأعمدة.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>استعادة الافتراضي</span>
              </button>
              <button
                type="button"
                onClick={() => setCustomizerOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="إغلاق لوحة التخصيص"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* 1. Product cell display options */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50 space-y-2">
              <div className="font-bold text-slate-800 dark:text-slate-100">
                1) بيانات سطر الصنف (خانة الاسم والقائمة)
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {(
                  [
                    ['showRetailPrice', 'سعر البيع (قطاعي)'],
                    ['showHalfWholesalePrice', 'سعر نصف جملة'],
                    ['showWholesalePrice', 'سعر الجملة'],
                    ['showStockQty', 'الكمية المتاحة والوحدة'],
                    ['showBarcode', 'الباركود / الكود'],
                    ['showCategory', 'التصنيف / القسم'],
                    ...(canViewCosts ? ([['showCostPrice', 'سعر التكلفة (الشراء)']] as const) : []),
                  ] as Array<[keyof SalesInvoiceDisplayPrefs['itemDisplay'], string]>
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1 text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800/70"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={displayPrefs.itemDisplay[key]}
                      onChange={(e) =>
                        setDisplayPrefs((prev) => ({
                          ...prev,
                          itemDisplay: { ...prev.itemDisplay, [key]: e.target.checked },
                        }))
                      }
                      className="h-3.5 w-3.5 rounded accent-emerald-600"
                    />
                  </label>
                ))}
              </div>
              <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1 text-slate-800 hover:bg-white dark:text-slate-100 dark:hover:bg-slate-800/70">
                  <span className="font-semibold">تكرار الصنف في سطور مستقلة</span>
                  <input
                    type="checkbox"
                    disabled={savingDupSetting}
                    checked={allowDuplicateItems}
                    onChange={(e) => void handleToggleAllowDuplicateItems(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-emerald-600"
                  />
                </label>
              </div>
            </div>

            {/* 2. Invoice Sections Show / Hide */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  2) إظهار / إخفاء أجزاء الفاتورة
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDisplayPrefs((prev) => ({
                      ...prev,
                      sections: { ...DEFAULT_DISPLAY_PREFS.sections },
                    }))
                  }
                  className="text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  إظهار الكل
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {(
                  [
                    ['headerCustomer', 'بيانات العميل والرصيد'],
                    ['headerBarcode', 'شريط إدراج الباركود السريع'],
                    ['headerRefNotes', 'مرجع العملية والملاحظات'],
                    ['bulkTierBar', 'شريط تحديد الأسطر وتخصيص الأسعار'],
                    ['itemsTable', 'جدول / بطاقات أصناف الفاتورة'],
                    ['paymentPanel', 'طريقة السداد والخزينة والخصومات'],
                    ['summaryPanel', 'ملخص حساب الفاتورة والاعتماد'],
                    ['quotationsBar', 'خيار حفظ كعرض سعر'],
                  ] as Array<[keyof SalesInvoiceDisplayPrefs['sections'], string]>
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1 text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800/70"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={displayPrefs.sections[key]}
                      onChange={(e) =>
                        setDisplayPrefs((prev) => ({
                          ...prev,
                          sections: { ...prev.sections, [key]: e.target.checked },
                        }))
                      }
                      className="h-3.5 w-3.5 rounded accent-emerald-600"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* 3. Table Columns Visibility & Widths */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50 space-y-2">
              <div className="font-bold text-slate-800 dark:text-slate-100">
                3) أعمدة الجدول ومقاساتها (px)
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <div className="flex items-center justify-between gap-2 rounded-md bg-white/70 px-2 py-1 text-slate-800 dark:bg-slate-900/60 dark:text-slate-200">
                  <span className="font-semibold">عمود الصنف (أساسي)</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="range"
                      min={MIN_COLUMN_WIDTHS.product}
                      max={680}
                      step={10}
                      value={displayPrefs.columnWidths.product}
                      onChange={(e) =>
                        setDisplayPrefs((prev) => ({
                          ...prev,
                          columnWidths: { ...prev.columnWidths, product: Number(e.target.value) },
                        }))
                      }
                      className="w-20 accent-emerald-600"
                    />
                    <span className="w-9 text-left font-mono-num text-[11px] text-slate-500">
                      {displayPrefs.columnWidths.product}
                    </span>
                  </div>
                </div>
                {(
                  [
                    ['select', 'تحديد السطر'],
                    ['index', 'الترقيم (م)'],
                    ['stock', 'المتاح / الوحدة'],
                    ['priceTier', 'نوع السعر'],
                    ['quantity', 'الكمية'],
                    ['unitPrice', 'سعر الوحدة'],
                    ['discount', 'خصم السطر'],
                    ['lineNet', 'صافي السطر'],
                    ['actions', 'زر الحذف'],
                  ] as Array<[ToggleableInvoiceColumnKey, string]>
                ).map(([key, label]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 rounded-md px-2 py-0.5 text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800/70"
                  >
                    <label className="flex cursor-pointer items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={displayPrefs.columns[key]}
                        onChange={(e) =>
                          setDisplayPrefs((prev) => ({
                            ...prev,
                            columns: { ...prev.columns, [key]: e.target.checked },
                          }))
                        }
                        className="h-3.5 w-3.5 rounded accent-emerald-600"
                      />
                      <span className="truncate">{label}</span>
                    </label>
                    {displayPrefs.columns[key] && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="range"
                          min={MIN_COLUMN_WIDTHS[key]}
                          max={300}
                          step={4}
                          value={displayPrefs.columnWidths[key]}
                          onChange={(e) =>
                            setDisplayPrefs((prev) => ({
                              ...prev,
                              columnWidths: { ...prev.columnWidths, [key]: Number(e.target.value) },
                            }))
                          }
                          className="w-16 accent-emerald-600"
                        />
                        <span className="w-8 text-left font-mono-num text-[10px] text-slate-500">
                          {displayPrefs.columnWidths[key]}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {viewMode === 'quotations' ? (
        <QuotationsPanel
          quotations={quotations}
          settings={settings}
          activeActivity={activeActivity}
          apiFetch={apiFetch}
          onLoadIntoEditor={handleLoadQuotationIntoEditor}
          onMutated={(msg) => {
            setInfoMsg(msg);
            onQuotationMutated?.(msg);
          }}
          onError={(msg) => showValidationError(msg)}
        />
      ) : (
        <>

      {/* Active Quotation Conversion Banner */}
      {activeQuotationId && activeQuotationNumber && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs dark:border-sky-900/60 dark:bg-sky-950/30">
          <div className="flex items-center gap-2 text-sky-900 dark:text-sky-200">
            <FileCheck2 className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
            <span>
              جاري التحويل من عرض السعر رقم{' '}
              <strong className="font-mono-num">{activeQuotationNumber}</strong> — عند اعتماد الفاتورة سيتم تحديث حالة العرض إلى "محول لفاتورة" تلقائياً.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveQuotationId(null);
              setActiveQuotationNumber(null);
            }}
            className="rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300"
          >
            فك الربط بالعرض
          </button>
        </div>
      )}

      {/* Post-Save Quotation Confirmation Bar */}
      {savedQuotation && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-4 dark:border-sky-900/60 dark:bg-sky-950/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 text-sky-600 shrink-0" />
              <div>
                <div className="text-sm font-bold text-sky-900 dark:text-sky-200">
                  تم حفظ عرض السعر {savedQuotation.quotationNumber} — الإجمالي{' '}
                  <span className="font-mono-num">{formatEGP(savedQuotation.grandTotal)}</span>
                </div>
                <div className="text-xs text-sky-700 dark:text-sky-400">
                  {savedQuotation.customerName} · ساري حتى{' '}
                  <span className="font-mono-num">{savedQuotation.validUntil}</span> · بدون خصم من المخزون
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  openPrintPreview({
                    kind: 'quotation_a4',
                    quotation: savedQuotation,
                    settings,
                    activityName: activeActivity.nameAr,
                  })
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>معاينة A4</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  printDocument({
                    kind: 'quotation_a4',
                    quotation: savedQuotation,
                    settings,
                    activityName: activeActivity.nameAr,
                  })
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>طباعة A4</span>
              </button>
              <a
                href={buildWhatsAppUrl(
                  savedQuotation.customerPhone,
                  formatQuotationWhatsAppText(savedQuotation, settings.storeName, settings.phone)
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>واتساب</span>
              </a>
              <button
                type="button"
                onClick={() => setViewMode('quotations')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <span>كل عروض الأسعار</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Save Confirmation Bar */}
      {savedInvoice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <div className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                  تم اعتماد الفاتورة {savedInvoice.invoiceNumber} — الصافي{' '}
                  <span className="font-mono-num">{formatEGP(savedInvoice.grandTotal)}</span>
                </div>
                <div className="text-xs text-emerald-700 dark:text-emerald-400">
                  {savedInvoice.customerName} · {formatDateTimeAr(savedInvoice.createdAt)} ·{' '}
                  {PAYMENT_METHOD_LABELS[savedInvoice.paymentMethod]}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  openPrintPreview({
                    kind: 'invoice_a4',
                    invoice: savedInvoice,
                    settings,
                    activityName: activeActivity.nameAr,
                    customerBalanceDue: savedInvoiceMeta?.customerBalanceDue,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>معاينة A4</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  printDocument({
                    kind: 'invoice_a4',
                    invoice: savedInvoice,
                    settings,
                    activityName: activeActivity.nameAr,
                    customerBalanceDue: savedInvoiceMeta?.customerBalanceDue,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>طباعة A4</span>
              </button>
              <button
                type="button"
                onClick={() => printDocument({ kind: 'invoice_thermal', invoice: savedInvoice, settings })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>إيصال 80mm</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const txt = formatInvoiceWhatsAppText(savedInvoice, settings.storeName, settings.phone);
                  await copyTextToClipboard(txt);
                  setCopiedWhatsapp(true);
                  setTimeout(() => setCopiedWhatsapp(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copiedWhatsapp ? 'تم النسخ' : 'نسخ النص'}</span>
              </button>
              <a
                href={buildWhatsAppUrl(
                  savedInvoiceMeta?.customerPhone || '',
                  formatInvoiceWhatsAppText(savedInvoice, settings.storeName, settings.phone)
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>واتساب</span>
              </a>
              <button
                type="button"
                onClick={() => setSavedInvoice(null)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
                <span>إخفاء الشريط</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Edit Mode Banner */}
      {editingInvoiceId && editingInvoiceNumber && !browsedInvoice && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs dark:border-amber-800 dark:bg-amber-950/35">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <Edit3 className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              أنت تقوم الآن بتعديل الفاتورة المحفوظة رقم{' '}
              <strong className="font-mono-num">{editingInvoiceNumber}</strong> — سيتم تحديث المخزون وحساب العميل والخزينة فور حفظ التعديلات.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              confirmDiscardIfDirty(
                'إلغاء تعديل الفاتورة',
                `توجد تعديلات غير محفوظة على الفاتورة ${editingInvoiceNumber}. هل تريد إلغاء التعديل والعودة لمحرر جديد؟`,
                'تجاهل التعديلات',
                () => resetForm()
              )
            }
            className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200"
          >
            إلغاء التعديل
          </button>
        </div>
      )}

      {/* Alerts */}
      {errMsg && (
        <div
          ref={errBannerRef}
          role="alert"
          className="flex items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700 shadow-sm dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <span>{errMsg}</span>
          <button type="button" onClick={() => setErrMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {infoMsg && !savedInvoice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
          <span>{infoMsg}</span>
          <button type="button" onClick={() => setInfoMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Saved Invoice Read-Only Browser View (when navigating First/Prev/Next/Last) */}
      {browsedInvoice ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  فاتورة #{browsedInvoice.invoiceNumber}
                </h3>
                <span className="font-mono-num text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {PAYMENT_METHOD_LABELS[browsedInvoice.paymentMethod]}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                العميل: <strong className="text-slate-800 dark:text-slate-200">{browsedInvoice.customerName}</strong> · الكاشير:{' '}
                {browsedInvoice.cashierName} · {formatDateTimeAr(browsedInvoice.createdAt)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  openPrintPreview({
                    kind: 'invoice_a4',
                    invoice: browsedInvoice,
                    settings,
                    activityName: activeActivity.nameAr,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>معاينة A4</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  printDocument({
                    kind: 'invoice_a4',
                    invoice: browsedInvoice,
                    settings,
                    activityName: activeActivity.nameAr,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>طباعة A4</span>
              </button>
              <button
                type="button"
                onClick={() => printDocument({ kind: 'invoice_thermal', invoice: browsedInvoice, settings })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>إيصال 80mm</span>
              </button>
              <button
                type="button"
                disabled={browsedInvoice.status !== 'completed'}
                title={browsedInvoice.status !== 'completed' ? 'لا يمكن تعديل فاتورة مرتجعة' : 'تعديل بنود وحسابات هذه الفاتورة'}
                onClick={() => handleStartEditBrowsedInvoice(browsedInvoice)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>تعديل الفاتورة</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const runCopy = () => {
                    const mapped: InvoiceGridRow[] = (browsedInvoice.items || [])
                      .filter((it) => productById.has(it.productId))
                      .map((it, idx) => ({
                        rowId: `dup-${Date.now()}-${idx}`,
                        productId: it.productId,
                        priceTier: it.priceTier || 'retail',
                        quantity: it.quantity,
                        unitSalePrice: it.unitSalePrice,
                        discountAmount: it.discountAmount || 0,
                      }));
                    setEditingInvoiceId(null);
                    setEditingInvoiceNumber(null);
                    setEditBaselineSnapshot(null);
                    setRows(mapped.length > 0 ? [...mapped, makeEmptyRow('retail')] : [makeEmptyRow('retail')]);
                    setCustomerId(browsedInvoice.customerId || '');
                    setBrowsingInvoiceId(null);
                    setInfoMsg(`تم نسخ أصناف الفاتورة ${browsedInvoice.invoiceNumber} إلى مسودة فاتورة جديدة.`);
                  };
                  confirmDiscardIfDirty(
                    'تأكيد نسخ الفاتورة لمسودة جديدة',
                    'توجد بيانات غير محفوظة في المحرر. هل تريد استبدالها بأصناف هذه الفاتورة؟',
                    'استبدال ونسخ',
                    runCopy
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>نسخ لفاتورة جديدة</span>
              </button>
              <button
                type="button"
                onClick={() => setBrowsingInvoiceId(null)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>العودة للمحرر</span>
              </button>
            </div>
          </div>

          <div className="max-h-[340px] overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-right text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">الصنف</th>
                  <th className="px-3 py-2.5">الكمية</th>
                  <th className="px-3 py-2.5">سعر الوحدة</th>
                  <th className="px-3 py-2.5">الخصم</th>
                  <th className="px-3 py-2.5">صافي السطر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(browsedInvoice.items || []).map((it, i) => (
                  <tr key={it.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2 font-mono-num text-slate-400">{i + 1}</td>
                    <td className="px-3 py-2 font-bold text-slate-900 dark:text-white">{it.productName}</td>
                    <td className="px-3 py-2 font-mono-num text-slate-700 dark:text-slate-200">
                      {formatNum(it.quantity)} {it.unit}
                    </td>
                    <td className="px-3 py-2 font-mono-num text-slate-700 dark:text-slate-200">
                      {formatEGP(it.unitSalePrice)}
                    </td>
                    <td className="px-3 py-2 font-mono-num text-rose-600 dark:text-rose-400">
                      {it.discountAmount > 0 ? formatEGP(it.discountAmount) : '—'}
                    </td>
                    <td className="px-3 py-2 font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                      {formatEGP(it.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-950">
            <div>
              <div className="text-slate-500 dark:text-slate-400">قبل الخصم</div>
              <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                {formatEGP(browsedInvoice.subtotal)}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">إجمالي الخصم</div>
              <div className="font-mono-num text-sm font-bold text-rose-600 dark:text-rose-400">
                {formatEGP(browsedInvoice.discountTotal)}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">الصافي النهائي</div>
              <div className="font-mono-num text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                {formatEGP(browsedInvoice.grandTotal)}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">المدفوع / الباقي</div>
              <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                {formatEGP(browsedInvoice.paidAmount)}{' '}
                {browsedInvoice.changeAmount > 0 ? `(فكة ${formatEGP(browsedInvoice.changeAmount)})` : ''}
              </div>
            </div>
          </div>
        </div>
      ) : (
      <>
      {/* Invoice Header Metadata */}
      {(displayPrefs.sections.headerCustomer ||
        displayPrefs.sections.headerBarcode ||
        displayPrefs.sections.headerRefNotes) && (
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {displayPrefs.sections.headerCustomer && (
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                العميل / جهة الفاتورة
              </label>
              <button
                type="button"
                onClick={() => setQuickAddCustomerOpen(true)}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/50 whitespace-nowrap"
              >
                <UserPlus className="h-3 w-3" />
                <span>+ عميل جديد</span>
              </button>
            </div>
            <SearchableSelect
              value={customerId}
              onChange={handleCustomerChange}
              options={customerOptions}
              placeholder="عميل نقدي سريع..."
              searchPlaceholder="ابحث باسم العميل أو الهاتف..."
              usePortal
            />
            {selectedCustomer && (
              <div className="mt-1.5 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>
                    رصيد سابق: <strong className="font-mono-num">{formatEGP(selectedCustomer.balanceDue)}</strong>
                  </span>
                  {(selectedCustomer.creditLimit ?? 0) > 0 && (
                    <span>
                      الحد الائتماني: <strong className="font-mono-num">{formatEGP(selectedCustomer.creditLimit ?? 0)}</strong>
                    </span>
                  )}
                  {Number(selectedCustomer.loyaltyPoints || 0) > 0 && (
                    <span className="text-amber-600 dark:text-amber-400">
                      نقاط الولاء: <strong className="font-mono-num">{formatNum(selectedCustomer.loyaltyPoints || 0)}</strong>
                    </span>
                  )}
                  {Number(selectedCustomer.storeCreditBalance || 0) > 0 && (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      محفظة العميل: <strong className="font-mono-num">{formatEGP(selectedCustomer.storeCreditBalance || 0)}</strong>
                    </span>
                  )}
                </div>
                {((selectedCustomer.defaultPriceTier && selectedCustomer.defaultPriceTier !== 'retail') ||
                  (selectedCustomer.defaultDiscountPercent || 0) > 0) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-700 dark:text-emerald-400">
                    <span>
                      شريحة العميل: <strong>{PRICE_TIER_LABELS[selectedCustomer.defaultPriceTier || 'retail']}</strong>
                      {(selectedCustomer.defaultDiscountPercent || 0) > 0
                        ? ` · خصم دائم ${selectedCustomer.defaultDiscountPercent}%`
                        : ''}
                    </span>
                    {(selectedCustomer.defaultDiscountPercent || 0) > 0 &&
                      activeCustomerDiscountPct === null && (
                        <button
                          type="button"
                          onClick={() =>
                            setActiveCustomerDiscountPct(Number(selectedCustomer.defaultDiscountPercent || 0))
                          }
                          className="font-semibold underline"
                        >
                          تطبيق خصم العميل ({selectedCustomer.defaultDiscountPercent}%)
                        </button>
                      )}
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          {displayPrefs.sections.headerBarcode && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              قراءة باركود سريع (إدراج تلقائي في الجدول)
            </label>
            <div className="relative flex gap-1.5">
              <div className="relative flex-1">
                <QrCode className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleBarcodeEntry(barcodeInput);
                    }
                  }}
                  placeholder="امسح الباركود ثم Enter..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-8 pl-3 text-sm font-mono-num text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                />
              </div>
              <button
                type="button"
                onClick={() => handleBarcodeEntry(barcodeInput)}
                className="rounded-lg border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                إدراج
              </button>
            </div>
          </div>
          )}

          {displayPrefs.sections.headerRefNotes && (
          <>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              مرجع العملية / رقم الإذن
            </label>
            <input
              type="text"
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              placeholder="اختياري (مثال: REF-204)"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              ملاحظات الفاتورة {hasCreditAllocation ? 'وتاريخ الاستحقاق' : ''}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ملاحظات البيع أو التسليم..."
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              />
              {hasCreditAllocation && (
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  title="تاريخ استحقاق الآجل"
                />
              )}
            </div>
          </div>
          </>
          )}
        </div>
      </div>
      )}

      {/* Bulk Row Selection & Price Tier Control Bar */}
      {displayPrefs.sections.bulkTierBar && (
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Selection Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={rows.length > 0 && rows.every((r) => Boolean(selectedRowIds[r.rowId]))}
                onChange={handleToggleSelectAll}
                className="h-4 w-4 rounded accent-emerald-600"
              />
              <span>تحديد الكل ({rows.length})</span>
            </label>

            {selectedCount > 0 && (
              <>
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 font-mono-num">
                  محدد: {selectedCount} سطر
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedRowIds({})}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  إلغاء التحديد
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelectedRows}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>حذف المحدد</span>
                </button>
              </>
            )}

            <label
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              title="عند التفعيل يُضاف الصنف المكرر كسطر مستقل بسعر أو خصم مختلف بدلاً من دمج الكمية"
            >
              <input
                type="checkbox"
                disabled={savingDupSetting}
                checked={allowDuplicateItems}
                onChange={(e) => void handleToggleAllowDuplicateItems(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-emerald-600"
              />
              <span>تكرار الصنف</span>
            </label>
          </div>

          {/* Bulk Price Tier Selector: Apply to Selected OR All */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">تخصيص السعر:</span>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setTierApplyScope('selected')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  tierApplyScope === 'selected'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                المحدد ({selectedCount})
              </button>
              <button
                type="button"
                onClick={() => setTierApplyScope('all')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  tierApplyScope === 'all'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                كل أصناف الفاتورة
              </button>
            </div>

            <div className="flex items-center gap-1">
              {(['retail', 'half_wholesale', 'wholesale'] as const).map((tier) => {
                const isDefaultActive = tierApplyScope === 'all' && defaultTier === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => applyTierBulk(tier)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isDefaultActive
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {PRICE_TIER_LABELS[tier]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Desktop Spreadsheet-Style Invoice Lines Table */}
      {displayPrefs.sections.itemsTable && (
      <div className="hidden md:block rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="max-h-[420px] overflow-auto">
          {(() => {
            const cols = displayPrefs.columns;
            const widths = displayPrefs.columnWidths;
            const visibleWidthTotal =
              (cols.select ? widths.select : 0) +
              (cols.index ? widths.index : 0) +
              widths.product +
              (cols.stock ? widths.stock : 0) +
              (cols.priceTier ? widths.priceTier : 0) +
              (cols.quantity ? widths.quantity : 0) +
              (cols.unitPrice ? widths.unitPrice : 0) +
              (cols.discount ? widths.discount : 0) +
              (cols.lineNet ? widths.lineNet : 0) +
              (cols.actions ? widths.actions : 0);

            const renderResizer = (colKey: InvoiceColumnKey) => (
              <div
                onMouseDown={(e) => startResizeColumn(colKey, e)}
                onDoubleClick={() => resetColumnWidth(colKey)}
                title="اسحب لتغيير عرض العمود (نقر مزدوج للاستعادة)"
                className={`absolute left-0 top-0 bottom-0 w-2 cursor-col-resize select-none transition-colors ${
                  resizingCol === colKey
                    ? 'bg-emerald-500/70'
                    : 'hover:bg-emerald-500/40'
                }`}
              />
            );

            return (
              <table
                style={{ width: '100%', minWidth: `${visibleWidthTotal}px` }}
                className="text-right text-xs border-collapse"
              >
                <colgroup>
                  {cols.select && <col style={{ width: `${widths.select}px`, minWidth: `${widths.select}px` }} />}
                  {cols.index && <col style={{ width: `${widths.index}px`, minWidth: `${widths.index}px` }} />}
                  <col style={{ width: `${widths.product}px`, minWidth: `${widths.product}px` }} />
                  {cols.stock && <col style={{ width: `${widths.stock}px`, minWidth: `${widths.stock}px` }} />}
                  {cols.priceTier && <col style={{ width: `${widths.priceTier}px`, minWidth: `${widths.priceTier}px` }} />}
                  {cols.quantity && <col style={{ width: `${widths.quantity}px`, minWidth: `${widths.quantity}px` }} />}
                  {cols.unitPrice && <col style={{ width: `${widths.unitPrice}px`, minWidth: `${widths.unitPrice}px` }} />}
                  {cols.discount && <col style={{ width: `${widths.discount}px`, minWidth: `${widths.discount}px` }} />}
                  {cols.lineNet && <col style={{ width: `${widths.lineNet}px`, minWidth: `${widths.lineNet}px` }} />}
                  {cols.actions && <col style={{ width: `${widths.actions}px`, minWidth: `${widths.actions}px` }} />}
                </colgroup>

                <thead className="sticky top-0 z-20 border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  <tr>
                    {cols.select && (
                      <th className="relative px-2 py-3 text-center whitespace-nowrap">
                        تحديد
                        {renderResizer('select')}
                      </th>
                    )}
                    {cols.index && (
                      <th className="relative px-2 py-3 text-center whitespace-nowrap">
                        م
                        {renderResizer('index')}
                      </th>
                    )}
                    <th className="relative px-3 py-3 whitespace-nowrap">
                      الصنف والبيانات المختارة
                      {renderResizer('product')}
                    </th>
                    {cols.stock && (
                      <th className="relative px-2.5 py-3 whitespace-nowrap">
                        المتاح / الوحدة
                        {renderResizer('stock')}
                      </th>
                    )}
                    {cols.priceTier && (
                      <th className="relative px-2.5 py-3 whitespace-nowrap">
                        نوع السعر
                        {renderResizer('priceTier')}
                      </th>
                    )}
                    {cols.quantity && (
                      <th className="relative px-2.5 py-3 whitespace-nowrap">
                        الكمية
                        {renderResizer('quantity')}
                      </th>
                    )}
                    {cols.unitPrice && (
                      <th className="relative px-2.5 py-3 whitespace-nowrap">
                        سعر الوحدة
                        {renderResizer('unitPrice')}
                      </th>
                    )}
                    {cols.discount && (
                      <th className="relative px-2.5 py-3 whitespace-nowrap">
                        خصم السطر
                        {renderResizer('discount')}
                      </th>
                    )}
                    {cols.lineNet && (
                      <th className="relative px-3 py-3 whitespace-nowrap">
                        صافي السطر
                        {renderResizer('lineNet')}
                      </th>
                    )}
                    {cols.actions && (
                      <th className="relative px-2 py-3 text-center whitespace-nowrap">
                        حذف
                        {renderResizer('actions')}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.map((row, idx) => {
                    const prod = productById.get(row.productId);
                    const gross = Number((row.unitSalePrice * row.quantity).toFixed(2));
                    const disc = Math.min(gross, Math.max(0, Number(row.discountAmount || 0)));
                    const lineNet = Number(Math.max(0, gross - disc).toFixed(2));
                    const isSelected = Boolean(selectedRowIds[row.rowId]);
                    const overStock =
                      Boolean(prod) && !settings.allowNegativeStock && row.quantity > (prod?.stockQty ?? 0);

                    const itemCfg = displayPrefs.itemDisplay;
                    const anyItemDetailEnabled =
                      itemCfg.showRetailPrice ||
                      itemCfg.showHalfWholesalePrice ||
                      itemCfg.showWholesalePrice ||
                      itemCfg.showStockQty ||
                      itemCfg.showBarcode ||
                      itemCfg.showCategory ||
                      (canViewCosts && itemCfg.showCostPrice);

                    return (
                      <tr
                        key={row.rowId}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setRowContextMenu({ x: e.clientX, y: e.clientY, row, index: idx });
                        }}
                        className={`transition-colors align-top ${
                          isSelected
                            ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                        }`}
                      >
                        {cols.select && (
                          <td className="px-2 py-3 text-center align-middle">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) =>
                                setSelectedRowIds((prev) => ({ ...prev, [row.rowId]: e.target.checked }))
                              }
                              className="h-4 w-4 rounded accent-emerald-600"
                              aria-label={`تحديد السطر ${idx + 1}`}
                            />
                          </td>
                        )}

                        {cols.index && (
                          <td className="px-2 py-3 text-center align-middle font-mono-num text-slate-400">
                            {idx + 1}
                          </td>
                        )}

                        <td className="px-3 py-2">
                          <SearchableSelect
                            value={row.productId}
                            onChange={(pid) => handleSelectProductOnRow(row.rowId, pid)}
                            options={productOptions}
                            placeholder="اختر أو ابحث عن الصنف..."
                            searchPlaceholder="ابحث بالاسم أو الباركود أو الكود..."
                            usePortal
                            wrapSublabel
                            hideTriggerSublabel
                          />
                          {prod && anyItemDetailEnabled && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                              {itemCfg.showRetailPrice && (
                                <button
                                  type="button"
                                  onClick={() => handleRowTierChange(row.rowId, 'retail')}
                                  title="تطبيق سعر البيع على هذا السطر"
                                  className={`whitespace-nowrap font-mono-num transition-colors ${
                                    row.priceTier === 'retail'
                                      ? 'font-bold text-emerald-700 underline underline-offset-2 dark:text-emerald-400'
                                      : 'hover:text-emerald-700 dark:hover:text-emerald-400'
                                  }`}
                                >
                                  بيع: {formatEGP(prod.currentSalePrice)}
                                </button>
                              )}
                              {itemCfg.showHalfWholesalePrice && (
                                <button
                                  type="button"
                                  onClick={() => handleRowTierChange(row.rowId, 'half_wholesale')}
                                  title="تطبيق سعر نصف الجملة على هذا السطر"
                                  className={`whitespace-nowrap font-mono-num transition-colors ${
                                    row.priceTier === 'half_wholesale'
                                      ? 'font-bold text-emerald-700 underline underline-offset-2 dark:text-emerald-400'
                                      : 'hover:text-emerald-700 dark:hover:text-emerald-400'
                                  }`}
                                >
                                  نصف جملة: {formatEGP(prod.halfWholesalePrice)}
                                </button>
                              )}
                              {itemCfg.showWholesalePrice && (
                                <button
                                  type="button"
                                  onClick={() => handleRowTierChange(row.rowId, 'wholesale')}
                                  title="تطبيق سعر الجملة على هذا السطر"
                                  className={`whitespace-nowrap font-mono-num transition-colors ${
                                    row.priceTier === 'wholesale'
                                      ? 'font-bold text-emerald-700 underline underline-offset-2 dark:text-emerald-400'
                                      : 'hover:text-emerald-700 dark:hover:text-emerald-400'
                                  }`}
                                >
                                  جملة: {formatEGP(prod.wholesalePrice)}
                                </button>
                              )}
                              {itemCfg.showStockQty && (
                                <span
                                  className={`whitespace-nowrap font-mono-num font-semibold ${
                                    overStock || prod.stockQty <= 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : prod.stockQty <= prod.minStockAlert
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  المتاح: {formatNum(prod.stockQty)} {prod.unit}
                                </span>
                              )}
                              {itemCfg.showBarcode && (prod.barcode || prod.sku) && (
                                <span className="whitespace-nowrap font-mono-num text-slate-500 dark:text-slate-400">
                                  كود: {prod.barcode || prod.sku}
                                </span>
                              )}
                              {itemCfg.showCategory && prod.category && (
                                <span className="whitespace-nowrap text-slate-500 dark:text-slate-400">
                                  القسم: {prod.category}
                                </span>
                              )}
                              {canViewCosts && itemCfg.showCostPrice && (
                                <span className="whitespace-nowrap font-mono-num text-slate-500 dark:text-slate-400">
                                  تكلفة: {formatEGP(prod.currentCostPrice)}
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {cols.stock && (
                          <td className="px-2.5 py-2.5 align-middle">
                            {prod ? (
                              <div className="space-y-0.5">
                                <div
                                  className={`whitespace-nowrap font-mono-num font-bold ${
                                    overStock || prod.stockQty <= 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : prod.stockQty <= prod.minStockAlert
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {formatNum(prod.stockQty)} {prod.unit}
                                </div>
                                <div className="text-[10px] text-slate-400 whitespace-normal break-words">
                                  {prod.category}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        )}

                        {cols.priceTier && (
                          <td className="px-2.5 py-2 align-middle">
                            <select
                              value={row.priceTier}
                              disabled={!prod}
                              onChange={(e) => handleRowTierChange(row.rowId, e.target.value as PriceTier)}
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-800 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              <option value="retail">بيع (قطاعي)</option>
                              <option value="half_wholesale">نصف جملة</option>
                              <option value="wholesale">جملة</option>
                              <option value="custom">مخصص</option>
                            </select>
                          </td>
                        )}

                        {cols.quantity && (
                          <td className="px-2.5 py-2 align-middle">
                            <input
                              type="number"
                              min={0.001}
                              step="any"
                              disabled={!prod}
                              value={prod ? row.quantity : ''}
                              onChange={(e) => handleRowQuantityChange(row.rowId, e.target.value)}
                              className={`w-full rounded-lg border px-2 py-2 text-center font-mono-num font-bold focus:outline-none disabled:opacity-40 ${
                                overStock
                                  ? 'border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300'
                                  : 'border-slate-200 bg-slate-50 text-slate-900 focus:border-emerald-600 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900'
                              }`}
                            />
                          </td>
                        )}

                        {cols.unitPrice && (
                          <td className="px-2.5 py-2 align-middle">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              disabled={!prod}
                              value={prod ? row.unitSalePrice : ''}
                              onChange={(e) => handleRowPriceChange(row.rowId, e.target.value)}
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-center font-mono-num font-bold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                            />
                          </td>
                        )}

                        {cols.discount && (
                          <td className="px-2.5 py-2 align-middle">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              disabled={!prod}
                              value={prod ? row.discountAmount : ''}
                              onChange={(e) => handleRowDiscountChange(row.rowId, e.target.value)}
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-center font-mono-num text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                            />
                          </td>
                        )}

                        {cols.lineNet && (
                          <td className="px-3 py-2.5 align-middle whitespace-nowrap font-mono-num font-bold text-slate-900 dark:text-white">
                            {prod ? formatEGP(lineNet) : '—'}
                          </td>
                        )}

                        {cols.actions && (
                          <td className="px-2 py-2.5 text-center align-middle">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row.rowId)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                              title="حذف السطر"
                              aria-label={`حذف السطر ${idx + 1}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            );
          })()}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة سطر جديد إلى الفاتورة</span>
          </button>
          <span className="font-mono-num">
            الأصناف المدرجة: <strong>{filledRows.length}</strong> · النشاط: {activeActivity.nameAr}
          </span>
        </div>
      </div>
      )}

      {/* Mobile Responsive Invoice Line Cards */}
      {displayPrefs.sections.itemsTable && (
      <div className="md:hidden space-y-3">
        {rows.map((row, idx) => {
          const prod = productById.get(row.productId);
          const gross = Number((row.unitSalePrice * row.quantity).toFixed(2));
          const disc = Math.min(gross, Math.max(0, Number(row.discountAmount || 0)));
          const lineNet = Number(Math.max(0, gross - disc).toFixed(2));
          const isSelected = Boolean(selectedRowIds[row.rowId]);

          return (
            <div
              key={row.rowId}
              className={`rounded-xl border p-3.5 space-y-3 ${
                isSelected
                  ? 'border-emerald-400 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20'
                  : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={(e) =>
                      setSelectedRowIds((prev) => ({ ...prev, [row.rowId]: e.target.checked }))
                    }
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  <span>سطر #{idx + 1}</span>
                </label>

                <div className="flex items-center gap-2">
                  {prod && (
                    <span className="font-mono-num text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {formatEGP(lineNet)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteRow(row.rowId)}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    aria-label="حذف السطر"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <SearchableSelect
                value={row.productId}
                onChange={(pid) => handleSelectProductOnRow(row.rowId, pid)}
                options={productOptions}
                placeholder="اختر الصنف..."
                searchPlaceholder="ابحث بالاسم أو الباركود..."
                usePortal
                wrapSublabel
                hideTriggerSublabel
              />

              {prod && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {displayPrefs.itemDisplay.showRetailPrice && (
                      <span className="font-mono-num">بيع: {formatEGP(prod.currentSalePrice)}</span>
                    )}
                    {displayPrefs.itemDisplay.showHalfWholesalePrice && (
                      <span className="font-mono-num">نصف جملة: {formatEGP(prod.halfWholesalePrice)}</span>
                    )}
                    {displayPrefs.itemDisplay.showWholesalePrice && (
                      <span className="font-mono-num">جملة: {formatEGP(prod.wholesalePrice)}</span>
                    )}
                    {displayPrefs.itemDisplay.showBarcode && (prod.barcode || prod.sku) && (
                      <span className="font-mono-num text-slate-500 dark:text-slate-400">
                        كود: {prod.barcode || prod.sku}
                      </span>
                    )}
                    {displayPrefs.itemDisplay.showCategory && prod.category && (
                      <span className="text-slate-500 dark:text-slate-400">القسم: {prod.category}</span>
                    )}
                    {canViewCosts && displayPrefs.itemDisplay.showCostPrice && (
                      <span className="font-mono-num text-slate-500 dark:text-slate-400">
                        تكلفة: {formatEGP(prod.currentCostPrice)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      المتاح: <strong className="font-mono-num">{formatNum(prod.stockQty)}</strong> {prod.unit}
                    </span>
                    <select
                      value={row.priceTier}
                      onChange={(e) => handleRowTierChange(row.rowId, e.target.value as PriceTier)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="retail">بيع (قطاعي)</option>
                      <option value="half_wholesale">نصف جملة</option>
                      <option value="wholesale">جملة</option>
                      <option value="custom">مخصص</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">الكمية</span>
                      <input
                        type="number"
                        min={0.001}
                        step="any"
                        value={row.quantity}
                        onChange={(e) => handleRowQuantityChange(row.rowId, e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono-num font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">السعر</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={row.unitSalePrice}
                        onChange={(e) => handleRowPriceChange(row.rowId, e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono-num font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <span className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">الخصم</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={row.discountAmount}
                        onChange={(e) => handleRowDiscountChange(row.rowId, e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={handleAddRow}
          className="flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-400 bg-emerald-50/40 text-xs font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300"
        >
          <Plus className="h-4 w-4" />
          <span>إضافة سطر صنف جديد</span>
        </button>
      </div>
      )}

      {/* Settlement, Discounts, Promotions & Summary Footer */}
      {(displayPrefs.sections.paymentPanel || displayPrefs.sections.summaryPanel) && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Payment Method & Options */}
        {displayPrefs.sections.paymentPanel && (
        <div
          className={`${
            displayPrefs.sections.summaryPanel ? 'lg:col-span-7' : 'lg:col-span-12'
          } rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-4`}
        >
          <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
            طريقة السداد وتوجيه الخزينة
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            {(
              [
                { id: 'cash', label: 'نقدي بالدرج' },
                { id: 'instapay', label: 'إنستا باي' },
                { id: 'vodafone_cash', label: 'فودافون كاش' },
                { id: 'card', label: 'ماكينة فيزا' },
                { id: 'credit', label: 'آجل على العميل' },
                { id: 'split', label: 'تقسيم الدفع' },
              ] as const
            ).map((m) => {
              const active = paymentMethod === m.id;
              const disabledCredit = m.id === 'credit' && !customerId;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={disabledCredit}
                  title={disabledCredit ? 'يتطلب اختيار عميل مسجل' : undefined}
                  onClick={() => {
                    if (m.id === 'split') {
                      openSplitPaymentModal();
                    } else {
                      setPaymentMethod(m.id);
                    }
                  }}
                  className={`min-h-[40px] rounded-lg border px-3 py-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {paymentMethod !== 'credit' && paymentMethod !== 'split' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {matchingTreasuries.length > 0 && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                    الخزينة / الحساب المستلم
                  </label>
                  <select
                    value={selectedTreasuryId}
                    onChange={(e) => setSelectedTreasuryId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {matchingTreasuries.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({TREASURY_TYPE_LABELS[t.type]})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block font-semibold text-slate-600 dark:text-slate-300">
                    المبلغ المدفوع الآن (ج.م)
                  </label>
                  {paidAmount !== '' && (
                    <button
                      type="button"
                      onClick={() => setPaidAmount('')}
                      className="text-[11px] font-bold text-emerald-600 hover:underline dark:text-emerald-400"
                    >
                      سداد كامل ({formatEGP(remainingAfterStoreCredit)})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder={String(remainingAfterStoreCredit)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono-num font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {fractionalChange > 0.009 &&
                  fractionalChange <= MAX_WALKIN_CHANGE_DISCOUNT &&
                  paidAmount === '' && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCustomerDiscountPct(null);
                        setInvoiceDiscount(
                          Number((clampedInvoiceDiscount + fractionalChange).toFixed(2))
                        );
                        setInfoMsg(
                          `تم خصم الفكة (${formatEGP(fractionalChange)}) ليصبح الصافي ${formatEGP(Math.floor(remainingAfterStoreCredit))}.`
                        );
                      }}
                      className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                    >
                      <span>خصم كسور الفكة فقط (-{formatEGP(fractionalChange)})</span>
                    </button>
                  )}
              </div>
            </div>
          )}

          {/* Walk-in Cash Block vs Change Discount vs Registered Auto-Credit Info */}
          {walkInPaymentBlocked && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              <span>
                {canDiscountWalkInChange
                  ? `متبقي فكة ${formatEGP(walkInShortfall)} — العميل النقدي يسمح بخصم الفكة فقط دون ترحيل آجل.`
                  : walkInShortfall > MAX_WALKIN_CHANGE_DISCOUNT
                    ? `الفارق (${formatEGP(walkInShortfall)}) أكبر من الفكة المسموح خصمها (بحد أقصى ${MAX_WALKIN_CHANGE_DISCOUNT} ج.م) — سدد كامل المبلغ أو اختر عميلاً مسجلاً.`
                    : `العميل النقدي السريع لا يقبل ترك باقي غير مدفوع — سدد كامل المبلغ (${formatEGP(remainingAfterStoreCredit)}) أو اختر عميلاً مسجلاً.`}
              </span>
              {canDiscountWalkInChange && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveCustomerDiscountPct(null);
                    setInvoiceDiscount(
                      Number((clampedInvoiceDiscount + walkInShortfall).toFixed(2))
                    );
                    setInfoMsg(
                      `تم خصم الفكة فقط (${formatEGP(walkInShortfall)}) وتصفير الباقي.`
                    );
                  }}
                  className="shrink-0 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
                >
                  خصم الفكة فقط (-{formatEGP(walkInShortfall)})
                </button>
              )}
            </div>
          )}

          {customerId && paymentMethod !== 'split' && unpaidCreditRemainder > 0.01 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-300">
              <span>
                المدفوع يُخصم ({formatEGP(actualPaidNow)}) والباقي يُرحّل رصيد مدين (آجل) لحساب {selectedCustomer?.name}:
              </span>
              <span className="font-mono-num text-sm">{formatEGP(unpaidCreditRemainder)}</span>
            </div>
          )}

          {paymentMethod === 'split' && (
            <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  توزيع الدفع المقسم ({splitAllocations.length} بند · إجمالي {formatEGP(splitTotalEntered)})
                </span>
                <button
                  type="button"
                  onClick={() => setSplitModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  <span>فتح نافذة تقسيم الدفع...</span>
                </button>
              </div>
              {splitAllocations.length > 0 && (
                <div className="space-y-1 border-t border-emerald-200/70 pt-2 text-[11px] dark:border-emerald-900/40">
                  {splitAllocations.map((al) => {
                    const tr = activeTreasuries.find((t) => t.id === al.treasuryId);
                    return (
                      <div key={al.id} className="flex items-center justify-between text-slate-700 dark:text-slate-200">
                        <span>
                          {al.method === 'credit'
                            ? 'ترحيل آجل على حساب العميل'
                            : tr?.name || PAYMENT_METHOD_LABELS[al.method]}
                          {al.referenceCode ? ` · ${al.referenceCode}` : ''}
                        </span>
                        <span className="font-mono-num font-bold">{formatEGP(Number(al.amount || 0))}</span>
                      </div>
                    );
                  })}
                  {splitCardFeeEstimate > 0 && (
                    <div className="text-slate-500 dark:text-slate-400">
                      عمولة البطاقة المقدرة: <strong className="font-mono-num">{formatEGP(splitCardFeeEstimate)}</strong>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Extra Discount, Promotions, Loyalty & Store Credit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">
                خصم إضافي على إجمالي الفاتورة (ج.م)
                {activeCustomerDiscountPct !== null && (
                  <span className="mr-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                    (تلقائي {activeCustomerDiscountPct}%)
                  </span>
                )}
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={invoiceDiscount}
                onChange={(e) => {
                  setActiveCustomerDiscountPct(null);
                  setInvoiceDiscount(Math.max(0, Number(e.target.value || 0)));
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono-num font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {overrideApproval && clampedInvoiceDiscount > afterPromoTotal * 0.1 + 0.01 && (
                <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>اعتماد الخصم: {overrideApproval.authorizerName}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-end gap-2">
              {promotions.some((p) => p.active) && (
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={applyPromotion}
                    onChange={(e) => setApplyPromotion(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  <span>
                    تطبيق العروض التلقائية
                    {matchedPromo.promotion ? ` (${matchedPromo.promotion.name})` : ''}
                  </span>
                </label>
              )}

              {selectedCustomer && loyaltyStats.canRedeem && (
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-amber-700 dark:text-amber-400">
                  <input
                    type="checkbox"
                    checked={redeemPoints}
                    onChange={(e) => setRedeemPoints(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-600"
                  />
                  <Award className="h-3.5 w-3.5" />
                  <span>
                    استبدال {formatNum(loyaltyStats.availablePoints)} نقطة ولاء
                  </span>
                </label>
              )}

              {selectedCustomer && Number(selectedCustomer.storeCreditBalance || 0) > 0 && (
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
                  <input
                    type="checkbox"
                    checked={useStoreCredit}
                    onChange={(e) => setUseStoreCredit(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  <Wallet className="h-3.5 w-3.5" />
                  <span>
                    خصم من محفظة العميل ({formatEGP(selectedCustomer.storeCreditBalance || 0)})
                  </span>
                </label>
              )}
            </div>
          </div>
        </div>
        )}

        {/* Invoice Totals & Submit Actions */}
        {displayPrefs.sections.summaryPanel && (
        <div
          className={`${
            displayPrefs.sections.paymentPanel ? 'lg:col-span-5' : 'lg:col-span-12'
          } rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 flex flex-col justify-between space-y-4`}
        >
          <div className="space-y-2 text-xs">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white pb-1 border-b border-slate-100 dark:border-slate-800">
              ملخص حساب الفاتورة
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>إجمالي الأصناف قبل الخصم ({filledRows.length} صنف)</span>
              <span className="font-mono-num font-semibold">{formatEGP(subtotal)}</span>
            </div>
            {itemDiscountsTotal > 0 && (
              <div className="flex justify-between text-rose-600 dark:text-rose-400">
                <span>خصومات السطور</span>
                <span className="font-mono-num">- {formatEGP(itemDiscountsTotal)}</span>
              </div>
            )}
            {promotionDiscount > 0 && (
              <div className="flex justify-between text-amber-600 dark:text-amber-400">
                <span>خصم العرض الترويجي</span>
                <span className="font-mono-num">- {formatEGP(promotionDiscount)}</span>
              </div>
            )}
            {clampedInvoiceDiscount > 0 && (
              <div className="flex justify-between text-rose-600 dark:text-rose-400">
                <span>خصم إضافي على الفاتورة</span>
                <span className="font-mono-num">- {formatEGP(clampedInvoiceDiscount)}</span>
              </div>
            )}
            {loyaltyStats.discountEgp > 0 && (
              <div className="flex justify-between text-amber-600 dark:text-amber-400">
                <span>استبدال نقاط الولاء ({loyaltyStats.pointsUsed} نقطة)</span>
                <span className="font-mono-num">- {formatEGP(loyaltyStats.discountEgp)}</span>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 text-base font-bold text-slate-900 dark:border-slate-800 dark:text-white">
              <span>صافي الفاتورة</span>
              <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                {formatEGP(grandTotal)}
              </span>
            </div>

            {storeCreditApplied > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                <span>مسدد من محفظة العميل</span>
                <span className="font-mono-num">- {formatEGP(storeCreditApplied)}</span>
              </div>
            )}

            {storeCreditApplied > 0 && (
              <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                <span>المتبقي للتحصيل</span>
                <span className="font-mono-num">{formatEGP(remainingAfterStoreCredit)}</span>
              </div>
            )}

            <div className="flex justify-between text-slate-700 dark:text-slate-200 font-semibold">
              <span>المدفوع فعلياً الآن</span>
              <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                {formatEGP(actualPaidNow)}
              </span>
            </div>

            {unpaidCreditRemainder > 0.01 && (
              <div className="flex justify-between rounded-lg bg-amber-50 px-2.5 py-1.5 font-bold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                <span>باقي الفاتورة (المرحل آجل)</span>
                <span className="font-mono-num">{formatEGP(unpaidCreditRemainder)}</span>
              </div>
            )}

            {paymentMethod === 'cash' && changeAmount > 0 && (
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>الباقي للعميل (فكة)</span>
                <span className="font-mono-num font-bold">{formatEGP(changeAmount)}</span>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2">
            <button
              type="button"
              disabled={submitting || filledRows.length === 0 || walkInPaymentBlocked}
              onClick={() => handleSubmitInvoice('none')}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UserCheck className="h-4 w-4" />
              <span>
                {submitting
                  ? 'جاري الحفظ...'
                  : editingInvoiceId
                    ? `حفظ تعديلات الفاتورة ${editingInvoiceNumber || ''}`
                    : 'اعتماد وحفظ الفاتورة وتفريغ المحرر'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submitting || filledRows.length === 0 || walkInPaymentBlocked}
                onClick={() => handleSubmitInvoice('a4')}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <Printer className="h-3.5 w-3.5 text-emerald-600" />
                <span>اعتماد وطباعة A4</span>
              </button>
              <button
                type="button"
                disabled={submitting || filledRows.length === 0 || walkInPaymentBlocked}
                onClick={() => handleSubmitInvoice('thermal')}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <Printer className="h-3.5 w-3.5 text-emerald-600" />
                <span>اعتماد وإيصال 80mm</span>
              </button>
            </div>

            {/* Save as Proforma / Sales Quotation without deducting stock */}
            {displayPrefs.sections.quotationsBar && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <select
                value={validDays}
                onChange={(e) => setValidDays(Number(e.target.value))}
                className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                title="مدة صلاحية عرض السعر"
              >
                <option value={3}>صالح 3 أيام</option>
                <option value={7}>صالح 7 أيام</option>
                <option value={14}>صالح 14 يوماً</option>
                <option value={30}>صالح 30 يوماً</option>
              </select>
              <button
                type="button"
                disabled={savingQuotation || filledRows.length === 0}
                onClick={() => void handleSaveAsQuotation()}
                className="flex flex-1 min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-300"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{savingQuotation ? 'جاري الحفظ...' : 'حفظ كعرض سعر (بدون خصم مخزون)'}</span>
              </button>
            </div>
            )}
          </div>
        </div>
        )}
      </div>
      )}
      </>
      )}
        </>
      )}

      {/* Quick Add Customer / Product & Split Payment Modals */}
      <QuickAddCustomerModal
        open={quickAddCustomerOpen}
        onClose={() => setQuickAddCustomerOpen(false)}
        apiFetch={apiFetch}
        onCreated={handleQuickCustomerCreated}
      />

      <QuickAddProductModal
        open={quickAddProductOpen}
        onClose={() => setQuickAddProductOpen(false)}
        activeActivity={activeActivity}
        suppliers={suppliers}
        apiFetch={apiFetch}
        onCreated={handleQuickProductCreated}
      />

      <SplitPaymentModal
        open={splitModalOpen}
        onClose={() => setSplitModalOpen(false)}
        totalDue={remainingAfterStoreCredit}
        treasuries={treasuries}
        paymentConfig={paymentConfig}
        hasRegisteredCustomer={Boolean(customerId)}
        customerName={selectedCustomer?.name}
        initialAllocations={splitAllocations}
        onConfirm={(nextAllocs) => {
          setSplitAllocations(nextAllocs);
          setPaymentMethod('split');
        }}
      />

      {rowContextMenu && (
        <RowContextMenu
          x={rowContextMenu.x}
          y={rowContextMenu.y}
          title={
            productById.get(rowContextMenu.row.productId)?.name ||
            `السطر #${rowContextMenu.index + 1}`
          }
          subtitle={
            rowContextMenu.row.productId
              ? `${formatNum(rowContextMenu.row.quantity)} × ${formatEGP(rowContextMenu.row.unitSalePrice)}`
              : 'سطر فارغ'
          }
          onClose={() => setRowContextMenu(null)}
          items={((): ContextMenuItem[] => {
            const target = rowContextMenu.row;
            const hasProd = Boolean(target.productId);
            return [
              {
                id: 'tier-retail',
                label: 'تطبيق سعر القطاعي',
                icon: <Layers className="h-3.5 w-3.5" />,
                disabled: !hasProd,
                onClick: () => handleRowTierChange(target.rowId, 'retail'),
              },
              {
                id: 'tier-half',
                label: 'تطبيق سعر نصف الجملة',
                icon: <Layers className="h-3.5 w-3.5" />,
                disabled: !hasProd,
                onClick: () => handleRowTierChange(target.rowId, 'half_wholesale'),
              },
              {
                id: 'tier-whole',
                label: 'تطبيق سعر الجملة',
                icon: <Layers className="h-3.5 w-3.5" />,
                disabled: !hasProd,
                onClick: () => handleRowTierChange(target.rowId, 'wholesale'),
              },
              {
                id: 'reset-disc',
                label: 'تصفير خصم السطر',
                icon: <RotateCcw className="h-3.5 w-3.5" />,
                disabled: !hasProd || target.discountAmount <= 0,
                dividerBefore: true,
                onClick: () => handleRowDiscountChange(target.rowId, '0'),
              },
              {
                id: 'dup-row',
                label: 'تكرار الصنف كسطر مستقل (سعر/خصم مختلف)',
                icon: <Copy className="h-3.5 w-3.5" />,
                disabled: !hasProd || !allowDuplicateItems,
                hint: !allowDuplicateItems ? 'فعّل تكرار الصنف' : undefined,
                onClick: () => handleDuplicateRow(target),
              },
              {
                id: 'quick-add-prod',
                label: 'إضافة صنف جديد للكتالوج',
                icon: <PackagePlus className="h-3.5 w-3.5" />,
                dividerBefore: true,
                onClick: () => setQuickAddProductOpen(true),
              },
              {
                id: 'del-row',
                label: 'حذف السطر من الفاتورة',
                icon: <Trash2 className="h-3.5 w-3.5" />,
                danger: true,
                dividerBefore: true,
                onClick: () => handleDeleteRow(target.rowId),
              },
            ];
          })()}
        />
      )}

      {/* Camera Barcode Scanner */}
      <CameraBarcodeModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onDetected={(code) => {
          setCameraOpen(false);
          handleBarcodeEntry(code);
        }}
      />

      {/* Manager/Owner PIN Override Modal */}
      <ManagerOverrideModal
        open={overrideModalOpen}
        discountAmount={clampedInvoiceDiscount}
        baseAmount={afterPromoTotal}
        apiFetch={apiFetch}
        onClose={() => setOverrideModalOpen(false)}
        onApproved={(approver) => {
          setOverrideApproval({
            authorizerName: approver.authorizerName,
            maxApprovedDiscount: clampedInvoiceDiscount,
          });
          setOverrideModalOpen(false);
          void handleSubmitInvoice(pendingPrintTarget, true);
        }}
      />

      {/* Unsaved Changes Confirmation Modal */}
      {pendingDiscardConfirm && (
        <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {pendingDiscardConfirm.title}
              </h3>
              <button
                type="button"
                onClick={() => setPendingDiscardConfirm(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {pendingDiscardConfirm.message}
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDiscardConfirm(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                متابعة التحرير
              </button>
              <button
                type="button"
                onClick={() => {
                  const act = pendingDiscardConfirm.onConfirm;
                  setPendingDiscardConfirm(null);
                  act();
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                {pendingDiscardConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
