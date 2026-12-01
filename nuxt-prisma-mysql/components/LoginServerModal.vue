<template>
  <UModal v-model:open="open" title="بوابة الدخول وإعدادات سيرفر وقاعدة البيانات" class="max-w-xl">
    <template #body>
      <UTabs v-model="activeTab" :items="tabItems" class="w-full">
        <template #login>
          <form class="space-y-4 pt-3" @submit.prevent="submitPin">
            <UFormField label="حساب الموظف أو صاحب المحل">
              <USelectMenu
                v-model="selectedUserId"
                :items="staffItems"
                value-key="value"
                label-key="label"
                class="w-full"
              />
            </UFormField>

            <UFormField label="الرمز السري (PIN)">
              <UInput
                v-model="pin"
                type="password"
                placeholder="أدخل رمز PIN الخاص بك..."
                required
                class="w-full font-mono-num"
              />
            </UFormField>

            <UAlert v-if="loginErr" color="error" variant="soft" :title="loginErr" />

            <div class="flex items-center justify-between pt-2">
              <div class="flex items-center gap-2">
                <UButton variant="soft" color="neutral" icon="i-lucide-database" @click="activeTab = 'server'">
                  سيرفر قاعدة البيانات
                </UButton>
                <UButton
                  v-if="authToken || snapshot?.authenticated"
                  variant="ghost"
                  color="error"
                  size="xs"
                  @click="handleLogout"
                >
                  تسجيل خروج
                </UButton>
              </div>
              <UButton type="submit" color="primary" :loading="verifying">دخول موثق للنظام</UButton>
            </div>
          </form>
        </template>

        <template #server>
          <div class="space-y-4 pt-3 text-xs">
            <UFormField label="عنوان سيرفر النظام (اتركه فارغاً للنطاق الحالي)">
              <UInput v-model="draftServerUrl" dir="ltr" placeholder="https://tajirpro.vercel.app" class="w-full" />
            </UFormField>

            <UFormField
              v-if="!authToken && !snapshot?.authenticated"
              label="رمز PIN المالك (للتحقق عند تبديل قاعدة البيانات من شاشة الدخول)"
            >
              <UInput
                v-model="adminPin"
                type="password"
                dir="ltr"
                placeholder="أدخل PIN المالك عند الحاجة..."
                class="w-full font-mono-num"
              />
            </UFormField>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <UFormField label="مضيف الخادم (Host)">
                <UInput v-model="mysql.host" dir="ltr" class="w-full" />
              </UFormField>
              <UFormField label="المنفذ (Port)">
                <UInput v-model.number="mysql.port" type="number" dir="ltr" class="w-full" />
              </UFormField>
              <UFormField label="اسم المستخدم (User)">
                <UInput v-model="mysql.user" dir="ltr" class="w-full" />
              </UFormField>
              <UFormField label="كلمة المرور (Password)">
                <div class="flex items-center gap-1.5">
                  <UInput
                    v-model="mysql.password"
                    :type="showPassword ? 'text' : 'password'"
                    dir="ltr"
                    class="w-full"
                  />
                  <UButton
                    type="button"
                    size="xs"
                    variant="ghost"
                    color="neutral"
                    :icon="showPassword ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                    @click="showPassword = !showPassword"
                  />
                </div>
              </UFormField>

              <div class="sm:col-span-2 flex flex-wrap items-end gap-2">
                <UFormField label="قاعدة البيانات المختارة لبدء النظام" class="flex-1 min-w-[200px]">
                  <USelectMenu
                    v-model="mysql.database"
                    :items="databaseItems"
                    value-key="value"
                    label-key="label"
                    searchable
                    placeholder="اختر قاعدة البيانات..."
                    class="w-full"
                  />
                </UFormField>
                <UButton
                  variant="soft"
                  color="neutral"
                  icon="i-lucide-refresh-cw"
                  :loading="fetchingDatabases"
                  @click="fetchDatabases"
                >
                  جلب قواعد البيانات
                </UButton>
              </div>

              <label class="sm:col-span-2 flex items-center gap-2 cursor-pointer">
                <input v-model="mysql.ssl" type="checkbox" class="accent-emerald-600" />
                <span>تفعيل اتصال SSL/TLS (مطلوب لقواعد البيانات السحابية)</span>
              </label>
            </div>

            <UAlert
              v-if="mysqlStatus"
              :color="mysqlStatus.ok ? 'success' : 'warning'"
              variant="soft"
              :title="mysqlStatus.message"
            />

            <div class="flex flex-wrap justify-between gap-2 pt-1">
              <UButton variant="ghost" color="neutral" size="xs" @click="activeTab = 'login'">
                العودة لتسجيل الدخول
              </UButton>
              <div class="flex flex-wrap gap-2">
                <UButton variant="outline" color="neutral" :loading="testingMysql" @click="testMysql(false)">
                  اختبار الاتصال
                </UButton>
                <UButton color="primary" :loading="testingMysql" @click="testMysql(true)">
                  اعتماد قاعدة البيانات وبدء النظام
                </UButton>
              </div>
            </div>
          </div>
        </template>
      </UTabs>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    initialTab?: 'login' | 'server';
  }>(),
  { initialTab: 'login' }
);

