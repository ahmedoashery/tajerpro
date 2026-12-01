<template>
  <div class="space-y-5">
    <!-- Treasuries & Expenses Mode -->
    <section v-if="mode === 'treasuries'" class="space-y-5">
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <UCard v-for="t in snapshot?.treasuries || []" :key="t.id">
          <div class="flex items-center justify-between text-xs">
            <span class="font-bold">{{ t.name }}</span>
            <UBadge size="xs" :color="t.isDefault ? 'primary' : 'neutral'" variant="soft">
              {{ treasuryTypeLabel(t.type) }}
            </UBadge>
          </div>
          <div class="mt-2 font-mono-num text-lg font-bold text-emerald-600 dark:text-emerald-400">
            {{ fmt(t.currentBalance) }} ج.م
          </div>
          <div v-if="t.accountNumber" class="mt-1 font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
            {{ t.accountNumber }}
          </div>
        </UCard>
      </div>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <UCard class="lg:col-span-6">
          <template #header><div class="font-bold text-sm">إضافة خزينة أو حساب بنكي / محفظة</div></template>
          <form class="space-y-2.5 text-xs" @submit.prevent="createTreasury">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UFormField label="اسم الخزينة">
                <UInput v-model="newTreasury.name" placeholder="مثال: خزينة المعرض / حساب CIB" required />
              </UFormField>
              <UFormField label="النوع">
                <USelectMenu
                  v-model="newTreasury.type"
                  :items="treasuryTypes"
                  value-key="value"
                  label-key="label"
                />
              </UFormField>
              <UFormField label="رقم الحساب / المحفظة">
                <UInput v-model="newTreasury.accountNumber" dir="ltr" />
              </UFormField>
              <UFormField label="الرصيد الافتتاحي">
                <UInput v-model.number="newTreasury.currentBalance" type="number" step="0.01" />
              </UFormField>
            </div>
            <label class="flex items-center gap-2 cursor-pointer">
              <input v-model="newTreasury.isDefault" type="checkbox" class="accent-emerald-600" />
              <span>تعيين كخزينة افتراضية للصرف والتحصيل</span>
            </label>
            <UButton type="submit" color="primary" :loading="busy">حفظ الخزينة</UButton>
          </form>
        </UCard>

        <UCard class="lg:col-span-6">
          <template #header><div class="font-bold text-sm">تحويل رصيد بين الخزائن</div></template>
          <form class="space-y-2.5 text-xs" @submit.prevent="transferBetweenTreasuries">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UFormField label="من خزينة">
                <USelectMenu v-model="transferForm.fromTreasuryId" :items="treasuryOptions" value-key="value" label-key="label" />
              </UFormField>
              <UFormField label="إلى خزينة">
                <USelectMenu v-model="transferForm.toTreasuryId" :items="treasuryOptions" value-key="value" label-key="label" />
              </UFormField>
            </div>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UFormField label="المبلغ (ج.م)">
                <UInput v-model.number="transferForm.amount" type="number" step="0.01" min="0.01" required />
              </UFormField>
              <UFormField label="ملاحظات التحويل">
                <UInput v-model="transferForm.notes" placeholder="توريد بنكي / تغذية درج..." />
              </UFormField>
            </div>
            <UButton type="submit" color="primary" variant="soft" :loading="busy">تنفيذ التحويل الفوري</UButton>
          </form>
        </UCard>
      </div>

      <!-- Expenses & Recurring -->
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <UCard class="lg:col-span-6">
          <template #header><div class="font-bold text-sm">تسجيل مصروف تشغيلي / سحب</div></template>
          <form class="space-y-2.5 text-xs" @submit.prevent="createExpense">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UFormField label="بيان المصروف">
                <UInput v-model="expenseForm.title" placeholder="فاتورة كهرباء / شحن..." required />
              </UFormField>
              <UFormField label="التصنيف">
                <USelectMenu v-model="expenseForm.category" :items="expenseCategories" value-key="value" label-key="label" />
              </UFormField>
              <UFormField label="المبلغ (ج.م)">
                <UInput v-model.number="expenseForm.amount" type="number" step="0.01" min="0.01" required />
              </UFormField>
              <UFormField label="الخزينة المصروف منها">
                <USelectMenu v-model="expenseForm.treasuryId" :items="treasuryOptions" value-key="value" label-key="label" />
              </UFormField>
            </div>
            <UButton type="submit" color="primary" :loading="busy">تسجيل وخصم من الخزينة</UButton>
          </form>

          <div class="mt-4 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            <div
              v-for="e in snapshot?.expenses || []"
              :key="e.id"
              class="flex items-center justify-between py-2"
            >
              <div>
                <div class="font-bold">{{ e.title }}</div>
                <div class="text-slate-500 dark:text-slate-400">{{ e.category }} · {{ e.treasuryName || 'الخزينة' }}</div>
              </div>
              <div class="flex items-center gap-2">
                <span class="font-mono-num font-bold text-rose-600 dark:text-rose-400">-{{ fmt(e.amount) }} ج.م</span>
                <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="deleteExpense(e.id)" />
              </div>
            </div>
          </div>
        </UCard>

        <UCard class="lg:col-span-6">
          <template #header><div class="font-bold text-sm">المصروفات المتكررة المجدولة (إيجار / رواتب)</div></template>
          <form class="space-y-2.5 text-xs" @submit.prevent="createRecurring">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UFormField label="اسم الالتزام">
                <UInput v-model="recurringForm.title" placeholder="إيجار المحل الشهري" required />
              </UFormField>
              <UFormField label="التصنيف">
                <USelectMenu v-model="recurringForm.category" :items="expenseCategories" value-key="value" label-key="label" />
              </UFormField>
              <UFormField label="المبلغ">
                <UInput v-model.number="recurringForm.amount" type="number" step="0.01" min="0.01" required />
              </UFormField>
              <UFormField label="التكرار">
                <USelectMenu v-model="recurringForm.frequency" :items="recurringFreqs" value-key="value" label-key="label" />
              </UFormField>
            </div>
            <UButton type="submit" variant="outline" color="primary" :loading="busy">إضافة مصروف متكرر</UButton>
          </form>

          <div class="mt-4 space-y-2 text-xs">
            <div
              v-for="r in snapshot?.recurringExpenses || []"
              :key="r.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 dark:border-slate-800"
            >
              <div>
                <div class="font-bold">{{ r.title }} ({{ r.frequency }})</div>
                <div class="font-mono-num text-slate-500 dark:text-slate-400">
                  {{ fmt(r.amount) }} ج.م · الاستحقاق: {{ new Date(r.nextDueDate).toLocaleDateString('ar-EG') }}
                </div>
              </div>
              <div class="flex items-center gap-1.5">
                <UButton size="xs" color="primary" variant="soft" :loading="busy" @click="executeRecurring(r.id)">
                  صرف الآن
                </UButton>
                <UButton size="xs" color="error" variant="ghost" icon="i-lucide-trash-2" @click="deleteRecurring(r.id)" />
              </div>
            </div>
          </div>
        </UCard>
      </div>
    </section>

    <!-- Customers & Suppliers Mode -->
    <section v-if="mode === 'partners'" class="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <!-- Customers -->
      <div class="lg:col-span-6 space-y-4">
        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-bold text-sm">إضافة عميل جديد</div>
              <UButton size="xs" color="primary" variant="soft" icon="i-lucide-upload" @click="openPartnerImport('customer')">
                استيراد عملاء (CSV)
              </UButton>
            </div>
          </template>
          <form class="space-y-2.5 text-xs" @submit.prevent="createCustomer">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UFormField label="اسم العميل *">
                <UInput v-model="customerForm.name" placeholder="اسم العميل *" required />
              </UFormField>
              <UFormField label="رقم الهاتف">
                <UInput v-model="customerForm.phone" placeholder="رقم الهاتف" dir="ltr" />
              </UFormField>
              <UFormField label="الرصيد الافتتاحي (مدين)">
                <UInput v-model.number="customerForm.openingBalance" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
              <UFormField label="الحد الائتماني للآجل">
                <UInput v-model.number="customerForm.creditLimit" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
              <UFormField label="فئة السعر الافتراضية" class="sm:col-span-2">
                <USelectMenu v-model="customerForm.defaultPriceTier" :items="tierItems" value-key="value" label-key="label" />
              </UFormField>
            </div>
            <UButton type="submit" color="primary" :loading="busy">حفظ العميل</UButton>
          </form>
        </UCard>

        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-sm">
                دفتر العملاء ({{ filteredCustomers.length }})
              </span>
              <UInput v-model="customerFilter" icon="i-lucide-search" placeholder="بحث بالاسم أو الهاتف..." size="xs" class="w-48" />
            </div>
          </template>
          <div class="max-h-[60vh] overflow-y-auto space-y-2.5 text-xs pr-1">
            <div v-if="visibleCustomers.length === 0" class="py-6 text-center text-slate-500 dark:text-slate-400">
              لا يوجد عملاء مطابقين للبحث.
            </div>
            <div
              v-for="c in visibleCustomers"
              :key="c.id"
              class="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900/70 space-y-2"
              @contextmenu.prevent="openPartnerMenu($event, 'customer', c)"
            >
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div class="font-bold text-slate-900 dark:text-slate-100">{{ c.name }}</div>
                  <div class="text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                    {{ c.phone || 'بدون هاتف' }} · نقاط: {{ c.loyaltyPoints }} · رصيد دائن: {{ fmt(c.storeCreditBalance) }}
                  </div>
                  <div class="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                    افتتاحي: {{ fmt(c.openingBalance) }} ج.م · حد ائتمان: {{ fmt(c.creditLimit) }}
                  </div>
                </div>
                <div class="text-left font-mono-num">
                  <div :class="c.balanceDue > 0 ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-emerald-600 dark:text-emerald-400'">
                    مديونية: {{ fmt(c.balanceDue) }} ج.م
                  </div>
                  <div class="text-slate-500 dark:text-slate-400">مشتريات: {{ fmt(c.totalPurchases) }}</div>
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div class="flex items-center gap-1.5">
                  <UButton size="xs" variant="soft" color="primary" icon="i-lucide-file-spreadsheet" @click="openStatement('customer', c)">
                    كشف حساب
                  </UButton>
                  <UButton size="xs" variant="outline" color="neutral" icon="i-lucide-pencil" @click="openEditCustomer(c)">
                    تعديل
                  </UButton>
                </div>
                <div v-if="c.balanceDue > 0" class="flex items-center gap-1.5 flex-1 min-w-[180px] justify-end">
                  <UInput
                    v-model.number="collectAmounts[c.id]"
                    type="number"
                    step="0.01"
                    size="xs"
                    placeholder="مبلغ التحصيل..."
                    class="w-28 font-mono-num"
                  />
                  <UButton size="xs" color="primary" :loading="busy" @click="collectCustomer(c)">
                    تحصيل
                  </UButton>
                </div>
              </div>
            </div>

            <div v-if="visibleCustomers.length < filteredCustomers.length" ref="customerSentinelRef" class="py-2 text-center">
              <UButton size="xs" variant="soft" color="neutral" @click="customersLimit += 30">
                عرض المزيد ({{ filteredCustomers.length - visibleCustomers.length }} متبقي)
              </UButton>
            </div>
          </div>
        </UCard>
      </div>

      <!-- Suppliers -->
      <div class="lg:col-span-6 space-y-4">
        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-bold text-sm">إضافة مورد جديد</div>
              <UButton size="xs" color="primary" variant="soft" icon="i-lucide-upload" @click="openPartnerImport('supplier')">
                استيراد موردين (CSV)
              </UButton>
            </div>
          </template>
          <form class="space-y-2.5 text-xs" @submit.prevent="createSupplier">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UFormField label="اسم المورد *">
                <UInput v-model="supplierForm.name" placeholder="اسم المورد *" required />
              </UFormField>
              <UFormField label="رقم الهاتف">
                <UInput v-model="supplierForm.phone" placeholder="رقم الهاتف" dir="ltr" />
              </UFormField>
              <UFormField label="الشركة / المصنع">
                <UInput v-model="supplierForm.company" placeholder="الشركة / المصنع" />
              </UFormField>
              <UFormField label="الرصيد الافتتاحي (مستحق له)">
                <UInput v-model.number="supplierForm.openingBalance" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
              <UFormField label="التصنيف" class="sm:col-span-2">
                <UInput v-model="supplierForm.category" placeholder="التصنيف" />
              </UFormField>
            </div>
            <UButton type="submit" color="primary" :loading="busy">حفظ المورد</UButton>
          </form>
        </UCard>

        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-sm">
                دفتر الموردين ({{ filteredSuppliers.length }})
              </span>
              <UInput v-model="supplierFilter" icon="i-lucide-search" placeholder="بحث باسم المورد أو الشركة..." size="xs" class="w-48" />
            </div>
          </template>
          <div class="max-h-[60vh] overflow-y-auto space-y-2.5 text-xs pr-1">
            <div v-if="visibleSuppliers.length === 0" class="py-6 text-center text-slate-500 dark:text-slate-400">
              لا يوجد موردون مطابقون للبحث.
            </div>
            <div
              v-for="s in visibleSuppliers"
              :key="s.id"
              class="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900/70 space-y-2"
              @contextmenu.prevent="openPartnerMenu($event, 'supplier', s)"
            >
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div class="font-bold text-slate-900 dark:text-slate-100">{{ s.name }}</div>
                  <div class="text-slate-500 dark:text-slate-400">{{ s.company || s.category }} · {{ s.phone || 'بدون هاتف' }}</div>
                  <div class="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                    الرصيد الافتتاحي: {{ fmt(s.openingBalance) }} ج.م
                  </div>
                </div>
                <div class="font-mono-num font-bold" :class="s.balanceOwed > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'">
                  مستحق له: {{ fmt(s.balanceOwed) }} ج.م
                </div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div class="flex items-center gap-1.5">
                  <UButton size="xs" variant="soft" color="primary" icon="i-lucide-file-spreadsheet" @click="openStatement('supplier', s)">
                    كشف حساب
                  </UButton>
                  <UButton size="xs" variant="outline" color="neutral" icon="i-lucide-pencil" @click="openEditSupplier(s)">
                    تعديل
                  </UButton>
                </div>
                <div v-if="s.balanceOwed > 0" class="flex items-center gap-1.5 flex-1 min-w-[180px] justify-end">
                  <UInput
                    v-model.number="paySupplierAmounts[s.id]"
                    type="number"
                    step="0.01"
                    size="xs"
                    placeholder="دفعة سداد..."
                    class="w-28 font-mono-num"
                  />
                  <UButton size="xs" color="warning" :loading="busy" @click="paySupplier(s)">
                    سداد
                  </UButton>
                </div>
              </div>
            </div>

            <div v-if="visibleSuppliers.length < filteredSuppliers.length" ref="supplierSentinelRef" class="py-2 text-center">
              <UButton size="xs" variant="soft" color="neutral" @click="suppliersLimit += 30">
                عرض المزيد ({{ filteredSuppliers.length - visibleSuppliers.length }} متبقي)
              </UButton>
            </div>
          </div>
        </UCard>
      </div>

      <!-- Edit Customer Modal -->
      <UModal v-model:open="editCustomerOpen" title="تعديل بيانات العميل والرصيد الافتتاحي" class="max-w-lg">
        <template #body>
          <form class="space-y-3 text-xs" @submit.prevent="saveEditCustomer">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UFormField label="اسم العميل *">
                <UInput v-model="editCustomerForm.name" required />
              </UFormField>
              <UFormField label="الهاتف">
                <UInput v-model="editCustomerForm.phone" dir="ltr" />
              </UFormField>
              <UFormField label="الرصيد الافتتاحي (ج.م)">
                <UInput v-model.number="editCustomerForm.openingBalance" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
              <UFormField label="الحد الائتماني">
                <UInput v-model.number="editCustomerForm.creditLimit" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
              <UFormField label="فئة السعر الافتراضية" class="sm:col-span-2">
                <USelectMenu v-model="editCustomerForm.defaultPriceTier" :items="tierItems" value-key="value" label-key="label" />
              </UFormField>
              <UFormField label="ملاحظات" class="sm:col-span-2">
                <UInput v-model="editCustomerForm.notes" />
              </UFormField>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <UButton type="button" variant="outline" color="neutral" @click="editCustomerOpen = false">إلغاء</UButton>
              <UButton type="submit" color="primary" :loading="busy">حفظ التعديلات</UButton>
            </div>
          </form>
        </template>
      </UModal>

      <!-- Edit Supplier Modal -->
      <UModal v-model:open="editSupplierOpen" title="تعديل بيانات المورد والرصيد الافتتاحي" class="max-w-lg">
        <template #body>
          <form class="space-y-3 text-xs" @submit.prevent="saveEditSupplier">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <UFormField label="اسم المورد *">
                <UInput v-model="editSupplierForm.name" required />
              </UFormField>
              <UFormField label="الهاتف">
                <UInput v-model="editSupplierForm.phone" dir="ltr" />
              </UFormField>
              <UFormField label="الشركة / المصنع">
                <UInput v-model="editSupplierForm.company" />
              </UFormField>
              <UFormField label="الرصيد الافتتاحي (ج.م)">
                <UInput v-model.number="editSupplierForm.openingBalance" type="number" step="0.01" min="0" class="font-mono-num" />
              </UFormField>
              <UFormField label="التصنيف" class="sm:col-span-2">
                <UInput v-model="editSupplierForm.category" />
              </UFormField>
              <UFormField label="ملاحظات" class="sm:col-span-2">
                <UInput v-model="editSupplierForm.notes" />
              </UFormField>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <UButton type="button" variant="outline" color="neutral" @click="editSupplierOpen = false">إلغاء</UButton>
              <UButton type="submit" color="primary" :loading="busy">حفظ التعديلات</UButton>
            </div>
          </form>
        </template>
      </UModal>

      <!-- Batch Import Customers / Suppliers Modal -->
      <UModal
        v-model:open="importPartnerOpen"
        :title="importPartnerType === 'customer' ? 'استيراد بيانات العملاء بالرصيد الافتتاحي (CSV)' : 'استيراد بيانات الموردين بالرصيد الافتتاحي (CSV)'"
        class="max-w-2xl"
      >
        <template #body>
          <div class="space-y-3 text-xs">
            <div class="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
              <div class="font-bold mb-1">صيغة الأعمدة المدعومة (CSV أو لصق من Excel):</div>
              <div v-if="importPartnerType === 'customer'" class="font-mono-num text-[11px] text-slate-600 dark:text-slate-300" dir="ltr">
                الاسم,الهاتف,الرصيد الافتتاحي,الحد الائتماني,ملاحظات
              </div>
              <div v-else class="font-mono-num text-[11px] text-slate-600 dark:text-slate-300" dir="ltr">
                الاسم,الهاتف,الشركة,التصنيف,الرصيد الافتتاحي,ملاحظات
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept=".csv,.txt,.tsv"
                class="text-xs file:ml-2 file:rounded file:border-0 file:bg-emerald-600 file:px-3 file:py-1 file:text-white"
                @change="handlePartnerFile"
              />
              <USelectMenu
                v-model="importDuplicateMode"
                :items="[
                  { label: 'تحديث الموجودين', value: 'update' },
                  { label: 'تخطي المكرر', value: 'skip' },
                ]"
                value-key="value"
                label-key="label"
                class="w-40"
              />
            </div>

            <textarea
              v-model="importPartnerText"
              rows="6"
              dir="auto"
              placeholder="ألصق هنا بيانات العملاء أو الموردين من Excel أو CSV..."
              class="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />

            <div class="flex justify-end gap-2">
              <UButton variant="outline" color="neutral" @click="importPartnerOpen = false">إغلاق</UButton>
              <UButton color="primary" :loading="busy" @click="submitPartnerImport">
                استيراد البيانات الآن
              </UButton>
            </div>
          </div>
        </template>
      </UModal>

      <!-- Master + Details Partner Statement Modal -->
      <UModal
        v-model:open="statementOpen"
        :title="statementTitle"
        class="max-w-4xl"
      >
        <template #body>
          <div v-if="statementLoading" class="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            جاري تحميل كشف الحساب التفصيلي...
          </div>
          <div v-else-if="statementData" class="space-y-4 text-xs">
            <!-- Toolbar -->
            <div class="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-900">
              <div class="flex flex-wrap items-center gap-2">
                <UInput v-model="statementFrom" type="date" size="xs" dir="ltr" />
                <span class="text-slate-500">إلى</span>
                <UInput v-model="statementTo" type="date" size="xs" dir="ltr" />
                <UButton size="xs" color="primary" variant="soft" @click="reloadStatement">تصفية</UButton>
              </div>
              <div class="flex flex-wrap items-center gap-3">
                <label class="flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input v-model="statementWithItems" type="checkbox" class="accent-emerald-600" />
                  <span>عرض الأصناف التفصيلية (Master + Details)</span>
                </label>
                <UButton size="xs" icon="i-lucide-printer" @click="printStatement">طباعة</UButton>
              </div>
            </div>

            <!-- Summary KPIs -->
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono-num">
              <div class="rounded-lg border p-2.5 dark:border-slate-700">
                <div class="text-slate-500 dark:text-slate-400">الرصيد الافتتاحي</div>
                <div class="text-sm font-bold mt-0.5">
                  {{ fmt(statementType === 'customer' ? statementData.customer?.openingBalance : statementData.supplier?.openingBalance) }} ج.م
                </div>
              </div>
              <div class="rounded-lg border p-2.5 dark:border-slate-700">
                <div class="text-slate-500 dark:text-slate-400">إجمالي الفواتير</div>
                <div class="text-sm font-bold mt-0.5 text-emerald-600 dark:text-emerald-400">
                  {{ fmt(statementTotals.totalGross) }} ج.م
                </div>
              </div>
              <div class="rounded-lg border p-2.5 dark:border-slate-700">
                <div class="text-slate-500 dark:text-slate-400">المدفوع / المحصل</div>
                <div class="text-sm font-bold mt-0.5">
                  {{ fmt(statementTotals.totalPaid) }} ج.م
                </div>
              </div>
              <div class="rounded-lg border p-2.5 dark:border-slate-700">
                <div class="text-slate-500 dark:text-slate-400">الرصيد الحالي المستحق</div>
                <div class="text-sm font-bold mt-0.5 text-rose-600 dark:text-rose-400">
                  {{ fmt(statementType === 'customer' ? statementData.customer?.balanceDue : statementData.supplier?.balanceOwed) }} ج.م
                </div>
              </div>
            </div>

            <!-- Master + Details Table -->
            <div class="max-h-[55vh] overflow-y-auto space-y-2.5">
              <div
                v-if="statementRecords.length === 0"
                class="py-6 text-center text-slate-500 dark:text-slate-400"
              >
                لا توجد حركات فواتير خلال الفترة المحددة.
              </div>
              <div
                v-for="doc in statementRecords"
                :key="doc.id"
                class="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden"
              >
                <div class="flex flex-wrap items-center justify-between gap-2 bg-slate-100 px-3 py-2 font-mono-num dark:bg-slate-800/80">
                  <div class="font-bold">
                    {{ doc.docNumber }} · {{ new Date(doc.createdAt).toLocaleDateString('ar-EG') }}
                  </div>
                  <div class="flex flex-wrap gap-3 text-[11px]">
                    <span>الإجمالي: <strong>{{ fmt(doc.grandTotal) }}</strong></span>
                    <span>المدفوع: <strong>{{ fmt(doc.paidAmount) }}</strong></span>
                    <span v-if="doc.returnedTotal > 0" class="text-rose-600 dark:text-rose-400">مرتجع: -{{ fmt(doc.returnedTotal) }}</span>
                  </div>
                </div>

                <table v-if="statementWithItems && (doc.items || []).length > 0" class="w-full text-right text-[11px]">
                  <thead class="bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                    <tr>
                      <th class="px-2.5 py-1.5">الصنف</th>
                      <th class="px-2.5 py-1.5">الكمية</th>
                      <th class="px-2.5 py-1.5">السعر</th>
                      <th class="px-2.5 py-1.5">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 dark:divide-slate-800 font-mono-num">
                    <tr v-for="it in doc.items" :key="it.id">
                      <td class="px-2.5 py-1 font-sans">{{ it.productName }}</td>
                      <td class="px-2.5 py-1">{{ it.quantity }} {{ it.unit }}</td>
                      <td class="px-2.5 py-1">{{ fmt(it.unitPrice ?? it.unitCost) }}</td>
                      <td class="px-2.5 py-1 font-bold">{{ fmt(it.lineTotal) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <!-- Customer Debt Collections -->
              <div v-if="statementType === 'customer' && (statementData.collections || []).length > 0" class="pt-2">
                <div class="font-bold mb-1.5 text-slate-700 dark:text-slate-200">سندات تحصيل المديونيات:</div>
                <div
                  v-for="col in statementData.collections"
                  :key="col.id"
                  class="flex items-center justify-between rounded border px-3 py-1.5 font-mono-num dark:border-slate-700"
                >
                  <span>{{ new Date(col.createdAt).toLocaleDateString('ar-EG') }} · {{ col.treasuryName }}</span>
                  <span class="font-bold text-emerald-600 dark:text-emerald-400">+{{ fmt(col.amount) }} ج.م</span>
                </div>
              </div>
            </div>
          </div>
        </template>
      </UModal>

      <!-- Floating Context Menu -->
      <div
        v-if="partnerCtxMenu"
        class="fixed z-50 min-w-[190px] rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        :style="{ left: `${partnerCtxMenu.x}px`, top: `${partnerCtxMenu.y}px` }"
        @click.stop
      >
        <button
          v-for="(act, idx) in partnerCtxMenu.items"
          :key="idx"
          type="button"
          class="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-right text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          @click="runCtxAction(act.action)"
        >
          <UIcon :name="act.icon" class="h-3.5 w-3.5" />
          <span>{{ act.label }}</span>
        </button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  mode: 'treasuries' | 'partners';
}>();

const emit = defineEmits<{
  notify: [msg: string];
  error: [msg: string];
}>();

const { snapshot, apiFetch, refresh } = useTajirStore();
const busy = ref(false);

const treasuryOptions = computed(() =>
  (snapshot.value?.treasuries || []).map((t: any) => ({
    label: `${t.name} (${Number(t.currentBalance || 0).toFixed(2)})`,
    value: t.id,
  }))
);

const treasuryTypes = [
  { label: 'درج نقدي (كاش)', value: 'CASH_DRAWER' },
  { label: 'حساب بنكي', value: 'BANK_ACCOUNT' },
  { label: 'ماكينة فيزا POS', value: 'BANK_POS' },
  { label: 'محفظة إلكترونية', value: 'WALLET' },
  { label: 'إنستا باي', value: 'INSTAPAY' },
];

const expenseCategories = [
  { label: 'إيجار', value: 'RENT' },
  { label: 'كهرباء / مياه / إنترنت', value: 'UTILITIES' },
  { label: 'رواتب', value: 'SALARIES' },
  { label: 'شحن ونقل', value: 'SHIPPING' },
  { label: 'صيانة', value: 'MAINTENANCE' },
  { label: 'تسويق', value: 'MARKETING' },
  { label: 'مسحوبات شخصية', value: 'OWNER_DRAW' },
  { label: 'مصروفات أخرى', value: 'OTHER' },
];

const recurringFreqs = [
  { label: 'يومي', value: 'DAILY' },
  { label: 'أسبوعي', value: 'WEEKLY' },
  { label: 'شهري', value: 'MONTHLY' },
];

const tierItems = [
  { label: 'قطاعي', value: 'RETAIL' },
  { label: 'نص جملة', value: 'HALF_WHOLESALE' },
  { label: 'جملة', value: 'WHOLESALE' },
];

const newTreasury = reactive({
  name: '',
  type: 'CASH_DRAWER',
  accountNumber: '',
  currentBalance: 0,
  isDefault: false,
});

const transferForm = reactive({
  fromTreasuryId: '',
  toTreasuryId: '',
  amount: 0,
  notes: '',
});

const expenseForm = reactive({
  title: '',
  category: 'UTILITIES',
  amount: 0,
  treasuryId: '',
});

const recurringForm = reactive({
  title: '',
  category: 'RENT',
  amount: 0,
  frequency: 'MONTHLY',
});

const customerForm = reactive({
  name: '',
  phone: '',
  openingBalance: 0,
  creditLimit: 0,
  defaultPriceTier: 'RETAIL',
});

const supplierForm = reactive({
  name: '',
  phone: '',
  company: '',
  category: 'توريد عام',
  openingBalance: 0,
});

const collectAmounts = reactive<Record<string, number>>({});
const paySupplierAmounts = reactive<Record<string, number>>({});

// Search & Infinite Scroll for Customers / Suppliers
const customerFilter = ref('');
const supplierFilter = ref('');
const customersLimit = ref(30);
const suppliersLimit = ref(30);
const customerSentinelRef = ref<HTMLElement | null>(null);
const supplierSentinelRef = ref<HTMLElement | null>(null);

const filteredCustomers = computed(() => {
  const q = customerFilter.value.trim().toLowerCase();
  const list = snapshot.value?.customers || [];
  if (!q) return list;
  return list.filter((c: any) => (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q));
});
const visibleCustomers = computed(() => filteredCustomers.value.slice(0, customersLimit.value));

const filteredSuppliers = computed(() => {
  const q = supplierFilter.value.trim().toLowerCase();
  const list = snapshot.value?.suppliers || [];
  if (!q) return list;
  return list.filter(
    (s: any) =>
      (s.name || '').toLowerCase().includes(q) ||
      (s.company || '').toLowerCase().includes(q) ||
      (s.phone || '').includes(q)
  );
});
const visibleSuppliers = computed(() => filteredSuppliers.value.slice(0, suppliersLimit.value));

watch(customerFilter, () => {
  customersLimit.value = 30;
});
watch(supplierFilter, () => {
  suppliersLimit.value = 30;
});

onMounted(() => {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
  const obs = new IntersectionObserver((entries) => {
    for (const ent of entries) {
      if (!ent.isIntersecting) continue;
      if (ent.target === customerSentinelRef.value) customersLimit.value += 30;
      if (ent.target === supplierSentinelRef.value) suppliersLimit.value += 30;
    }
  });
  watchEffect(() => {
    obs.disconnect();
    if (customerSentinelRef.value) obs.observe(customerSentinelRef.value);
    if (supplierSentinelRef.value) obs.observe(supplierSentinelRef.value);
  });
  window.addEventListener('click', closeCtxMenu);
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('click', closeCtxMenu);
  }
});

