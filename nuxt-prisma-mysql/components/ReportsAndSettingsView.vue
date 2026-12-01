<template>
  <div class="space-y-5">
    <!-- Reports Mode -->
    <section v-if="mode === 'reports'" class="space-y-5">
      <div class="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70 lg:grid-cols-12 lg:items-center">
        <div class="flex flex-wrap gap-1.5 lg:col-span-8">
          <UButton
            v-for="sub in reportSubTabs"
            :key="sub.id"
            size="xs"
            :color="reportTab === sub.id ? 'primary' : 'neutral'"
            :variant="reportTab === sub.id ? 'solid' : 'outline'"
            @click="reportTab = sub.id"
          >
            {{ sub.label }}
          </UButton>
        </div>

        <div class="flex flex-wrap items-center gap-2 lg:col-span-4 lg:justify-end">
          <USelectMenu
            v-model="reportPeriod"
            :items="periodOptions"
            value-key="value"
            label-key="label"
            class="w-full sm:w-36"
            @update:model-value="loadReports"
          />
          <UButton size="xs" icon="i-lucide-refresh-cw" :loading="loadingReports" class="w-full sm:w-auto justify-center" @click="loadReports">
            تحديث التقرير
          </UButton>
        </div>
      </div>

      <!-- P&L + Overview -->
      <div v-if="reportTab === 'pnl' && reportData" class="space-y-4">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <UCard>
            <div class="text-xs text-slate-500">صافي المبيعات</div>
            <div class="mt-1 font-mono-num text-lg font-bold">{{ fmt(reportData.profitLoss?.netSalesRevenue) }} ج.م</div>
          </UCard>
          <UCard>
            <div class="text-xs text-slate-500">مجمل الربح التاريخي</div>
            <div class="mt-1 font-mono-num text-lg font-bold text-emerald-600">
              {{ fmt(reportData.profitLoss?.grossProfit) }} ج.م
            </div>
          </UCard>
          <UCard>
            <div class="text-xs text-slate-500">المصروفات ورسوم البطاقات</div>
            <div class="mt-1 font-mono-num text-lg font-bold text-amber-600">
              {{ fmt((reportData.profitLoss?.operatingExpensesTotal || 0) + (reportData.profitLoss?.cardFeesTotal || 0)) }} ج.م
            </div>
          </UCard>
          <UCard>
            <div class="text-xs text-slate-500">صافي الربح التشغيلي</div>
            <div class="mt-1 font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400">
              {{ fmt(reportData.profitLoss?.netOperatingProfit) }} ج.م
            </div>
          </UCard>
        </div>

        <UCard>
          <template #header><div class="font-bold text-sm">ربحية الأصناف بالتكلفة التاريخية</div></template>
          <UTable :data="reportData.productProfitRows || []" :columns="prodProfitCols" />
        </UCard>
      </div>

      <!-- Slow-Moving ABC -->
      <div v-if="reportTab === 'abc' && reportData" class="space-y-4">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <UCard>
            <div class="text-xs text-slate-500">أصناف راكدة تماماً (90 يوم)</div>
            <div class="mt-1 font-mono-num text-lg font-bold text-rose-600">
              {{ reportData.slowMovingReport?.deadStockCount || 0 }} صنف
            </div>
          </UCard>
          <UCard>
            <div class="text-xs text-slate-500">أصناف بطيئة الدوران</div>
            <div class="mt-1 font-mono-num text-lg font-bold text-amber-600">
              {{ reportData.slowMovingReport?.slowStockCount || 0 }} صنف
            </div>
          </UCard>
          <UCard>
            <div class="text-xs text-slate-500">رأس مال مجمد بالبضاعة البطيئة</div>
            <div class="mt-1 font-mono-num text-lg font-bold">
              {{ fmt(reportData.slowMovingReport?.tiedUpCapital) }} ج.م
            </div>
          </UCard>
        </div>

        <UCard>
          <template #header><div class="font-bold text-sm">تحليل تصنيف المخزون ABC (آخر 90 يوماً)</div></template>
          <UTable :data="reportData.slowMovingReport?.rows || []" :columns="abcCols" />
        </UCard>
      </div>

      <!-- What-If Simulator -->
      <div v-if="reportTab === 'whatif' && reportData" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <UCard class="lg:col-span-5">
          <template #header><div class="font-bold text-sm">محاكاة ماذا لو (What-If)</div></template>
          <div class="space-y-3 text-xs">
            <UFormField label="تعديل هامش الربح المستهدف (%)">
              <UInput v-model.number="whatIf.targetMarginPct" type="number" step="0.5" />
            </UFormField>
            <UFormField label="نمو/انخفاض حجم المبيعات (%)">
              <UInput v-model.number="whatIf.volumeDeltaPct" type="number" step="1" />
            </UFormField>
            <UFormField label="تغير المصروفات التشغيلية (%)">
              <UInput v-model.number="whatIf.opExDeltaPct" type="number" step="1" />
            </UFormField>
          </div>
        </UCard>
        <UCard class="lg:col-span-7">
          <template #header><div class="font-bold text-sm">النتائج المتوقعة مقارنة بالوضع الحالي</div></template>
          <div class="grid grid-cols-2 gap-3 text-xs">
            <div class="rounded-lg border p-3 dark:border-slate-800">
              <div class="text-slate-500">المبيعات الحالية vs المتوقعة</div>
              <div class="mt-1 font-mono-num font-bold">
                {{ fmt(whatIfSim.baseRev) }} → <span class="text-emerald-600">{{ fmt(whatIfSim.simRev) }} ج.م</span>
              </div>
            </div>
            <div class="rounded-lg border p-3 dark:border-slate-800">
              <div class="text-slate-500">صافي الربح الحالي vs المتوقع</div>
              <div class="mt-1 font-mono-num font-bold">
                {{ fmt(whatIfSim.baseNet) }} → <span class="text-emerald-600">{{ fmt(whatIfSim.simNet) }} ج.م</span>
              </div>
            </div>
            <div class="col-span-2 rounded-lg border p-3 dark:border-slate-800">
              <div class="text-slate-500">صافي الأثر على الربحية</div>
              <div class="mt-1 font-mono-num text-base font-bold" :class="whatIfSim.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'">
                {{ whatIfSim.delta >= 0 ? '+' : '' }}{{ fmt(whatIfSim.delta) }} ج.م
              </div>
            </div>
          </div>
        </UCard>
      </div>

      <!-- Equity Partners -->
      <div v-if="reportTab === 'equity'" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <UCard class="lg:col-span-7">
          <template #header><div class="font-bold text-sm">توزيع حصص الشركاء ورأس المال</div></template>
          <div class="space-y-3 text-xs">
            <div
              v-for="row in reportData?.equityDistribution?.rows || []"
              :key="row.partner.id"
              class="rounded-lg border border-slate-200 p-3 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <div class="font-bold">{{ row.partner.name }} ({{ row.partner.roleTitle }})</div>
                <div class="text-slate-500 font-mono-num">
                  النسبة: {{ row.partner.profitSharePercent }}% · رأس المال: {{ fmt(row.partner.capitalContribution) }} ج.م
                </div>
              </div>
              <div class="text-left font-mono-num">
                <div class="text-emerald-600 font-bold">حصة الفترة: {{ fmt(row.periodProfitShare) }} ج.م</div>
                <div class="text-slate-500">المسحوب: {{ fmt(row.periodDrawings) }} · المتبقي: {{ fmt(row.netPayableBalance) }} ج.م</div>
              </div>
            </div>
          </div>
        </UCard>

        <div class="lg:col-span-5 space-y-4">
          <UCard>
            <template #header><div class="font-bold text-sm">تسجيل مسحوبات / تسوية / زيادة رأس مال</div></template>
            <form class="space-y-3 text-xs" @submit.prevent="submitDrawing">
              <USelectMenu v-model="drawingForm.partnerId" :items="partnerItems" value-key="value" label-key="label" />
              <USelectMenu v-model="drawingForm.type" :items="drawingTypeItems" value-key="value" label-key="label" />
              <UInput v-model.number="drawingForm.amount" type="number" step="0.01" placeholder="المبلغ (ج.م)" required />
              <UInput v-model="drawingForm.notes" placeholder="ملاحظات..." />
              <UButton type="submit" block color="primary" :loading="busy">تسجيل الحركة</UButton>
            </form>
          </UCard>

          <UCard>
            <template #header><div class="font-bold text-sm">إضافة شريك جديد</div></template>
            <form class="space-y-2.5 text-xs" @submit.prevent="submitNewPartner">
              <UInput v-model="newPartner.name" placeholder="اسم الشريك *" required />
              <div class="grid grid-cols-2 gap-2">
                <UInput v-model.number="newPartner.capitalContribution" type="number" placeholder="رأس المال" />
                <UInput v-model.number="newPartner.profitSharePercent" type="number" step="0.5" placeholder="نسبة الربح %" required />
              </div>
              <UButton type="submit" block variant="outline" color="primary" :loading="busy">إضافة شريك</UButton>
            </form>
          </UCard>
        </div>
      </div>

      <!-- Scheduled Reports -->
      <div v-if="reportTab === 'scheduled'" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <UCard class="lg:col-span-6">
          <template #header><div class="font-bold text-sm">جداول التقارير الدورية للمالك</div></template>
          <div class="space-y-2 text-xs">
            <div
              v-for="s in snapshot?.scheduledReports || []"
              :key="s.id"
              class="flex items-center justify-between rounded-lg border p-3 dark:border-slate-800"
            >
              <div>
                <div class="font-bold">{{ s.name }}</div>
                <div class="text-slate-500 font-mono-num">{{ s.frequency }} · {{ s.sendTime }}</div>
              </div>
              <UButton size="xs" color="primary" :loading="busy" @click="runScheduleNow(s.id)">
                تشغيل وإصدار ملخص الآن
              </UButton>
            </div>
          </div>
        </UCard>
        <UCard class="lg:col-span-6">
          <template #header><div class="font-bold text-sm">أرشيف ملخصات التقارير الصادرة</div></template>
          <div class="space-y-2 text-xs">
            <div
              v-for="d in snapshot?.reportDigests || []"
              :key="d.id"
              class="rounded-lg border p-3 dark:border-slate-800"
            >
              <div class="font-bold">{{ d.title }}</div>
              <div class="mt-1 font-mono-num text-slate-600 dark:text-slate-300">
                المبيعات: {{ fmt(d.summaryJson?.revenue) }} ج.م · صافي الربح: {{ fmt(d.summaryJson?.netOperatingProfit) }} ج.م · الفواتير: {{ d.summaryJson?.invoiceCount }}
              </div>
            </div>
          </div>
        </UCard>
      </div>

      <!-- 6-Factor Shift Z-Report -->
      <div v-if="reportTab === 'shift'" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <UCard class="lg:col-span-6">
          <template #header><div class="font-bold text-sm">جرد وتقفيل الوردية (6 بنود نقدية)</div></template>
          <div v-if="shiftSummary" class="space-y-2.5 text-xs">
            <div class="grid grid-cols-2 gap-2 font-mono-num">
              <div class="rounded border p-2 dark:border-slate-800">+ مبيعات كاش: <strong>{{ fmt(shiftSummary.cashSales) }}</strong></div>
              <div class="rounded border p-2 dark:border-slate-800">+ تحصيل عملاء كاش: <strong>{{ fmt(shiftSummary.cashCollections) }}</strong></div>
              <div class="rounded border p-2 dark:border-slate-800">- مرتجعات كاش: <strong>{{ fmt(shiftSummary.cashReturns) }}</strong></div>
              <div class="rounded border p-2 dark:border-slate-800">- مصروفات الدرج: <strong>{{ fmt(shiftSummary.cashExpenses) }}</strong></div>
              <div class="rounded border p-2 dark:border-slate-800">- دفعات موردين كاش: <strong>{{ fmt(shiftSummary.cashSupplierPayouts) }}</strong></div>
              <div class="rounded border p-2 dark:border-slate-800">- مسحوبات شركاء: <strong>{{ fmt(shiftSummary.cashEquityDrawings) }}</strong></div>
            </div>
            <form class="space-y-2.5 pt-2" @submit.prevent="submitShiftClose">
              <div class="grid grid-cols-2 gap-2">
                <UFormField label="عهدة بداية الوردية">
                  <UInput v-model.number="shiftForm.openingFloat" type="number" step="0.01" />
                </UFormField>
                <UFormField label="النقدية الفعلية بالدرج">
                  <UInput v-model.number="shiftForm.actualCash" type="number" step="0.01" />
                </UFormField>
              </div>
              <div class="font-mono-num font-bold text-emerald-600">
                الرصيد الدفتري المتوقع بالدرج: {{ fmt(expectedShiftCash) }} ج.م
              </div>
              <UInput v-model="shiftForm.notes" placeholder="ملاحظات الجرد..." />
              <UButton type="submit" block color="primary" :loading="busy">اعتماد وإغلاق الوردية (Z-Report)</UButton>
            </form>
          </div>
        </UCard>

        <UCard class="lg:col-span-6">
          <template #header><div class="font-bold text-sm">سجل إغلاقات الورديات السابقة</div></template>
          <div class="space-y-2 text-xs">
            <div
              v-for="cl in shiftSummary?.recentClosures || []"
              :key="cl.id"
              class="rounded-lg border p-3 dark:border-slate-800 flex justify-between"
            >
              <div>
                <div class="font-bold">{{ cl.cashierName }}</div>
                <div class="text-slate-500 font-mono-num">{{ new Date(cl.closedAt).toLocaleString('ar-EG') }}</div>
              </div>
              <div class="text-left font-mono-num">
                <div>الفعلي: {{ fmt(cl.actualCash) }} ج.م</div>
                <div :class="cl.variance === 0 ? 'text-emerald-600' : 'text-amber-600'">الفرق: {{ fmt(cl.variance) }} ج.م</div>
              </div>
            </div>
          </div>
        </UCard>
      </div>
    </section>

    <!-- Settings & Security Mode -->
    <section v-if="mode === 'settings'" class="space-y-5">
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <UCard class="lg:col-span-6">
          <template #header><div class="font-bold text-sm">بيانات المتجر والنشاط والسياسات</div></template>
          <form class="space-y-3 text-xs" @submit.prevent="saveSettings">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <UFormField label="اسم المتجر">
                <UInput v-model="settingsForm.storeName" required />
              </UFormField>
              <UFormField label="النشاط التجاري">
                <div
                  v-if="snapshot?.settings?.setupCompleted"
                  class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/70"
                >
                  <span class="font-bold text-slate-800 dark:text-slate-100">
                    {{ currentActivityLabel }}
                  </span>
                  <UBadge size="xs" color="neutral" variant="soft">مقفل بعد الإنشاء</UBadge>
                </div>
                <USelectMenu
                  v-else
                  v-model="settingsForm.activityId"
                  :items="activityItems"
                  value-key="value"
                  label-key="label"
                />
                <p v-if="snapshot?.settings?.setupCompleted" class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  يتم تحديد نوع النشاط عند إنشاء قاعدة البيانات أو تصفيرها فقط لضمان ثبات التصنيفات والحسابات.
                </p>
              </UFormField>
              <UFormField label="الهاتف">
                <UInput v-model="settingsForm.phone" />
              </UFormField>
              <UFormField label="الضريبة VAT %">
                <UInput v-model.number="settingsForm.vatPercent" type="number" step="0.5" />
              </UFormField>
            </div>
            <UFormField label="العنوان">
              <UInput v-model="settingsForm.address" />
            </UFormField>
            <UFormField label="تذييل الفاتورة">
              <UInput v-model="settingsForm.receiptFooter" />
            </UFormField>
            <div class="space-y-2 pt-1">
              <label class="flex items-center gap-2 cursor-pointer">
                <input v-model="settingsForm.requireLoginOnStart" type="checkbox" class="accent-emerald-600" />
                <span>إلزام تسجيل الدخول برمز PIN عند بدء البرنامج</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input v-model="settingsForm.allowNegativeStock" type="checkbox" class="accent-emerald-600" />
                <span>السماح بالبيع بالسالب عند نفاد المخزون الدفتري</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input v-model="settingsForm.loyaltyEnabled" type="checkbox" class="accent-emerald-600" />
                <span>تفعيل نظام نقاط الولاء للعملاء</span>
              </label>
            </div>
            <UButton type="submit" color="primary" :loading="busy">حفظ إعدادات المنشأة والسياسات</UButton>
          </form>
        </UCard>

        <div class="lg:col-span-6 space-y-4">
          <UCard>
            <template #header>
              <div class="flex items-center justify-between">
                <span class="font-bold text-sm">الموظفون والصلاحيات وأمان سلسلة الفواتير</span>
                <UButton size="xs" variant="outline" icon="i-lucide-shield-check" @click="checkIntegrity">
                  فحص SHA-256
                </UButton>
              </div>
            </template>
            <div class="space-y-2 text-xs">
              <UAlert
                v-if="integrityMsg"
                :color="integrityMsg.ok ? 'success' : 'error'"
                variant="soft"
                :title="integrityMsg.text"
              />
              <div
                v-for="u in snapshot?.staff || []"
                :key="u.id"
                class="flex items-center justify-between rounded-lg border p-2.5 dark:border-slate-800"
              >
                <div>
                  <div class="font-bold">{{ u.name }}</div>
                  <div class="text-slate-500">{{ u.role }} · {{ u.active ? 'نشط' : 'معطل' }}</div>
                </div>
                <UButton
                  size="xs"
                  variant="soft"
                  :color="u.active ? 'warning' : 'success'"
                  @click="toggleStaff(u)"
                >
                  {{ u.active ? 'تعطيل' : 'تفعيل' }}
                </UButton>
              </div>
              <form class="flex gap-2 pt-2" @submit.prevent="addStaff">
                <UInput v-model="newStaff.name" placeholder="اسم الموظف..." class="flex-1" required />
                <USelectMenu
                  v-model="newStaff.role"
                  :items="[{ label: 'كاشير', value: 'CASHIER' }, { label: 'مدير', value: 'MANAGER' }]"
                  value-key="value"
                  label-key="label"
                  class="w-28"
                />
                <UInput v-model="newStaff.pin" placeholder="PIN" class="w-24 font-mono-num" required />
                <UButton type="submit" size="xs" color="primary" :loading="busy">إضافة</UButton>
              </form>
            </div>
          </UCard>

          <UCard>
            <template #header><div class="font-bold text-sm">حالة الترخيص التجاري</div></template>
            <div class="text-xs space-y-2">
              <div>الباقة: <strong>{{ snapshot?.license?.plan || 'PRO_COMMERCIAL' }}</strong> · الحالة: <strong class="text-emerald-600">{{ snapshot?.license?.status || 'ACTIVE' }}</strong></div>
              <div class="font-mono-num text-slate-500 break-all">البصمة: {{ snapshot?.license?.hardwareFingerprint || '—' }}</div>
              <UButton size="xs" color="primary" variant="soft" @click="activateProLicense">
                تجديد وتوقيع ترخيص PRO سنوي
              </UButton>
            </div>
          </UCard>

          <UCard>
            <template #header>
              <div class="flex items-center justify-between">
                <span class="font-bold text-sm">تشغيل النظام كبرنامج سطح مكتب (PWA / نافذة مستقلة)</span>
                <UBadge v-if="isStandaloneApp" color="success" variant="soft" size="xs">يعمل كبرنامج مستقل</UBadge>
              </div>
            </template>
            <div class="text-xs space-y-2.5 text-slate-600 dark:text-slate-300">
              <p>
                يمكنك تثبيت النظام بنقرة واحدة كبرنامج سطح مكتب مستقل عبر المتصفح (Chrome / Edge) بدون شريط عناوين، أو تشغيل ملف
                <code dir="ltr" class="font-mono-num font-bold">BUILD-DESKTOP-EXE.bat</code> /
                <code dir="ltr" class="font-mono-num font-bold">OPEN-DESKTOP-APP.bat</code> لتشغيل <code dir="ltr" class="font-mono-num font-bold">TajirPro.exe</code> بنسخة خادم واحدة.
              </p>
              <div class="flex flex-wrap gap-2">
                <UButton
                  v-if="deferredInstallPrompt && !isStandaloneApp"
                  size="xs"
                  color="primary"
                  icon="i-lucide-monitor-down"
                  @click="triggerPwaInstall"
                >
                  تثبيت كبرنامج سطح مكتب الآن
                </UButton>
                <UButton
                  v-else-if="!isStandaloneApp"
                  size="xs"
                  color="primary"
                  variant="soft"
                  icon="i-lucide-app-window"
                  @click="desktopGuideOpen = true"
                >
                  خطوات التثبيت السريع لسطح المكتب
                </UButton>
              </div>
            </div>
          </UCard>

          <UCard class="border-rose-200 dark:border-rose-900/60">
            <template #header>
              <div class="font-bold text-sm text-rose-700 dark:text-rose-400">
                مسح البيانات وإعادة قاعدة البيانات لنسخة فارغة أو إنشاء نسخة جديدة
              </div>
            </template>
            <div class="text-xs space-y-2.5 text-slate-600 dark:text-slate-300">
              <p>
                ابدأ من الصفر بمسح جميع الفواتير والمبيعات والمشتريات والأصناف والعملاء والموردين، إما كنسخة فارغة تماماً أو عبر معالج إعداد متجر جديد.
              </p>
              <div class="flex flex-wrap gap-2">
                <UButton
                  size="xs"
                  color="error"
                  variant="soft"
                  icon="i-lucide-trash-2"
                  @click="openResetModal('empty_only')"
                >
                  تفريغ قاعدة البيانات (نسخة فارغة)
                </UButton>
                <UButton
                  size="xs"
                  color="primary"
                  icon="i-lucide-sparkles"
                  @click="openResetModal('new_instance_setup')"
                >
                  إنشاء نسخة نظام جديدة (معالج الإعداد)
                </UButton>
              </div>
            </div>
          </UCard>
        </div>
      </div>

      <!-- Desktop App Quick Guide Modal -->
      <UModal v-model:open="desktopGuideOpen" title="تشغيل تاجر برو كبرنامج سطح مكتب" class="max-w-lg">
        <template #body>
          <div class="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <div class="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30 space-y-1">
              <div class="font-bold text-emerald-900 dark:text-emerald-200">الطريقة 1 (الأسرع — تثبيت PWA من المتصفح):</div>
              <p>في متصفح Chrome أو Edge، اضغط أيقونة التثبيت في شريط العنوان أو اختر القائمة ← التطبيقات (Apps) ← تثبيت كتطبيق، ليظهر البرنامج على سطح المكتب ويعمل في نافذة مستقلة.</p>
            </div>
            <div class="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950 space-y-1">
              <div class="font-bold text-slate-900 dark:text-white">الطريقة 2 (برنامج Windows بامتداد EXE — خادم واحد):</div>
              <p>شغّل ملف <code dir="ltr" class="font-mono-num font-bold">BUILD-DESKTOP-EXE.bat</code> أو <code dir="ltr" class="font-mono-num font-bold">OPEN-DESKTOP-APP.bat</code> لإنشاء وتشغيل <code dir="ltr" class="font-mono-num font-bold">TajirPro.exe</code> على سطح المكتب بنافذة واحدة وخادم واحد دون تكرار.</p>
            </div>
          </div>
        </template>
      </UModal>

      <!-- Empty Wipe / New System Instance Setup Modal -->
      <UModal v-model:open="resetModalOpen" title="تهيئة قاعدة البيانات وإنشاء نسخة نظام جديدة" class="max-w-2xl">
        <template #body>
          <form class="space-y-4 text-xs" @submit.prevent="submitResetDatabase">
            <div class="flex flex-wrap gap-2">
              <UButton
                type="button"
                size="xs"
                :color="resetForm.mode === 'empty_only' ? 'error' : 'neutral'"
                :variant="resetForm.mode === 'empty_only' ? 'solid' : 'outline'"
                @click="resetForm.mode = 'empty_only'"
              >
                نسخة فارغة فقط
              </UButton>
              <UButton
                type="button"
                size="xs"
                :color="resetForm.mode === 'new_instance_setup' ? 'primary' : 'neutral'"
                :variant="resetForm.mode === 'new_instance_setup' ? 'solid' : 'outline'"
                @click="resetForm.mode = 'new_instance_setup'"
              >
                معالج إنشاء نسخة متجر جديدة
              </UButton>
            </div>

            <UAlert
              color="warning"
              variant="soft"
              title="تحذير: سيتم مسح جميع الفواتير والأصناف والعملاء والموردين والمصروفات والخزائن والموظفين غير المالك نهائياً."
            />

            <div v-if="resetForm.mode === 'new_instance_setup'" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <UFormField label="اسم المتجر الجديد *">
                <UInput v-model="resetForm.storeName" placeholder="مثال: أسواق النور التجارية" required />
              </UFormField>
              <UFormField label="النشاط التجاري">
                <div class="space-y-2">
                  <USelectMenu
                    v-if="!resetForm.useCustomActivity"
                    v-model="resetForm.activityId"
                    :items="activityItems"
                    value-key="value"
                    label-key="label"
                  />
                  <label class="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <input v-model="resetForm.useCustomActivity" type="checkbox" class="accent-emerald-600" />
                    <span>إضافة نشاط تجاري مخصص غير موجود بالقائمة</span>
                  </label>
                </div>
              </UFormField>

              <div
                v-if="resetForm.useCustomActivity"
                class="sm:col-span-2 grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/20"
              >
                <UFormField label="اسم النشاط التجاري المخصص *">
                  <UInput v-model="resetForm.customActivityName" placeholder="مثال: محل أجهزة منزلية / عطور" required />
                </UFormField>
                <UFormField label="وصف مختصر للنشاط">
                  <UInput v-model="resetForm.customActivitySubtitle" placeholder="مثال: مبيعات الأجهزة والضمان" />
                </UFormField>
                <UFormField label="التصنيفات الافتراضية (مفصولة بفاصلة)">
                  <UInput v-model="resetForm.customCategoriesText" placeholder="مثال: أجهزة كبيرة, شاشات, إكسسوارات" />
                </UFormField>
                <UFormField label="وحدات القياس (مفصولة بفاصلة)">
                  <UInput v-model="resetForm.customUnitsText" placeholder="مثال: قطعة, كرتونة, طقم" />
                </UFormField>
                <UFormField label="اسم السمة الإضافية للصنف (اختياري)" class="sm:col-span-2">
                  <UInput v-model="resetForm.customAttributeLabel" placeholder="مثال: الموديل / رقم السيريال" />
                </UFormField>
              </div>
              <UFormField label="رقم الهاتف">
                <UInput v-model="resetForm.phone" dir="ltr" />
              </UFormField>
              <UFormField label="نسبة الضريبة VAT %">
                <UInput v-model.number="resetForm.vatPercent" type="number" step="0.5" min="0" max="30" class="font-mono-num" />
              </UFormField>
              <UFormField label="اسم الخزينة الرئيسية">
                <UInput v-model="resetForm.mainTreasuryName" />
              </UFormField>
              <UFormField label="الرصيد الافتتاحي بالدرج (ج.م)">
                <UInput v-model.number="resetForm.openingCashBalance" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
              <UFormField label="العنوان" class="sm:col-span-2">
                <UInput v-model="resetForm.address" />
              </UFormField>
              <UFormField label="تذييل الفاتورة" class="sm:col-span-2">
                <UInput v-model="resetForm.receiptFooter" />
              </UFormField>
              <div class="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input v-model="resetForm.requireLoginOnStart" type="checkbox" class="accent-emerald-600" />
                  <span>إلزام الدخول برمز PIN عند بدء التشغيل</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input v-model="resetForm.allowNegativeStock" type="checkbox" class="accent-emerald-600" />
                  <span>السماح بالبيع بالسالب</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input v-model="resetForm.autoPrintAfterSale" type="checkbox" class="accent-emerald-600" />
                  <span>طباعة تلقائية بعد البيع</span>
                </label>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t pt-3 dark:border-slate-800">
              <UFormField label="اسم المالك">
                <UInput v-model="resetForm.ownerName" placeholder="صاحب المحل" />
              </UFormField>
              <UFormField label="رمز PIN جديد للمالك (اختياري، 4-12 رقم)">
                <UInput v-model="resetForm.ownerPin" type="password" dir="ltr" placeholder="اتركه فارغاً للإبقاء على الحالي" class="font-mono-num" />
              </UFormField>
              <UFormField label="اكتب كلمة التأكيد (مسح أو RESET) *" class="sm:col-span-2">
                <UInput v-model="resetForm.confirmPhrase" placeholder="مسح" required />
              </UFormField>
            </div>

            <UAlert v-if="resetError" color="error" variant="soft" :title="resetError" />

            <div class="flex justify-end gap-2 pt-2">
              <UButton type="button" variant="outline" color="neutral" @click="resetModalOpen = false">إلغاء</UButton>
              <UButton
                type="submit"
                :color="resetForm.mode === 'empty_only' ? 'error' : 'primary'"
                :loading="busy"
              >
                {{ resetForm.mode === 'empty_only' ? 'تأكيد مسح البيانات (نسخة فارغة)' : 'تصفير النظام وبدء النسخة الجديدة' }}
              </UButton>
            </div>
          </form>
        </template>
      </UModal>
    </section>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  mode: 'reports' | 'settings';
}>();

