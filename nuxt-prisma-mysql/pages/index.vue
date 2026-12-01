<template>
  <div class="flex h-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    <!-- Floating Live Toast Notification (Always Visible Top-Center) -->
    <Transition name="fade">
      <div
        v-if="liveToast"
        class="no-print fixed top-4 left-1/2 z-[70] flex w-[92%] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-2xl backdrop-blur"
        :class="
          liveToast.variant === 'error'
            ? 'border-rose-300 bg-rose-50/95 text-rose-900 dark:border-rose-700 dark:bg-rose-950/95 dark:text-rose-100'
            : liveToast.variant === 'success'
              ? 'border-emerald-300 bg-emerald-50/95 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/95 dark:text-emerald-100'
              : 'border-sky-300 bg-sky-50/95 text-sky-900 dark:border-sky-700 dark:bg-sky-950/95 dark:text-sky-100'
        "
      >
        <div class="flex items-center gap-2">
          <UIcon
            :name="
              liveToast.variant === 'error'
                ? 'i-lucide-alert-circle'
                : liveToast.variant === 'success'
                  ? 'i-lucide-check-circle-2'
                  : 'i-lucide-info'
            "
            class="h-4 w-4 shrink-0"
          />
          <span>{{ liveToast.message }}</span>
        </div>
        <button
          type="button"
          class="rounded p-1 opacity-75 hover:opacity-100"
          aria-label="إغلاق الإشعار"
          @click="dismissToast"
        >
          <UIcon name="i-lucide-x" class="h-3.5 w-3.5" />
        </button>
      </div>
    </Transition>

    <!-- Lock Gate Screen when requireLoginOnStart = true and unauthenticated -->
    <div
      v-if="snapshot?.locked"
      class="flex flex-1 flex-col items-center justify-center p-6 text-center"
    >
      <UCard class="w-full max-w-md space-y-4">
        <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          <UIcon name="i-lucide-lock" class="h-6 w-6" />
        </div>
        <h1 class="text-lg font-extrabold">
          {{ snapshot?.settings?.storeName || 'تاجر برو' }}
        </h1>
        <p class="text-xs text-slate-500 dark:text-slate-400">
          تم تفعيل قفل الأمان عند بدء التشغيل. يرجى تسجيل الدخول برمز PIN الموظف أو صاحب المحل للمتابعة.
        </p>
        <div class="flex flex-wrap justify-center gap-2 pt-2">
          <UButton color="primary" icon="i-lucide-key-round" @click="openLoginModal('login')">
            تسجيل الدخول بالرمز السري (PIN)
          </UButton>
          <UButton variant="soft" color="neutral" icon="i-lucide-database" @click="openLoginModal('server')">
            سيرفر وقاعدة البيانات
          </UButton>
          <UButton variant="outline" color="neutral" icon="i-lucide-refresh-cw" @click="refresh">
            تحديث
          </UButton>
        </div>
      </UCard>
      <LoginServerModal v-model:open="loginModalOpen" :initial-tab="loginModalTab" />
    </div>

    <!-- Main Application Shell -->
    <template v-else>
      <!-- Desktop Top Menu Bar -->
      <header class="no-print flex h-11 items-center justify-between border-b border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-900">
        <div class="flex items-center gap-2">
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            :icon="sidebarVisible ? 'i-lucide-panel-right-close' : 'i-lucide-panel-right-open'"
            @click="sidebarVisible = !sidebarVisible"
          >
            {{ sidebarVisible ? 'إخفاء الجانبي' : 'إظهار الجانبي' }}
          </UButton>
          <span class="font-bold text-sm text-emerald-700 dark:text-emerald-400">
            تاجر برو — {{ snapshot?.settings?.storeName || 'نظام إدارة المحلات' }}
          </span>
          <UBadge v-if="activeActivityName" size="xs" color="neutral" variant="soft">
            {{ activeActivityName }}
          </UBadge>
        </div>

        <div class="flex items-center gap-2">
          <UBadge v-if="lowAlertTotal > 0" color="warning" variant="soft">
            نواقص: {{ lowAlertTotal }}
          </UBadge>
          <UButton size="xs" variant="ghost" color="neutral" icon="i-lucide-refresh-cw" :loading="loading" @click="refresh">
            تحديث
          </UButton>
          <UButton size="xs" variant="soft" color="neutral" icon="i-lucide-printer" @click="printPage">
            طباعة
          </UButton>
          <UButton size="xs" variant="soft" color="primary" icon="i-lucide-key-round" @click="openLoginModal('login')">
            {{ currentUser?.name || 'الدخول والخادم' }}
          </UButton>
        </div>
      </header>

      <div class="flex min-h-0 flex-1 overflow-hidden">
        <!-- Collapsible Desktop Sidebar -->
        <aside
          v-if="sidebarVisible"
          class="no-print flex w-56 shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
        >
          <nav class="space-y-1">
            <UButton
              v-for="tab in visibleTabs"
              :key="tab.id"
              block
              size="sm"
              class="justify-start"
              :variant="activeView === tab.id ? 'soft' : 'ghost'"
              :color="activeView === tab.id ? 'primary' : 'neutral'"
              :icon="tab.icon"
              @click="requestSwitchView(tab.id)"
            >
              {{ tab.label }}
            </UButton>
          </nav>

          <div class="mt-auto rounded-lg border border-slate-200 p-2.5 text-[11px] dark:border-slate-800">
            <div class="font-semibold text-slate-700 dark:text-slate-200">منصة التشغيل:</div>
            <div class="mt-1 text-slate-500 dark:text-slate-400">Nuxt + Prisma + MySQL</div>
          </div>
        </aside>

        <!-- Workspace Content -->
        <main class="flex-1 overflow-y-auto p-4 sm:p-5">
          <!-- Connection Error Banner -->
          <UAlert
            v-if="errorMsg"
            color="error"
            variant="soft"
            class="mb-4 no-print"
            :title="errorMsg"
            description="تأكد من إعداد متغير DATABASE_URL لخادم MySQL أو افتح إعدادات الخادم للربط."
          >
            <template #actions>
              <UButton size="xs" color="error" @click="openLoginModal('server')">فتح إعدادات السيرفر وقاعدة البيانات</UButton>
            </template>
          </UAlert>

          <!-- Empty Instance Pending Setup Banner -->
          <UAlert
            v-if="snapshot?.settings && snapshot.settings.setupCompleted === false"
            color="warning"
            variant="soft"
            class="mb-4 no-print"
            title="قاعدة البيانات حالياً في وضع النسخة الفارغة ولم يكتمل إعداد النشاط والبيانات الأساسية بعد"
            description="يمكنك الانتقال إلى الإعدادات لإنشاء نسخة متجر جديدة أو البدء مباشرة بإضافة أصنافك من المخزون."
          >
            <template #actions>
              <UButton size="xs" color="warning" @click="requestSwitchView('settings')">فتح إعدادات النسخة الجديدة</UButton>
            </template>
          </UAlert>

          <!-- Auto-Dismiss Saved Invoice Confirmation Banner -->
          <UAlert
            v-if="savedInvoiceBanner"
            color="success"
            variant="soft"
            class="mb-4 no-print"
            :title="savedInvoiceBanner"
            :close="{ color: 'neutral', variant: 'ghost', onClick: () => (savedInvoiceBanner = null) }"
          />

          <!-- 1. Dashboard View -->
          <section v-if="activeView === 'dashboard'" class="space-y-5">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <UCard>
                <div class="text-xs text-slate-500 dark:text-slate-400">مبيعات اليوم</div>
                <div class="mt-1 font-mono-num text-xl font-bold">{{ fmt(dashboard.todayRevenue) }} ج.م</div>
                <div class="mt-0.5 text-[11px] text-slate-400 font-mono-num">{{ dashboard.todayInvoiceCount || 0 }} فاتورة</div>
              </UCard>
              <UCard v-if="currentPermissions.view_profits_costs">
                <div class="text-xs text-slate-500 dark:text-slate-400">صافي ربح اليوم</div>
                <div class="mt-1 font-mono-num text-xl font-bold text-emerald-600 dark:text-emerald-400">{{ fmt(dashboard.todayProfit) }} ج.م</div>
                <div class="mt-0.5 text-[11px] text-slate-400 font-mono-num">بعد المصروفات: {{ fmt(dashboard.todayNetAfterExpenses) }}</div>
              </UCard>
              <UCard>
                <div class="text-xs text-slate-500 dark:text-slate-400">مصروفات اليوم</div>
                <div class="mt-1 font-mono-num text-xl font-bold text-amber-600 dark:text-amber-400">{{ fmt(dashboard.todayExpenses) }} ج.م</div>
                <div class="mt-0.5 text-[11px] text-slate-400 font-mono-num">الشهر: {{ fmt(dashboard.monthExpenses) }} ج.م</div>
              </UCard>
              <UCard>
                <div class="text-xs text-slate-500 dark:text-slate-400">إجمالي السيولة بالخزائن</div>
                <div class="mt-1 font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
                  {{ fmt(dashboard.totalTreasuriesLiquidity) }} ج.م
                </div>
                <div class="mt-0.5 text-[11px] text-slate-400 font-mono-num">الدرج النقدي: {{ fmt(dashboard.cashDrawerBalance) }}</div>
              </UCard>
            </div>

            <!-- Owner Anomaly Alerts -->
            <div v-if="(snapshot?.ownerAlerts || []).length > 0" class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UAlert
                v-for="al in snapshot.ownerAlerts"
                :key="al.id"
                :color="al.severity === 'danger' ? 'error' : al.severity === 'warning' ? 'warning' : 'info'"
                variant="soft"
                :title="`${al.title}${al.metricValue ? ' (' + al.metricValue + ')' : ''}`"
                :description="al.message"
              />
            </div>

            <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <!-- Low Stock & Expiring Batches -->
              <UCard class="lg:col-span-6">
                <template #header>
                  <div class="flex items-center justify-between">
                    <span class="font-bold text-sm">نواقص وحد الطلب وتنبيهات المخزون</span>
                    <UBadge color="warning" variant="soft">{{ lowAlertTotal }}</UBadge>
                  </div>
                </template>
                <UTable :data="lowStockRows" :columns="lowStockColumns" />

                <div v-if="expiringBatches.length > 0" class="mt-4 border-t pt-3 text-xs space-y-1.5 dark:border-slate-800">
                  <div class="font-bold text-amber-600 dark:text-amber-400">تشغيلات تقترب صلاحيتها من الانتهاء (30 يوم):</div>
                  <div v-for="b in expiringBatches" :key="b.id" class="flex justify-between font-mono-num">
                    <span>{{ b.productName }} ({{ b.batchCode }})</span>
                    <span>متبقي: {{ b.qty }} · {{ b.expiryDate ? new Date(b.expiryDate).toLocaleDateString('ar-EG') : '-' }}</span>
                  </div>
                </div>
              </UCard>

              <!-- Auto-Reorder Suggestions Grouped by Supplier -->
              <UCard class="lg:col-span-6">
                <template #header>
                  <div class="font-bold text-sm">اقتراحات إعادة الطلب التلقائية حسب المورد</div>
                </template>
                <div v-if="(snapshot?.reorderSuggestions || []).length === 0" class="text-xs text-slate-500 dark:text-slate-400">
                  جميع الأصناف فوق حد الأمان حالياً.
                </div>
                <div v-else class="space-y-3 text-xs">
                  <div
                    v-for="grp in snapshot.reorderSuggestions"
                    :key="grp.supplierId"
                    class="rounded-lg border p-3 dark:border-slate-800 space-y-1.5"
                  >
                    <div class="flex items-center justify-between font-bold">
                      <span>{{ grp.supplierName }}</span>
                      <span class="font-mono-num text-emerald-600 dark:text-emerald-400">تكلفة متوقعة: {{ fmt(grp.totalEstimatedCost) }} ج.م</span>
                    </div>
                    <div v-for="it in grp.items" :key="it.productId" class="flex justify-between text-slate-500 dark:text-slate-400 font-mono-num">
                      <span>{{ it.productName }} (حالي: {{ it.currentStock }})</span>
                      <span>مقترح طلب: +{{ it.suggestedQty }} {{ it.unit }}</span>
                    </div>
                  </div>
                </div>
              </UCard>
            </div>
          </section>

          <!-- 2. POS View -->
          <section v-if="activeView === 'pos'" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div class="lg:col-span-7 space-y-3">
              <div class="flex flex-wrap gap-2">
                <UInput
                  v-model="posSearch"
                  icon="i-lucide-search"
                  placeholder="ابحث بالاسم أو امسح الباركود واضغط Enter..."
                  class="flex-1 min-w-[200px]"
                  @keydown.enter.prevent="handleBarcodeEnter"
                />
                <USelectMenu
                  v-model="posPriceTier"
                  :items="priceTierItems"
                  value-key="value"
                  label-key="label"
                  class="w-36"
                  @update:model-value="syncCartTierPrices"
                />
                <UButton
                  size="xs"
                  color="primary"
                  variant="soft"
                  icon="i-lucide-package-plus"
                  @click="openQuickProduct('pos')"
                >
                  صنف سريع
                </UButton>
              </div>

              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <UCard
                  v-for="p in filteredPosProducts"
                  :key="p.id"
                  class="cursor-pointer transition hover:ring-1 hover:ring-emerald-500"
                  @click="addToCart(p)"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div>
                      <div class="font-bold text-sm text-slate-900 dark:text-slate-100">{{ p.name }}</div>
                      <div class="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        {{ p.sku }} · متاح: {{ p.stockQty }} {{ p.unit }}
                      </div>
                    </div>
                    <div class="text-left font-mono-num">
                      <div class="font-bold text-emerald-600 dark:text-emerald-400">{{ effectiveUnitPrice(p, posPriceTier).toFixed(2) }} ج.م</div>
                      <div v-if="posPriceTier !== 'RETAIL'" class="text-[10px] text-slate-400">
                        قطاعي: {{ p.salePrice }}
                      </div>
                    </div>
                  </div>
                </UCard>
              </div>
            </div>

            <div class="lg:col-span-5">
              <UCard>
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="font-bold text-sm">
                        {{ editingInvoiceId ? `تعديل الفاتورة ${editingInvoiceNumber}` : 'سلة الكاشير' }}
                      </span>
                      <UBadge v-if="editingInvoiceId" size="xs" color="warning" variant="soft">وضع التعديل</UBadge>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <UButton
                        v-if="editingInvoiceId"
                        size="xs"
                        variant="outline"
                        color="neutral"
                        @click="requestCancelPosEdit"
                      >
                        إلغاء التعديل
                      </UButton>
                      <UButton
                        v-if="cart.length > 0 || isPosDirty"
                        size="xs"
                        variant="ghost"
                        color="error"
                        @click="requestClearCart"
                      >
                        تفريغ
                      </UButton>
                    </div>
                  </div>
                </template>

                <div class="space-y-3 text-xs">
                  <!-- POS Error Banner + Scroll Anchor -->
                  <div ref="posErrRef">
                    <UAlert
                      v-if="posError"
                      color="error"
                      variant="soft"
                      :title="posError"
                      :close="{ color: 'neutral', variant: 'ghost', onClick: () => (posError = null) }"
                    />
                  </div>

                  <!-- Customer Selection + Quick Add Customer -->
                  <UFormField label="العميل">
                    <div class="flex items-center gap-1.5">
                      <USelectMenu
                        v-model="selectedCustomerId"
                        :items="customerSelectItems"
                        value-key="value"
                        label-key="label"
                        class="flex-1"
                        @update:model-value="onSelectCustomer"
                      />
                      <UButton
                        size="xs"
                        color="primary"
                        variant="soft"
                        icon="i-lucide-user-plus"
                        title="إضافة عميل جديد سريع"
                        @click="quickCustomerOpen = true"
                      >
                        جديد
                      </UButton>
                    </div>
                  </UFormField>

                  <div
                    v-if="selectedCustomer"
                    class="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-100 px-2.5 py-1.5 text-[11px] dark:bg-slate-800 dark:text-slate-200 font-mono-num"
                  >
                    <span>نقاط الولاء: {{ selectedCustomer.loyaltyPoints }}</span>
                    <span>رصيد دائن: {{ fmt(selectedCustomer.storeCreditBalance) }} ج.م</span>
                    <span>آجل حالي: {{ fmt(selectedCustomer.balanceDue) }}</span>
                  </div>

                  <!-- Cart Lines -->
                  <div v-if="cart.length === 0" class="py-6 text-center text-slate-400 dark:text-slate-500">
                    اختر أصنافاً من القائمة لإضافتها إلى الفاتورة
                  </div>
                  <div v-else class="max-h-60 space-y-2 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    <div v-for="(line, idx) in cart" :key="line.product.id" class="pt-2 space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-bold text-slate-900 dark:text-slate-100">{{ line.product.name }}</span>
                        <div class="flex items-center gap-1">
                          <UButton size="xs" variant="outline" color="neutral" @click="adjustCartQty(idx, -1)">-</UButton>
                          <span class="w-8 text-center font-mono-num font-bold">{{ line.quantity }}</span>
                          <UButton size="xs" variant="outline" color="neutral" @click="adjustCartQty(idx, 1)">+</UButton>
                          <UButton size="xs" variant="ghost" color="error" icon="i-lucide-x" @click="cart.splice(idx, 1)" />
                        </div>
                      </div>
                      <div class="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                        <span>السعر: {{ line.unitPrice.toFixed(2) }}</span>
                        <div class="flex items-center gap-1">
                          <span>خصم بند:</span>
                          <UInput v-model.number="line.discountAmount" type="number" min="0" step="0.5" size="xs" class="w-16" />
                        </div>
                        <span class="font-bold text-slate-800 dark:text-slate-200">
                          {{ Math.max(0, line.unitPrice * line.quantity - line.discountAmount).toFixed(2) }} ج.م
                        </span>
                      </div>
                    </div>
                  </div>

                  <!-- Discounts, Loyalty, Store Credit -->
                  <div class="grid grid-cols-2 gap-2 border-t pt-2 dark:border-slate-800">
                    <UFormField label="خصم إضافي على الفاتورة">
                      <UInput v-model.number="invoiceDiscount" type="number" min="0" step="1" class="font-mono-num" />
                    </UFormField>
                    <UFormField v-if="selectedCustomer && snapshot?.settings?.loyaltyEnabled" label="استبدال نقاط ولاء">
                      <UInput
                        v-model.number="redeemPoints"
                        type="number"
                        min="0"
                        :max="selectedCustomer.loyaltyPoints"
                        class="font-mono-num"
                      />
                    </UFormField>
                    <UFormField v-if="selectedCustomer && selectedCustomer.storeCreditBalance > 0" label="استخدام رصيد دائن">
                      <UInput
                        v-model.number="useStoreCredit"
                        type="number"
                        min="0"
                        :max="selectedCustomer.storeCreditBalance"
                        step="0.5"
                        class="font-mono-num"
                      />
                    </UFormField>
                  </div>

                  <label class="flex items-center gap-2 cursor-pointer">
                    <input v-model="applyPromotions" type="checkbox" class="accent-emerald-600" />
                    <span>تطبيق العروض الترويجية التلقائية الفعّالة</span>
                  </label>

                  <!-- Payment Method + Split Modal Button -->
                  <div class="space-y-2 border-t pt-2 dark:border-slate-800">
                    <div class="flex items-end gap-2">
                      <UFormField label="طريقة السداد" class="flex-1">
                        <USelectMenu
                          v-model="paymentMethod"
                          :items="availablePaymentMethods"
                          value-key="value"
                          label-key="label"
                          @update:model-value="onPaymentMethodChange"
                        />
                      </UFormField>
                      <UButton
                        size="xs"
                        variant="soft"
                        color="primary"
                        icon="i-lucide-split"
                        @click="openSplitModal"
                      >
                        تقسيم الدفع
                      </UButton>
                    </div>

                    <UInput
                      v-if="paymentMethod !== 'CASH' && paymentMethod !== 'CREDIT' && paymentMethod !== 'SPLIT'"
                      v-model="paymentRef"
                      placeholder="رقم مرجع التحويل / الإيصال"
                      dir="ltr"
                    />

                    <!-- Paid Amount + Change / Auto-Credit Split -->
                    <div v-if="paymentMethod !== 'CREDIT' && paymentMethod !== 'SPLIT'" class="grid grid-cols-2 gap-2 items-end">
                      <UFormField label="المدفوع فعلياً (ج.م)">
                        <UInput
                          :model-value="effectivePaidAmount"
                          type="number"
                          min="0"
                          step="0.5"
                          class="font-mono-num"
                          @update:model-value="onPaidAmountInput"
                        />
                      </UFormField>
                      <div class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900 font-mono-num text-[11px]">
                        <div v-if="posShortfall > 0.009">
                          <span class="text-amber-600 dark:text-amber-400 font-bold">
                            {{ selectedCustomer ? 'آجل تلقائي:' : 'عجز نقدي:' }} {{ posShortfall.toFixed(2) }} ج.م
                          </span>
                        </div>
                        <div v-else>
                          <span class="text-emerald-600 dark:text-emerald-400 font-bold">
                            الباقي للعميل: {{ posChangeAmount.toFixed(2) }} ج.م
                          </span>
                        </div>
                      </div>
                    </div>

                    <!-- Walk-in Cash Small Change Discount (خصم الفكة فقط <= 10) -->
                    <div
                      v-if="!selectedCustomer && paymentMethod !== 'SPLIT' && posShortfall > 0.009"
                      class="rounded-lg border border-amber-300 bg-amber-50 p-2.5 dark:border-amber-800 dark:bg-amber-950/40 space-y-2"
                    >
                      <div class="text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                        العميل النقدي السريع لا يدعم ترك متبقي آجل ({{ posShortfall.toFixed(2) }} ج.م).
                      </div>
                      <div v-if="posShortfall <= 10" class="flex items-center justify-between gap-2">
                        <span class="text-[11px] text-amber-700 dark:text-amber-300">يمكنك تسوية الفارق كخصم فكة:</span>
                        <UButton size="xs" color="warning" @click="applyChangeDiscount">
                          خصم الفكة فقط (-{{ posShortfall.toFixed(2) }} ج.م)
                        </UButton>
                      </div>
                    </div>

                    <!-- Registered Customer Credit Remainder Chip + Due Date -->
                    <div
                      v-if="selectedCustomer && posCreditPortion > 0.009"
                      class="rounded-lg border border-sky-200 bg-sky-50 p-2.5 dark:border-sky-900/60 dark:bg-sky-950/30 space-y-2"
                    >
                      <div class="flex items-center justify-between text-[11px] font-bold text-sky-800 dark:text-sky-200 font-mono-num">
                        <span>المتبقي آجل على حساب {{ selectedCustomer.name }}:</span>
                        <span>{{ posCreditPortion.toFixed(2) }} ج.م</span>
                      </div>
                      <UFormField label="تاريخ استحقاق الآجل (اختياري)">
                        <UInput v-model="posDueDate" type="date" size="xs" dir="ltr" />
                      </UFormField>
                    </div>

                    <!-- Split Summary Preview -->
                    <div
                      v-if="paymentMethod === 'SPLIT'"
                      class="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 space-y-1 text-[11px]"
                    >
                      <div class="flex items-center justify-between font-bold">
                        <span>توزيع الدفع المختلط ({{ splitAllocations.length }} دفعات)</span>
                        <UButton size="xs" variant="link" color="primary" @click="openSplitModal">تعديل التوزيع</UButton>
                      </div>
                      <div v-for="(al, idx) in splitAllocations" :key="idx" class="flex justify-between font-mono-num text-slate-600 dark:text-slate-300">
                        <span>{{ splitMethodLabel(al.method) }}</span>
                        <span>{{ Number(al.amount || 0).toFixed(2) }} ج.م</span>
                      </div>
                    </div>

                    <UInput v-model="posNotes" placeholder="ملاحظات الفاتورة (اختياري)..." />
                  </div>

                  <!-- Summary -->
                  <div class="space-y-1 border-t pt-2 dark:border-slate-800 font-mono-num">
                    <div class="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>المجموع قبل الخصم:</span>
                      <span>{{ cartSubtotal.toFixed(2) }} ج.م</span>
                    </div>
                    <div v-if="estimatedPromoDiscount > 0" class="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>خصم العروض المتوقع:</span>
                      <span>-{{ estimatedPromoDiscount.toFixed(2) }} ج.م</span>
                    </div>
                    <div v-if="estimatedVat > 0" class="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>ضريبة VAT ({{ snapshot?.settings?.vatPercent || 0 }}%):</span>
                      <span>{{ estimatedVat.toFixed(2) }} ج.م</span>
                    </div>
                    <div class="flex items-center justify-between pt-1 text-base font-bold">
                      <span>الصافي للدفع:</span>
                      <span class="text-emerald-600 dark:text-emerald-400">{{ estimatedGrandTotal.toFixed(2) }} ج.م</span>
                    </div>
                  </div>

                  <div class="grid grid-cols-2 gap-2">
                    <UButton
                      color="primary"
                      :disabled="cart.length === 0"
                      :loading="busy"
                      @click="submitCheckout"
                    >
                      {{ editingInvoiceId ? 'حفظ تعديلات الفاتورة' : 'إتمام البيع' }}
                    </UButton>
                    <UButton
                      variant="outline"
                      color="neutral"
                      :disabled="cart.length === 0 || Boolean(editingInvoiceId)"
                      :loading="busy"
                      @click="saveAsQuotation"
                    >
                      حفظ كعرض سعر
                    </UButton>
                  </div>
                </div>
              </UCard>
            </div>
          </section>

          <!-- 3. Quotations View -->
          <section v-if="activeView === 'quotations'" class="space-y-4">
            <UCard>
              <template #header><div class="font-bold text-sm">عروض الأسعار المحفوظة</div></template>
              <div v-if="(snapshot?.quotations || []).length === 0" class="text-xs text-slate-500 dark:text-slate-400">
                لا توجد عروض أسعار حالياً. يمكنك حفظ أي سلة كعرض سعر من نقطة البيع.
              </div>
              <div v-else class="space-y-2.5 text-xs">
                <div
                  v-for="q in snapshot.quotations"
                  :key="q.id"
                  class="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 dark:border-slate-800"
                >
                  <div>
                    <div class="font-mono-num font-bold">
                      {{ q.quotationNumber }} — {{ q.customerName }}
                      <UBadge size="xs" :color="q.status === 'ACTIVE' ? 'primary' : q.status === 'CONVERTED' ? 'success' : 'neutral'" variant="soft" class="mr-1">
                        {{ q.status }}
                      </UBadge>
                    </div>
                    <div class="text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                      الإجمالي: {{ fmt(q.grandTotal) }} ج.م · عدد البنود: {{ q.items?.length || 0 }}
                    </div>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <UButton
                      v-if="q.status === 'ACTIVE'"
                      size="xs"
                      color="primary"
                      @click="requestLoadQuotation(q)"
                    >
                      تحويل إلى الكاشير
                    </UButton>
                    <UButton
                      v-if="q.status === 'ACTIVE'"
                      size="xs"
                      variant="outline"
                      color="warning"
                      @click="cancelQuotation(q.id)"
                    >
                      إلغاء
                    </UButton>
                    <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="deleteQuotation(q.id)" />
                  </div>
                </div>
              </div>
            </UCard>
          </section>

          <!-- 4. Inventory, Batches (FEFO) & Promotions -->
          <section v-if="activeView === 'inventory'" class="space-y-5">
            <div class="flex flex-wrap gap-1.5">
              <UButton
                size="xs"
                :variant="invSubTab === 'products' ? 'solid' : 'outline'"
                :color="invSubTab === 'products' ? 'primary' : 'neutral'"
                @click="invSubTab = 'products'"
              >
                الأصناف والمستويات السعرية
              </UButton>
              <UButton
                size="xs"
                :variant="invSubTab === 'batches' ? 'solid' : 'outline'"
                :color="invSubTab === 'batches' ? 'primary' : 'neutral'"
                @click="invSubTab = 'batches'"
              >
                التشغيلات والصلاحية (FEFO)
              </UButton>
              <UButton
                size="xs"
                :variant="invSubTab === 'promotions' ? 'solid' : 'outline'"
                :color="invSubTab === 'promotions' ? 'primary' : 'neutral'"
                @click="invSubTab = 'promotions'"
              >
                العروض والخصومات التلقائية
              </UButton>
            </div>

            <!-- Products Sub-tab -->
            <div v-if="invSubTab === 'products'" class="space-y-4">
              <UCard>
                <template #header><div class="font-bold text-sm">إضافة صنف جديد (قطاعي / نص جملة / جملة)</div></template>
                <form class="grid grid-cols-1 gap-2 sm:grid-cols-4 text-xs" @submit.prevent="createProduct">
                  <UInput v-model="newProd.name" placeholder="اسم الصنف *" required />
                  <UInput v-model="newProd.sku" placeholder="كود SKU *" dir="ltr" required />
                  <UInput v-model="newProd.barcode" placeholder="الباركود *" dir="ltr" required />
                  <UInput v-model="newProd.category" placeholder="التصنيف" required />
                  <UInput v-model="newProd.unit" placeholder="الوحدة (قطعة/كجم)" required />
                  <UInput v-model.number="newProd.costPrice" type="number" step="0.01" placeholder="سعر التكلفة *" required />
                  <UInput v-model.number="newProd.salePrice" type="number" step="0.01" placeholder="سعر القطاعي *" required />
                  <UInput v-model.number="newProd.halfWholesalePrice" type="number" step="0.01" placeholder="سعر نص جملة" />
                  <UInput v-model.number="newProd.wholesalePrice" type="number" step="0.01" placeholder="سعر الجملة" />
                  <UInput v-model.number="newProd.stockQty" type="number" step="0.01" placeholder="الرصيد الافتتاحي" required />
                  <UInput v-model.number="newProd.minStockAlert" type="number" step="1" placeholder="حد الطلب" />
                  <UButton type="submit" color="primary" :loading="busy">إضافة الصنف</UButton>
                </form>
              </UCard>

              <UCard>
                <template #header>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-bold text-sm">قائمة الأصناف والتحكم الفوري (اضغط بالزر الأيمن للقائمة السريعة)</span>
                    <div class="flex flex-wrap items-center gap-2">
                      <UButton
                        v-if="currentPermissions.manage_data_xlsx !== false"
                        size="xs"
                        color="primary"
                        variant="soft"
                        icon="i-lucide-file-spreadsheet"
                        @click="importModalOpen = true"
                      >
                        استيراد وتخصيص (CSV / Excel)
                      </UButton>
                      <UInput v-model="invFilter" icon="i-lucide-search" placeholder="تصفية بالاسم أو الكود..." class="w-64" />
                    </div>
                  </div>
                </template>
                <div class="space-y-2 text-xs">
                  <div
                    v-for="p in filteredInventory"
                    :key="p.id"
                    class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900/70"
                    @contextmenu.prevent="openProductMenu($event, p)"
                  >
                    <div>
                      <div class="font-bold">{{ p.name }} <span class="text-slate-400 font-mono-num">({{ p.sku }})</span></div>
                      <div class="text-slate-500 dark:text-slate-400 font-mono-num">
                        قطاعي: {{ fmt(p.salePrice) }} · نص جملة: {{ fmt(p.halfWholesalePrice) }} · جملة: {{ fmt(p.wholesalePrice) }} · تكلفة: {{ fmt(p.costPrice) }}
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5 font-mono-num">
                      <UBadge :color="p.stockQty <= p.minStockAlert ? 'warning' : 'success'" variant="soft">
                        الرصيد: {{ p.stockQty }} {{ p.unit }}
                      </UBadge>
                      <UButton size="xs" variant="outline" color="neutral" @click="adjustProductStock(p, 1)">+1</UButton>
                      <UButton size="xs" variant="outline" color="neutral" @click="adjustProductStock(p, -1)">-1</UButton>
                      <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="deleteProduct(p.id)" />
                    </div>
                  </div>
                </div>
              </UCard>
            </div>

            <!-- Batches FEFO Sub-tab -->
            <div v-if="invSubTab === 'batches'" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <UCard class="lg:col-span-5">
                <template #header><div class="font-bold text-sm">إضافة تشغيلة جديدة (تاريخ صلاحية)</div></template>
                <form class="space-y-2.5 text-xs" @submit.prevent="createBatch">
                  <UFormField label="الصنف">
                    <USelectMenu v-model="batchForm.productId" :items="productSelectItems" value-key="value" label-key="label" />
                  </UFormField>
                  <UFormField label="رقم التشغيلة">
                    <UInput v-model="batchForm.batchCode" placeholder="B-2026-01" dir="ltr" required />
                  </UFormField>
                  <div class="grid grid-cols-2 gap-2">
                    <UFormField label="الكمية">
                      <UInput v-model.number="batchForm.qty" type="number" step="0.01" min="0.01" required />
                    </UFormField>
                    <UFormField label="تاريخ الانتهاء">
                      <UInput v-model="batchForm.expiryDate" type="date" dir="ltr" />
                    </UFormField>
                  </div>
                  <UButton type="submit" color="primary" block :loading="busy">تسجيل التشغيلة وزيادة المخزون</UButton>
                </form>
              </UCard>

              <UCard class="lg:col-span-7">
                <template #header><div class="font-bold text-sm">التشغيلات المسجلة (مرتبة حسب الأقرب انتهاءً FEFO)</div></template>
                <div class="space-y-2 text-xs">
                  <div
                    v-for="b in snapshot?.batches || []"
                    :key="b.id"
                    class="flex items-center justify-between rounded-lg border p-2.5 dark:border-slate-800"
                  >
                    <div>
                      <div class="font-bold">{{ b.productName }} — <span class="font-mono-num">{{ b.batchCode }}</span></div>
                      <div class="font-mono-num text-slate-500 dark:text-slate-400">
                        الكمية المتبقية: {{ b.qty }} · الانتهاء: {{ b.expiryDate ? new Date(b.expiryDate).toLocaleDateString('ar-EG') : 'مفتوحة' }}
                      </div>
                    </div>
                    <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="deleteBatch(b.id)" />
                  </div>
                </div>
              </UCard>
            </div>

            <!-- Promotions Sub-tab -->
            <div v-if="invSubTab === 'promotions'" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <UCard class="lg:col-span-5">
                <template #header><div class="font-bold text-sm">إنشاء عرض ترويجي تلقائي</div></template>
                <form class="space-y-2.5 text-xs" @submit.prevent="createPromotion">
                  <UFormField label="اسم العرض">
                    <UInput v-model="promoForm.name" placeholder="خصم 5% فوق 1000 ج.م" required />
                  </UFormField>
                  <div class="grid grid-cols-2 gap-2">
                    <UFormField label="نوع الخصم">
                      <USelectMenu
                        v-model="promoForm.ruleType"
                        :items="[{ label: 'نسبة مئوية %', value: 'PERCENT' }, { label: 'مبلغ ثابت ج.م', value: 'FIXED' }]"
                        value-key="value"
                        label-key="label"
                      />
                    </UFormField>
                    <UFormField label="القيمة">
                      <UInput v-model.number="promoForm.value" type="number" step="0.5" min="0" required />
                    </UFormField>
                    <UFormField label="حد أدنى للفاتورة">
                      <UInput v-model.number="promoForm.minSubtotal" type="number" step="10" min="0" />
                    </UFormField>
                    <UFormField label="حد أدنى للكمية">
                      <UInput v-model.number="promoForm.minQty" type="number" step="1" min="0" />
                    </UFormField>
                  </div>
                  <UButton type="submit" color="primary" block :loading="busy">تفعيل العرض</UButton>
                </form>
              </UCard>

              <UCard class="lg:col-span-7">
                <template #header><div class="font-bold text-sm">العروض المسجلة</div></template>
                <div class="space-y-2 text-xs">
                  <div
                    v-for="pr in snapshot?.promotions || []"
                    :key="pr.id"
                    class="flex items-center justify-between rounded-lg border p-2.5 dark:border-slate-800"
                  >
                    <div>
                      <div class="font-bold">{{ pr.name }}</div>
                      <div class="font-mono-num text-slate-500 dark:text-slate-400">
                        {{ pr.ruleType === 'PERCENT' ? pr.value + '%' : pr.value + ' ج.م' }} · حد أدنى: {{ pr.minSubtotal }} ج.م
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <UButton size="xs" :color="pr.active ? 'success' : 'neutral'" variant="soft" @click="togglePromo(pr)">
                        {{ pr.active ? 'نشط' : 'متوقف' }}
                      </UButton>
                      <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="deletePromo(pr.id)" />
                    </div>
                  </div>
                </div>
              </UCard>
            </div>
          </section>

          <!-- 5. Purchases View -->
          <section v-if="activeView === 'purchases'" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <UCard class="lg:col-span-6">
              <template #header>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="font-bold text-sm">
                      {{ editingPurchaseId ? `تعديل فاتورة مشتريات ${editingPurchaseNumber}` : 'تسجيل فاتورة مشتريات وتوريد للمخزون' }}
                    </span>
                    <UBadge v-if="editingPurchaseId" size="xs" color="warning" variant="soft">وضع التعديل</UBadge>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <UButton size="xs" variant="soft" color="primary" icon="i-lucide-package-plus" @click="openQuickProduct('purchase')">
                      صنف سريع
                    </UButton>
                    <UButton v-if="editingPurchaseId || isPoDirty" size="xs" variant="outline" color="neutral" @click="requestResetPo">
                      جديد / تفريغ
                    </UButton>
                  </div>
                </div>
              </template>
              <form class="space-y-3 text-xs" @submit.prevent="submitPurchase">
                <div ref="poErrRef">
                  <UAlert
                    v-if="poError"
                    color="error"
                    variant="soft"
                    :title="poError"
                    :close="{ color: 'neutral', variant: 'ghost', onClick: () => (poError = null) }"
                  />
                </div>

                <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <UFormField label="المورد">
                    <div class="flex items-center gap-1.5">
                      <USelectMenu v-model="poForm.supplierId" :items="supplierSelectItems" value-key="value" label-key="label" class="flex-1" />
                      <UButton size="xs" color="primary" variant="soft" icon="i-lucide-user-plus" @click="quickSupplierOpen = true">
                        جديد
                      </UButton>
                    </div>
                  </UFormField>
                  <UFormField label="طريقة الدفع للمورد">
                    <USelectMenu v-model="poForm.paymentSource" :items="poPaymentSources" value-key="value" label-key="label" />
                  </UFormField>
                  <UFormField label="الخزينة">
                    <USelectMenu v-model="poForm.treasuryId" :items="treasurySelectItems" value-key="value" label-key="label" />
                  </UFormField>
                  <UFormField label="المبلغ المدفوع الآن">
                    <UInput v-model.number="poForm.paidAmount" type="number" step="0.01" min="0" class="font-mono-num" />
                  </UFormField>
                  <UFormField label="رقم فاتورة المورد (مرجع)">
                    <UInput v-model="poForm.supplierInvoiceRef" placeholder="اختياري..." dir="ltr" />
                  </UFormField>
                  <UFormField label="ملاحظات">
                    <UInput v-model="poForm.notes" placeholder="ملاحظات التوريد..." />
                  </UFormField>
                </div>

                <div class="space-y-2 rounded-lg border p-2.5 dark:border-slate-800">
                  <div class="flex items-center justify-between font-bold">
                    <span>بنود فاتورة الشراء</span>
                    <UButton size="xs" variant="soft" @click="addPoLine">+ إضافة صنف</UButton>
                  </div>
                  <div v-for="(line, lIdx) in poForm.items" :key="lIdx" class="grid grid-cols-12 gap-1.5 items-center border-b pb-2 dark:border-slate-800">
                    <USelectMenu
                      v-model="line.productId"
                      :items="productSelectItems"
                      value-key="value"
                      label-key="label"
                      class="col-span-5"
                    />
                    <UInput v-model.number="line.quantity" type="number" min="0.01" step="0.01" placeholder="الكمية" class="col-span-2 font-mono-num" />
                    <UInput v-model.number="line.unitCost" type="number" min="0" step="0.01" placeholder="التكلفة" class="col-span-2 font-mono-num" />
                    <UInput v-model="line.batchCode" placeholder="تشغيلة" class="col-span-2 font-mono-num" />
                    <UButton
                      v-if="poForm.items.length > 1"
                      size="xs"
                      variant="ghost"
                      color="error"
                      icon="i-lucide-trash-2"
                      class="col-span-1"
                      @click="poForm.items.splice(lIdx, 1)"
                    />
                  </div>
                </div>

                <div class="flex items-center justify-between font-bold font-mono-num">
                  <span>إجمالي فاتورة التوريد:</span>
                  <span class="text-emerald-600 dark:text-emerald-400">{{ poGrandTotal.toFixed(2) }} ج.م</span>
                </div>
                <UButton type="submit" block color="primary" :loading="busy">
                  {{ editingPurchaseId ? 'حفظ تعديلات فاتورة المشتريات' : 'اعتماد التوريد وتحديث التكلفة المرجحة' }}
                </UButton>
              </form>
            </UCard>

            <UCard class="lg:col-span-6">
              <template #header><div class="font-bold text-sm">سجل فواتير المشتريات ومرتجعات الموردين</div></template>
              <div class="space-y-2.5 text-xs">
                <div
                  v-for="po in snapshot?.purchases || []"
                  :key="po.id"
                  class="rounded-lg border border-slate-200 p-3 dark:border-slate-700 space-y-2 hover:bg-slate-50 dark:hover:bg-slate-900/70"
                  @contextmenu.prevent="openPurchaseMenu($event, po)"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div class="font-mono-num font-bold">{{ po.purchaseNumber }} — {{ po.supplierName }}</div>
                      <div class="text-slate-500 dark:text-slate-400 font-mono-num">
                        الإجمالي: {{ fmt(po.grandTotal) }} · المدفوع: {{ fmt(po.paidAmount) }} · متبقي: {{ fmt(po.remainingDebt) }}
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <UButton
                        v-if="Number(po.returnedTotal || 0) === 0"
                        size="xs"
                        color="primary"
                        variant="soft"
                        icon="i-lucide-pencil"
                        @click="requestEditPurchase(po)"
                      >
                        تعديل
                      </UButton>
                      <UButton
                        v-if="po.returnedTotal < po.grandTotal"
                        size="xs"
                        color="warning"
                        variant="soft"
                        :loading="busy"
                        @click="returnFullPurchase(po)"
                      >
                        إرجاع للمورد
                      </UButton>
                    </div>
                  </div>
                </div>
              </div>
            </UCard>
          </section>

          <!-- 6. Invoices Master-Detail View -->
          <section v-if="activeView === 'invoices'" class="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div class="no-print lg:col-span-5 space-y-3">
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <UInput v-model="invSearch" icon="i-lucide-search" placeholder="رقم الفاتورة أو العميل..." class="sm:col-span-2" />
                <USelectMenu
                  v-model="invStatusFilter"
                  :items="invoiceStatusFilterItems"
                  value-key="value"
                  label-key="label"
                />
              </div>
              <UCard>
                <div class="max-h-[70vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  <button
                    v-for="inv in filteredInvoices"
                    :key="inv.id"
                    type="button"
                    class="flex w-full items-center justify-between py-2.5 text-right text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 rounded"
                    :class="selectedInvoice?.id === inv.id ? 'bg-emerald-50/70 dark:bg-emerald-950/40' : ''"
                    @click="selectInvoice(inv)"
                    @contextmenu.prevent="openInvoiceMenu($event, inv)"
                  >
                    <div>
                      <div class="font-mono-num font-bold">
                        {{ inv.invoiceNumber }}
                        <UBadge
                          v-if="inv.status !== 'COMPLETED'"
                          size="xs"
                          :color="inv.status === 'RETURNED' ? 'error' : 'warning'"
                          variant="soft"
                          class="mr-1"
                        >
                          {{ inv.status }}
                        </UBadge>
                      </div>
                      <div class="text-slate-500 dark:text-slate-400">{{ inv.customerName }} · {{ inv.paymentMethod }}</div>
                    </div>
                    <div class="font-mono-num font-bold">{{ fmt(inv.grandTotal) }} ج.م</div>
                  </button>
                </div>
              </UCard>
            </div>

            <div class="lg:col-span-7">
              <UCard
                v-if="selectedInvoice"
                class="print-only-sheet"
                :class="{ 'print-thermal-80': printMode === 'thermal80' }"
              >
                <template #header>
                  <div class="space-y-2">
                    <!-- First / Prev / Next / Last Saved Invoice Navigation -->
                    <div class="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
                      <div class="flex flex-wrap items-center gap-1">
                        <UButton size="xs" variant="outline" color="neutral" :disabled="selectedInvoiceIndex <= 0" @click="goToInvoiceIndex(0)">
                          الأولى
                        </UButton>
                        <UButton size="xs" variant="outline" color="neutral" :disabled="selectedInvoiceIndex <= 0" @click="goToInvoiceIndex(selectedInvoiceIndex - 1)">
                          السابق
                        </UButton>
                        <UBadge size="xs" color="neutral" variant="soft" class="font-mono-num">
                          {{ selectedInvoiceIndex >= 0 ? `${selectedInvoiceIndex + 1} / ${filteredInvoices.length}` : '-' }}
                        </UBadge>
                        <UButton
                          size="xs"
                          variant="outline"
                          color="neutral"
                          :disabled="selectedInvoiceIndex < 0 || selectedInvoiceIndex >= filteredInvoices.length - 1"
                          @click="goToInvoiceIndex(selectedInvoiceIndex + 1)"
                        >
                          التالي
                        </UButton>
                        <UButton
                          size="xs"
                          variant="outline"
                          color="neutral"
                          :disabled="selectedInvoiceIndex < 0 || selectedInvoiceIndex >= filteredInvoices.length - 1"
                          @click="goToInvoiceIndex(filteredInvoices.length - 1)"
                        >
                          الأخيرة
                        </UButton>
                      </div>
                      <UButton
                        v-if="selectedInvoice.status === 'COMPLETED' && Number(selectedInvoice.returnedTotal || 0) === 0"
                        size="xs"
                        color="primary"
                        variant="soft"
                        icon="i-lucide-pencil"
                        @click="requestEditInvoice(selectedInvoice)"
                      >
                        تعديل الفاتورة
                      </UButton>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="font-bold font-mono-num">{{ selectedInvoice.invoiceNumber }}</div>
                      <div class="no-print flex flex-wrap items-center gap-1.5">
                        <UButton
                          size="xs"
                          :variant="printMode === 'a4' ? 'solid' : 'outline'"
                          color="neutral"
                          @click="printMode = 'a4'"
                        >
                          A4
                        </UButton>
                        <UButton
                          size="xs"
                          :variant="printMode === 'thermal80' ? 'solid' : 'outline'"
                          color="neutral"
                          @click="printMode = 'thermal80'"
                        >
                          حراري 80mm
                        </UButton>
                        <UButton size="xs" icon="i-lucide-printer" @click="printPage">طباعة</UButton>
                        <UButton
                          v-if="selectedInvoice.status !== 'RETURNED' && currentPermissions.invoice_return"
                          size="xs"
                          color="warning"
                          variant="soft"
                          @click="partialReturnOpen = !partialReturnOpen"
                        >
                          مرتجع جزئي
                        </UButton>
                        <UButton
                          v-if="selectedInvoice.status === 'COMPLETED' && currentPermissions.invoice_return"
                          size="xs"
                          color="error"
                          variant="soft"
                          :loading="busy"
                          @click="returnFullInvoice(selectedInvoice.id)"
                        >
                          مرتجع كامل
                        </UButton>
                      </div>
                    </div>
                  </div>
                </template>

                <div class="space-y-3 text-xs">
                  <div class="flex flex-wrap justify-between gap-2 text-slate-600 dark:text-slate-300">
                    <span>العميل: <strong>{{ selectedInvoice.customerName }}</strong></span>
                    <span>الدفع: <strong>{{ selectedInvoice.paymentMethod }}</strong></span>
                    <span>الكاشير: {{ selectedInvoice.cashierName }}</span>
                  </div>

                  <UTable :data="selectedInvoice.items" :columns="invoiceItemColumns" />

                  <!-- Partial Return Inline Panel -->
                  <div
                    v-if="partialReturnOpen && selectedInvoice.status !== 'RETURNED'"
                    class="no-print rounded-lg border border-amber-300 bg-amber-50/50 p-3 dark:border-amber-800 dark:bg-amber-950/20 space-y-2"
                  >
                    <div class="font-bold text-amber-700 dark:text-amber-400">تحديد كميات المرتجع الجزئي:</div>
                    <div v-for="it in selectedInvoice.items" :key="it.id" class="flex items-center justify-between gap-2">
                      <span>{{ it.productName }} (متاح للإرجاع: {{ Math.max(0, it.quantity - it.returnedQuantity) }})</span>
                      <UInput
                        v-model.number="partialQtys[it.id]"
                        type="number"
                        min="0"
                        :max="Math.max(0, it.quantity - it.returnedQuantity)"
                        step="1"
                        class="w-24 font-mono-num"
                      />
                    </div>
                    <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <USelectMenu
                        v-model="partialRefundMode"
                        :items="[
                          { label: 'رد نقدي من الخزينة', value: 'cash' },
                          { label: 'إضافة لرصيد العميل الدائن', value: 'store_credit' },
                        ]"
                        value-key="value"
                        label-key="label"
                        class="w-56"
                      />
                      <UButton size="xs" color="warning" :loading="busy" @click="submitPartialReturn">
                        تأكيد المرتجع الجزئي
                      </UButton>
                    </div>
                  </div>

                  <div class="flex flex-wrap justify-between gap-2 pt-2 border-t dark:border-slate-800 font-bold">
                    <span>الإجمالي النهائي: <span class="font-mono-num">{{ fmt(selectedInvoice.grandTotal) }} ج.م</span></span>
                    <span v-if="selectedInvoice.returnedTotal > 0" class="text-rose-600 dark:text-rose-400 font-mono-num">
                      المرتجعات: -{{ fmt(selectedInvoice.returnedTotal) }} ج.م
                    </span>
                    <span v-if="currentPermissions.view_profits_costs" class="text-emerald-600 dark:text-emerald-400 font-mono-num">
                      الربح التاريخي: {{ fmt(selectedInvoice.netProfit) }} ج.م
                    </span>
                  </div>
                </div>
              </UCard>
            </div>
          </section>

          <!-- 7 & 8. Treasuries & Partners View -->
          <TreasuryAndPartnersView
            v-if="activeView === 'treasuries' || activeView === 'partners'"
            :mode="activeView"
            @notify="notifySuccess"
            @error="notifyError"
          />

          <!-- 9 & 10. Reports & Settings View -->
          <ReportsAndSettingsView
            v-if="activeView === 'reports' || activeView === 'settings'"
            :mode="activeView"
            @notify="notifySuccess"
          />
        </main>
      </div>

      <!-- Desktop Bottom Status Bar -->
      <footer class="no-print flex h-7 items-center justify-between border-t border-slate-200 bg-white px-3 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <span>المستخدم: {{ currentUser?.name || 'غير مسجل' }} ({{ currentUser?.role || '-' }})</span>
        <span class="font-mono-num">Prisma ORM · MySQL 8.0 · Nuxt UI</span>
      </footer>

      <LoginServerModal v-model:open="loginModalOpen" :initial-tab="loginModalTab" />
      <ProductImportModal
        v-model:open="importModalOpen"
        :products="snapshot?.products || []"
        :suppliers="snapshot?.suppliers || []"
        :active-activity-id="snapshot?.settings?.activityId || 'grocery'"
        :can-view-costs="Boolean(currentPermissions.view_profits_costs)"
        @imported="(msg) => { refresh(); notifySuccess(msg); }"
        @error="(msg) => notifyError(msg)"
      />

      <!-- Split Payment Modal -->
      <UModal v-model:open="splitModalOpen" title="تقسيم دفع الفاتورة (Split Payment)" class="max-w-2xl">
        <template #body>
          <div class="space-y-3 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900 font-mono-num">
              <span>إجمالي الفاتورة: <strong>{{ estimatedGrandTotal.toFixed(2) }} ج.م</strong></span>
              <span>مجموع الدفعات: <strong>{{ splitAllocationsSum.toFixed(2) }} ج.م</strong></span>
              <span :class="splitRemaining > 0.009 ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-emerald-600 dark:text-emerald-400 font-bold'">
                المتبقي: {{ splitRemaining.toFixed(2) }} ج.م
              </span>
            </div>

            <UAlert v-if="splitError" color="error" variant="soft" :title="splitError" />

            <div class="space-y-2 max-h-64 overflow-y-auto">
              <div v-for="(al, sIdx) in splitDraft" :key="sIdx" class="grid grid-cols-12 gap-1.5 items-center">
                <USelectMenu
                  v-model="al.method"
                  :items="selectedCustomer ? splitMethodItems : splitCashOnlyItems"
                  value-key="value"
                  label-key="label"
                  class="col-span-3"
                />
                <USelectMenu
                  v-model="al.treasuryId"
                  :items="treasurySelectItems"
                  value-key="value"
                  label-key="label"
                  :disabled="al.method === 'CREDIT'"
                  class="col-span-4"
                />
                <UInput v-model.number="al.amount" type="number" min="0.01" step="0.01" class="col-span-2 font-mono-num" />
                <UInput v-model="al.referenceCode" placeholder="مرجع..." class="col-span-2" dir="ltr" />
                <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" class="col-span-1" @click="splitDraft.splice(sIdx, 1)" />
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t dark:border-slate-800">
              <div class="flex gap-2">
                <UButton size="xs" variant="soft" color="primary" @click="addSplitDraftRow">+ إضافة دفعة</UButton>
                <UButton
                  v-if="selectedCustomer && splitRemaining > 0.009"
                  size="xs"
                  variant="soft"
                  color="warning"
                  @click="addRemainingCreditSplit"
                >
                  إضافة المتبقي آجل ({{ splitRemaining.toFixed(2) }})
                </UButton>
              </div>
              <div class="flex gap-2">
                <UButton size="xs" variant="outline" color="neutral" @click="splitModalOpen = false">إلغاء</UButton>
                <UButton size="xs" color="primary" @click="applySplitModal">اعتماد توزيع الدفع</UButton>
              </div>
            </div>
          </div>
        </template>
      </UModal>

      <!-- Quick-Add Customer Modal -->
      <UModal v-model:open="quickCustomerOpen" title="إضافة عميل جديد سريع" class="max-w-md">
        <template #body>
          <form class="space-y-3 text-xs" @submit.prevent="submitQuickCustomer">
            <UFormField label="اسم العميل *">
              <UInput v-model="quickCustomerForm.name" required />
            </UFormField>
            <div class="grid grid-cols-2 gap-2">
              <UFormField label="رقم الهاتف">
                <UInput v-model="quickCustomerForm.phone" dir="ltr" />
              </UFormField>
              <UFormField label="الرصيد الافتتاحي">
                <UInput v-model.number="quickCustomerForm.openingBalance" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
              <UFormField label="الحد الائتماني">
                <UInput v-model.number="quickCustomerForm.creditLimit" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
              <UFormField label="فئة السعر">
                <USelectMenu
                  v-model="quickCustomerForm.defaultPriceTier"
                  :items="priceTierItems"
                  value-key="value"
                  label-key="label"
                />
              </UFormField>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <UButton type="button" variant="outline" color="neutral" @click="quickCustomerOpen = false">إلغاء</UButton>
              <UButton type="submit" color="primary" :loading="busy">حفظ واختيار العميل</UButton>
            </div>
          </form>
        </template>
      </UModal>

      <!-- Quick-Add Supplier Modal -->
      <UModal v-model:open="quickSupplierOpen" title="إضافة مورد جديد سريع" class="max-w-md">
        <template #body>
          <form class="space-y-3 text-xs" @submit.prevent="submitQuickSupplier">
            <UFormField label="اسم المورد *">
              <UInput v-model="quickSupplierForm.name" required />
            </UFormField>
            <div class="grid grid-cols-2 gap-2">
              <UFormField label="الهاتف">
                <UInput v-model="quickSupplierForm.phone" dir="ltr" />
              </UFormField>
              <UFormField label="الشركة">
                <UInput v-model="quickSupplierForm.company" />
              </UFormField>
              <UFormField label="الرصيد الافتتاحي" class="col-span-2">
                <UInput v-model.number="quickSupplierForm.openingBalance" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <UButton type="button" variant="outline" color="neutral" @click="quickSupplierOpen = false">إلغاء</UButton>
              <UButton type="submit" color="primary" :loading="busy">حفظ واختيار المورد</UButton>
            </div>
          </form>
        </template>
      </UModal>

      <!-- Quick-Add Product Modal -->
      <UModal v-model:open="quickProductOpen" title="إضافة صنف سريع دون مغادرة الشاشة" class="max-w-lg">
        <template #body>
          <form class="space-y-3 text-xs" @submit.prevent="submitQuickProduct">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UFormField label="اسم الصنف *">
                <UInput v-model="quickProductForm.name" required />
              </UFormField>
              <UFormField label="التصنيف">
                <UInput v-model="quickProductForm.category" required />
              </UFormField>
              <UFormField label="كود SKU (تلقائي إن ترك فارغاً)">
                <UInput v-model="quickProductForm.sku" dir="ltr" />
              </UFormField>
              <UFormField label="الباركود">
                <UInput v-model="quickProductForm.barcode" dir="ltr" />
              </UFormField>
              <UFormField label="سعر التكلفة *">
                <UInput v-model.number="quickProductForm.costPrice" type="number" step="0.01" min="0" required class="font-mono-num" />
              </UFormField>
              <UFormField label="سعر البيع القطاعي *">
                <UInput v-model.number="quickProductForm.salePrice" type="number" step="0.01" min="0" required class="font-mono-num" />
              </UFormField>
              <UFormField label="الرصيد الافتتاحي">
                <UInput v-model.number="quickProductForm.stockQty" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
              <UFormField label="الوحدة">
                <UInput v-model="quickProductForm.unit" required />
              </UFormField>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <UButton type="button" variant="outline" color="neutral" @click="quickProductOpen = false">إلغاء</UButton>
              <UButton type="submit" color="primary" :loading="busy">حفظ وإدراج الصنف</UButton>
            </div>
          </form>
        </template>
      </UModal>

      <!-- Unsaved Changes Confirmation Modal (Dirty-Only Guard) -->
      <UModal v-model:open="discardConfirmOpen" title="تأكيد تجاهل التعديلات غير المحفوظة" class="max-w-md">
        <template #body>
          <div class="space-y-4 text-xs">
            <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
              توجد تعديلات غير محفوظة في الفاتورة الحالية. هل تريد المتابعة وتجاهل هذه التعديلات؟
            </p>
            <div class="flex justify-end gap-2">
              <UButton variant="outline" color="neutral" @click="cancelPendingDiscard">البقاء في الفاتورة</UButton>
              <UButton color="error" @click="confirmPendingDiscard">تجاهل التعديلات والمتابعة</UButton>
            </div>
          </div>
        </template>
      </UModal>

      <!-- Floating Right-Click Context Menu -->
      <div
        v-if="ctxMenu"
        class="no-print fixed z-[65] min-w-[190px] rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        :style="{ left: `${ctxMenu.x}px`, top: `${ctxMenu.y}px` }"
        @click.stop
      >
        <button
          v-for="(act, idx) in ctxMenu.items"
          :key="idx"
          type="button"
          class="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-right text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          @click="runCtxItem(act.action)"
        >
          <UIcon :name="act.icon" class="h-3.5 w-3.5" />
          <span>{{ act.label }}</span>
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
type NavView =
  | 'dashboard'
  | 'pos'
  | 'quotations'
  | 'inventory'
  | 'purchases'
  | 'invoices'
  | 'treasuries'
  | 'partners'
  | 'reports'
  | 'settings';