watch(
  treasuryOptions,
  (opts) => {
    if (opts.length > 0) {
      if (!transferForm.fromTreasuryId) transferForm.fromTreasuryId = opts[0].value;
      if (!transferForm.toTreasuryId && opts[1]) transferForm.toTreasuryId = opts[1].value;
      if (!expenseForm.treasuryId) expenseForm.treasuryId = opts[0].value;
    }
  },
  { immediate: true }
);

function runOp(fn: () => Promise<void>) {
  busy.value = true;
  fn()
    .catch((err: any) => {
      emit('error', err?.data?.statusMessage || err?.message || 'حدث خطأ أثناء تنفيذ العملية');
    })
    .finally(() => {
      busy.value = false;
    });
}

function createTreasury() {
  runOp(async () => {
    await apiFetch('/api/treasuries', { method: 'POST', body: newTreasury });
    newTreasury.name = '';
    newTreasury.accountNumber = '';
    newTreasury.currentBalance = 0;
    await refresh();
    emit('notify', 'تمت إضافة الخزينة بنجاح');
  });
}

function transferBetweenTreasuries() {
  runOp(async () => {
    await apiFetch('/api/treasuries/transfer', { method: 'POST', body: transferForm });
    transferForm.amount = 0;
    transferForm.notes = '';
    await refresh();
    emit('notify', 'تم تنفيذ التحويل بين الخزائن بنجاح');
  });
}