const emit = defineEmits<{
  notify: [msg: string];
}>();

const { snapshot, currentUser, currentUserId, apiFetch, refresh, setAuthToken, showToast } = useTajirStore();

const busy = ref(false);
const reportTab = ref<'pnl' | 'abc' | 'whatif' | 'equity' | 'scheduled' | 'shift'>('pnl');
const reportPeriod = ref<'daily' | 'monthly' | 'yearly'>('monthly');
const reportData = ref<any>(null);
const loadingReports = ref(false);
const shiftSummary = ref<any>(null);

const reportSubTabs = [
  { id: 'pnl' as const, label: 'الأرباح والخسائر (P&L)' },
  { id: 'abc' as const, label: 'الأصناف الراكدة ABC' },
  { id: 'whatif' as const, label: 'محاكاة ماذا لو' },
  { id: 'equity' as const, label: 'الشركاء والمسحوبات' },
  { id: 'scheduled' as const, label: 'التقارير المجدولة' },
  { id: 'shift' as const, label: 'تقفيل الوردية (Z-Report)' },
];

const periodOptions = [
  { label: 'يومي', value: 'daily' },
  { label: 'شهري', value: 'monthly' },
  { label: 'سنوي', value: 'yearly' },
];

const prodProfitCols = [
  { accessorKey: 'productName', header: 'الصنف' },
  { accessorKey: 'qtySold', header: 'الكمية المباعة' },
  { accessorKey: 'revenue', header: 'الإيراد' },
  { accessorKey: 'historicalCost', header: 'التكلفة التاريخية' },
  { accessorKey: 'historicalProfit', header: 'الربح التاريخي' },
  { accessorKey: 'marginPercent', header: 'الهامش %' },
];

