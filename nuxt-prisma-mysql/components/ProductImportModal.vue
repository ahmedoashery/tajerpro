<template>
  <UModal v-model:open="isOpen" title="استيراد وتخصيص الأصناف والأسعار (جدول إكسيل تفاعلي)" class="max-w-6xl">
    <template #body>
      <div class="space-y-4 text-xs" dir="rtl">
        <!-- File & Template Bar -->
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
          <div class="flex flex-wrap items-center gap-2">
            <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 font-bold text-white hover:bg-emerald-700">
              <UIcon name="i-lucide-upload" class="h-4 w-4" />
              <span>{{ fileName || 'اختيار ملف CSV / TSV (محفوظ من Excel)...' }}</span>
              <input type="file" accept=".csv,.tsv,.txt" class="hidden" @change="onFileSelect" />
            </label>
            <UButton size="sm" variant="outline" color="neutral" icon="i-lucide-download" @click="downloadTemplateCsv">
              تنزيل قالب شامل (كل الأسعار)
            </UButton>
            <UButton v-if="rawRows.length > 0" size="sm" variant="ghost" color="neutral" icon="i-lucide-sliders-horizontal" @click="showDefaults = !showDefaults">
              {{ showDefaults ? 'إخفاء القيم الافتراضية' : 'القيم الافتراضية والسياسات' }}
            </UButton>
            <UButton v-if="rawRows.length > 0" size="sm" variant="ghost" color="neutral" icon="i-lucide-rotate-ccw" @click="resetMapping">
              تطابق تلقائي
            </UButton>
          </div>
          <div class="text-[11px] text-slate-500">
            يدعم حفظ Excel بصيغة <span class="font-mono-num font-bold">CSV UTF-8</span> والفواصل (<span class="font-mono-num">, ; Tab</span>).
          </div>
        </div>

        <div v-if="rawRows.length > 0" class="space-y-3">
          <!-- Optional Defaults & Policy Drawer -->
          <UCard v-if="showDefaults">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-3 mb-3">
              <UFormField label="عند تطابق الباركود أو الكود مع صنف موجود">
                <USelectMenu
                  v-model="duplicateMode"
                  :items="[
                    { label: 'تحديث الصنف الموجود بالأسعار والبيانات الجديدة', value: 'update' },
                    { label: 'تخطي الأصناف الموجودة وإضافة الجديد فقط', value: 'skip' },
                  ]"
                  value-key="value"
                  label-key="label"
                />
              </UFormField>
              <UFormField label="سياسة تحديث كمية المخزون">
                <USelectMenu
                  v-model="stockUpdateMode"
                  :items="[
                    { label: 'استبدال الرصيد بالكمية في الملف', value: 'replace' },
                    { label: 'إضافة الكمية على الرصيد الحالي', value: 'add' },
                    { label: 'تجاهل الكمية والإبقاء على الرصيد الحالي', value: 'ignore' },
                  ]"
                  value-key="value"
                  label-key="label"
                />
              </UFormField>
              <label class="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 cursor-pointer dark:border-slate-800">
                <input v-model="autoComputeTiers" type="checkbox" class="accent-emerald-600" />
                <span>حساب نص الجملة (94%) والجملة (88%) تلقائياً عند الفراغ</span>
              </label>
            </div>
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
              <div v-for="field in FIELD_SPECS" :key="field.key" class="space-y-1">
                <div class="text-[11px] font-semibold text-slate-500">افتراضي: {{ field.label }}</div>
                <input
                  v-model="defaultsMap[field.key]"
                  :type="field.numeric ? 'number' : 'text'"
                  step="any"
                  :placeholder="field.placeholder"
                  class="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          </UCard>

          <!-- Toolbar -->
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div class="flex flex-wrap items-center gap-3 font-mono-num">
              <span>الأعمدة: <strong>{{ fileHeaders.length }}</strong></span>
              <span>الصفوف: <strong>{{ normalizedRows.length }}</strong></span>
              <span class="text-emerald-600">جديد: <strong>{{ metrics.newCount }}</strong></span>
              <span class="text-sky-600">تحديث: <strong>{{ metrics.updateCount }}</strong></span>
              <span v-if="metrics.warnCount > 0" class="text-amber-600">تنبيه: <strong>{{ metrics.warnCount }}</strong></span>
              <span>المحدد: <strong>{{ selectedValidRows.length }}</strong></span>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <UInput v-model="search" icon="i-lucide-search" placeholder="بحث في الجدول..." class="w-44" />
              <select
                v-model="statusFilter"
                class="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">كل الحالات</option>
                <option value="new">جديد فقط</option>
                <option value="update">تحديث موجود</option>
                <option value="warning">تنبيهات</option>
              </select>
              <select
                v-model="rowsLimit"
                class="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="25">25 صف</option>
                <option value="50">50 صف</option>
                <option value="all">الكل ({{ filteredRows.length }})</option>
              </select>
              <div class="flex items-center gap-1 rounded bg-slate-100 p-0.5 dark:bg-slate-800">
                <button
                  type="button"
                  class="rounded px-2 py-1"
                  :class="previewMode === 'excel' ? 'bg-white font-bold shadow-sm dark:bg-slate-900' : ''"
                  @click="previewMode = 'excel'"
                >
                  جدول إكسيل
                </button>
                <button
                  type="button"
                  class="rounded px-2 py-1"
                  :class="previewMode === 'resolved' ? 'bg-white font-bold shadow-sm dark:bg-slate-900' : ''"
                  @click="previewMode = 'resolved'"
                >
                  البيانات المجهزة
                </button>
                <button
                  type="button"
                  class="rounded px-2 py-1"
                  :class="previewMode === 'cards' ? 'bg-white font-bold shadow-sm dark:bg-slate-900' : ''"
                  @click="previewMode = 'cards'"
                >
                  بطاقات
                </button>
              </div>
              <UButton
                color="primary"
                :loading="submitting"
                :disabled="selectedValidRows.length === 0"
                icon="i-lucide-check-circle-2"
                @click="runImport"
              >
                استيراد واعتماد ({{ selectedValidRows.length }})
              </UButton>
            </div>
          </div>

          <!-- Excel-Like Table with Per-Column Header Selector -->
          <div v-if="previewMode === 'excel'" class="max-h-[420px] overflow-auto rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950">
            <table class="w-full text-right text-xs border-collapse">
              <thead class="sticky top-0 z-10">
                <tr class="bg-slate-200/80 text-slate-600 dark:bg-slate-900 dark:text-slate-400 text-[10px] font-mono-num">
                  <th class="border border-slate-300 px-2 py-1 text-center dark:border-slate-700">تحديد</th>
                  <th class="border border-slate-300 px-2 py-1 text-center dark:border-slate-700">#</th>
                  <th class="border border-slate-300 px-2 py-1 text-center dark:border-slate-700">الحالة</th>
                  <th
                    v-for="(hdr, colIdx) in fileHeaders"
                    :key="`l-${hdr}-${colIdx}`"
                    class="border border-slate-300 px-2 py-1 text-center font-bold dark:border-slate-700"
                    :class="columnToField[hdr] ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : ''"
                  >
                    {{ getExcelColLetter(colIdx) }}
                  </th>
                </tr>
                <tr class="bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-100">
                  <th class="border border-slate-300 px-2 py-2 text-center dark:border-slate-700">✓</th>
                  <th class="border border-slate-300 px-2 py-2 text-center font-mono-num dark:border-slate-700">صف</th>
                  <th class="border border-slate-300 px-2 py-2 text-center whitespace-nowrap dark:border-slate-700">تطابق</th>
                  <th
                    v-for="(hdr, colIdx) in fileHeaders"
                    :key="`h-${hdr}-${colIdx}`"
                    class="min-w-[160px] border border-slate-300 px-2 py-2 align-top dark:border-slate-700"
                    :class="columnToField[hdr] ? 'bg-emerald-50/90 dark:bg-emerald-950/35' : ''"
                  >
                    <div class="space-y-1.5 font-normal">
                      <div class="text-[11px] font-bold truncate" :title="hdr">{{ hdr }}</div>
                      <select
                        :value="columnToField[hdr] || ''"
                        class="w-full rounded border px-1.5 py-1 text-[11px] font-semibold focus:outline-none"
                        :class="columnToField[hdr] ? 'border-emerald-500 bg-white text-emerald-800 dark:border-emerald-600 dark:bg-slate-950 dark:text-emerald-300' : 'border-slate-300 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-950'"
                        @change="assignHeaderField(hdr, ($event.target as HTMLSelectElement).value as FieldKey | '')"
                      >
                        <option value="">— تجاهل العمود —</option>
                        <option v-for="sp in visibleFieldSpecs" :key="sp.key" :value="sp.key">
                          {{ sp.label }}{{ sp.required ? ' *' : '' }}
                        </option>
                      </select>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in visibleRows" :key="r.rowIndex" class="hover:bg-sky-50/40 dark:hover:bg-slate-800/40">
                  <td class="border border-slate-200 bg-slate-50 px-2 py-1.5 text-center dark:border-slate-800 dark:bg-slate-900">
                    <input type="checkbox" :checked="isIncluded(r.rowIndex)" @change="toggleRow(r.rowIndex)" />
                  </td>
                  <td class="border border-slate-200 bg-slate-100 px-2 py-1.5 text-center font-mono-num text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                    {{ r.rowIndex + 1 }}
                  </td>
                  <td class="border border-slate-200 px-2 py-1.5 whitespace-nowrap dark:border-slate-800">
                    <span class="font-semibold" :class="r.status === 'warning' ? 'text-rose-600' : r.status === 'update' ? 'text-sky-600' : 'text-emerald-600'">
                      {{ r.status === 'warning' ? r.issue : r.status === 'update' ? 'تحديث موجود' : 'صنف جديد' }}
                    </span>
                  </td>
                  <td
                    v-for="(hdr, colIdx) in fileHeaders"
                    :key="`c-${r.rowIndex}-${colIdx}`"
                    class="border border-slate-200 px-2 py-1 whitespace-nowrap dark:border-slate-800"
                    :class="columnToField[hdr] ? 'bg-emerald-50/20 dark:bg-emerald-950/10' : ''"
                  >
                    <input
                      :value="getRawCell(r.rowIndex, hdr)"
                      class="w-full min-w-[100px] rounded border border-transparent hover:border-slate-300 focus:border-emerald-500 bg-transparent px-1 py-0.5 text-xs focus:bg-white dark:focus:bg-slate-950 focus:outline-none"
                      @input="setRawCell(r.rowIndex, hdr, ($event.target as HTMLInputElement).value)"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Resolved 15-Field Table Preview -->
          <div v-else-if="previewMode === 'resolved'" class="max-h-[380px] overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table class="w-full text-right text-xs">
              <thead class="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                <tr>
                  <th class="px-2 py-2 whitespace-nowrap">تحديد</th>
                  <th class="px-2 py-2 whitespace-nowrap">#</th>
                  <th class="px-2 py-2 whitespace-nowrap">الحالة</th>
                  <th class="px-2 py-2 whitespace-nowrap">الاسم</th>
                  <th class="px-2 py-2 whitespace-nowrap">الباركود</th>
                  <th class="px-2 py-2 whitespace-nowrap">SKU</th>
                  <th class="px-2 py-2 whitespace-nowrap">القسم</th>
                  <th class="px-2 py-2 whitespace-nowrap">الوحدة</th>
                  <th class="px-2 py-2 whitespace-nowrap">الصفة/المقاس</th>
                  <th v-if="canViewCosts" class="px-2 py-2 whitespace-nowrap">سعر الشراء</th>
                  <th class="px-2 py-2 whitespace-nowrap">البيع (قطاعي)</th>
                  <th class="px-2 py-2 whitespace-nowrap">نصف الجملة</th>
                  <th class="px-2 py-2 whitespace-nowrap">الجملة</th>
                  <th v-if="canViewCosts" class="px-2 py-2 whitespace-nowrap">الربح/وحدة</th>
                  <th class="px-2 py-2 whitespace-nowrap">الكمية</th>
                  <th class="px-2 py-2 whitespace-nowrap">حد الطلب</th>
                  <th class="px-2 py-2 whitespace-nowrap">الحد الأقصى</th>
                  <th class="px-2 py-2 whitespace-nowrap">المورد</th>
                  <th class="px-2 py-2 whitespace-nowrap">النشاط</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                <tr v-for="r in visibleRows" :key="r.rowIndex" class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td class="px-2 py-1.5">
                    <input type="checkbox" :checked="isIncluded(r.rowIndex)" @change="toggleRow(r.rowIndex)" />
                  </td>
                  <td class="px-2 py-1.5 font-mono-num text-slate-400">{{ r.rowIndex + 1 }}</td>
                  <td class="px-2 py-1.5 whitespace-nowrap">
                    <span class="font-semibold" :class="r.status === 'warning' ? 'text-rose-600' : r.status === 'update' ? 'text-sky-600' : 'text-emerald-600'">
                      {{ r.status === 'warning' ? r.issue : r.status === 'update' ? 'تحديث موجود' : 'صنف جديد' }}
                    </span>
                  </td>
                  <td class="px-2 py-1.5 min-w-[140px]">{{ r.name }}</td>
                  <td class="px-2 py-1.5 font-mono-num">{{ r.barcode || 'تلقائي' }}</td>
                  <td class="px-2 py-1.5 font-mono-num">{{ r.sku || 'تلقائي' }}</td>
                  <td class="px-2 py-1.5 whitespace-nowrap">{{ r.category }}</td>
                  <td class="px-2 py-1.5 whitespace-nowrap">{{ r.unit }}</td>
                  <td class="px-2 py-1.5 whitespace-nowrap">{{ r.attributeValue || '—' }}</td>
                  <td v-if="canViewCosts" class="px-2 py-1.5 font-mono-num">{{ r.costPrice.toFixed(2) }}</td>
                  <td class="px-2 py-1.5 font-mono-num font-bold text-emerald-700 dark:text-emerald-400">{{ r.salePrice.toFixed(2) }}</td>
                  <td class="px-2 py-1.5 font-mono-num">{{ r.halfWholesalePrice.toFixed(2) }}</td>
                  <td class="px-2 py-1.5 font-mono-num">{{ r.wholesalePrice.toFixed(2) }}</td>
                  <td v-if="canViewCosts" class="px-2 py-1.5 font-mono-num" :class="r.unitMargin >= 0 ? 'text-emerald-600' : 'text-rose-600'">
                    {{ r.unitMargin >= 0 ? '+' : '' }}{{ r.unitMargin.toFixed(2) }}
                  </td>
                  <td class="px-2 py-1.5 font-mono-num">{{ r.stockQty }}</td>
                  <td class="px-2 py-1.5 font-mono-num">{{ r.minStockAlert }}</td>
                  <td class="px-2 py-1.5 font-mono-num">{{ r.maxStockTarget }}</td>
                  <td class="px-2 py-1.5 whitespace-nowrap">{{ r.supplierName || '—' }}</td>
                  <td class="px-2 py-1.5 font-mono-num whitespace-nowrap">{{ r.activityId }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Cards Full-Detail View -->
          <div v-else class="grid grid-cols-1 gap-3 md:grid-cols-2 max-h-[420px] overflow-y-auto p-1">
            <div
              v-for="r in visibleRows"
              :key="r.rowIndex"
              class="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 space-y-2"
            >
              <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
                <label class="flex items-center gap-2 font-bold">
                  <input type="checkbox" :checked="isIncluded(r.rowIndex)" @change="toggleRow(r.rowIndex)" />
                  <span class="font-mono-num text-slate-400">#{{ r.rowIndex + 1 }}</span>
                  <span>{{ r.name || 'بدون اسم' }}</span>
                </label>
                <span :class="r.status === 'warning' ? 'text-rose-600' : r.status === 'update' ? 'text-sky-600' : 'text-emerald-600'" class="font-bold">
                  {{ r.status === 'warning' ? r.issue : r.status === 'update' ? 'تحديث موجود' : 'صنف جديد' }}
                </span>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono-num">
                <div><div class="text-[10px] text-slate-400">الباركود / SKU</div><div>{{ r.barcode || 'تلقائي' }} · {{ r.sku || 'تلقائي' }}</div></div>
                <div><div class="text-[10px] text-slate-400">القسم والوحدة</div><div>{{ r.category }} · {{ r.unit }}</div></div>
                <div><div class="text-[10px] text-slate-400">المورد والنشاط</div><div>{{ r.supplierName || '—' }} · {{ r.activityId }}</div></div>
                <div v-if="canViewCosts"><div class="text-[10px] text-slate-400">سعر الشراء</div><div class="font-bold">{{ r.costPrice.toFixed(2) }} ج.م</div></div>
                <div><div class="text-[10px] text-slate-400">سعر البيع (قطاعي)</div><div class="font-bold text-emerald-600">{{ r.salePrice.toFixed(2) }} ج.م</div></div>
                <div><div class="text-[10px] text-slate-400">نصف جملة / جملة</div><div class="font-bold">{{ r.halfWholesalePrice.toFixed(2) }} · {{ r.wholesalePrice.toFixed(2) }}</div></div>
                <div><div class="text-[10px] text-slate-400">الكمية / حد الطلب / الأقصى</div><div>{{ r.stockQty }} / {{ r.minStockAlert }} / {{ r.maxStockTarget }}</div></div>
              </div>
            </div>
          </div>

          <div v-if="summary" class="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs dark:border-emerald-900 dark:bg-emerald-950/30">
            <div class="font-bold text-emerald-800 dark:text-emerald-300">
              تم الاستيراد: أُضيف {{ summary.inserted }} · تم تحديث {{ summary.updated }} · تخطى {{ summary.skipped }}
            </div>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const props = defineProps<{
  open: boolean;
  products: any[];
  suppliers: any[];
  activeActivityId: string;
  canViewCosts: boolean;
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
  imported: [msg: string];
  error: [msg: string];
}>();

const isOpen = computed({
  get: () => props.open,
  set: (v) => emit('update:open', v),
});

const { apiFetch } = useTajirStore();

type FieldKey =
  | 'name'
  | 'barcode'
  | 'sku'
  | 'category'
  | 'unit'
  | 'attributeValue'
  | 'costPrice'
  | 'salePrice'
  | 'halfWholesalePrice'
  | 'wholesalePrice'
  | 'stockQty'
  | 'minStockAlert'
  | 'maxStockTarget'
  | 'supplierName'
  | 'activityId';

const FIELD_SPECS: Array<{
  key: FieldKey;
  label: string;
  required?: boolean;
  numeric?: boolean;
  aliases: string[];
  placeholder: string;
}> = [
  { key: 'name', label: 'اسم الصنف', required: true, aliases: ['name', 'الاسم', 'اسم الصنف', 'الصنف', 'اسم المنتج'], placeholder: 'اسم الصنف' },
  { key: 'barcode', label: 'الباركود', aliases: ['barcode', 'الباركود', 'باركود'], placeholder: 'تلقائي عند الفراغ' },
  { key: 'sku', label: 'كود الصنف (SKU)', aliases: ['sku', 'الكود', 'كود', 'كود الصنف'], placeholder: 'تلقائي عند الفراغ' },
  { key: 'costPrice', label: 'سعر الشراء (التكلفة)', numeric: true, aliases: ['costprice', 'currentcostprice', 'cost', 'سعر الشراء (التكلفة)', 'سعر الشراء', 'سعر التكلفة', 'التكلفة'], placeholder: '0' },
  { key: 'salePrice', label: 'سعر البيع (قطاعي)', numeric: true, aliases: ['saleprice', 'currentsaleprice', 'price', 'سعر البيع (قطاعي)', 'سعر البيع', 'سعر القطاعي', 'قطاعي'], placeholder: '0' },
  { key: 'halfWholesalePrice', label: 'سعر نصف الجملة', numeric: true, aliases: ['halfwholesaleprice', 'halfwholesale', 'سعر نصف الجملة', 'نص جملة', 'نصف جملة'], placeholder: 'تلقائي 94% أو يدوي' },
  { key: 'wholesalePrice', label: 'سعر الجملة', numeric: true, aliases: ['wholesaleprice', 'wholesale', 'سعر الجملة', 'الجملة', 'جملة'], placeholder: 'تلقائي 88% أو يدوي' },
  { key: 'stockQty', label: 'الكمية بالمخزون', numeric: true, aliases: ['stockqty', 'stock', 'qty', 'الكمية', 'الرصيد'], placeholder: '0' },
  { key: 'minStockAlert', label: 'حد الطلب (التنبيه)', numeric: true, aliases: ['minstockalert', 'minstock', 'حد الطلب', 'الحد الأدنى'], placeholder: '5' },
  { key: 'maxStockTarget', label: 'الحد الأقصى', numeric: true, aliases: ['maxstocktarget', 'maxstocklimit', 'maxstock', 'الحد الأقصى'], placeholder: '100' },
  { key: 'category', label: 'القسم / التصنيف', aliases: ['category', 'القسم', 'التصنيف', 'الفئة'], placeholder: 'عام' },
  { key: 'unit', label: 'الوحدة', aliases: ['unit', 'الوحدة'], placeholder: 'قطعة' },
  { key: 'attributeValue', label: 'المواصفات / المقاس', aliases: ['attributevalue', 'attribute', 'المقاس / الصفة', 'المواصفات', 'الصفة'], placeholder: 'اختياري' },
  { key: 'supplierName', label: 'المورد', aliases: ['suppliername', 'supplier', 'المورد', 'اسم المورد'], placeholder: 'اختياري' },
  { key: 'activityId', label: 'النشاط التجاري', aliases: ['activityid', 'النشاط', 'النشاط التجاري'], placeholder: props.activeActivityId || 'grocery' },
];

const visibleFieldSpecs = computed(() =>
  FIELD_SPECS.filter((f) => props.canViewCosts || f.key !== 'costPrice')
);

const fileName = ref('');
const fileHeaders = ref<string[]>([]);
const rawRows = ref<Array<Record<string, string>>>([]);
const rawCellOverrides = ref<Record<number, Record<string, string>>>({});
const mapping = reactive<Record<FieldKey, string>>({} as Record<FieldKey, string>);
const defaultsMap = reactive<Record<FieldKey, string>>({
  name: '',
  barcode: '',
  sku: '',
  category: 'عام',
  unit: 'قطعة',
  attributeValue: '',
  costPrice: '0',
  salePrice: '0',
  halfWholesalePrice: '',
  wholesalePrice: '',
  stockQty: '0',
  minStockAlert: '5',
  maxStockTarget: '100',
  supplierName: '',
  activityId: props.activeActivityId || 'grocery',
});

const showDefaults = ref(false);
const duplicateMode = ref<'update' | 'skip'>('update');
const stockUpdateMode = ref<'replace' | 'add' | 'ignore'>('replace');
const autoComputeTiers = ref(true);
const search = ref('');
const statusFilter = ref<'all' | 'new' | 'update' | 'warning'>('all');
const rowsLimit = ref<'25' | '50' | 'all'>('50');
const previewMode = ref<'excel' | 'resolved' | 'cards'>('excel');
const excludedRows = ref<Record<number, boolean>>({});
const submitting = ref(false);
const summary = ref<{ inserted: number; updated: number; skipped: number } | null>(null);

function getExcelColLetter(index: number): string {
  let n = index;
  let res = '';
  while (n >= 0) {
    res = String.fromCharCode((n % 26) + 65) + res;
    n = Math.floor(n / 26) - 1;
  }
  return res;
}

const columnToField = computed(() => {
  const rev: Record<string, FieldKey | ''> = {};
  for (const h of fileHeaders.value) rev[h] = '';
  for (const sp of FIELD_SPECS) {
    const col = mapping[sp.key];
    if (col && fileHeaders.value.includes(col)) rev[col] = sp.key;
  }
  return rev;
});

function assignHeaderField(hdr: string, nextField: FieldKey | '') {
  for (const sp of FIELD_SPECS) {
    if (mapping[sp.key] === hdr) mapping[sp.key] = '';
  }
  if (nextField) mapping[nextField] = hdr;
}

function parseDelimitedText(text: string): { headers: string[]; rows: Array<Record<string, string>> } {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const tabs = (firstLine.match(/\t/g) || []).length;
  const semis = (firstLine.match(/;/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  const delim = tabs > commas && tabs > semis ? '\t' : semis > commas ? ';' : ',';

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((v) => v !== '')) matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v !== '')) matrix.push(row);
  }
  if (matrix.length === 0) return { headers: [], rows: [] };

  const headers = matrix[0].map((h, i) => h || `عمود_${i + 1}`);
  const rows = matrix.slice(1).map((vals) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] ?? '';
    });
    return obj;
  });
  return { headers, rows };
}