const { snapshot, currentUser, currentPermissions, loading, errorMsg, liveToast, showToast, dismissToast, apiFetch, refresh } =
  useTajirStore();

onMounted(() => {
  refresh();
  if (typeof window !== 'undefined') {
    window.addEventListener('click', closeCtxMenu);
    window.addEventListener('beforeunload', handleBeforeUnload);
  }
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('click', closeCtxMenu);
    window.removeEventListener('beforeunload', handleBeforeUnload);
  }
});

const sidebarVisible = ref(true);
const activeView = ref<NavView>('dashboard');
const loginModalOpen = ref(false);
const loginModalTab = ref<'login' | 'server'>('login');
function openLoginModal(tab: 'login' | 'server' = 'login') {
  loginModalTab.value = tab;
  loginModalOpen.value = true;
}
const importModalOpen = ref(false);
const busy = ref(false);
const savedInvoiceBanner = ref<string | null>(null);
let savedBannerTimer: ReturnType<typeof setTimeout> | null = null;

function notifySuccess(message: string) {
  showToast(message, 'success');
}
function notifyError(message: string) {
  showToast(message, 'error');
}
function showSavedBanner(message: string) {
  savedInvoiceBanner.value = message;
  if (savedBannerTimer) clearTimeout(savedBannerTimer);
  savedBannerTimer = setTimeout(() => {
    savedInvoiceBanner.value = null;
    savedBannerTimer = null;
  }, 4500);
}