const abcCols = [
  { accessorKey: 'productName', header: 'الصنف' },
  { accessorKey: 'abcClass', header: 'فئة ABC' },
  { accessorKey: 'healthTag', header: 'الحالة' },
  { accessorKey: 'stockQty', header: 'الرصيد' },
  { accessorKey: 'qtySoldLast90d', header: 'مباع 90 يوم' },
  { accessorKey: 'stockCostValue', header: 'قيمة التكلفة' },
];

const whatIf = reactive({
  targetMarginPct: 22,
  volumeDeltaPct: 10,
  opExDeltaPct: 0,
});

const whatIfSim = computed(() => {
  const pnl = reportData.value?.profitLoss || {};
  const baseRev = Number(pnl.netSalesRevenue || 0);
  const baseNet = Number(pnl.netOperatingProfit || 0);
  const baseExp = Number(pnl.operatingExpensesTotal || 0);
  const simRev = baseRev * (1 + whatIf.volumeDeltaPct / 100);
  const simGross = simRev * (whatIf.targetMarginPct / 100);
  const simExp = baseExp * (1 + whatIf.opExDeltaPct / 100);
  const simNet = simGross - simExp;
  return {
    baseRev,
    baseNet,
    simRev,
    simNet,
    delta: simNet - baseNet,
  };
});