function resetMapping() {
  const used = new Set<string>();
  const norm = fileHeaders.value.map((h) => ({ raw: h, key: h.trim().toLowerCase() }));
  for (const spec of FIELD_SPECS) {
    let found = '';
    for (const a of spec.aliases) {
      const m = norm.find((h) => !used.has(h.raw) && h.key === a.toLowerCase());
      if (m) {
        found = m.raw;
        break;
      }
    }
    if (!found) {
      for (const a of spec.aliases) {
        const m = norm.find((h) => !used.has(h.raw) && h.key.includes(a.toLowerCase()));
        if (m) {
          found = m.raw;
          break;
        }
      }
    }
    if (found) used.add(found);
    mapping[spec.key] = found;
  }
}

async function onFileSelect(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = parseDelimitedText(text);
    fileName.value = file.name;
    fileHeaders.value = parsed.headers;
    rawRows.value = parsed.rows;
    rawCellOverrides.value = {};
    excludedRows.value = {};
    summary.value = null;
    resetMapping();
  } catch (err: any) {
    emit('error', err?.message || 'تعذر قراءة الملف');
  }
}

function downloadTemplateCsv() {
  const headers = [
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
  ];
  const sample = [
    '622100009901',
    'NEW-001',
    'صنف تجريبي جديد',
    'بقالة',
    'قطعة',
    'عبوة قياسية',
    '100',
    '135',
    '128',
    '120',
    '25',
    '5',
    '100',
    '',
    props.activeActivityId || 'grocery',
  ];
  const csv = '\uFEFF' + headers.join(',') + '\r\n' + sample.join(',') + '\r\n';
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'template-products-custom-import.csv';
  a.click();
  URL.revokeObjectURL(url);
}