function createExpense() {
  runOp(async () => {
    await apiFetch('/api/expenses', {
      method: 'POST',
      body: { ...expenseForm, paymentSource: 'CASH_DRAWER' },
    });
    expenseForm.title = '';
    expenseForm.amount = 0;
    await refresh();
    emit('notify', 'تم تسجيل المصروف وخصم قيمته من الخزينة');
  });
}

function deleteExpense(id: string) {
  runOp(async () => {
    await apiFetch(`/api/expenses/${id}`, { method: 'DELETE' });
    await refresh();
    emit('notify', 'تم حذف المصروف واسترداد قيمته للخزينة');
  });
}

function createRecurring() {
  runOp(async () => {
    await apiFetch('/api/expenses/recurring', { method: 'POST', body: recurringForm });
    recurringForm.title = '';
    recurringForm.amount = 0;
    await refresh();
    emit('notify', 'تمت جدولة المصروف المتكرر');
  });
}

function executeRecurring(id: string) {
  runOp(async () => {
    await apiFetch(`/api/expenses/recurring/${id}/execute`, { method: 'POST', body: {} });
    await refresh();
    emit('notify', 'تم صرف المصروف المتكرر وتحديث موعد الاستحقاق القادم');
  });
}

function deleteRecurring(id: string) {
  runOp(async () => {
    await apiFetch(`/api/expenses/recurring/${id}`, { method: 'DELETE' });
    await refresh();
    emit('notify', 'تم إلغاء المصروف المتكرر');
  });
}