async function loadReports() {
  loadingReports.value = true;
  try {
    const [rep, shift] = await Promise.all([
      apiFetch(`/api/reports?period=${reportPeriod.value}`),
      apiFetch('/api/shifts/summary'),
    ]);
    reportData.value = rep;
    shiftSummary.value = shift;
  } finally {
    loadingReports.value = false;
  }
}

watch(
  () => props.mode,
  (m) => {
    if (m === 'reports') loadReports();
  },
  { immediate: true }
);

const partnerItems = computed(() =>
  (snapshot.value?.equityPartners || []).map((p: any) => ({ label: p.name, value: p.id }))
);
const drawingTypeItems = [
  { label: 'مسحوبات شريك', value: 'DRAW' },
  { label: 'تسوية أرباح', value: 'SETTLEMENT' },
  { label: 'زيادة رأس مال', value: 'CAPITAL_ADD' },
];
const drawingForm = reactive({
  partnerId: '',
  type: 'DRAW',
  amount: 0,
  notes: '',
});
const newPartner = reactive({
  name: '',
  capitalContribution: 0,
  profitSharePercent: 10,
});

watch(
  partnerItems,
  (items) => {
    if (!drawingForm.partnerId && items[0]) drawingForm.partnerId = items[0].value;
  },
  { immediate: true }
);