const existingByBarcode = computed(
  () => new Map(props.products.filter((p) => p.barcode).map((p) => [String(p.barcode).trim().toLowerCase(), p]))
);
const existingBySku = computed(
  () => new Map(props.products.filter((p) => p.sku).map((p) => [String(p.sku).trim().toLowerCase(), p]))
);

function getRawCell(idx: number, hdr: string): string {
  const ov = rawCellOverrides.value[idx]?.[hdr];
  if (ov !== undefined) return ov;
  return rawRows.value[idx]?.[hdr] ?? '';
}

function setRawCell(idx: number, hdr: string, value: string) {
  rawCellOverrides.value = {
    ...rawCellOverrides.value,
    [idx]: { ...(rawCellOverrides.value[idx] || {}), [hdr]: value },
  };
}

function resolveVal(idx: number, key: FieldKey): string {
  const col = mapping[key];
  if (col) {
    const val = getRawCell(idx, col).trim();
    if (val !== '') return val;
  }
  return (defaultsMap[key] || '').trim();
}

const normalizedRows = computed(() =>
  rawRows.value.map((_, rowIndex) => {
    const name = resolveVal(rowIndex, 'name');
    const barcode = resolveVal(rowIndex, 'barcode');
    const sku = resolveVal(rowIndex, 'sku');
    const existing =
      (barcode ? existingByBarcode.value.get(barcode.toLowerCase()) : undefined) ||
      (sku ? existingBySku.value.get(sku.toLowerCase()) : undefined);

    const costPrice = Number(resolveVal(rowIndex, 'costPrice') || existing?.costPrice || 0) || 0;
    const salePrice = Number(resolveVal(rowIndex, 'salePrice') || existing?.salePrice || 0) || 0;
    const halfStr = resolveVal(rowIndex, 'halfWholesalePrice');
    const wholeStr = resolveVal(rowIndex, 'wholesalePrice');
    const halfWholesalePrice =
      halfStr !== ''
        ? Number(halfStr) || 0
        : autoComputeTiers.value
          ? Number((salePrice * 0.94).toFixed(2))
          : Number(existing?.halfWholesalePrice ?? salePrice);
    const wholesalePrice =
      wholeStr !== ''
        ? Number(wholeStr) || 0
        : autoComputeTiers.value
          ? Number((salePrice * 0.88).toFixed(2))
          : Number(existing?.wholesalePrice ?? salePrice);
    const stockQty = Number(resolveVal(rowIndex, 'stockQty') || 0) || 0;
    const minStockAlert = Number(resolveVal(rowIndex, 'minStockAlert') || 5) || 0;
    const maxStockTarget = Number(resolveVal(rowIndex, 'maxStockTarget') || 100) || 0;

    let status: 'new' | 'update' | 'warning' = existing ? 'update' : 'new';
    let issue = '';
    if (!existing && !name) {
      status = 'warning';
      issue = 'حدد عمود اسم الصنف';
    }

    return {
      rowIndex,
      existing,
      name: name || existing?.name || '',
      barcode,
      sku,
      category: resolveVal(rowIndex, 'category') || existing?.category || 'عام',
      unit: resolveVal(rowIndex, 'unit') || existing?.unit || 'قطعة',
      attributeValue: resolveVal(rowIndex, 'attributeValue') || existing?.attributeValue || '',
      costPrice,
      salePrice,
      halfWholesalePrice,
      wholesalePrice,
      unitMargin: Number((salePrice - costPrice).toFixed(2)),
      stockQty,
      minStockAlert,
      maxStockTarget,
      supplierName: resolveVal(rowIndex, 'supplierName'),
      activityId: resolveVal(rowIndex, 'activityId') || props.activeActivityId || 'grocery',
      status,
      issue,
    };
  })
);