function createCustomer() {
  runOp(async () => {
    await apiFetch('/api/customers', { method: 'POST', body: customerForm });
    customerForm.name = '';
    customerForm.phone = '';
    customerForm.openingBalance = 0;
    customerForm.creditLimit = 0;
    await refresh();
    emit('notify', 'تمت إضافة العميل بالرصيد الافتتاحي بنجاح');
  });
}

function collectCustomer(c: any) {
  const amount = Number(collectAmounts[c.id] || c.balanceDue || 0);
  if (amount <= 0) return;
  runOp(async () => {
    await apiFetch(`/api/customers/${c.id}/collect`, { method: 'POST', body: { amount } });
    collectAmounts[c.id] = 0;
    await refresh();
    emit('notify', `تم تحصيل ${amount.toFixed(2)} ج.م من العميل ${c.name}`);
  });
}

function createSupplier() {
  runOp(async () => {
    await apiFetch('/api/suppliers', { method: 'POST', body: supplierForm });
    supplierForm.name = '';
    supplierForm.phone = '';
    supplierForm.company = '';
    supplierForm.openingBalance = 0;
    await refresh();
    emit('notify', 'تمت إضافة المورد بالرصيد الافتتاحي بنجاح');
  });
}

function paySupplier(s: any) {
  const amount = Number(paySupplierAmounts[s.id] || s.balanceOwed || 0);
  if (amount <= 0) return;
  runOp(async () => {
    await apiFetch(`/api/suppliers/${s.id}/pay`, { method: 'POST', body: { amount } });
    paySupplierAmounts[s.id] = 0;
    await refresh();
    emit('notify', `تم سداد ${amount.toFixed(2)} ج.م للمورد ${s.name}`);
  });
}