async function submitDrawing() {
  if (!drawingForm.partnerId || drawingForm.amount <= 0) return;
  busy.value = true;
  try {
    await apiFetch(`/api/equity-partners/${drawingForm.partnerId}/drawings`, {
      method: 'POST',
      body: drawingForm,
    });
    drawingForm.amount = 0;
    drawingForm.notes = '';
    await Promise.all([refresh(), loadReports()]);
    emit('notify', 'تم تسجيل حركة الشريك وتحديث الخزينة بنجاح');
  } finally {
    busy.value = false;
  }
}

async function submitNewPartner() {
  busy.value = true;
  try {
    await apiFetch('/api/equity-partners', { method: 'POST', body: newPartner });
    newPartner.name = '';
    await Promise.all([refresh(), loadReports()]);
    emit('notify', 'تمت إضافة الشريك بنجاح');
  } finally {
    busy.value = false;
  }
}

async function runScheduleNow(id: string) {
  busy.value = true;
  try {
    await apiFetch(`/api/scheduled-reports/${id}/run-now`, { method: 'POST' });
    await refresh();
    emit('notify', 'تم إصدار ملخص التقرير الدوري فوراً');
  } finally {
    busy.value = false;
  }
}

const shiftForm = reactive({
  openingFloat: 1000,
  actualCash: 0,
  notes: '',
});