function handleErr(err: any) {
  notifyError(err?.data?.statusMessage || err?.data?.message || err?.message || 'حدث خطأ غير متوقع');
}

const visibleTabs = computed(() => {
  const p = currentPermissions.value;
  const all: Array<{ id: NavView; label: string; icon: string; allow: boolean }> = [
    { id: 'dashboard', label: 'لوحة المتابعة', icon: 'i-lucide-layout-dashboard', allow: true },
    { id: 'pos', label: 'نقطة البيع (الكاشير)', icon: 'i-lucide-shopping-cart', allow: p.pos_sell !== false },
    { id: 'quotations', label: 'عروض الأسعار', icon: 'i-lucide-clipboard-list', allow: p.pos_sell !== false },
    { id: 'inventory', label: 'المخزون والعروض', icon: 'i-lucide-boxes', allow: p.edit_prices_stock !== false },
    { id: 'purchases', label: 'المشتريات والتوريد', icon: 'i-lucide-truck', allow: p.manage_purchases !== false },
    { id: 'invoices', label: 'الفواتير والمرتجعات', icon: 'i-lucide-file-text', allow: true },
    { id: 'treasuries', label: 'الخزائن والمصروفات', icon: 'i-lucide-vault', allow: p.manage_payments !== false || p.manage_expenses !== false },
    { id: 'partners', label: 'العملاء والموردون', icon: 'i-lucide-users', allow: p.manage_partners !== false },
    { id: 'reports', label: 'التقارير والوردية', icon: 'i-lucide-bar-chart-3', allow: p.view_reports !== false },
    { id: 'settings', label: 'الإعدادات والأمان', icon: 'i-lucide-settings', allow: p.manage_settings !== false },
  ];
  return all.filter((t) => t.allow);
});