// Edit Customer / Supplier Modals
const editCustomerOpen = ref(false);
const editCustomerForm = reactive({
  id: '',
  name: '',
  phone: '',
  openingBalance: 0,
  creditLimit: 0,
  defaultPriceTier: 'RETAIL',
  notes: '',
});

function openEditCustomer(c: any) {
  editCustomerForm.id = c.id;
  editCustomerForm.name = c.name || '';
  editCustomerForm.phone = c.phone || '';
  editCustomerForm.openingBalance = Number(c.openingBalance || 0);
  editCustomerForm.creditLimit = Number(c.creditLimit || 0);
  editCustomerForm.defaultPriceTier = c.defaultPriceTier || 'RETAIL';
  editCustomerForm.notes = c.notes || '';
  editCustomerOpen.value = true;
}

function saveEditCustomer() {
  runOp(async () => {
    await apiFetch(`/api/customers/${editCustomerForm.id}`, {
      method: 'PATCH',
      body: {
        name: editCustomerForm.name,
        phone: editCustomerForm.phone,
        openingBalance: Number(editCustomerForm.openingBalance || 0),
        creditLimit: Number(editCustomerForm.creditLimit || 0),
        defaultPriceTier: editCustomerForm.defaultPriceTier,
        notes: editCustomerForm.notes,
      },
    });
    editCustomerOpen.value = false;
    await refresh();
    emit('notify', 'تم تحديث بيانات العميل والرصيد الافتتاحي بنجاح');
  });
}

