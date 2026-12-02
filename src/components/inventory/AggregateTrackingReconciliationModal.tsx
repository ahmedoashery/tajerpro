import { AlertTriangle, CheckCircle2, ClipboardList, Eye, RefreshCw, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { formatEGP, formatNum } from '../../utils/formatters';

type ReconciliationStatus = 'eligible' | 'blocked' | 'needs_review';

interface ReconciliationItem {
  productId: string;
  sku: string;
  name: string;
  trackingMode: string;
  status: ReconciliationStatus;
  stockQty: number;
  batchQty: number;
  costLayerQty: number;
  costLayerValue: number;
  costLayerCount: number;
  historicalBatchAllocationCount: number;
  openIssueCount: number;
  pendingInvoiceCount: number;
  reasons: string[];
}

interface ReconciliationResponse {
  checkedAt: string;
  readOnly: true;
  summary: { total: number; eligible: number; blocked: number; needsReview: number };
  items: ReconciliationItem[];
}

interface Props {
  open: boolean;
  canViewCosts: boolean;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onClose: () => void;
}

const STATUS_META: Record<ReconciliationStatus, { label: string; className: string }> = {
  eligible: { label: 'مؤهل مبدئياً', className: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300' },
  blocked: { label: 'ممنوع التحويل', className: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300' },
  needs_review: { label: 'يحتاج مراجعة', className: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300' },
};

export function AggregateTrackingReconciliationModal({ open, canViewCosts, apiFetch, onClose }: Props) {
  const [report, setReport] = useState<ReconciliationResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | ReconciliationStatus>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<ReconciliationResponse>('/api/inventory/tracking-reconciliation');
      setReport(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل تقرير المطابقة');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setStatusFilter('all');
      setSearch('');
      void loadReport();
    }
  }, [open]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return (report?.items || []).filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return !query || item.name.toLocaleLowerCase().includes(query) || item.sku.toLocaleLowerCase().includes(query);
    });
  }, [report, search, statusFilter]);

  if (!open) return null;

  return (
    <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-2 sm:p-4">
      <section className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900" role="dialog" aria-modal="true" aria-labelledby="aggregate-reconciliation-title">
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:p-5">
          <div>
            <h2 id="aggregate-reconciliation-title" className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <ClipboardList className="h-5 w-5 text-emerald-600" />
              فحص الأصناف قبل التحويل إلى المخزون الإجمالي
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
              تقرير قراءة فقط لمراجعة الأرصدة والتكاليف والسجلات القديمة. لا يتم تنفيذ أي تحويل من هذه الشاشة.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800 sm:px-5">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-slate-200 px-3 py-2 text-slate-700 dark:border-slate-700 dark:text-slate-200">الإجمالي: <b className="font-mono-num">{report?.summary.total ?? '—'}</b></span>
            <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">مؤهل: <b className="font-mono-num">{report?.summary.eligible ?? '—'}</b></span>
            <span className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">ممنوع: <b className="font-mono-num">{report?.summary.blocked ?? '—'}</b></span>
            <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">مراجعة: <b className="font-mono-num">{report?.summary.needsReview ?? '—'}</b></span>
          </div>
          <button type="button" onClick={() => void loadReport()} disabled={loading} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            تحديث الفحص
          </button>
        </div>

        <div className="flex flex-col gap-2 border-b border-slate-100 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:px-5">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث باسم الصنف أو الكود..." className="min-h-10 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            <option value="all">كل الحالات</option>
            <option value="eligible">مؤهل مبدئياً</option>
            <option value="blocked">ممنوع التحويل</option>
            <option value="needs_review">يحتاج مراجعة</option>
          </select>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          {error && <div className="m-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{error}</div>}
          {loading && !report && <div className="p-10 text-center text-sm text-slate-500">جاري فحص بيانات الأصناف...</div>}
          {!loading && !error && report && filteredItems.length === 0 && <div className="p-10 text-center text-sm text-slate-500">لا توجد أصناف مطابقة للبحث أو الفلتر.</div>}
          {report && (
            <table className="min-w-[900px] w-full text-right text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">الصنف</th>
                  <th className="px-3 py-3">الحالة</th>
                  <th className="px-3 py-3">رصيد الصنف</th>
                  <th className="px-3 py-3">كمية التشغيلات</th>
                  {canViewCosts && <th className="px-3 py-3">كمية طبقات التكلفة</th>}
                  {canViewCosts && <th className="px-3 py-3">قيمة التكلفة المتبقية</th>}
                  <th className="px-3 py-3">تخصيصات تاريخية</th>
                  <th className="px-4 py-3">أسباب المراجعة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredItems.map((item) => (
                  <tr key={item.productId} className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{item.name}</div>
                      <div className="mt-1 font-mono-num text-[10px] text-slate-500">{item.sku || item.productId}</div>
                      <div className="mt-1 text-[10px] text-slate-400">النمط الحالي: {item.trackingMode === 'aggregate' ? 'إجمالي' : 'قديم'}</div>
                    </td>
                    <td className="px-3 py-3"><span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-1 font-semibold ${STATUS_META[item.status].className}`}>{STATUS_META[item.status].label}</span></td>
                    <td className="px-3 py-3 font-mono-num">{formatNum(item.stockQty)}</td>
                    <td className="px-3 py-3 font-mono-num">{formatNum(item.batchQty)}</td>
                    {canViewCosts && <td className="px-3 py-3 font-mono-num">{formatNum(item.costLayerQty)} <span className="text-slate-400">({item.costLayerCount})</span></td>}
                    {canViewCosts && <td className="px-3 py-3 font-mono-num">{formatEGP(item.costLayerValue)}</td>}
                    <td className="px-3 py-3 font-mono-num">{item.historicalBatchAllocationCount}</td>
                    <td className="max-w-[360px] px-4 py-3">
                      {item.reasons.length ? <ul className="space-y-1">{item.reasons.map((reason, index) => <li key={index} className="flex gap-1.5 leading-5 text-slate-600 dark:text-slate-300"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />{reason}</li>)}</ul> : <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" />لا توجد موانع ظاهرة في الفحص الحالي</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-[11px] text-slate-500 dark:border-slate-800 sm:px-5">
          <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> فحص قراءة فقط — لا يغيّر الأرصدة أو نمط إدارة المخزون</span>
          <span>{report ? `آخر فحص: ${new Date(report.checkedAt).toLocaleString('ar-EG')}` : 'لم يكتمل الفحص بعد'}</span>
        </footer>
      </section>
    </div>
  );
}