const expectedShiftCash = computed(() => {
  const s = shiftSummary.value;
  if (!s) return shiftForm.openingFloat;
  return (
    shiftForm.openingFloat +
    Number(s.cashSales || 0) +
    Number(s.cashCollections || 0) -
    Number(s.cashReturns || 0) -
    Number(s.cashExpenses || 0) -
    Number(s.cashSupplierPayouts || 0) -
    Number(s.cashEquityDrawings || 0)
  );
});

async function submitShiftClose() {
  busy.value = true;
  try {
    await apiFetch('/api/shifts/close', { method: 'POST', body: shiftForm });
    await loadReports();
    emit('notify', 'تم إغلاق الوردية واعتماد تقرير Z-Report');
  } finally {
    busy.value = false;
  }
}

// Settings State
const settingsForm = reactive({
  storeName: '',
  activityId: 'grocery',
  phone: '',
  address: '',
  vatPercent: 0,
  receiptFooter: '',
  requireLoginOnStart: false,
  allowNegativeStock: false,
  loyaltyEnabled: true,
});

watch(
  () => snapshot.value?.settings,
  (s) => {
    if (!s) return;
    settingsForm.storeName = s.storeName || '';
    settingsForm.activityId = s.activityId || 'grocery';
    settingsForm.phone = s.phone || '';
    settingsForm.address = s.address || '';
    settingsForm.vatPercent = Number(s.vatPercent || 0);
    settingsForm.receiptFooter = s.receiptFooter || '';
    settingsForm.requireLoginOnStart = Boolean(s.requireLoginOnStart);
    settingsForm.allowNegativeStock = Boolean(s.allowNegativeStock);
    settingsForm.loyaltyEnabled = Boolean(s.loyaltyEnabled);
  },
  { immediate: true }
);