const editSupplierOpen = ref(false);
const editSupplierForm = reactive({
  id: '',
  name: '',
  phone: '',
  company: '',
  category: '',
  openingBalance: 0,
  notes: '',
});

function openEditSupplier(s: any) {
  editSupplierForm.id = s.id;
  editSupplierForm.name = s.name || '';
  editSupplierForm.phone = s.phone || '';
  editSupplierForm.company = s.company || '';
  editSupplierForm.category = s.category || 'توريد عام';
  editSupplierForm.openingBalance = Number(s.openingBalance || 0);
  editSupplierForm.notes = s.notes || '';
  editSupplierOpen.value = true;
}

function saveEditSupplier() {
  runOp(async () => {
    await apiFetch(`/api/suppliers/${editSupplierForm.id}`, {
      method: 'PATCH',
      body: {
        name: editSupplierForm.name,
        phone: editSupplierForm.phone,
        company: editSupplierForm.company,
        category: editSupplierForm.category,
        openingBalance: Number(editSupplierForm.openingBalance || 0),
        notes: editSupplierForm.notes,
      },
    });
    editSupplierOpen.value = false;
    await refresh();
    emit('notify', 'تم تحديث بيانات المورد والرصيد الافتتاحي بنجاح');
  });
}

// Batch Import Customers / Suppliers
const importPartnerOpen = ref(false);
const importPartnerType = ref<'customer' | 'supplier'>('customer');
const importPartnerText = ref('');
const importDuplicateMode = ref<'update' | 'skip'>('update');

