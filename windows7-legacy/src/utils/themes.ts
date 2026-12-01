export type AppThemeId =
  | 'emerald_modern'
  | 'classic_clarity'
  | 'excel_grid'
  | 'executive_navy'
  | 'warm_sand';

export type AppFontScale = 'standard' | 'clear_plus';

export interface AppThemeDefinition {
  id: AppThemeId;
  nameAr: string;
  shortNameAr: string;
  badgeAr: string;
  descriptionAr: string;
  preview: {
    canvas: string;
    surface: string;
    header: string;
    accent: string;
    border: string;
    text: string;
    gridLines: boolean;
    sharpCorners: boolean;
  };
}

export const THEME_STORAGE_KEY = 'tajirpro_app_theme_v1';
export const FONT_SCALE_STORAGE_KEY = 'tajirpro_font_scale_v1';

export const APP_THEMES: AppThemeDefinition[] = [
  {
    id: 'emerald_modern',
    nameAr: 'المودرن الزمردي (الافتراضي)',
    shortNameAr: 'المودرن',
    badgeAr: 'الافتراضي',
    descriptionAr: 'تصميم عصري متوازن باللون الزمردي مع تباين واضح للبطاقات والجداول في الوضعين الفاتح والليلي.',
    preview: {
      canvas: '#f8fafc',
      surface: '#ffffff',
      header: '#059669',
      accent: '#059669',
      border: '#e2e8f0',
      text: '#0f172a',
      gridLines: false,
      sharpCorners: false,
    },
  },
  {
    id: 'classic_clarity',
    nameAr: 'الثيم الكلاسيكي (وضوح البيانات والخطوط)',
    shortNameAr: 'كلاسيكي واضح',
    badgeAr: 'وضوح عالٍ',
    descriptionAr: 'مصمم خصيصاً لراحة القراءة ووضوح الأرقام والخطوط بخط Tajawal وحبر داكن وحدود وفواصل قوية دون ألوان باهتة.',
    preview: {
      canvas: '#f1f2ee',
      surface: '#ffffff',
      header: '#1e3a8a',
      accent: '#1d4ed8',
      border: '#94a3b8',
      text: '#0f172a',
      gridLines: false,
      sharpCorners: false,
    },
  },
  {
    id: 'excel_grid',
    nameAr: 'ثيم الجداول المحاسبية (شبيه إكسيل)',
    shortNameAr: 'ثيم إكسيل',
    badgeAr: 'Excel',
    descriptionAr: 'يحوّل الجداول والشاشات إلى نمط أوراق Excel بخطوط خلايا واضحة، زوايا حادة، رؤوس أعمدة خضراء، ومحاذاة رقمية دقيقة.',
    preview: {
      canvas: '#e6e9ec',
      surface: '#ffffff',
      header: '#217346',
      accent: '#107c41',
      border: '#9ca3af',
      text: '#111827',
      gridLines: true,
      sharpCorners: true,
    },
  },
  {
    id: 'executive_navy',
    nameAr: 'الكحلي التنفيذي الرسمي',
    shortNameAr: 'كحلي تنفيذي',
    badgeAr: 'رسمي',
    descriptionAr: 'مظهر مؤسسي رصين بدرجات الأزرق النيلي الداكن والرمادي الفولاذي مناسب لمراجعة الحسابات والتقارير.',
    preview: {
      canvas: '#eef2f7',
      surface: '#ffffff',
      header: '#312e81',
      accent: '#4338ca',
      border: '#cbd5e1',
      text: '#0f172a',
      gridLines: false,
      sharpCorners: false,
    },
  },
  {
    id: 'warm_sand',
    nameAr: 'النهاري الدافئ (مريح للعين)',
    shortNameAr: 'دافئ مريح',
    badgeAr: 'راحة العين',
    descriptionAr: 'خلفية ورقية دافئة تقلل إجهاد العين في الورديات الطويلة والإضاءة القوية مع لمسات فيروزية داكنة واضحة.',
    preview: {
      canvas: '#f5f0e6',
      surface: '#fffdf8',
      header: '#0f766e',
      accent: '#0f766e',
      border: '#d6cfc2',
      text: '#1c1917',
      gridLines: false,
      sharpCorners: false,
    },
  },
];

export function isValidAppThemeId(value: unknown): value is AppThemeId {
  return (
    value === 'emerald_modern' ||
    value === 'classic_clarity' ||
    value === 'excel_grid' ||
    value === 'executive_navy' ||
    value === 'warm_sand'
  );
}

export function loadAppTheme(): AppThemeId {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidAppThemeId(saved)) return saved;
  } catch {
    // ignore storage access errors
  }
  return 'emerald_modern';
}

export function saveAppTheme(themeId: AppThemeId): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // ignore storage access errors
  }
}

export function loadAppFontScale(): AppFontScale {
  try {
    const saved = localStorage.getItem(FONT_SCALE_STORAGE_KEY);
    if (saved === 'clear_plus') return 'clear_plus';
  } catch {
    // ignore storage access errors
  }
  return 'standard';
}

export function saveAppFontScale(scale: AppFontScale): void {
  try {
    localStorage.setItem(FONT_SCALE_STORAGE_KEY, scale);
  } catch {
    // ignore storage access errors
  }
}

export function applyAppThemeToDocument(themeId: AppThemeId, fontScale: AppFontScale): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', themeId);
  root.setAttribute('data-font-scale', fontScale);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    const def = APP_THEMES.find((t) => t.id === themeId);
    if (def) {
      metaTheme.setAttribute('content', def.preview.accent);
    }
  }
}