const metrics = computed(() => {
  let newCount = 0;
  let updateCount = 0;
  let warnCount = 0;
  for (const r of normalizedRows.value) {
    if (r.status === 'warning') warnCount++;
    else if (r.status === 'update') updateCount++;
    else newCount++;
  }
  return { newCount, updateCount, warnCount };
});

const filteredRows = computed(() => {
  const q = search.value.trim().toLowerCase();
  return normalizedRows.value.filter((r) => {
    if (statusFilter.value !== 'all' && r.status !== statusFilter.value) return false;
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.barcode.toLowerCase().includes(q) ||
      r.sku.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q) ||
      r.supplierName.toLowerCase().includes(q)
    );
  });
});

const visibleRows = computed(() => {
  if (rowsLimit.value === 'all') return filteredRows.value;
  return filteredRows.value.slice(0, Number(rowsLimit.value) || 50);
});

function isIncluded(idx: number) {
  return !excludedRows.value[idx];
}

function toggleRow(idx: number) {
  excludedRows.value = { ...excludedRows.value, [idx]: !excludedRows.value[idx] };
}

const selectedValidRows = computed(() =>
  normalizedRows.value.filter(
    (r) => isIncluded(r.rowIndex) && r.status !== 'warning' && !(r.existing && duplicateMode.value === 'skip')
  )
);