function openPartnerImport(kind: 'customer' | 'supplier') {
  importPartnerType.value = kind;
  importPartnerText.value = '';
  importPartnerOpen.value = true;
}

function handlePartnerFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    importPartnerText.value = String(reader.result || '');
  };
  reader.readAsText(file, 'utf-8');
}

function submitPartnerImport() {
  const rawLines = importPartnerText.value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length === 0) {
    emit('error', 'يرجى لصق بيانات أو اختيار ملف للاستيراد أولاً.');
    return;
  }
  const sep = rawLines[0].includes('\t') ? '\t' : ',';
  const parsed = rawLines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, '')));
  const firstHeader = (parsed[0]?.[0] || '').toLowerCase();
  const startIdx = firstHeader.includes('اسم') || firstHeader === 'name' ? 1 : 0;
  const dataRows = parsed.slice(startIdx).filter((cols) => cols[0]);
  if (dataRows.length === 0) {
    emit('error', 'لم يتم العثور على صفوف صالحة للاستيراد.');
    return;
  }

  runOp(async () => {
    if (importPartnerType.value === 'customer') {
      const rows = dataRows.map((cols) => ({
        name: cols[0],
        phone: cols[1] || '',
        openingBalance: Math.max(0, Number(cols[2] || 0) || 0),
        creditLimit: Math.max(0, Number(cols[3] || 0) || 0),
        notes: cols[4] || '',
      }));
      const res = await apiFetch('/api/customers/import', {
        method: 'POST',
        body: { rows, duplicateMode: importDuplicateMode.value },
      });
      importPartnerOpen.value = false;
      await refresh();
      emit('notify', `تم استيراد العملاء (${res.created} جديد، ${res.updated} محدث، ${res.skipped} متخطى)`);
    } else {
      const rows = dataRows.map((cols) => ({
        name: cols[0],
        phone: cols[1] || '',
        company: cols[2] || '',
        category: cols[3] || 'توريد عام',
        openingBalance: Math.max(0, Number(cols[4] || 0) || 0),
        notes: cols[5] || '',
      }));
      const res = await apiFetch('/api/suppliers/import', {
        method: 'POST',
        body: { rows, duplicateMode: importDuplicateMode.value },
      });
      importPartnerOpen.value = false;
      await refresh();
      emit('notify', `تم استيراد الموردين (${res.created} جديد، ${res.updated} محدث، ${res.skipped} متخطى)`);
    }
  });
}