const open = defineModel<boolean>('open', { default: false });
const { snapshot, currentUserId, serverUrl, authToken, setServerUrl, apiFetch, loginWithPin, logout, refresh } =
  useTajirStore();

const activeTab = ref<'login' | 'server'>(props.initialTab);
const selectedUserId = ref(currentUserId.value);
const pin = ref('');
const adminPin = ref('');
const showPassword = ref(false);
const verifying = ref(false);
const loginErr = ref('');

const draftServerUrl = ref(serverUrl.value);
const testingMysql = ref(false);
const fetchingDatabases = ref(false);
const availableDatabases = ref<string[]>(['tajirpro_pos']);
const mysqlStatus = ref<{ ok: boolean; message: string } | null>(null);
const mysql = reactive({
  host: '127.0.0.1',
  port: 3306,
  database: 'tajirpro_pos',
  user: 'tajirpro_user',
  password: '',
  ssl: false,
});

const tabItems = [
  { label: 'دخول الموظف (PIN)', value: 'login', slot: 'login' },
  { label: 'سيرفر وقاعدة البيانات', value: 'server', slot: 'server' },
];

const staffItems = computed(() => {
  const list = snapshot.value?.staff || [
    { id: 'usr-owner', name: 'الحاج محمود (المالك)', role: 'OWNER' },
    { id: 'usr-manager', name: 'أحمد سعيد (المدير)', role: 'MANAGER' },
    { id: 'usr-cashier', name: 'كريم عادل (كاشير)', role: 'CASHIER' },
  ];
  return list.map((u: any) => ({
    label: `${u.name} (${u.role})`,
    value: u.id,
  }));
});

const databaseItems = computed(() => {
  const unique = Array.from(new Set([mysql.database, ...availableDatabases.value].filter(Boolean)));
  return unique.map((db) => ({ label: db, value: db }));
});

watch(
  () => props.initialTab,
  (tab) => {
    activeTab.value = tab;
  }
);

watch(open, (val) => {
  if (val) {
    activeTab.value = props.initialTab;
    selectedUserId.value = currentUserId.value || staffItems.value[0]?.value || 'usr-owner';
    pin.value = '';
    adminPin.value = '';
    draftServerUrl.value = serverUrl.value;
    loginErr.value = '';
    mysqlStatus.value = null;
  }
});

async function submitPin() {
  verifying.value = true;
  loginErr.value = '';
  try {
    await loginWithPin(selectedUserId.value, pin.value);
    pin.value = '';
    open.value = false;
  } catch (err: any) {
    loginErr.value = err?.data?.statusMessage || err?.message || 'رمز الدخول غير صحيح';
  } finally {
    verifying.value = false;
  }
}

async function handleLogout() {
  await logout();
  open.value = false;
}

async function fetchDatabases() {
  fetchingDatabases.value = true;
  mysqlStatus.value = null;
  try {
    setServerUrl(draftServerUrl.value);
    const headers: Record<string, string> = {};
    if (adminPin.value.trim()) headers['x-admin-pin'] = adminPin.value.trim();
    const res = await apiFetch<{ ok: boolean; databases: string[]; message: string }>(
      '/api/server/list-mysql-databases',
      {
        method: 'POST',
        headers,
        body: {
          host: mysql.host,
          port: mysql.port,
          user: mysql.user,
          password: mysql.password,
          ssl: mysql.ssl,
        },
      }
    );
    if (res.ok && res.databases.length > 0) {
      availableDatabases.value = res.databases;
      if (!res.databases.includes(mysql.database)) {
        mysql.database = res.databases[0];
      }
    }
    mysqlStatus.value = { ok: res.ok, message: res.message };
  } catch (err: any) {
    mysqlStatus.value = {
      ok: false,
      message: err?.data?.statusMessage || err?.message || 'تعذر جلب قائمة قواعد البيانات',
    };
  } finally {
    fetchingDatabases.value = false;
  }
}

async function testMysql(applyRuntime: boolean) {
  testingMysql.value = true;
  mysqlStatus.value = null;
  try {
    setServerUrl(draftServerUrl.value);
    const headers: Record<string, string> = {};
    if (adminPin.value.trim()) headers['x-admin-pin'] = adminPin.value.trim();
    const res = await apiFetch('/api/server/test-mysql', {
      method: 'POST',
      headers,
      body: { ...mysql, applyRuntime },
    });
    mysqlStatus.value = res;
    if (applyRuntime && res.ok) {
      await refresh();
      open.value = false;
    }
  } catch (err: any) {
    mysqlStatus.value = {
      ok: false,
      message: err?.data?.statusMessage || err?.message || 'فشل الاتصال بخادم قاعدة البيانات',
    };
  } finally {
    testingMysql.value = false;
  }
}
</script>
