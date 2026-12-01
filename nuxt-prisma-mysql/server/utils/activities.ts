export interface StoreActivityProfile {
  id: string;
  nameAr: string;
  subtitleAr: string;
  defaultUnits: string[];
  categories: string[];
  supportsAttributes: boolean;
  attributeLabelAr: string;
  isCustom?: boolean;
}

export const STORE_ACTIVITIES: StoreActivityProfile[] = [
  {
    id: 'grocery',
    nameAr: 'سوبر ماركت وبقالة',
    subtitleAr: 'مواد غذائية، ألبان، مشروبات، ومنظفات سريعة الدوران',
    defaultUnits: ['قطعة', 'علبة', 'كيلو', 'كرتونة', 'لتر'],
    categories: ['ألبان وأجبان', 'مواد غذائية', 'مشروبات وعصائر', 'منظفات', 'سناكس وحلويات'],
    supportsAttributes: true,
    attributeLabelAr: 'الوزن / الحجم',
  },
  {
    id: 'apparel',
    nameAr: 'ملابس وأحذية',
    subtitleAr: 'ملابس رجالي وحريمي وأطفالي وأحذية بمقاسات وألوان',
    defaultUnits: ['قطعة', 'طقم', 'زوج', 'دستة'],
    categories: ['تيشيرتات وقمصان', 'بنطلونات وجينز', 'أحذية وسنيكرز', 'عبايات وملابس حريمي', 'إكسسوارات'],
    supportsAttributes: true,
    attributeLabelAr: 'المقاس / اللون',
  },
  {
    id: 'electronics',
    nameAr: 'موبايلات وإلكترونيات',
    subtitleAr: 'هواتف، إكسسوارات أصلية، شواحن، وصيانة سريعة',
    defaultUnits: ['قطعة', 'علبة', 'طقم'],
    categories: ['هواتف ذكية', 'شواحن وكابلات', 'سماعات', 'جرابات واسكرينات', 'أجهزة ذكية'],
    supportsAttributes: true,
    attributeLabelAr: 'السعة / الضمان',
  },
  {
    id: 'cosmetics',
    nameAr: 'مستحضرات تجميل وعناية',
    subtitleAr: 'عطور، عناية بالبشرة والشعر، ومستلزمات غير دوائية',
    defaultUnits: ['عبوة', 'قطعة', 'علبة', 'مجموعة'],
    categories: ['عناية بالبشرة', 'عطور وبرفانات', 'عناية بالشعر', 'ميك أب', 'عناية شخصية'],
    supportsAttributes: true,
    attributeLabelAr: 'الحجم / الدرجة',
  },
  {
    id: 'hardware',
    nameAr: 'أدوات منزلية وقطع غيار',
    subtitleAr: 'عدد يدوية، مستلزمات كهرباء وسباكة، وأدوات مطبخ',
    defaultUnits: ['قطعة', 'متر', 'طقم', 'كيلو', 'علبة'],
    categories: ['مستلزمات كهرباء', 'سباكة ولوازمها', 'عدد يدوية', 'أدوات مطبخ', 'قطع غيار'],
    supportsAttributes: true,
    attributeLabelAr: 'المواصفة / المقاس',
  },
];

export function isPresetActivityId(activityId: string): boolean {
  return STORE_ACTIVITIES.some((a) => a.id === activityId);
}

export function resolveActivitiesList(settings?: {
  activityId?: string | null;
  customActivityName?: string | null;
  customActivitySubtitle?: string | null;
  customCategoriesJson?: unknown;
  customUnitsJson?: unknown;
  customAttributeLabel?: string | null;
} | null): StoreActivityProfile[] {
  const customName = String(settings?.customActivityName || '').trim();
  const activeId = String(settings?.activityId || '').trim();
  if (!customName && (!activeId || isPresetActivityId(activeId))) {
    return STORE_ACTIVITIES;
  }

  const cats = Array.isArray(settings?.customCategoriesJson)
    ? (settings?.customCategoriesJson as unknown[]).map((x) => String(x || '').trim()).filter(Boolean)
    : [];
  const units = Array.isArray(settings?.customUnitsJson)
    ? (settings?.customUnitsJson as unknown[]).map((x) => String(x || '').trim()).filter(Boolean)
    : [];

  const customProfile: StoreActivityProfile = {
    id: activeId && !isPresetActivityId(activeId) ? activeId : 'custom',
    nameAr: customName || activeId || 'نشاط تجاري مخصص',
    subtitleAr: String(settings?.customActivitySubtitle || '').trim() || 'نشاط مخصص تم إنشاؤه عند تهيئة قاعدة البيانات',
    defaultUnits: units.length > 0 ? units : ['قطعة', 'علبة', 'كيلو', 'كرتونة'],
    categories: cats.length > 0 ? cats : ['عام', 'أصناف رئيسية'],
    supportsAttributes: true,
    attributeLabelAr: String(settings?.customAttributeLabel || '').trim() || 'المواصفة',
    isCustom: true,
  };

  return [...STORE_ACTIVITIES, customProfile];
}