const activeActivityName = computed(() => {
  const actId = snapshot.value?.settings?.activityId;
  return (
    snapshot.value?.activities?.find((a: any) => a.id === actId)?.nameAr ||
    snapshot.value?.settings?.customActivityName ||
    ''
  );
});

// Dashboard KPIs
const dashboard = computed(() => snapshot.value?.dashboard || {});
const lowStockRows = computed(() =>
  (snapshot.value?.products || []).filter((p: any) => Number(p.stockQty) <= Number(p.minStockAlert))
);
const lowAlertTotal = computed(() => lowStockRows.value.length);
const expiringBatches = computed(() => {
  const limit = Date.now() + 30 * 24 * 60 * 60 * 1000;
  return (snapshot.value?.batches || []).filter(
    (b: any) => Number(b.qty) > 0 && b.expiryDate && new Date(b.expiryDate).getTime() <= limit
  );
});

const lowStockColumns = [
  { accessorKey: 'name', header: 'الصنف' },
  { accessorKey: 'stockQty', header: 'الكمية الحالية' },
  { accessorKey: 'minStockAlert', header: 'حد الطلب' },
];

// Select options shared across tabs
const treasurySelectItems = computed(() =>
  (snapshot.value?.treasuries || []).map((t: any) => ({
    label: `${t.name} (${fmt(t.currentBalance)})`,
    value: t.id,
  }))
);
const productSelectItems = computed(() =>
  (snapshot.value?.products || []).map((p: any) => ({
    label: `${p.name} (${p.sku})`,
    value: p.id,
  }))
);
const customerSelectItems = computed(() => [
  { label: 'عميل نقدي (مباشر)', value: '' },
  ...(snapshot.value?.customers || []).map((c: any) => ({
    label: `${c.name}${c.phone ? ' — ' + c.phone : ''}`,
    value: c.id,
  })),
]);
const supplierSelectItems = computed(() =>
  (snapshot.value?.suppliers || []).map((s: any) => ({ label: s.name, value: s.id }))
);