const activityItems = computed(() =>
  (snapshot.value?.activities || []).map((a: any) => ({ label: a.nameAr, value: a.id }))
);

const currentActivityLabel = computed(() => {
  const actId = snapshot.value?.settings?.activityId;
  return (
    snapshot.value?.activities?.find((a: any) => a.id === actId)?.nameAr ||
    snapshot.value?.settings?.customActivityName ||
    actId ||
    'غير محدد'
  );
});

async function saveSettings() {
  busy.value = true;
  try {
    await apiFetch('/api/settings', { method: 'POST', body: settingsForm });
    await refresh();
    emit('notify', 'تم حفظ إعدادات المنشأة والسياسات');
  } catch (err: any) {
    showToast(err?.data?.statusMessage || err?.data?.message || err?.message || 'تعذر حفظ الإعدادات', 'error');
  } finally {
    busy.value = false;
  }
}

const newStaff = reactive({ name: '', role: 'CASHIER', pin: '' });
const integrityMsg = ref<{ ok: boolean; text: string } | null>(null);

async function addStaff() {
  busy.value = true;
  try {
    await apiFetch('/api/security/staff', { method: 'POST', body: newStaff });
    newStaff.name = '';
    newStaff.pin = '';
    await refresh();
    emit('notify', 'تمت إضافة الموظف بنجاح');
  } finally {
    busy.value = false;
  }
}