async function runImport() {
  if (selectedValidRows.value.length === 0) return;
  submitting.value = true;
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  try {
    const supplierByName = new Map(
      props.suppliers.map((s) => [String(s.name).trim().toLowerCase(), s.id])
    );

    for (const r of selectedValidRows.value) {
      const supplierId = r.supplierName
        ? supplierByName.get(r.supplierName.trim().toLowerCase()) || null
        : undefined;

      if (r.existing) {
        const oldStock = Number(r.existing.stockQty || 0);
        const stockDelta =
          stockUpdateMode.value === 'ignore'
            ? 0
            : stockUpdateMode.value === 'add'
              ? r.stockQty
              : r.stockQty - oldStock;
        await apiFetch(`/api/products/${r.existing.id}`, {
          method: 'PATCH',
          body: {
            name: r.name,
            category: r.category,
            unit: r.unit,
            attributeValue: r.attributeValue,
            costPrice: r.costPrice,
            salePrice: r.salePrice,
            halfWholesalePrice: r.halfWholesalePrice,
            wholesalePrice: r.wholesalePrice,
            stockDelta,
            minStockAlert: r.minStockAlert,
            maxStockTarget: r.maxStockTarget,
            ...(supplierId !== undefined ? { supplierId } : {}),
            note: 'تحديث عبر الاستيراد المخصص',
          },
        });
        updated++;
      } else {
        await apiFetch('/api/products', {
          method: 'POST',
          body: {
            activityId: r.activityId,
            sku: r.sku || `IMP-${Date.now().toString(36).toUpperCase()}-${r.rowIndex + 1}`,
            barcode: r.barcode || `622${Date.now().toString().slice(-6)}${String(r.rowIndex + 1).padStart(3, '0')}`,
            name: r.name,
            category: r.category,
            unit: r.unit,
            attributeValue: r.attributeValue,
            costPrice: r.costPrice,
            salePrice: r.salePrice,
            halfWholesalePrice: r.halfWholesalePrice,
            wholesalePrice: r.wholesalePrice,
            stockQty: r.stockQty,
            minStockAlert: r.minStockAlert,
            maxStockTarget: r.maxStockTarget,
            supplierId: supplierId ?? null,
          },
        });
        inserted++;
      }
    }
    summary.value = { inserted, updated, skipped };
    emit('imported', `تم استيراد الأصناف: إضافة ${inserted} وتحديث ${updated}`);
  } catch (err: any) {
    emit('error', err?.data?.statusMessage || err?.message || 'فشل الاستيراد');
  } finally {
    submitting.value = false;
  }
}
</script>
