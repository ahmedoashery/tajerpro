import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  LayoutGrid,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Table as TableIcon,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  DataImportSummary,
  Product,
  ProductImportOptions,
  StoreActivityId,
  StoreActivityProfile,
  StoreSettings,
  Supplier,
} from '../../shared/types';
import { exportWorkbookXlsx, parseXlsxFile } from '../../utils/exportUtils';
import { formatEGP, formatNum } from '../../utils/formatters';

export type ProductImportFieldKey =
  | 'name'
  | 'barcode'
  | 'sku'
  | 'category'
  | 'unit'
  | 'attributeValue'
  | 'currentCostPrice'
  | 'currentSalePrice'
  | 'halfWholesalePrice'
  | 'wholesalePrice'
  | 'stockQty'
  | 'minStockAlert'
  | 'maxStockLimit'
  | 'supplierName'
  | 'activityId';

interface FieldSpec {
  key: ProductImportFieldKey;
  label: string;
  required?: boolean;
  numeric?: boolean;
  aliases: string[];
  placeholder?: string;
}

const PRODUCT_FIELD_SPECS: FieldSpec[] = [
  {
    key: 'name',
    label: 'اسم الصنف',
    required: true,
    aliases: ['name', 'الاسم', 'اسم الصنف', 'الصنف', 'اسم المنتج', 'المنتج', 'product', 'item'],
    placeholder: 'مطلوب لتحديد الصنف',
  },
  {
    key: 'barcode',
    label: 'الباركود',
    aliases: ['barcode', 'الباركود', 'باركود', 'ean', 'upc'],
    placeholder: 'توليد تلقائي إن فُرغ',
  },
  {
    key: 'sku',
    label: 'كود الصنف (SKU)',
    aliases: ['sku', 'الكود', 'كود', 'رمز الصنف', 'كود الصنف', 'code'],
    placeholder: 'توليد تلقائي إن فُرغ',
  },
  {
    key: 'currentCostPrice',
    label: 'سعر الشراء (التكلفة)',
    numeric: true,
    aliases: [
      'currentcostprice',
      'costprice',
      'cost',
      'purchaseprice',
      'buyprice',
      'سعر الشراء (التكلفة)',
      'سعر الشراء',
      'سعر التكلفة',
      'التكلفة',
      'شراء',
      'تكلفة',
    ],
    placeholder: '0',
  },
  {
    key: 'currentSalePrice',
    label: 'سعر البيع (قطاعي)',
    numeric: true,
    aliases: [
      'currentsaleprice',
      'saleprice',
      'retailprice',
      'price',
      'sellprice',
      'سعر البيع (قطاعي)',
      'سعر البيع',
      'سعر القطاعي',
      'قطاعي',
      'السعر',
      'بيع',
    ],
    placeholder: '0',
  },
  {
    key: 'halfWholesalePrice',
    label: 'سعر نصف الجملة',
    numeric: true,
    aliases: [
      'halfwholesaleprice',
      'halfwholesale',
      'سعر نصف الجملة',
      'سعر نصف جملة',
      'نصف الجملة',
      'نصف جملة',
      'نص جملة',
    ],
    placeholder: 'تلقائي 94% أو يدوي',
  },
  {
    key: 'wholesalePrice',
    label: 'سعر الجملة',
    numeric: true,
    aliases: [
      'wholesaleprice',
      'wholesale',
      'سعر الجملة',
      'سعر جملة',
      'الجملة',
      'جملة',
    ],
    placeholder: 'تلقائي 88% أو يدوي',
  },
  {
    key: 'stockQty',
    label: 'الكمية بالمخزون',
    numeric: true,
    aliases: ['stockqty', 'stock', 'qty', 'quantity', 'الكمية', 'الرصيد', 'الرصيد الافتتاحي', 'المخزون'],
    placeholder: '0',
  },
  {
    key: 'minStockAlert',
    label: 'حد الطلب (التنبيه)',
    numeric: true,
    aliases: ['minstockalert', 'minstock', 'reorder', 'حد الطلب', 'الحد الأدنى', 'تنبيه النواقص'],
    placeholder: '5',
  },
  {
    key: 'maxStockLimit',
    label: 'الحد الأقصى للمخزون',
    numeric: true,
    aliases: ['maxstocklimit', 'maxstock', 'الحد الأقصى', 'أقصى مخزون'],
    placeholder: '60',
  },
  {
    key: 'category',
    label: 'القسم / التصنيف',
    aliases: ['category', 'القسم', 'التصنيف', 'الفئة', 'مجموعة'],
    placeholder: 'عام',
  },
  {
    key: 'unit',
    label: 'الوحدة',
    aliases: ['unit', 'uom', 'الوحدة', 'وحدة القياس'],
    placeholder: 'قطعة',
  },
  {
    key: 'attributeValue',
    label: 'المواصفات / المقاس / الصفة',
    aliases: ['attributevalue', 'attribute', 'variant', 'size', 'المقاس / الصفة', 'المواصفات', 'الصفة', 'المقاس'],
    placeholder: 'اختياري',
  },
  {
    key: 'supplierName',
    label: 'المورد',
    aliases: ['suppliername', 'supplier', 'vendor', 'المورد', 'اسم المورد'],
    placeholder: 'اختياري',
  },
  {
    key: 'activityId',
    label: 'النشاط التجاري',
    aliases: ['activityid', 'activity', 'النشاط', 'النشاط التجاري'],
    placeholder: 'النشاط الحالي',
  },
];

type ColumnMapping = Record<ProductImportFieldKey, string>;
type DefaultValuesMap = Record<ProductImportFieldKey, string>;
type RowOverridePatch = Partial<Record<ProductImportFieldKey, string>>;

interface ProductImportWorkspaceProps {
  products: Product[];
  suppliers: Supplier[];
  activities: StoreActivityProfile[];
  activeActivity: StoreActivityProfile;
  settings: StoreSettings;
  canManageDataXlsx: boolean;
  canViewCosts: boolean;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onMutated: (msg: string) => void;
  onImportSuccess?: (summary: DataImportSummary) => void;
  compactHeader?: boolean;
}