async function toggleStaff(u: any) {
  await apiFetch(`/api/security/staff/${u.id}`, {
    method: 'PATCH',
    body: { active: !u.active },
  });
  await refresh();
  emit('notify', `تم تحديث حالة الموظف ${u.name}`);
}

async function checkIntegrity() {
  const res = await apiFetch('/api/security/integrity');
  integrityMsg.value = {
    ok: res.chainIntact,
    text: res.chainIntact
      ? `سلسلة الفواتير SHA-256 سليمة (${res.validInvoices} / ${res.totalInvoicesChecked})`
      : `تم اكتشاف خلل في ${res.brokenInvoiceIds.length} فواتير`,
  };
}

async function activateProLicense() {
  await apiFetch('/api/security/license/activate', {
    method: 'POST',
    body: { plan: 'PRO_COMMERCIAL', durationDays: 365, maxTerminals: 10 },
  });
  await refresh();
  emit('notify', 'تم تفعيل الترخيص السنوي الموثق');
}

// Desktop App (PWA) Install Helpers
const desktopGuideOpen = ref(false);
const isStandaloneApp = ref(false);
const deferredInstallPrompt = ref<any>(null);

onMounted(() => {
  if (typeof window === 'undefined') return;
  isStandaloneApp.value =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true;
  window.addEventListener('beforeinstallprompt', (e: any) => {
    e.preventDefault();
    deferredInstallPrompt.value = e;
  });
  window.addEventListener('appinstalled', () => {
    isStandaloneApp.value = true;
    deferredInstallPrompt.value = null;
  });
});

async function triggerPwaInstall() {
  if (!deferredInstallPrompt.value) {
    desktopGuideOpen.value = true;
    return;
  }
  await deferredInstallPrompt.value.prompt();
  const choice = await deferredInstallPrompt.value.userChoice;
  if (choice?.outcome === 'accepted') {
    isStandaloneApp.value = true;
    deferredInstallPrompt.value = null;
  }
}

// Empty Wipe & New Instance Setup Wizard
const resetModalOpen = ref(false);
const resetError = ref('');
const resetForm = reactive({
  mode: 'new_instance_setup' as 'empty_only' | 'new_instance_setup',
  storeName: '',
  activityId: 'grocery',
  useCustomActivity: false,
  customActivityName: '',
  customActivitySubtitle: '',
  customCategoriesText: '',
  customUnitsText: '',
  customAttributeLabel: '',
  phone: '',
  address: '',
  taxNumber: '',
  vatPercent: 0,
  receiptFooter: 'شكراً لتعاملكم معنا — أهلاً بكم دائماً',
  mainTreasuryName: 'الخزينة الرئيسية',
  openingCashBalance: 0,
  ownerName: 'صاحب المحل',
  ownerPin: '',
  requireLoginOnStart: true,
  allowNegativeStock: false,
  autoPrintAfterSale: true,
  confirmPhrase: '',
});

function openResetModal(mode: 'empty_only' | 'new_instance_setup') {
  resetForm.mode = mode;
  resetForm.storeName = mode === 'new_instance_setup' ? '' : snapshot.value?.settings?.storeName || '';
  resetForm.activityId = snapshot.value?.settings?.activityId || 'grocery';
  resetForm.useCustomActivity = false;
  resetForm.customActivityName = '';
  resetForm.customActivitySubtitle = '';
  resetForm.customCategoriesText = '';
  resetForm.customUnitsText = '';
  resetForm.customAttributeLabel = '';
  resetForm.ownerName = currentUser.value?.name || 'صاحب المحل';
  resetForm.ownerPin = '';
  resetForm.confirmPhrase = '';
  resetError.value = '';
  resetModalOpen.value = true;
}

async function submitResetDatabase() {
  if (resetForm.mode === 'new_instance_setup' && resetForm.useCustomActivity && !resetForm.customActivityName.trim()) {
    resetError.value = 'يرجى إدخال اسم النشاط التجاري المخصص.';
    return;
  }
  busy.value = true;
  resetError.value = '';
  try {
    const customCategories = resetForm.customCategoriesText
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const customUnits = resetForm.customUnitsText
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = {
      ...resetForm,
      activityId: resetForm.useCustomActivity ? 'custom' : resetForm.activityId,
      customActivityName: resetForm.useCustomActivity ? resetForm.customActivityName.trim() : '',
      customActivitySubtitle: resetForm.useCustomActivity ? resetForm.customActivitySubtitle.trim() : '',
      customCategories: resetForm.useCustomActivity ? customCategories : [],
      customUnits: resetForm.useCustomActivity ? customUnits : [],
      customAttributeLabel: resetForm.useCustomActivity ? resetForm.customAttributeLabel.trim() : '',
    };
    const res = await apiFetch<{ ok: boolean; token: string; user: any; mode: string }>(
      '/api/database/reset-empty',
      {
        method: 'POST',
        body: payload,
      }
    );
    if (res.token) setAuthToken(res.token);
    if (res.user?.id) currentUserId.value = res.user.id;
    resetModalOpen.value = false;
    await refresh();
    emit(
      'notify',
      resetForm.mode === 'empty_only'
        ? 'تم مسح جميع البيانات وإعادة قاعدة البيانات لنسخة فارغة.'
        : 'تم تصفير قاعدة البيانات وإنشاء النسخة الجديدة بنجاح.'
    );
  } catch (err: any) {
    resetError.value =
      err?.data?.statusMessage || err?.data?.message || err?.message || 'تعذر تنفيذ إعادة التهيئة';
  } finally {
    busy.value = false;
  }
}

function fmt(val: unknown): string {
  return Number(val || 0).toFixed(2);
}
</script>