// POS State & Error Anchor
const posErrRef = ref<HTMLElement | null>(null);
const posError = ref<string | null>(null);
const posSearch = ref('');
const debouncedPosSearch = useDebouncedRef(posSearch, 180);
const posPriceTier = ref<'RETAIL' | 'HALF_WHOLESALE' | 'WHOLESALE'>('RETAIL');
const priceTierItems = [
  { label: 'سعر القطاعي', value: 'RETAIL' },
  { label: 'نص جملة', value: 'HALF_WHOLESALE' },
  { label: 'سعر الجملة', value: 'WHOLESALE' },
];

const filteredPosProducts = computed(() => {
  const q = debouncedPosSearch.value.trim().toLowerCase();
  const list = snapshot.value?.products || [];
  if (!q) return list;
  return list.filter(
    (p: any) =>
      p.name.toLowerCase().includes(q) ||
      p.barcode.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q)
  );
});

const selectedCustomerId = ref<string>('');
const selectedCustomer = computed(() =>
  (snapshot.value?.customers || []).find((c: any) => c.id === selectedCustomerId.value) || null
);

interface CartLine {
  product: any;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
}
const cart = ref<CartLine[]>([]);
const invoiceDiscount = ref(0);
const redeemPoints = ref(0);
const useStoreCredit = ref(0);
const applyPromotions = ref(true);
const fromQuotationId = ref<string | null>(null);
const editingInvoiceId = ref<string | null>(null);
const editingInvoiceNumber = ref<string>('');
const paymentMethod = ref<'CASH' | 'INSTAPAY' | 'VODAFONE_CASH' | 'CARD' | 'CREDIT' | 'SPLIT'>('CASH');
const paymentRef = ref('');
const paidAmountInput = ref<number>(0);
const paidSynced = ref<boolean>(true);
const posDueDate = ref('');
const posNotes = ref('');

const paymentMethods = [
  { label: 'نقدي (كاش)', value: 'CASH' },
  { label: 'إنستا باي (InstaPay)', value: 'INSTAPAY' },
  { label: 'فودافون كاش', value: 'VODAFONE_CASH' },
  { label: 'فيزا / ميزة', value: 'CARD' },
  { label: 'آجل على العميل', value: 'CREDIT' },
  { label: 'دفع مختلط (Split)', value: 'SPLIT' },
];
const availablePaymentMethods = computed(() =>
  selectedCustomerId.value
    ? paymentMethods
    : paymentMethods.filter((m) => m.value !== 'CREDIT')
);