function normalizeHeader(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getExcelColLetter(index: number): string {
  let n = index;
  let res = '';
  while (n >= 0) {
    res = String.fromCharCode((n % 26) + 65) + res;
    n = Math.floor(n / 26) - 1;
  }
  return res;
}

function detectInitialMapping(headers: string[]): ColumnMapping {
  const mapping = {} as ColumnMapping;
  const usedHeaders = new Set<string>();
  const normalizedHeaders = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }));

  for (const spec of PRODUCT_FIELD_SPECS) {
    let matched = '';
    for (const alias of spec.aliases) {
      const aliasNorm = normalizeHeader(alias);
      const exact = normalizedHeaders.find((h) => !usedHeaders.has(h.raw) && h.norm === aliasNorm);
      if (exact) {
        matched = exact.raw;
        break;
      }
    }
    if (!matched) {
      for (const alias of spec.aliases) {
        const aliasNorm = normalizeHeader(alias);
        if (aliasNorm.length < 3) continue;
        const partial = normalizedHeaders.find(
          (h) => !usedHeaders.has(h.raw) && (h.norm.includes(aliasNorm) || aliasNorm.includes(h.norm))
        );
        if (partial) {
          matched = partial.raw;
          break;
        }
      }
    }
    if (matched) usedHeaders.add(matched);
    mapping[spec.key] = matched;
  }
  return mapping;
}

function parseNumericInput(raw: string): { valid: boolean; value: number | undefined } {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return { valid: true, value: undefined };
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) return { valid: false, value: undefined };
  return { valid: true, value: n };
}

export function downloadProductsImportTemplate(
  activeActivity: StoreActivityProfile,
  settings: StoreSettings
) {
  exportWorkbookXlsx('template-products-custom-import.xlsx', [
    {
      name: 'الأصناف',
      title: `قالب استيراد وتخصيص الأصناف والأسعار — ${settings.storeName}`,
      headers: [
        'الباركود',
        'الكود',
        'الاسم',
        'القسم',
        'الوحدة',
        'المقاس / الصفة',
        'سعر الشراء (التكلفة)',
        'سعر البيع (قطاعي)',
        'سعر نصف الجملة',
        'سعر الجملة',
        'الكمية',
        'حد الطلب',
        'الحد الأقصى',
        'المورد',
        'النشاط',
      ],
      rows: [
        [
          '622100009901',
          'NEW-001',
          'صنف تجريبي 1',
          activeActivity.categories[0] || 'عام',
          activeActivity.defaultUnits[0] || 'قطعة',
          'عبوة قياسية',
          100,
          135,
          128,
          120,
          25,
          5,
          100,
          '',
          settings.activityId,
        ],
        [
          '622100009902',
          'NEW-002',
          'صنف تجريبي 2',
          activeActivity.categories[1] || activeActivity.categories[0] || 'عام',
          activeActivity.defaultUnits[1] || activeActivity.defaultUnits[0] || 'قطعة',
          '',
          45.5,
          62,
          58,
          54,
          40,
          10,
          150,
          '',
          settings.activityId,
        ],
      ],
    },
  ]);
}