// Master + Details Statement Modal
const statementOpen = ref(false);
const statementType = ref<'customer' | 'supplier'>('customer');
const statementPartner = ref<any>(null);
const statementData = ref<any>(null);
const statementLoading = ref(false);
const statementFrom = ref('');
const statementTo = ref('');
const statementWithItems = ref(true);

const statementTitle = computed(() => {
  const label = statementType.value === 'customer' ? 'كشف حساب العميل' : 'كشف حساب المورد';
  return `${label}: ${statementPartner.value?.name || ''}`;
});

const statementRecords = computed(() => {
  if (!statementData.value) return [];
  if (statementType.value === 'customer') {
    return (statementData.value.invoices || []).map((inv: any) => ({
      ...inv,
      docNumber: inv.invoiceNumber,
      items: (inv.items || []).map((it: any) => ({ ...it, unitPrice: it.unitPriceSnapshot })),
    }));
  }
  return (statementData.value.purchases || []).map((po: any) => ({
    ...po,
    docNumber: po.purchaseNumber,
  }));
});

const statementTotals = computed(() => {
  const docs = statementRecords.value;
  return {
    totalGross: docs.reduce((s: number, d: any) => s + Number(d.grandTotal || 0), 0),
    totalPaid: docs.reduce((s: number, d: any) => s + Number(d.paidAmount || 0), 0),
  };
});

async function openStatement(kind: 'customer' | 'supplier', partner: any) {
  statementType.value = kind;
  statementPartner.value = partner;
  statementFrom.value = '';
  statementTo.value = '';
  statementOpen.value = true;
  await reloadStatement();
}

async function reloadStatement() {
  if (!statementPartner.value) return;
  statementLoading.value = true;
  try {
    const params = new URLSearchParams();
    if (statementFrom.value) params.set('fromDate', statementFrom.value);
    if (statementTo.value) params.set('toDate', statementTo.value);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const path =
      statementType.value === 'customer'
        ? `/api/customers/${statementPartner.value.id}/statement${qs}`
        : `/api/suppliers/${statementPartner.value.id}/statement${qs}`;
    statementData.value = await apiFetch(path);
  } catch (err: any) {
    emit('error', err?.data?.statusMessage || err?.message || 'تعذر تحميل كشف الحساب');
  } finally {
    statementLoading.value = false;
  }
}

function printStatement() {
  if (typeof window !== 'undefined') window.print();
}

// Right-Click Context Menu for Partner Cards
const partnerCtxMenu = ref<{
  x: number;
  y: number;
  items: Array<{ label: string; icon: string; action: () => void }>;
} | null>(null);

function closeCtxMenu() {
  partnerCtxMenu.value = null;
}

function runCtxAction(fn: () => void) {
  partnerCtxMenu.value = null;
  fn();
}

function openPartnerMenu(e: MouseEvent, kind: 'customer' | 'supplier', partner: any) {
  const items: Array<{ label: string; icon: string; action: () => void }> = [
    { label: 'عرض كشف حساب تفصيلي', icon: 'i-lucide-file-spreadsheet', action: () => openStatement(kind, partner) },
    {
      label: 'تعديل البيانات والرصيد الافتتاحي',
      icon: 'i-lucide-pencil',
      action: () => (kind === 'customer' ? openEditCustomer(partner) : openEditSupplier(partner)),
    },
  ];
  if (kind === 'customer' && Number(partner.balanceDue || 0) > 0) {
    items.push({
      label: `تحصيل كامل المديونية (${fmt(partner.balanceDue)})`,
      icon: 'i-lucide-coins',
      action: () => {
        collectAmounts[partner.id] = Number(partner.balanceDue);
        collectCustomer(partner);
      },
    });
  }
  if (kind === 'supplier' && Number(partner.balanceOwed || 0) > 0) {
    items.push({
      label: `سداد كامل المستحق (${fmt(partner.balanceOwed)})`,
      icon: 'i-lucide-wallet',
      action: () => {
        paySupplierAmounts[partner.id] = Number(partner.balanceOwed);
        paySupplier(partner);
      },
    });
  }
  const maxW = typeof window !== 'undefined' ? window.innerWidth - 210 : e.clientX;
  const maxH = typeof window !== 'undefined' ? window.innerHeight - 160 : e.clientY;
  partnerCtxMenu.value = {
    x: Math.max(8, Math.min(e.clientX, maxW)),
    y: Math.max(8, Math.min(e.clientY, maxH)),
    items,
  };
}

function treasuryTypeLabel(type: string) {
  const map: Record<string, string> = {
    CASH_DRAWER: 'درج نقدي',
    BANK_ACCOUNT: 'بنك',
    BANK_POS: 'فيزا POS',
    WALLET: 'محفظة',
    INSTAPAY: 'إنستا باي',
  };
  return map[type] || type;
}

function fmt(val: unknown) {
  return Number(val || 0).toFixed(2);
}
</script>