const splitCashOnlyItems = [
  { label: 'كاش', value: 'CASH' },
  { label: 'إنستا باي', value: 'INSTAPAY' },
  { label: 'فودافون كاش', value: 'VODAFONE_CASH' },
  { label: 'فيزا', value: 'CARD' },
];
const splitMethodItems = [...splitCashOnlyItems, { label: 'آجل', value: 'CREDIT' }];
const splitAllocations = ref<Array<{ method: string; treasuryId: string; amount: number; referenceCode?: string }>>([]);

function splitMethodLabel(m: string) {
  return splitMethodItems.find((x) => x.value === m)?.label || m;
}

function triggerPosError(msg: string) {
  posError.value = msg;
  showToast(msg, 'error');
  nextTick(() => {
    posErrRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

function effectiveUnitPrice(product: any, tier: string): number {
  if (tier === 'HALF_WHOLESALE' && Number(product.halfWholesalePrice) > 0) {
    return Number(product.halfWholesalePrice);
  }
  if (tier === 'WHOLESALE' && Number(product.wholesalePrice) > 0) {
    return Number(product.wholesalePrice);
  }
  return Number(product.salePrice || 0);
}

function syncCartTierPrices() {
  for (const l of cart.value) {
    l.unitPrice = effectiveUnitPrice(l.product, posPriceTier.value);
  }
}

function onSelectCustomer() {
  if (selectedCustomer.value?.defaultPriceTier) {
    posPriceTier.value = selectedCustomer.value.defaultPriceTier;
    syncCartTierPrices();
  }
  if (!selectedCustomerId.value && paymentMethod.value === 'CREDIT') {
    paymentMethod.value = 'CASH';
    paidSynced.value = true;
  }
  redeemPoints.value = 0;
  useStoreCredit.value = 0;
  posError.value = null;
}

function onPaymentMethodChange() {
  posError.value = null;
  if (paymentMethod.value === 'CREDIT') {
    paidSynced.value = false;
    paidAmountInput.value = 0;
  } else if (paymentMethod.value === 'SPLIT') {
    openSplitModal();
  } else {
    paidSynced.value = true;
    paidAmountInput.value = Number(estimatedGrandTotal.value.toFixed(2));
  }
}

function onPaidAmountInput(val: number | string) {
  paidSynced.value = false;
  paidAmountInput.value = Math.max(0, Number(val || 0));
  posError.value = null;
}

function addToCart(product: any) {
  posError.value = null;
  const unitPrice = effectiveUnitPrice(product, posPriceTier.value);
  const existing = cart.value.find((c) => c.product.id === product.id);
  if (existing) existing.quantity += 1;
  else cart.value.push({ product, quantity: 1, unitPrice, discountAmount: 0 });
}

function handleBarcodeEnter() {
  const q = posSearch.value.trim().toLowerCase();
  if (!q) return;
  const exact = (snapshot.value?.products || []).find(
    (p: any) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q
  );
  if (exact) {
    addToCart(exact);
    posSearch.value = '';
  } else {
    triggerPosError(`لم يتم العثور على صنف يطابق الكود/الباركود "${posSearch.value.trim()}"`);
  }
}

function adjustCartQty(idx: number, delta: number) {
  const next = cart.value[idx].quantity + delta;
  if (next <= 0) cart.value.splice(idx, 1);
  else cart.value[idx].quantity = next;
}

const cartSubtotal = computed(() =>
  cart.value.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0)
);
const cartItemDiscounts = computed(() =>
  cart.value.reduce((sum, l) => sum + Number(l.discountAmount || 0), 0)
);
const estimatedPromoDiscount = computed(() => {
  if (!applyPromotions.value || cart.value.length === 0) return 0;
  const totalQty = cart.value.reduce((s, i) => s + i.quantity, 0);
  let best = 0;
  for (const pr of snapshot.value?.promotions || []) {
    if (!pr.active) continue;
    if (cartSubtotal.value < Number(pr.minSubtotal) || totalQty < Number(pr.minQty)) continue;
    const cand = pr.ruleType === 'PERCENT' ? (cartSubtotal.value * Number(pr.value)) / 100 : Number(pr.value);
    if (cand > best) best = cand;
  }
  return Math.min(Math.max(0, cartSubtotal.value - cartItemDiscounts.value), best);
});
const loyaltyDiscountEgp = computed(() => {
  const val = Number(snapshot.value?.settings?.pointValueEgp || 1);
  return Math.max(0, Number(redeemPoints.value || 0)) * val;
});
const taxableEstimate = computed(() =>
  Math.max(
    0,
    cartSubtotal.value -
      cartItemDiscounts.value -
      Number(invoiceDiscount.value || 0) -
      estimatedPromoDiscount.value -
      loyaltyDiscountEgp.value
  )
);
const estimatedVat = computed(() => {
  const pct = Number(snapshot.value?.settings?.vatPercent || 0);
  return (taxableEstimate.value * pct) / 100;
});
const estimatedGrandTotal = computed(() =>
  Math.max(0, taxableEstimate.value + estimatedVat.value - Number(useStoreCredit.value || 0))
);

watch(estimatedGrandTotal, (gt) => {
  if (paidSynced.value && paymentMethod.value !== 'CREDIT' && paymentMethod.value !== 'SPLIT') {
    paidAmountInput.value = Number(gt.toFixed(2));
  }
}, { immediate: true });

const effectivePaidAmount = computed(() =>
  paidSynced.value && paymentMethod.value !== 'CREDIT'
    ? Number(estimatedGrandTotal.value.toFixed(2))
    : Number(paidAmountInput.value || 0)
);

const posShortfall = computed(() =>
  Number(Math.max(0, estimatedGrandTotal.value - effectivePaidAmount.value).toFixed(2))
);
const posChangeAmount = computed(() =>
  Number(Math.max(0, effectivePaidAmount.value - estimatedGrandTotal.value).toFixed(2))
);
const posCreditPortion = computed(() => {
  if (!selectedCustomer.value) return 0;
  if (paymentMethod.value === 'CREDIT') return Number(estimatedGrandTotal.value.toFixed(2));
  if (paymentMethod.value === 'SPLIT') {
    return Number(
      splitAllocations.value
        .filter((a) => a.method === 'CREDIT')
        .reduce((s, a) => s + Number(a.amount || 0), 0)
        .toFixed(2)
    );
  }
  return posShortfall.value;
});

function applyChangeDiscount() {
  const diff = posShortfall.value;
  if (diff <= 0 || diff > 10) return;
  invoiceDiscount.value = Number((Number(invoiceDiscount.value || 0) + diff).toFixed(2));
  paidSynced.value = true;
  paidAmountInput.value = Number(estimatedGrandTotal.value.toFixed(2));
  posError.value = null;
}

// Split Payment Modal
const splitModalOpen = ref(false);
const splitError = ref<string | null>(null);
const splitDraft = ref<Array<{ method: string; treasuryId: string; amount: number; referenceCode?: string }>>([]);

const splitAllocationsSum = computed(() =>
  splitDraft.value.reduce((s, a) => s + Number(a.amount || 0), 0)
);
const splitRemaining = computed(() =>
  Number(Math.max(0, estimatedGrandTotal.value - splitAllocationsSum.value).toFixed(2))
);

function openSplitModal() {
  splitError.value = null;
  if (splitAllocations.value.length > 0) {
    splitDraft.value = splitAllocations.value.map((a) => ({ ...a }));
  } else {
    splitDraft.value = [
      {
        method: 'CASH',
        treasuryId: treasurySelectItems.value[0]?.value || '',
        amount: Number(estimatedGrandTotal.value.toFixed(2)),
        referenceCode: '',
      },
    ];
  }
  splitModalOpen.value = true;
}

function addSplitDraftRow() {
  splitDraft.value.push({
    method: 'CASH',
    treasuryId: treasurySelectItems.value[0]?.value || '',
    amount: Math.max(0.01, splitRemaining.value),
    referenceCode: '',
  });
}

function addRemainingCreditSplit() {
  if (!selectedCustomer.value || splitRemaining.value <= 0.009) return;
  splitDraft.value.push({
    method: 'CREDIT',
    treasuryId: '',
    amount: splitRemaining.value,
    referenceCode: '',
  });
}

function applySplitModal() {
  const cleaned = splitDraft.value.filter((a) => Number(a.amount || 0) > 0);
  if (cleaned.length === 0) {
    splitError.value = 'أضف دفعة واحدة صالحة على الأقل.';
    return;
  }
  if (!selectedCustomer.value && cleaned.some((a) => a.method === 'CREDIT')) {
    splitError.value = 'العميل النقدي السريع لا يدعم الدفع الآجل.';
    return;
  }
  const sum = cleaned.reduce((s, a) => s + Number(a.amount), 0);
  if (!selectedCustomer.value && sum < estimatedGrandTotal.value - 0.01) {
    splitError.value = `إجمالي الدفعات (${sum.toFixed(2)}) أقل من صافي الفاتورة (${estimatedGrandTotal.value.toFixed(2)}).`;
    return;
  }
  splitAllocations.value = cleaned;
  paymentMethod.value = 'SPLIT';
  splitModalOpen.value = false;
  posError.value = null;
}

// Dirty-State Protection (POS + Purchases)
function serializePosState() {
  return JSON.stringify({
    editingInvoiceId: editingInvoiceId.value,
    customerId: selectedCustomerId.value,
    priceTier: posPriceTier.value,
    invoiceDiscount: Number(invoiceDiscount.value || 0),
    redeemPoints: Number(redeemPoints.value || 0),
    useStoreCredit: Number(useStoreCredit.value || 0),
    applyPromotions: applyPromotions.value,
    paymentMethod: paymentMethod.value,
    paymentRef: paymentRef.value,
    paidAmount: paidSynced.value ? 'AUTO' : Number(paidAmountInput.value || 0),
    dueDate: posDueDate.value,
    notes: posNotes.value,
    allocations: splitAllocations.value,
    items: cart.value.map((l) => ({
      id: l.product.id,
      q: Number(l.quantity),
      u: Number(l.unitPrice),
      d: Number(l.discountAmount || 0),
    })),
  });
}

function serializePoState() {
  return JSON.stringify({
    editingPurchaseId: editingPurchaseId.value,
    supplierId: poForm.supplierId,
    paymentSource: poForm.paymentSource,
    treasuryId: poForm.treasuryId,
    paidAmount: Number(poForm.paidAmount || 0),
    supplierInvoiceRef: poForm.supplierInvoiceRef,
    notes: poForm.notes,
    items: poForm.items.map((l) => ({
      id: l.productId,
      q: Number(l.quantity),
      c: Number(l.unitCost),
      b: l.batchCode,
    })),
  });
}

const posBaseline = ref('');
const poBaseline = ref('');

function capturePosBaseline() {
  posBaseline.value = serializePosState();
}
function capturePoBaseline() {
  poBaseline.value = serializePoState();
}

const isPosDirty = computed(() => Boolean(posBaseline.value) && serializePosState() !== posBaseline.value);
const isPoDirty = computed(() => Boolean(poBaseline.value) && serializePoState() !== poBaseline.value);

onMounted(() => {
  capturePosBaseline();
  capturePoBaseline();
});

const discardConfirmOpen = ref(false);
let pendingDiscardFn: (() => void) | null = null;

function guardUnsaved(activeKind: 'pos' | 'po' | 'any', onProceed: () => void) {
  const dirty =
    activeKind === 'pos'
      ? isPosDirty.value
      : activeKind === 'po'
        ? isPoDirty.value
        : isPosDirty.value || isPoDirty.value;
  if (!dirty) {
    onProceed();
    return;
  }
  pendingDiscardFn = onProceed;
  discardConfirmOpen.value = true;
}

function cancelPendingDiscard() {
  pendingDiscardFn = null;
  discardConfirmOpen.value = false;
}

function confirmPendingDiscard() {
  const fn = pendingDiscardFn;
  pendingDiscardFn = null;
  discardConfirmOpen.value = false;
  if (fn) fn();
}

function handleBeforeUnload(e: BeforeUnloadEvent) {
  if (isPosDirty.value || isPoDirty.value) {
    e.preventDefault();
    e.returnValue = '';
  }
}

function requestSwitchView(target: NavView) {
  if (target === activeView.value) return;
  const checkScope: 'pos' | 'po' | 'any' =
    activeView.value === 'pos' ? 'pos' : activeView.value === 'purchases' ? 'po' : 'any';
  guardUnsaved(checkScope, () => {
    activeView.value = target;
  });
}

function clearCart() {
  cart.value = [];
  selectedCustomerId.value = '';
  invoiceDiscount.value = 0;
  redeemPoints.value = 0;
  useStoreCredit.value = 0;
  fromQuotationId.value = null;
  editingInvoiceId.value = null;
  editingInvoiceNumber.value = '';
  paymentMethod.value = 'CASH';
  paymentRef.value = '';
  paidSynced.value = true;
  paidAmountInput.value = 0;
  posDueDate.value = '';
  posNotes.value = '';
  splitAllocations.value = [];
  posError.value = null;
  capturePosBaseline();
}

function requestClearCart() {
  guardUnsaved('pos', () => clearCart());
}
function requestCancelPosEdit() {
  guardUnsaved('pos', () => clearCart());
}

async function submitCheckout() {
  if (cart.value.length === 0) {
    triggerPosError('السلة فارغة — أضف صنفاً واحداً على الأقل لإتمام الفاتورة.');
    return;
  }
  if (!selectedCustomerId.value) {
    if (paymentMethod.value === 'CREDIT') {
      triggerPosError('العميل النقدي السريع لا يدعم البيع الآجل. اختر عميلاً مسجلاً.');
      return;
    }
    if (paymentMethod.value !== 'SPLIT' && posShortfall.value > 0.009) {
      triggerPosError(
        `المبلغ المدفوع أقل من إجمالي الفاتورة بـ ${posShortfall.value.toFixed(2)} ج.م. استكمل السداد أو استخدم "خصم الفكة فقط" أو اختر عميلاً مسجلاً.`
      );
      return;
    }
  }
  if (paymentMethod.value === 'SPLIT') {
    const sum = splitAllocations.value.reduce((s, a) => s + Number(a.amount || 0), 0);
    if (splitAllocations.value.length === 0 || (!selectedCustomerId.value && sum < estimatedGrandTotal.value - 0.01)) {
      triggerPosError('يرجى مراجعة توزيع الدفع المختلط قبل اعتماد الفاتورة.');
      openSplitModal();
      return;
    }
  }

  busy.value = true;
  posError.value = null;
  try {
    const payload = {
      activityId: snapshot.value?.settings?.activityId || 'grocery',
      customerId: selectedCustomerId.value || null,
      paymentMethod: paymentMethod.value,
      paymentRef: paymentRef.value,
      paidAmount: paymentMethod.value === 'CREDIT' ? 0 : effectivePaidAmount.value,
      dueDate: posDueDate.value || null,
      discountTotal: Number(invoiceDiscount.value || 0),
      applyPromotions: applyPromotions.value,
      redeemPoints: Number(redeemPoints.value || 0),
      useStoreCredit: Number(useStoreCredit.value || 0),
      fromQuotationId: fromQuotationId.value,
      notes: posNotes.value,
      allocations: paymentMethod.value === 'SPLIT' ? splitAllocations.value : undefined,
      items: cart.value.map((l) => ({
        productId: l.product.id,
        quantity: l.quantity,
        priceTier: posPriceTier.value,
        customUnitPrice: l.unitPrice,
        discountAmount: Number(l.discountAmount || 0),
      })),
    };

    const wasEditing = Boolean(editingInvoiceId.value);
    const res = wasEditing
      ? await apiFetch(`/api/invoices/${editingInvoiceId.value}`, { method: 'PATCH', body: payload })
      : await apiFetch('/api/pos/checkout', { method: 'POST', body: payload });

    clearCart();
    await refresh();
    selectedInvoice.value = res.invoice;
    const msg = wasEditing
      ? `تم تعديل الفاتورة ${res.invoice.invoiceNumber} وتحديث المخزون والحسابات بنجاح`
      : `تم إصدار وحفظ الفاتورة ${res.invoice.invoiceNumber} وتفريغ السلة بنجاح`;
    notifySuccess(msg);
    showSavedBanner(msg);
  } catch (err: any) {
    const msg = err?.data?.statusMessage || err?.data?.message || err?.message || 'تعذر اعتماد الفاتورة';
    triggerPosError(msg);
  } finally {
    busy.value = false;
  }
}

async function saveAsQuotation() {
  busy.value = true;
  try {
    const cus = selectedCustomer.value;
    const res = await apiFetch('/api/quotations', {
      method: 'POST',
      body: {
        activityId: snapshot.value?.settings?.activityId || 'grocery',
        customerId: cus?.id || null,
        customerName: cus?.name || 'عميل عرض سعر',
        customerPhone: cus?.phone || '',
        discountTotal: Number(invoiceDiscount.value || 0),
        items: cart.value.map((l) => ({
          productId: l.product.id,
          productName: l.product.name,
          sku: l.product.sku,
          unit: l.product.unit,
          priceTier: posPriceTier.value,
          quantity: l.quantity,
          unitSalePrice: l.unitPrice,
          discountAmount: Number(l.discountAmount || 0),
          lineTotal: Math.max(0, l.unitPrice * l.quantity - Number(l.discountAmount || 0)),
        })),
      },
    });
    clearCart();
    await refresh();
    notifySuccess(`تم حفظ عرض السعر ${res.quotation.quotationNumber}`);
  } catch (err) {
    handleErr(err);
  } finally {
    busy.value = false;
  }
}

// Quotations Actions
function requestLoadQuotation(q: any) {
  guardUnsaved('pos', () => {
    clearCart();
    selectedCustomerId.value = q.customerId || '';
    fromQuotationId.value = q.id;
    invoiceDiscount.value = Number(q.discountTotal || 0);
    const products = snapshot.value?.products || [];
    for (const it of q.items || []) {
      const prod = products.find((p: any) => p.id === it.productId);
      if (prod) {
        cart.value.push({
          product: prod,
          quantity: Number(it.quantity),
          unitPrice: Number(it.unitSalePrice || prod.salePrice),
          discountAmount: Number(it.discountAmount || 0),
        });
      }
    }
    capturePosBaseline();
    activeView.value = 'pos';
    notifySuccess(`تم تحميل عرض السعر ${q.quotationNumber} إلى شاشة الكاشير`);
  });
}

async function cancelQuotation(id: string) {
  try {
    await apiFetch(`/api/quotations/${id}`, { method: 'PATCH', body: { status: 'CANCELLED' } });
    await refresh();
    notifySuccess('تم إلغاء عرض السعر');
  } catch (err) {
    handleErr(err);
  }
}

async function deleteQuotation(id: string) {
  try {
    await apiFetch(`/api/quotations/${id}`, { method: 'DELETE' });
    await refresh();
    notifySuccess('تم حذف عرض السعر');
  } catch (err) {
    handleErr(err);
  }
}

// Inventory, Batches, Promotions
const invSubTab = ref<'products' | 'batches' | 'promotions'>('products');
const invFilter = ref('');
const debouncedInvFilter = useDebouncedRef(invFilter, 180);
const filteredInventory = computed(() => {
  const q = debouncedInvFilter.value.trim().toLowerCase();
  const list = snapshot.value?.products || [];
  if (!q) return list;
  return list.filter((p: any) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.barcode.includes(q));
});

const newProd = reactive({
  name: '',
  sku: '',
  barcode: '',
  category: 'بقالة',
  unit: 'قطعة',
  costPrice: 0,
  salePrice: 0,
  halfWholesalePrice: 0,
  wholesalePrice: 0,
  stockQty: 10,
  minStockAlert: 5,
});

async function createProduct() {
  busy.value = true;
  try {
    await apiFetch('/api/products', {
      method: 'POST',
      body: {
        ...newProd,
        activityId: snapshot.value?.settings?.activityId || 'grocery',
      },
    });
    newProd.name = '';
    newProd.sku = '';
    newProd.barcode = '';
    await refresh();
    notifySuccess('تمت إضافة الصنف إلى المخزون بنجاح');
  } catch (err) {
    handleErr(err);
  } finally {
    busy.value = false;
  }
}

async function adjustProductStock(p: any, stockDelta: number) {
  try {
    await apiFetch(`/api/products/${p.id}`, { method: 'PATCH', body: { stockDelta } });
    await refresh();
  } catch (err) {
    handleErr(err);
  }
}

async function deleteProduct(id: string) {
  try {
    await apiFetch(`/api/products/${id}`, { method: 'DELETE' });
    await refresh();
    notifySuccess('تم حذف الصنف بنجاح');
  } catch (err) {
    handleErr(err);
  }
}

const batchForm = reactive({
  productId: '',
  batchCode: '',
  qty: 10,
  expiryDate: '',
});
watch(productSelectItems, (items) => {
  if (!batchForm.productId && items[0]) batchForm.productId = items[0].value;
}, { immediate: true });

async function createBatch() {
  busy.value = true;
  try {
    await apiFetch('/api/batches', {
      method: 'POST',
      body: {
        ...batchForm,
        expiryDate: batchForm.expiryDate || null,
      },
    });
    batchForm.batchCode = '';
    await refresh();
    notifySuccess('تمت إضافة التشغيلة وزيادة رصيد الصنف');
  } catch (err) {
    handleErr(err);
  } finally {
    busy.value = false;
  }
}

async function deleteBatch(id: string) {
  try {
    await apiFetch(`/api/batches/${id}`, { method: 'DELETE' });
    await refresh();
  } catch (err) {
    handleErr(err);
  }
}

const promoForm = reactive({
  name: '',
  ruleType: 'PERCENT',
  value: 5,
  minSubtotal: 500,
  minQty: 0,
});

async function createPromotion() {
  busy.value = true;
  try {
    await apiFetch('/api/promotions', { method: 'POST', body: promoForm });
    promoForm.name = '';
    await refresh();
    notifySuccess('تمت إضافة العرض الترويجي بنجاح');
  } catch (err) {
    handleErr(err);
  } finally {
    busy.value = false;
  }
}

async function togglePromo(pr: any) {
  try {
    await apiFetch(`/api/promotions/${pr.id}`, { method: 'PATCH', body: { active: !pr.active } });
    await refresh();
  } catch (err) {
    handleErr(err);
  }
}

async function deletePromo(id: string) {
  try {
    await apiFetch(`/api/promotions/${id}`, { method: 'DELETE' });
    await refresh();
  } catch (err) {
    handleErr(err);
  }
}

// Purchases (Fixed PurchasePaymentSource values + Edit Support)
const poErrRef = ref<HTMLElement | null>(null);
const poError = ref<string | null>(null);
const editingPurchaseId = ref<string | null>(null);
const editingPurchaseNumber = ref('');

const poPaymentSources = [
  { label: 'نقدي من الخزينة', value: 'CASH' },
  { label: 'تحويل بنكي', value: 'BANK_TRANSFER' },
  { label: 'آجل على المورد', value: 'CREDIT' },
];
const poForm = reactive({
  supplierId: '',
  paymentSource: 'CASH',
  treasuryId: '',
  paidAmount: 0,
  supplierInvoiceRef: '',
  notes: '',
  items: [{ productId: '', quantity: 10, unitCost: 20, batchCode: '' }],
});

watch(supplierSelectItems, (items) => {
  if (!poForm.supplierId && items[0]) {
    poForm.supplierId = items[0].value;
    capturePoBaseline();
  }
}, { immediate: true });
watch(treasurySelectItems, (items) => {
  if (!poForm.treasuryId && items[0]) {
    poForm.treasuryId = items[0].value;
    capturePoBaseline();
  }
}, { immediate: true });
watch(productSelectItems, (items) => {
  if (poForm.items[0] && !poForm.items[0].productId && items[0]) {
    poForm.items[0].productId = items[0].value;
    capturePoBaseline();
  }
}, { immediate: true });

const poGrandTotal = computed(() =>
  poForm.items.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.unitCost || 0), 0)
);