export function ProductImportWorkspace({
  products,
  suppliers,
  activities,
  activeActivity,
  settings,
  canManageDataXlsx,
  canViewCosts,
  apiFetch,
  onMutated,
  onImportSuccess,
  compactHeader = false,
}: ProductImportWorkspaceProps) {
  const [parsedSheets, setParsedSheets] = useState<Record<string, Array<Record<string, unknown>>>>({});
  const [parsedSheetHeaders, setParsedSheetHeaders] = useState<Record<string, string[]>>({});
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [fileName, setFileName] = useState('');

  const [mapping, setMapping] = useState<ColumnMapping>(() => ({
    name: '',
    barcode: '',
    sku: '',
    category: '',
    unit: '',
    attributeValue: '',
    currentCostPrice: '',
    currentSalePrice: '',
    halfWholesalePrice: '',
    wholesalePrice: '',
    stockQty: '',
    minStockAlert: '',
    maxStockLimit: '',
    supplierName: '',
    activityId: '',
  }));

  const [defaults, setDefaults] = useState<DefaultValuesMap>(() => ({
    name: '',
    barcode: '',
    sku: '',
    category: activeActivity.categories[0] || 'عام',
    unit: activeActivity.defaultUnits[0] || 'قطعة',
    attributeValue: '',
    currentCostPrice: '',
    currentSalePrice: '',
    halfWholesalePrice: '',
    wholesalePrice: '',
    stockQty: '0',
    minStockAlert: '5',
    maxStockLimit: '60',
    supplierName: '',
    activityId: settings.activityId,
  }));

  const [autoComputeTiers, setAutoComputeTiers] = useState(true);
  const [duplicateMode, setDuplicateMode] = useState<'update' | 'skip'>('update');
  const [stockUpdateMode, setStockUpdateMode] = useState<'replace' | 'add' | 'ignore'>('replace');

  const [rowOverrides, setRowOverrides] = useState<Record<number, RowOverridePatch>>({});
  const [rawCellOverrides, setRawCellOverrides] = useState<Record<number, Record<string, string>>>({});
  const [excludedRows, setExcludedRows] = useState<Record<number, boolean>>({});

  // Preview UI Controls: Default to 'excel' sheet preview with inline column selectors
  const [showDefaultsPanel, setShowDefaultsPanel] = useState(false);
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewStatusFilter, setPreviewStatusFilter] = useState<'all' | 'new' | 'update' | 'warning'>('all');
  const [previewViewMode, setPreviewViewMode] = useState<'excel' | 'resolved' | 'cards'>('excel');
  const [inlineEditEnabled, setInlineEditEnabled] = useState(false);
  const [rowsLimit, setRowsLimit] = useState<'25' | '50' | 'all'>('50');

  const [importing, setImporting] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<DataImportSummary | null>(null);

  const rawRows = useMemo(
    () => (selectedSheet ? parsedSheets[selectedSheet] || [] : []),
    [parsedSheets, selectedSheet]
  );

  const fileHeaders = useMemo(() => {
    if (!selectedSheet) return [];
    const fromSheet = parsedSheetHeaders[selectedSheet] || [];
    if (fromSheet.length > 0) return fromSheet;
    const keySet = new Set<string>();
    for (const r of rawRows) {
      for (const k of Object.keys(r)) keySet.add(k);
    }
    return Array.from(keySet);
  }, [parsedSheetHeaders, selectedSheet, rawRows]);

  useEffect(() => {
    if (!selectedSheet || fileHeaders.length === 0) return;
    setMapping(detectInitialMapping(fileHeaders));
    setRowOverrides({});
    setRawCellOverrides({});
    setExcludedRows({});
  }, [selectedSheet, fileHeaders]);

  // Reverse lookup: Excel column header -> mapped system field key
  const columnToField = useMemo(() => {
    const rev: Record<string, ProductImportFieldKey | ''> = {};
    for (const h of fileHeaders) rev[h] = '';
    for (const spec of PRODUCT_FIELD_SPECS) {
      const col = mapping[spec.key];
      if (col && fileHeaders.includes(col)) {
        rev[col] = spec.key;
      }
    }
    return rev;
  }, [fileHeaders, mapping]);

  const handleAssignHeaderField = (headerName: string, nextField: ProductImportFieldKey | '') => {
    setMapping((prev) => {
      const next = { ...prev };
      // Clear any field that was previously mapped to this column
      for (const spec of PRODUCT_FIELD_SPECS) {
        if (next[spec.key] === headerName) {
          next[spec.key] = '';
        }
      }
      // Assign the newly picked field to this Excel column
      if (nextField) {
        next[nextField] = headerName;
      }
      return next;
    });
  };

  const existingByBarcode = useMemo(() => {
    const m = new Map<string, Product>();
    for (const p of products) {
      if (p.barcode.trim()) m.set(p.barcode.trim(), p);
    }
    return m;
  }, [products]);

  const existingBySku = useMemo(() => {
    const m = new Map<string, Product>();
    for (const p of products) {
      if (p.sku.trim()) m.set(p.sku.trim().toLowerCase(), p);
    }
    return m;
  }, [products]);

  const handleChooseFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrMsg(null);
    setSummary(null);
    try {
      const parsed = await parseXlsxFile(file);
      setParsedSheets(parsed.sheets);
      setParsedSheetHeaders(parsed.sheetHeaders);
      setSheetNames(parsed.sheetNames);
      setSelectedSheet(parsed.sheetNames[0] || '');
      setFileName(file.name);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذر قراءة الملف المحدد');
    }
  };

  const getRawCellText = (row: Record<string, unknown>, rowIndex: number, headerName: string): string => {
    const override = rawCellOverrides[rowIndex]?.[headerName];
    if (override !== undefined) return override;
    const rawVal = row[headerName];
    return rawVal !== undefined && rawVal !== null ? String(rawVal) : '';
  };

  const resolveRawField = (row: Record<string, unknown>, rowIndex: number, key: ProductImportFieldKey): string => {
    const override = rowOverrides[rowIndex]?.[key];
    if (override !== undefined) return override;
    const col = mapping[key];
    if (col) {
      const rawOverride = rawCellOverrides[rowIndex]?.[col];
      if (rawOverride !== undefined) {
        if (rawOverride.trim() !== '') return rawOverride.trim();
      } else {
        const cellVal = row[col] !== undefined && row[col] !== null ? String(row[col]).trim() : '';
        if (cellVal !== '') return cellVal;
      }
    }
    return defaults[key] ?? '';
  };

  const resolvedRows = useMemo(() => {
    return rawRows.map((row, idx) => {
      const name = resolveRawField(row, idx, 'name').trim();
      const barcode = resolveRawField(row, idx, 'barcode').trim();
      const sku = resolveRawField(row, idx, 'sku').trim();
      const matched =
        (barcode ? existingByBarcode.get(barcode) : undefined) ||
        (sku ? existingBySku.get(sku.toLowerCase()) : undefined);

      const category = resolveRawField(row, idx, 'category').trim() || matched?.category || 'عام';
      const unit = resolveRawField(row, idx, 'unit').trim() || matched?.unit || 'قطعة';
      const attributeValue = resolveRawField(row, idx, 'attributeValue').trim() || matched?.attributeValue || '';
      const supplierName = resolveRawField(row, idx, 'supplierName').trim();
      const activityId = (resolveRawField(row, idx, 'activityId').trim() || settings.activityId) as StoreActivityId;

      const costParsed = parseNumericInput(resolveRawField(row, idx, 'currentCostPrice'));
      const saleParsed = parseNumericInput(resolveRawField(row, idx, 'currentSalePrice'));
      const halfParsed = parseNumericInput(resolveRawField(row, idx, 'halfWholesalePrice'));
      const wholeParsed = parseNumericInput(resolveRawField(row, idx, 'wholesalePrice'));
      const stockParsed = parseNumericInput(resolveRawField(row, idx, 'stockQty'));
      const minParsed = parseNumericInput(resolveRawField(row, idx, 'minStockAlert'));
      const maxParsed = parseNumericInput(resolveRawField(row, idx, 'maxStockLimit'));

      const costPrice = costParsed.value ?? matched?.currentCostPrice ?? 0;
      const salePrice = saleParsed.value ?? matched?.currentSalePrice ?? 0;
      const halfWholesalePrice =
        halfParsed.value !== undefined && halfParsed.value > 0
          ? halfParsed.value
          : autoComputeTiers && salePrice > 0
            ? Number(Math.max(costPrice, salePrice * 0.94).toFixed(2))
            : matched?.halfWholesalePrice ?? 0;
      const wholesalePrice =
        wholeParsed.value !== undefined && wholeParsed.value > 0
          ? wholeParsed.value
          : autoComputeTiers && salePrice > 0
            ? Number(Math.max(costPrice, salePrice * 0.88).toFixed(2))
            : matched?.wholesalePrice ?? 0;

      const stockQty = stockParsed.value ?? matched?.stockQty ?? 0;
      const minStockAlert = minParsed.value ?? matched?.minStockAlert ?? 5;
      const maxStockLimit = maxParsed.value ?? matched?.maxStockLimit ?? 60;

      const issues: string[] = [];
      if (!matched && !name) issues.push('حدد عمود اسم الصنف');
      if (
        !costParsed.valid ||
        !saleParsed.valid ||
        !halfParsed.valid ||
        !wholeParsed.valid ||
        !stockParsed.valid ||
        !minParsed.valid ||
        !maxParsed.valid
      ) {
        issues.push('قيمة رقمية غير صالحة');
      }

      const status: 'new' | 'update' | 'warning' =
        issues.length > 0 ? 'warning' : matched ? 'update' : 'new';

      const selected = !excludedRows[idx] && issues.length === 0 && !(matched && duplicateMode === 'skip');

      return {
        idx,
        raw: row,
        name: name || matched?.name || '',
        barcode,
        sku,
        category,
        unit,
        attributeValue,
        currentCostPrice: costPrice,
        currentSalePrice: salePrice,
        halfWholesalePrice,
        wholesalePrice,
        stockQty,
        minStockAlert,
        maxStockLimit,
        supplierName,
        activityId,
        matched,
        issues,
        status,
        selected,
        unitMargin: Number((salePrice - costPrice).toFixed(2)),
      };
    });
  }, [
    rawRows,
    rowOverrides,
    rawCellOverrides,
    mapping,
    defaults,
    autoComputeTiers,
    existingByBarcode,
    existingBySku,
    excludedRows,
    duplicateMode,
    settings.activityId,
  ]);

  const metrics = useMemo(() => {
    let newCount = 0;
    let updateCount = 0;
    let warningCount = 0;
    let selectedCount = 0;
    let totalCostVal = 0;
    let totalSaleVal = 0;

    for (const r of resolvedRows) {
      if (r.status === 'warning') warningCount += 1;
      else if (r.status === 'update') updateCount += 1;
      else newCount += 1;
      if (r.selected) {
        selectedCount += 1;
        totalCostVal += r.stockQty * r.currentCostPrice;
        totalSaleVal += r.stockQty * r.currentSalePrice;
      }
    }
    return {
      total: resolvedRows.length,
      newCount,
      updateCount,
      warningCount,
      selectedCount,
      totalCostVal: Number(totalCostVal.toFixed(2)),
      totalSaleVal: Number(totalSaleVal.toFixed(2)),
    };
  }, [resolvedRows]);

  const visibleFieldSpecs = useMemo(
    () => PRODUCT_FIELD_SPECS.filter((f) => canViewCosts || f.key !== 'currentCostPrice'),
    [canViewCosts]
  );

  const mappedFieldCount = useMemo(
    () => visibleFieldSpecs.filter((f) => Boolean(mapping[f.key])).length,
    [visibleFieldSpecs, mapping]
  );

  const filteredPreviewRows = useMemo(() => {
    const q = previewSearch.trim().toLowerCase();
    return resolvedRows.filter((r) => {
      if (previewStatusFilter !== 'all' && r.status !== previewStatusFilter) return false;
      if (!q) return true;
      if (
        r.name.toLowerCase().includes(q) ||
        r.barcode.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q)
      ) {
        return true;
      }
      return fileHeaders.some((h) =>
        getRawCellText(r.raw, r.idx, h).toLowerCase().includes(q)
      );
    });
  }, [resolvedRows, previewSearch, previewStatusFilter, fileHeaders, rawCellOverrides]);

  const visiblePreviewRows = useMemo(() => {
    if (rowsLimit === 'all') return filteredPreviewRows;
    return filteredPreviewRows.slice(0, Number(rowsLimit));
  }, [filteredPreviewRows, rowsLimit]);

  const updateCellOverride = (rowIdx: number, key: ProductImportFieldKey, value: string) => {
    setRowOverrides((prev) => ({
      ...prev,
      [rowIdx]: {
        ...(prev[rowIdx] || {}),
        [key]: value,
      },
    }));
  };

  const updateRawCellOverride = (rowIdx: number, headerName: string, value: string) => {
    setRawCellOverrides((prev) => ({
      ...prev,
      [rowIdx]: {
        ...(prev[rowIdx] || {}),
        [headerName]: value,
      },
    }));
  };

  const handleToggleAllFiltered = (checked: boolean) => {
    setExcludedRows((prev) => {
      const next = { ...prev };
      for (const r of filteredPreviewRows) {
        if (checked) delete next[r.idx];
        else next[r.idx] = true;
      }
      return next;
    });
  };

  const handleResetMapping = () => {
    setMapping(detectInitialMapping(fileHeaders));
    setRowOverrides({});
    setRawCellOverrides({});
    setExcludedRows({});
  };

  const handleConfirmImport = async () => {
    if (!canManageDataXlsx) return;
    const rowsToSubmit = resolvedRows
      .filter((r) => r.selected)
      .map((r) => ({
        name: r.name,
        barcode: r.barcode,
        sku: r.sku,
        category: r.category,
        unit: r.unit,
        attributeValue: r.attributeValue,
        currentCostPrice: canViewCosts ? r.currentCostPrice : 0,
        currentSalePrice: r.currentSalePrice,
        halfWholesalePrice: r.halfWholesalePrice,
        wholesalePrice: r.wholesalePrice,
        stockQty: r.stockQty,
        minStockAlert: r.minStockAlert,
        maxStockLimit: r.maxStockLimit,
        supplierName: r.supplierName,
        activityId: r.activityId,
      }));

    if (rowsToSubmit.length === 0) {
      setErrMsg('لا توجد صفوف صالحة ومحددة للاستيراد. تأكد من اختيار عمود اسم الصنف من الجدول.');
      return;
    }

    setImporting(true);
    setErrMsg(null);
    try {
      const options: ProductImportOptions = {
        duplicateMode,
        stockUpdateMode,
      };
      const res = await apiFetch<DataImportSummary>('/api/data/import/products', {
        method: 'POST',
        body: JSON.stringify({ rows: rowsToSubmit, options }),
      });
      setSummary(res);
      const msg = `تم استيراد الأصناف المخصصة: أُضيف ${res.inserted}، تم تحديث ${res.updated}، وتخطى ${res.skipped}`;
      onMutated(msg);
      onImportSuccess?.(res);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'فشل استيراد الأصناف');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & File Upload Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div>
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {compactHeader
                ? 'استيراد وتخصيص الأصناف من Excel / CSV'
                : 'معالج الاستيراد الشبيه بالإكسيل (تحديد الأعمدة من الجدول مباشرة)'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              ارفع ملف Excel أو CSV وستظهر الورقة كاملة كجدول إكسيل؛ حدد من رأس كل عمود نوع البيان المقابل (سعر البيع، الشراء، الجملة، نصف الجملة، الباركود، المورد...).
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadProductsImportTemplate(activeActivity, settings)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تحميل قالب استيراد شامل (15 عمود)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-end">
          <div className={sheetNames.length > 1 ? 'md:col-span-6' : 'md:col-span-8'}>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              ملف الأصناف (.xlsx / .xls / .csv)
            </label>
            <label
              className={`flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-500 bg-emerald-50/40 px-4 py-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer dark:bg-emerald-950/20 dark:text-emerald-300 ${
                !canManageDataXlsx ? 'opacity-50 pointer-events-none' : ''
              }`}
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {fileName ? `الملف المحمل: ${fileName} (اضغط لتغيير الملف)` : 'اختر ملف Excel أو CSV لفتحه كجدول وتحديد الأعمدة...'}
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                disabled={!canManageDataXlsx}
                onChange={handleChooseFile}
                className="hidden"
              />
            </label>
          </div>

          {sheetNames.length > 1 && (
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                ورقة العمل (Sheet)
              </label>
              <select
                value={selectedSheet}
                onChange={(e) => setSelectedSheet(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {sheetNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          )}

          {rawRows.length > 0 && (
            <div className={sheetNames.length > 1 ? 'md:col-span-3 flex gap-2' : 'md:col-span-4 flex gap-2'}>
              <button
                type="button"
                onClick={() => setShowDefaultsPanel((v) => !v)}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  showDefaultsPanel
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-600" />
                <span>{showDefaultsPanel ? 'إخفاء القيم الافتراضية' : 'القيم الافتراضية والسياسات'}</span>
              </button>
              <button
                type="button"
                onClick={handleResetMapping}
                title="إعادة التطابق التلقائي للأعمدة وإلغاء التعديلات اليدوية"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-3 py-2.5 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {!canManageDataXlsx && (
          <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">
            حسابك لا يمتلك صلاحية استيراد البيانات (`manage_data_xlsx`).
          </div>
        )}
      </div>

      {errMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300 flex items-center justify-between">
          <span>{errMsg}</span>
          <button type="button" onClick={() => setErrMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Optional Defaults & Policies Panel */}
      {rawRows.length > 0 && showDefaultsPanel && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                القيم الافتراضية للحقول غير الموجودة في الملف وسياسات الاستيراد
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500">
                تُستخدم هذه القيم لأي حقل لم تحدد له عموداً في الجدول بالأسفل أو إذا كانت خليته فارغة.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                عند تطابق الباركود أو الكود مع صنف حالي
              </label>
              <select
                value={duplicateMode}
                onChange={(e) => setDuplicateMode(e.target.value as 'update' | 'skip')}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="update">تحديث أسعار وبيانات الصنف المطابق</option>
                <option value="skip">تجاهل الموجود وإضافة الأصناف الجديدة فقط</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                طريقة تحديث الكمية للأصناف الموجودة
              </label>
              <select
                value={stockUpdateMode}
                disabled={duplicateMode === 'skip'}
                onChange={(e) => setStockUpdateMode(e.target.value as 'replace' | 'add' | 'ignore')}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="replace">اعتماد الكمية المستوردة كرصيد حالي</option>
                <option value="add">إضافة الكمية المستوردة على الرصيد الحالي</option>
                <option value="ignore">تحديث الأسعار فقط بدون تغيير الرصيد</option>
              </select>
            </div>

            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs cursor-pointer dark:border-slate-800 dark:bg-slate-950">
              <input
                type="checkbox"
                checked={autoComputeTiers}
                onChange={(e) => setAutoComputeTiers(e.target.checked)}
                className="accent-emerald-600"
              />
              <span className="leading-snug">
                حساب نصف الجملة (94%) والجملة (88%) تلقائياً عند تركهما فارغين
              </span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {visibleFieldSpecs.map((spec) => (
              <div key={spec.key} className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 truncate">
                  افتراضي: {spec.label}
                </label>
                {spec.key === 'activityId' ? (
                  <select
                    value={defaults.activityId}
                    onChange={(e) => setDefaults((prev) => ({ ...prev, activityId: e.target.value }))}
                    className="w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {activities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nameAr}
                      </option>
                    ))}
                  </select>
                ) : spec.key === 'supplierName' ? (
                  <select
                    value={defaults.supplierName}
                    onChange={(e) => setDefaults((prev) => ({ ...prev, supplierName: e.target.value }))}
                    className="w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">بدون مورد</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={spec.numeric ? 'number' : 'text'}
                    step={spec.numeric ? '0.01' : undefined}
                    min={spec.numeric ? '0' : undefined}
                    value={defaults[spec.key]}
                    onChange={(e) => setDefaults((prev) => ({ ...prev, [spec.key]: e.target.value }))}
                    placeholder={spec.placeholder || '—'}
                    className={`w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 ${
                      spec.numeric ? 'font-mono-num' : ''
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Excel-Like Preview & Column Assignment Workspace */}
      {rawRows.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900 space-y-3.5">
          {/* Metrics & Confirm CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                معاينة ورقة البيانات وتحديد الأعمدة بأسمائها ({fileHeaders.length} عمود · {rawRows.length} صف)
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                <span>الحقول المربوطة: <strong className="text-emerald-700 dark:text-emerald-400">{mappedFieldCount}/{visibleFieldSpecs.length}</strong></span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 dark:text-emerald-400">جديد: <strong>{metrics.newCount}</strong></span>
                <span aria-hidden="true">·</span>
                <span className="text-sky-700 dark:text-sky-400">تحديث: <strong>{metrics.updateCount}</strong></span>
                {metrics.warningCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-700 dark:text-amber-400">يحتاج مراجعة: <strong>{metrics.warningCount}</strong></span>
                  </>
                )}
                {canViewCosts && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>قيمة الشراء: <strong>{formatEGP(metrics.totalCostVal)}</strong></span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>قيمة البيع: <strong className="text-emerald-700 dark:text-emerald-400">{formatEGP(metrics.totalSaleVal)}</strong></span>
              </div>
            </div>

            <button
              type="button"
              disabled={!canManageDataXlsx || importing || metrics.selectedCount === 0}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {importing
                  ? 'جاري الحفظ والتحديث...'
                  : `اعتماد واستيراد (${metrics.selectedCount} صنف محدد)`}
              </span>
            </button>
          </div>

          {/* Filter, Policy Quick Summary & View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={previewSearch}
                  onChange={(e) => setPreviewSearch(e.target.value)}
                  placeholder="بحث في الجدول..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-3 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(
                  [
                    ['all', `الكل (${metrics.total})`],
                    ['new', `جديد (${metrics.newCount})`],
                    ['update', `تحديث (${metrics.updateCount})`],
                    ['warning', `تنبيه (${metrics.warningCount})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPreviewStatusFilter(id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      previewStatusFilter === id
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setInlineEditEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  inlineEditEnabled
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200'
                }`}
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{inlineEditEnabled ? 'وضع تعديل الخلايا مفعّل' : 'تعديل الخلايا'}</span>
              </button>

              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPreviewViewMode('excel')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                    previewViewMode === 'excel'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  <span>جدول إكسيل (تحديد الأعمدة)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewMode('resolved')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                    previewViewMode === 'resolved'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  <span>البيانات المجهزة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewMode('cards')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                    previewViewMode === 'cards'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>بطاقات</span>
                </button>
              </div>

              <select
                value={rowsLimit}
                onChange={(e) => setRowsLimit(e.target.value as '25' | '50' | 'all')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="25">25 صف</option>
                <option value="50">50 صف</option>
                <option value="all">الكل ({filteredPreviewRows.length})</option>
              </select>
            </div>
          </div>

          {/* Interactive Excel Spreadsheet Preview (Default) */}
          {previewViewMode === 'excel' ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  اختر نوع البيان من القائمة أعلى كل عمود (مثال: اسم الصنف، سعر الشراء، سعر البيع قطاعي، نصف الجملة، الجملة، المورد). الأعمدة المحددة باللون الأخضر جاهزة للاستيراد.
                </span>
                <div className="flex flex-wrap items-center gap-2 font-mono-num">
                  {!mapping.name && (
                    <span className="font-bold text-rose-600">
                      مطلوب: حدد عمود «اسم الصنف» من الجدول
                    </span>
                  )}
                  <span>سياسة المكرر: <strong>{duplicateMode === 'update' ? 'تحديث' : 'تخطي'}</strong></span>
                </div>
              </div>

              <div className="overflow-auto max-h-[540px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <table className="w-full text-right text-xs border-collapse">
                  <thead className="sticky top-0 z-20">
                    {/* Row A: Excel Column Letters */}
                    <tr className="bg-slate-200/80 text-slate-600 dark:bg-slate-900 dark:text-slate-400 text-[10px] font-mono-num">
                      <th className="sticky right-0 z-30 w-9 border border-slate-300 bg-slate-200 px-2 py-1 text-center dark:border-slate-700 dark:bg-slate-900">
                        <input
                          type="checkbox"
                          checked={
                            filteredPreviewRows.length > 0 &&
                            filteredPreviewRows.every((r) => !excludedRows[r.idx])
                          }
                          onChange={(e) => handleToggleAllFiltered(e.target.checked)}
                          title="تحديد / إلغاء تحديد جميع الصفوف الظاهرة"
                          className="accent-emerald-600"
                        />
                      </th>
                      <th className="sticky right-9 z-30 w-10 border border-slate-300 bg-slate-200 px-2 py-1 text-center dark:border-slate-700 dark:bg-slate-900">
                        #
                      </th>
                      <th className="border border-slate-300 bg-slate-200/90 px-2.5 py-1 text-center dark:border-slate-700 dark:bg-slate-900">
                        الحالة
                      </th>
                      {fileHeaders.map((hdr, colIdx) => {
                        const assignedField = columnToField[hdr];
                        return (
                          <th
                            key={`letter-${hdr}-${colIdx}`}
                            className={`border border-slate-300 px-2 py-1 text-center font-bold dark:border-slate-700 ${
                              assignedField
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-200/80 text-slate-600 dark:bg-slate-900 dark:text-slate-400'
                            }`}
                          >
                            {getExcelColLetter(colIdx)}
                          </th>
                        );
                      })}
                    </tr>

                    {/* Row B: Excel Column Header Name + Inline Role Selector */}
                    <tr className="bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-100">
                      <th className="sticky right-0 z-30 border border-slate-300 bg-slate-100 px-2 py-2 text-center dark:border-slate-700 dark:bg-slate-900">
                        تحديد
                      </th>
                      <th className="sticky right-9 z-30 border border-slate-300 bg-slate-100 px-2 py-2 text-center font-mono-num dark:border-slate-700 dark:bg-slate-900">
                        صف
                      </th>
                      <th className="border border-slate-300 bg-slate-100 px-2.5 py-2 whitespace-nowrap text-center dark:border-slate-700 dark:bg-slate-900">
                        تطابق المخزون
                      </th>
                      {fileHeaders.map((hdr, colIdx) => {
                        const assignedField = columnToField[hdr] || '';
                        return (
                          <th
                            key={`hdr-${hdr}-${colIdx}`}
                            className={`min-w-[165px] border border-slate-300 px-2 py-2 align-top dark:border-slate-700 ${
                              assignedField
                                ? 'bg-emerald-50/95 dark:bg-emerald-950/35'
                                : 'bg-slate-100 dark:bg-slate-900'
                            }`}
                          >
                            <div className="space-y-1.5 text-right font-normal">
                              <div
                                className="text-[11px] font-bold text-slate-900 dark:text-white truncate"
                                title={hdr}
                              >
                                {hdr}
                              </div>
                              <select
                                value={assignedField}
                                onChange={(e) =>
                                  handleAssignHeaderField(
                                    hdr,
                                    e.target.value as ProductImportFieldKey | ''
                                  )
                                }
                                className={`w-full rounded border px-1.5 py-1 text-[11px] font-semibold focus:outline-none ${
                                  assignedField
                                    ? 'border-emerald-500 bg-white text-emerald-800 dark:border-emerald-600 dark:bg-slate-950 dark:text-emerald-300'
                                    : 'border-slate-300 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400'
                                }`}
                              >
                                <option value="">— تجاهل العمود —</option>
                                {visibleFieldSpecs.map((spec) => (
                                  <option key={spec.key} value={spec.key}>
                                    {spec.label}
                                    {spec.required ? ' *' : ''}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody>
                    {visiblePreviewRows.map((r) => {
                      const excluded = Boolean(excludedRows[r.idx]);
                      return (
                        <tr
                          key={r.idx}
                          className={`transition-colors ${
                            r.status === 'warning'
                              ? 'bg-amber-50/60 dark:bg-amber-950/20'
                              : excluded
                                ? 'opacity-45 bg-slate-50 dark:bg-slate-900/50'
                                : 'hover:bg-sky-50/40 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="sticky right-0 z-10 border border-slate-200 bg-slate-50 px-2 py-1.5 text-center dark:border-slate-800 dark:bg-slate-900">
                            <input
                              type="checkbox"
                              checked={!excluded}
                              onChange={(e) =>
                                setExcludedRows((prev) => {
                                  const next = { ...prev };
                                  if (e.target.checked) delete next[r.idx];
                                  else next[r.idx] = true;
                                  return next;
                                })
                              }
                              className="accent-emerald-600"
                            />
                          </td>
                          <td className="sticky right-9 z-10 border border-slate-200 bg-slate-100 px-2 py-1.5 text-center font-mono-num text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                            {r.idx + 1}
                          </td>
                          <td className="border border-slate-200 px-2.5 py-1.5 whitespace-nowrap text-[11px] dark:border-slate-800">
                            {r.status === 'warning' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                <span>{r.issues[0]}</span>
                              </span>
                            ) : r.status === 'update' ? (
                              <span className="font-semibold text-sky-700 dark:text-sky-400">
                                {duplicateMode === 'skip' ? 'تخطي (موجود)' : 'تحديث موجود'}
                              </span>
                            ) : (
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                صنف جديد
                              </span>
                            )}
                          </td>

                          {fileHeaders.map((hdr, colIdx) => {
                            const assignedField = columnToField[hdr];
                            const cellText = getRawCellText(r.raw, r.idx, hdr);
                            const isNum =
                              assignedField &&
                              visibleFieldSpecs.find((s) => s.key === assignedField)?.numeric;
                            return (
                              <td
                                key={`cell-${r.idx}-${colIdx}`}
                                className={`border border-slate-200 px-2.5 py-1.5 whitespace-nowrap dark:border-slate-800 ${
                                  assignedField ? 'bg-emerald-50/20 dark:bg-emerald-950/10' : ''
                                } ${isNum ? 'font-mono-num' : ''}`}
                              >
                                {inlineEditEnabled ? (
                                  <input
                                    type="text"
                                    value={cellText}
                                    onChange={(e) => updateRawCellOverride(r.idx, hdr, e.target.value)}
                                    className={`w-full min-w-[110px] rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 ${
                                      isNum ? 'font-mono-num' : ''
                                    }`}
                                  />
                                ) : cellText.trim() !== '' ? (
                                  cellText
                                ) : (
                                  <span className="text-slate-300 dark:text-slate-700">—</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : previewViewMode === 'resolved' ? (
            /* Resolved 15-Field Preview Table */
            <div className="overflow-auto max-h-[540px] rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-right text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 dark:bg-slate-950 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-2.5 py-2.5 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={
                          filteredPreviewRows.length > 0 &&
                          filteredPreviewRows.every((r) => !excludedRows[r.idx])
                        }
                        onChange={(e) => handleToggleAllFiltered(e.target.checked)}
                        title="تحديد / إلغاء تحديد جميع الصفوف الظاهرة"
                        className="accent-emerald-600"
                      />
                    </th>
                    <th className="px-2.5 py-2.5 font-mono-num whitespace-nowrap">#</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">الحالة</th>
                    <th className="px-3 py-2.5 whitespace-nowrap min-w-[170px]">اسم الصنف</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">الباركود</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">الكود</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">القسم</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">الوحدة</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">المواصفات</th>
                    {canViewCosts && (
                      <th className="px-3 py-2.5 whitespace-nowrap">سعر الشراء</th>
                    )}
                    <th className="px-3 py-2.5 whitespace-nowrap">سعر البيع (قطاعي)</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">نصف الجملة</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">سعر الجملة</th>
                    {canViewCosts && (
                      <th className="px-3 py-2.5 whitespace-nowrap">هامش الوحدة</th>
                    )}
                    <th className="px-3 py-2.5 whitespace-nowrap">الكمية</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">حد الطلب</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">الحد الأقصى</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">المورد</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">النشاط</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visiblePreviewRows.map((r) => {
                    const excluded = Boolean(excludedRows[r.idx]);
                    return (
                      <tr
                        key={r.idx}
                        className={`transition-colors ${
                          r.status === 'warning'
                            ? 'bg-amber-50/60 dark:bg-amber-950/20'
                            : excluded
                              ? 'opacity-45 bg-slate-50 dark:bg-slate-950/40'
                              : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                        }`}
                      >
                        <td className="px-2.5 py-2">
                          <input
                            type="checkbox"
                            checked={!excluded}
                            onChange={(e) =>
                              setExcludedRows((prev) => {
                                const next = { ...prev };
                                if (e.target.checked) delete next[r.idx];
                                else next[r.idx] = true;
                                return next;
                              })
                            }
                            className="accent-emerald-600"
                          />
                        </td>
                        <td className="px-2.5 py-2 font-mono-num text-slate-400">{r.idx + 1}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {r.status === 'warning' ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>{r.issues[0]}</span>
                            </span>
                          ) : r.status === 'update' ? (
                            <span className="font-semibold text-sky-700 dark:text-sky-400">
                              {duplicateMode === 'skip' ? 'سيتخطى (موجود)' : 'تحديث موجود'}
                            </span>
                          ) : (
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              صنف جديد
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white min-w-[170px]">
                          {inlineEditEnabled ? (
                            <input
                              type="text"
                              value={resolveRawField(r.raw, r.idx, 'name') || r.name}
                              onChange={(e) => updateCellOverride(r.idx, 'name', e.target.value)}
                              className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            r.name || <span className="text-rose-600">— بدون اسم —</span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono-num whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="text"
                              value={resolveRawField(r.raw, r.idx, 'barcode')}
                              onChange={(e) => updateCellOverride(r.idx, 'barcode', e.target.value)}
                              className="w-28 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            r.barcode || <span className="text-slate-400">تلقائي</span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono-num whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="text"
                              value={resolveRawField(r.raw, r.idx, 'sku')}
                              onChange={(e) => updateCellOverride(r.idx, 'sku', e.target.value)}
                              className="w-24 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            r.sku || <span className="text-slate-400">تلقائي</span>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="text"
                              value={resolveRawField(r.raw, r.idx, 'category') || r.category}
                              onChange={(e) => updateCellOverride(r.idx, 'category', e.target.value)}
                              className="w-24 rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            r.category
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="text"
                              value={resolveRawField(r.raw, r.idx, 'unit') || r.unit}
                              onChange={(e) => updateCellOverride(r.idx, 'unit', e.target.value)}
                              className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            r.unit
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {inlineEditEnabled ? (
                            <input
                              type="text"
                              value={resolveRawField(r.raw, r.idx, 'attributeValue')}
                              onChange={(e) =>
                                updateCellOverride(r.idx, 'attributeValue', e.target.value)
                              }
                              className="w-24 rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            r.attributeValue || '—'
                          )}
                        </td>
                        {canViewCosts && (
                          <td className="px-3 py-2 font-mono-num whitespace-nowrap">
                            {inlineEditEnabled ? (
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={resolveRawField(r.raw, r.idx, 'currentCostPrice')}
                                onChange={(e) =>
                                  updateCellOverride(r.idx, 'currentCostPrice', e.target.value)
                                }
                                className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                            ) : (
                              formatEGP(r.currentCostPrice)
                            )}
                          </td>
                        )}
                        <td className="px-3 py-2 font-mono-num font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={resolveRawField(r.raw, r.idx, 'currentSalePrice')}
                              onChange={(e) =>
                                updateCellOverride(r.idx, 'currentSalePrice', e.target.value)
                              }
                              className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            formatEGP(r.currentSalePrice)
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono-num whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={
                                rowOverrides[r.idx]?.halfWholesalePrice ??
                                (resolveRawField(r.raw, r.idx, 'halfWholesalePrice') ||
                                  String(r.halfWholesalePrice))
                              }
                              onChange={(e) =>
                                updateCellOverride(r.idx, 'halfWholesalePrice', e.target.value)
                              }
                              className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            formatEGP(r.halfWholesalePrice)
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono-num whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={
                                rowOverrides[r.idx]?.wholesalePrice ??
                                (resolveRawField(r.raw, r.idx, 'wholesalePrice') ||
                                  String(r.wholesalePrice))
                              }
                              onChange={(e) =>
                                updateCellOverride(r.idx, 'wholesalePrice', e.target.value)
                              }
                              className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            formatEGP(r.wholesalePrice)
                          )}
                        </td>
                        {canViewCosts && (
                          <td
                            className={`px-3 py-2 font-mono-num whitespace-nowrap font-semibold ${
                              r.unitMargin >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {r.unitMargin >= 0 ? '+' : ''}
                            {formatEGP(r.unitMargin)}
                          </td>
                        )}
                        <td className="px-3 py-2 font-mono-num whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={resolveRawField(r.raw, r.idx, 'stockQty')}
                              onChange={(e) => updateCellOverride(r.idx, 'stockQty', e.target.value)}
                              className="w-16 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            formatNum(r.stockQty)
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono-num whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="number"
                              step="1"
                              min="0"
                              value={resolveRawField(r.raw, r.idx, 'minStockAlert')}
                              onChange={(e) =>
                                updateCellOverride(r.idx, 'minStockAlert', e.target.value)
                              }
                              className="w-16 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            formatNum(r.minStockAlert)
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono-num whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="number"
                              step="1"
                              min="0"
                              value={resolveRawField(r.raw, r.idx, 'maxStockLimit')}
                              onChange={(e) =>
                                updateCellOverride(r.idx, 'maxStockLimit', e.target.value)
                              }
                              className="w-16 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-mono-num text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            formatNum(r.maxStockLimit)
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {inlineEditEnabled ? (
                            <input
                              type="text"
                              value={resolveRawField(r.raw, r.idx, 'supplierName')}
                              onChange={(e) =>
                                updateCellOverride(r.idx, 'supplierName', e.target.value)
                              }
                              className="w-24 rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            r.supplierName || '—'
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono-num whitespace-nowrap text-slate-500">
                          {r.activityId}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* Full-Field Card Preview Mode */
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 max-h-[560px] overflow-y-auto pr-1">
              {visiblePreviewRows.map((r) => {
                const excluded = Boolean(excludedRows[r.idx]);
                return (
                  <div
                    key={r.idx}
                    className={`rounded-xl border p-4 text-xs space-y-3 ${
                      r.status === 'warning'
                        ? 'border-amber-300 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-950/20'
                        : excluded
                          ? 'border-slate-200 bg-slate-50 opacity-50 dark:border-slate-800 dark:bg-slate-950'
                          : 'border-slate-200 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-950/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-200/70 pb-2 dark:border-slate-800">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!excluded}
                          onChange={(e) =>
                            setExcludedRows((prev) => {
                              const next = { ...prev };
                              if (e.target.checked) delete next[r.idx];
                              else next[r.idx] = true;
                              return next;
                            })
                          }
                          className="accent-emerald-600"
                        />
                        <span className="font-mono-num text-slate-400">#{r.idx + 1}</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {r.name || '— بدون اسم —'}
                        </span>
                      </label>
                      <span
                        className={`text-[11px] font-semibold ${
                          r.status === 'warning'
                            ? 'text-amber-700'
                            : r.status === 'update'
                              ? 'text-sky-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {r.status === 'warning'
                          ? r.issues[0]
                          : r.status === 'update'
                            ? 'تحديث موجود'
                            : 'صنف جديد'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2">
                      <div>
                        <div className="text-[11px] text-slate-400">الباركود / الكود</div>
                        <div className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                          {r.barcode || 'تلقائي'} · {r.sku || 'تلقائي'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">القسم والوحدة</div>
                        <div className="font-semibold text-slate-700 dark:text-slate-200">
                          {r.category} · {r.unit}
                          {r.attributeValue ? ` (${r.attributeValue})` : ''}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">المورد والنشاط</div>
                        <div className="font-semibold text-slate-700 dark:text-slate-200">
                          {r.supplierName || '—'} · {r.activityId}
                        </div>
                      </div>
                      {canViewCosts && (
                        <div>
                          <div className="text-[11px] text-slate-400">سعر الشراء (التكلفة)</div>
                          <div className="font-mono-num font-bold text-slate-800 dark:text-slate-100">
                            {formatEGP(r.currentCostPrice)}
                          </div>
                        </div>
                      )}
                      <div>
                        <div className="text-[11px] text-slate-400">سعر البيع (قطاعي)</div>
                        <div className="font-mono-num font-bold text-emerald-600">
                          {formatEGP(r.currentSalePrice)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">نصف الجملة / الجملة</div>
                        <div className="font-mono-num font-bold text-slate-800 dark:text-slate-100">
                          {formatEGP(r.halfWholesalePrice)} · {formatEGP(r.wholesalePrice)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">الكمية</div>
                        <div className="font-mono-num font-bold">{formatNum(r.stockQty)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-400">حد الطلب / الأقصى</div>
                        <div className="font-mono-num">
                          {formatNum(r.minStockAlert)} / {formatNum(r.maxStockLimit)}
                        </div>
                      </div>
                      {canViewCosts && (
                        <div>
                          <div className="text-[11px] text-slate-400">هامش ربح الوحدة</div>
                          <div
                            className={`font-mono-num font-bold ${
                              r.unitMargin >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {r.unitMargin >= 0 ? '+' : ''}
                            {formatEGP(r.unitMargin)}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filteredPreviewRows.length > visiblePreviewRows.length && (
            <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
              <span>
                يتم عرض <strong className="font-mono-num">{visiblePreviewRows.length}</strong> من أصل{' '}
                <strong className="font-mono-num">{filteredPreviewRows.length}</strong> صف مطابق.
              </span>
              <button
                type="button"
                onClick={() => setRowsLimit('all')}
                className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                عرض جميع الصفوف بالكامل ({filteredPreviewRows.length})
              </button>
            </div>
          )}
        </div>
      )}

      {summary && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30 space-y-2">
          <div className="font-bold text-emerald-800 dark:text-emerald-300">
            نتيجة الاستيراد المعتمدة:
          </div>
          <div className="flex flex-wrap gap-4 font-mono-num">
            <span>إضافات جديدة: <strong>{summary.inserted}</strong></span>
            <span>تحديثات مطابقة: <strong>{summary.updated}</strong></span>
            <span>صفوف متخطاة: <strong>{summary.skipped}</strong></span>
          </div>
          {summary.errors.length > 0 && (
            <ul className="list-disc pr-4 text-rose-700 dark:text-rose-300 space-y-0.5">
              {summary.errors.slice(0, 8).map((errText, i) => (
                <li key={i}>{errText}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function ProductImportModal({
  open,
  onClose,
  onOpenDataHub,
  ...workspaceProps
}: ProductImportWorkspaceProps & {
  open: boolean;
  onClose: () => void;
  onOpenDataHub?: () => void;
}) {
  if (!open) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              استيراد وتخصيص الأصناف من Excel / CSV
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {onOpenDataHub && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDataHub();
                }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                مركز البيانات والنسخ الاحتياطي
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <ProductImportWorkspace {...workspaceProps} compactHeader />
        </div>
      </div>
    </div>
  );
}