function addPoLine() {
  poForm.items.push({
    productId: productSelectItems.value[0]?.value || '',
    quantity: 5,
    unitCost: 10,
    batchCode: '',
  });
}

function resetPoForm() {
  editingPurchaseId.value = null;
  editingPurchaseNumber.value = '';
  poForm.supplierId = supplierSelectItems.value[0]?.value || '';
  poForm.paymentSource = 'CASH';
  poForm.treasuryId = treasurySelectItems.value[0]?.value || '';
  poForm.paidAmount = 0;
  poForm.supplierInvoiceRef = '';
  poForm.notes = '';
  poForm.items = [{ productId: productSelectItems.value[0]?.value || '', quantity: 10, unitCost: 20, batchCode: '' }];
  poError.value = null;
  capturePoBaseline();
}

function requestResetPo() {
  guardUnsaved('po', () => resetPoForm());
}

function requestEditPurchase(po: any) {
  guardUnsaved('po', () => {
    editingPurchaseId.value = po.id;
    editingPurchaseNumber.value = po.purchaseNumber;
    poForm.supplierId = po.supplierId;
    poForm.paymentSource = po.paymentSource || 'CASH';
    poForm.treasuryId = po.treasuryId || treasurySelectItems.value[0]?.value || '';
    poForm.paidAmount = Number(po.paidAmount || 0);
    poForm.supplierInvoiceRef = po.supplierInvoiceRef || '';
    poForm.notes = po.notes || '';
    poForm.items = (po.items || []).map((it: any) => ({
      productId: it.productId,
      quantity: Number(it.quantity),
      unitCost: Number(it.unitCost),
      batchCode: it.batchCode || '',
    }));
    poError.value = null;
    capturePoBaseline();
    activeView.value = 'purchases';
    notifySuccess(`تم فتح فاتورة المشتريات ${po.purchaseNumber} للتعديل`);
  });
}

async function submitPurchase() {
  if (!poForm.supplierId) {
    poError.value = 'يرجى اختيار المورد أولاً.';
    showToast(poError.value, 'error');
    nextTick(() => poErrRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    return;
  }
  busy.value = true;
  poError.value = null;
  try {
    const paid = poForm.paymentSource === 'CREDIT' ? Number(poForm.paidAmount || 0) : Number(poForm.paidAmount || poGrandTotal.value);
    const body = {
      ...poForm,
      paidAmount: paid,
      activityId: snapshot.value?.settings?.activityId || 'grocery',
    };
    const wasEditing = Boolean(editingPurchaseId.value);
    if (wasEditing) {
      await apiFetch(`/api/purchases/${editingPurchaseId.value}`, { method: 'PATCH', body });
    } else {
      await apiFetch('/api/purchases', { method: 'POST', body });
    }
    resetPoForm();
    await refresh();
    notifySuccess(wasEditing ? 'تم تعديل فاتورة المشتريات وتحديث المخزون والحسابات' : 'تم اعتماد فاتورة المشتريات وتحديث التكلفة والمخزون');
  } catch (err: any) {
    const msg = err?.data?.statusMessage || err?.data?.message || err?.message || 'تعذر حفظ فاتورة المشتريات';
    poError.value = msg;
    showToast(msg, 'error');
    nextTick(() => poErrRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  } finally {
    busy.value = false;
  }
}

async function returnFullPurchase(po: any) {
  const items = (po.items || [])
    .map((i: any) => ({ purchaseItemId: i.id, quantity: Math.max(0, Number(i.quantity) - Number(i.returnedQuantity || 0)) }))
    .filter((i: any) => i.quantity > 0);
  if (items.length === 0) return;
  busy.value = true;
  try {
    await apiFetch(`/api/purchases/${po.id}/return`, { method: 'POST', body: { items } });
    await refresh();
    notifySuccess(`تم إرجاع بضاعة الفاتورة ${po.purchaseNumber} للمورد`);
  } catch (err) {
    handleErr(err);
  } finally {
    busy.value = false;
  }
}

// Invoices Master-Detail, Navigation & Edit
const invSearch = ref('');
const invStatusFilter = ref<'ALL' | 'COMPLETED' | 'PARTIAL_RETURN' | 'RETURNED'>('ALL');
const invoiceStatusFilterItems = [
  { label: 'كل الفواتير', value: 'ALL' },
  { label: 'مكتملة', value: 'COMPLETED' },
  { label: 'مرتجع جزئي', value: 'PARTIAL_RETURN' },
  { label: 'مرتجع كامل', value: 'RETURNED' },
];
const debouncedInvSearch = useDebouncedRef(invSearch, 180);
const filteredInvoices = computed(() => {
  const q = debouncedInvSearch.value.trim().toLowerCase();
  let list = snapshot.value?.invoices || [];
  if (invStatusFilter.value !== 'ALL') {
    list = list.filter((i: any) => i.status === invStatusFilter.value);
  }
  if (!q) return list;
  return list.filter(
    (i: any) =>
      (i.invoiceNumber || '').toLowerCase().includes(q) ||
      (i.customerName || '').toLowerCase().includes(q) ||
      (i.paymentMethod || '').toLowerCase().includes(q)
  );
});
const selectedInvoice = ref<any>(null);
const selectedInvoiceIndex = computed(() => {
  if (!selectedInvoice.value) return -1;
  return filteredInvoices.value.findIndex((i: any) => i.id === selectedInvoice.value.id);
});
const printMode = ref<'a4' | 'thermal80'>('a4');
const partialReturnOpen = ref(false);
const partialRefundMode = ref<'cash' | 'store_credit'>('cash');
const partialQtys = reactive<Record<string, number>>({});

watch(filteredInvoices, (list) => {
  if (!selectedInvoice.value && list.length > 0) selectInvoice(list[0]);
  else if (selectedInvoice.value) {
    const refreshed = list.find((i: any) => i.id === selectedInvoice.value.id);
    if (refreshed) selectedInvoice.value = refreshed;
    else if (list.length > 0) selectInvoice(list[0]);
  }
}, { immediate: true });

function selectInvoice(inv: any) {
  selectedInvoice.value = inv;
  partialReturnOpen.value = false;
  for (const it of inv.items || []) {
    partialQtys[it.id] = 0;
  }
}

function goToInvoiceIndex(idx: number) {
  const target = filteredInvoices.value[idx];
  if (target) selectInvoice(target);
}

function requestEditInvoice(inv: any) {
  guardUnsaved('pos', () => {
    clearCart();
    editingInvoiceId.value = inv.id;
    editingInvoiceNumber.value = inv.invoiceNumber;
    selectedCustomerId.value = inv.customerId || '';
    paymentMethod.value = inv.paymentMethod || 'CASH';
    paymentRef.value = inv.paymentRef || '';
    posNotes.value = inv.notes || '';
    posDueDate.value = inv.dueDate ? new Date(inv.dueDate).toISOString().slice(0, 10) : '';
    redeemPoints.value = Number(inv.loyaltyPointsRedeemed || 0);
    useStoreCredit.value = Number(inv.storeCreditUsed || 0);

    const allProducts = snapshot.value?.products || [];
    let sumItemDisc = 0;
    for (const it of inv.items || []) {
      const prod = allProducts.find((p: any) => p.id === it.productId) || {
        id: it.productId,
        name: it.productName,
        sku: it.sku,
        unit: it.unit,
        salePrice: it.unitPriceSnapshot,
      };
      const itemDisc = Number(it.discountAmount || 0);
      sumItemDisc += itemDisc;
      cart.value.push({
        product: prod,
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPriceSnapshot),
        discountAmount: itemDisc,
      });
    }
    const loyaltyDisc = Number(inv.loyaltyPointsRedeemed || 0) * Number(snapshot.value?.settings?.pointValueEgp || 1);
    invoiceDiscount.value = Math.max(0, Number((Number(inv.discountTotal || 0) - sumItemDisc - loyaltyDisc).toFixed(2)));

    if (inv.paymentMethod === 'SPLIT' && Array.isArray(inv.allocations)) {
      splitAllocations.value = inv.allocations.map((a: any) => ({
        method: a.method,
        treasuryId: a.treasuryId || '',
        amount: Number(a.amount || 0),
        referenceCode: a.referenceCode || '',
      }));
    } else if (inv.paymentMethod !== 'CREDIT') {
      paidSynced.value = false;
      paidAmountInput.value = Number(inv.paidAmount || inv.grandTotal || 0);
    }

    capturePosBaseline();
    activeView.value = 'pos';
    notifySuccess(`تم فتح الفاتورة ${inv.invoiceNumber} للتعديل في شاشة البيع`);
  });
}

const invoiceItemColumns = [
  { accessorKey: 'productName', header: 'الصنف' },
  { accessorKey: 'quantity', header: 'الكمية' },
  { accessorKey: 'unitPriceSnapshot', header: 'السعر' },
  { accessorKey: 'lineTotal', header: 'الإجمالي' },
];

async function returnFullInvoice(id: string) {
  busy.value = true;
  try {
    await apiFetch(`/api/invoices/${id}/return`, { method: 'POST', body: {} });
    await refresh();
    notifySuccess('تم تنفيذ المرتجع الكامل ورد المخزون');
  } catch (err) {
    handleErr(err);
  } finally {
    busy.value = false;
  }
}

async function submitPartialReturn() {
  if (!selectedInvoice.value) return;
  const items = (selectedInvoice.value.items || [])
    .map((it: any) => ({ invoiceItemId: it.id, quantity: Number(partialQtys[it.id] || 0) }))
    .filter((x: any) => x.quantity > 0);
  if (items.length === 0) return;

  busy.value = true;
  try {
    await apiFetch(`/api/invoices/${selectedInvoice.value.id}/partial-return`, {
      method: 'POST',
      body: { refundMode: partialRefundMode.value, items },
    });
    partialReturnOpen.value = false;
    await refresh();
    notifySuccess('تم تسجيل المرتجع الجزئي وتحديث الحسابات والمخزون');
  } catch (err) {
    handleErr(err);
  } finally {
    busy.value = false;
  }
}

// Quick-Add Customer / Supplier / Product Modals
const quickCustomerOpen = ref(false);
const quickCustomerForm = reactive({
  name: '',
  phone: '',
  openingBalance: 0,
  creditLimit: 0,
  defaultPriceTier: 'RETAIL',
});

async function submitQuickCustomer() {
  busy.value = true;
  try {
    const res = await apiFetch<{ customer: any }>('/api/customers', {
      method: 'POST',
      body: quickCustomerForm,
    });
    quickCustomerOpen.value = false;
    quickCustomerForm.name = '';
    quickCustomerForm.phone = '';
    quickCustomerForm.openingBalance = 0;
    quickCustomerForm.creditLimit = 0;
    await refresh();
    if (res.customer?.id) {
      selectedCustomerId.value = res.customer.id;
      onSelectCustomer();
    }
    notifySuccess('تمت إضافة العميل واختياره في الفاتورة');
  } catch (err) {
    handleErr(err);
  } finally {
    busy.value = false;
  }
}

const quickSupplierOpen = ref(false);
const quickSupplierForm = reactive({
  name: '',
  phone: '',
  company: '',
  openingBalance: 0,
});

async function submitQuickSupplier() {
  busy.value = true;
  try {
    const res = await apiFetch<{ supplier: any }>('/api/suppliers', {
      method: 'POST',
      body: quickSupplierForm,
    });
    quickSupplierOpen.value = false;
    quickSupplierForm.name = '';
    quickSupplierForm.phone = '';
    quickSupplierForm.company = '';
    quickSupplierForm.openingBalance = 0;
    await refresh();
    if (res.supplier?.id) {
      poForm.supplierId = res.supplier.id;
    }
    notifySuccess('تمت إضافة المورد وتحديده في فاتورة الشراء');
  } catch (err) {
    handleErr(err);
  } finally {
    busy.value = false;
  }
}

const quickProductOpen = ref(false);
const quickProductTarget = ref<'pos' | 'purchase'>('pos');
const quickProductForm = reactive({
  name: '',
  sku: '',
  barcode: '',
  category: 'عام',
  unit: 'قطعة',
  costPrice: 0,
  salePrice: 0,
  stockQty: 10,
});

function openQuickProduct(target: 'pos' | 'purchase') {
  quickProductTarget.value = target;
  quickProductForm.name = '';
  quickProductForm.sku = `SKU-${Date.now().toString().slice(-6)}`;
  quickProductForm.barcode = `${Date.now().toString().slice(-8)}`;
  quickProductForm.costPrice = 0;
  quickProductForm.salePrice = 0;
  quickProductForm.stockQty = target === 'purchase' ? 0 : 10;
  quickProductOpen.value = true;
}

async function submitQuickProduct() {
  busy.value = true;
  try {
    const res = await apiFetch<{ product: any }>('/api/products', {
      method: 'POST',
      body: {
        ...quickProductForm,
        sku: quickProductForm.sku.trim() || `SKU-${Date.now().toString().slice(-6)}`,
        barcode: quickProductForm.barcode.trim() || `${Date.now().toString().slice(-8)}`,
        activityId: snapshot.value?.settings?.activityId || 'grocery',
      },
    });
    quickProductOpen.value = false;
    await refresh();
    const createdProd = (snapshot.value?.products || []).find((p: any) => p.id === res.product?.id) || res.product;
    if (createdProd) {
      if (quickProductTarget.value === 'pos') addToCart(createdProd);
      else {
        poForm.items.push({
          productId: createdProd.id,
          quantity: 1,
          unitCost: Number(createdProd.costPrice || 0),
          batchCode: '',
        });
      }
    }
    notifySuccess('تمت إضافة الصنف وإدراجه مباشرة');
  } catch (err) {
    handleErr(err);
  } finally {
    busy.value = false;
  }
}

// Right-Click Context Menus
const ctxMenu = ref<{
  x: number;
  y: number;
  items: Array<{ label: string; icon: string; action: () => void }>;
} | null>(null);

function closeCtxMenu() {
  ctxMenu.value = null;
}

function runCtxItem(fn: () => void) {
  ctxMenu.value = null;
  fn();
}

function openCtxAt(e: MouseEvent, items: Array<{ label: string; icon: string; action: () => void }>) {
  const maxW = typeof window !== 'undefined' ? window.innerWidth - 210 : e.clientX;
  const maxH = typeof window !== 'undefined' ? window.innerHeight - 180 : e.clientY;
  ctxMenu.value = {
    x: Math.max(8, Math.min(e.clientX, maxW)),
    y: Math.max(8, Math.min(e.clientY, maxH)),
    items,
  };
}

function openProductMenu(e: MouseEvent, p: any) {
  openCtxAt(e, [
    {
      label: 'إضافة إلى سلة البيع',
      icon: 'i-lucide-shopping-cart',
      action: () => {
        addToCart(p);
        activeView.value = 'pos';
      },
    },
    { label: 'زيادة الرصيد +1', icon: 'i-lucide-plus', action: () => adjustProductStock(p, 1) },
    { label: 'إنقاص الرصيد -1', icon: 'i-lucide-minus', action: () => adjustProductStock(p, -1) },
    { label: 'حذف الصنف', icon: 'i-lucide-trash-2', action: () => deleteProduct(p.id) },
  ]);
}

function openPurchaseMenu(e: MouseEvent, po: any) {
  const items: Array<{ label: string; icon: string; action: () => void }> = [];
  if (Number(po.returnedTotal || 0) === 0) {
    items.push({ label: 'تعديل فاتورة الشراء', icon: 'i-lucide-pencil', action: () => requestEditPurchase(po) });
  }
  if (po.returnedTotal < po.grandTotal) {
    items.push({ label: 'إرجاع كامل للمورد', icon: 'i-lucide-undo-2', action: () => returnFullPurchase(po) });
  }
  if (items.length > 0) openCtxAt(e, items);
}

function openInvoiceMenu(e: MouseEvent, inv: any) {
  const items: Array<{ label: string; icon: string; action: () => void }> = [
    { label: 'عرض التفاصيل والبنود', icon: 'i-lucide-eye', action: () => selectInvoice(inv) },
    {
      label: 'طباعة الفاتورة',
      icon: 'i-lucide-printer',
      action: () => {
        selectInvoice(inv);
        nextTick(() => printPage());
      },
    },
  ];
  if (inv.status === 'COMPLETED' && Number(inv.returnedTotal || 0) === 0) {
    items.push({ label: 'تعديل الفاتورة في الكاشير', icon: 'i-lucide-pencil', action: () => requestEditInvoice(inv) });
  }
  if (inv.status === 'COMPLETED' && currentPermissions.value.invoice_return) {
    items.push({ label: 'تنفيذ مرتجع كامل', icon: 'i-lucide-undo-2', action: () => returnFullInvoice(inv.id) });
  }
  openCtxAt(e, items);
}

function printPage() {
  if (typeof window !== 'undefined') window.print();
}

function fmt(val: unknown) {
  return Number(val || 0).toFixed(2);
}
</script>
