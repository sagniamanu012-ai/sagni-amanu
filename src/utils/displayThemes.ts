export type DisplayThemeId = 'navy' | 'emerald' | 'indigo' | 'amber' | 'crimson' | 'dark';

export interface DisplayThemeOption {
  id: DisplayThemeId;
  name: string;
  subtitle: string;
  swatch: string;
  secondarySwatch: string;
  isDark?: boolean;
}

export const DISPLAY_THEME_STORAGE_KEY = 'crrsa_display_theme_v1';

export const DISPLAY_THEMES: DisplayThemeOption[] = [
  {
    id: 'navy',
    name: 'መደበኛ ሰማያዊ',
    subtitle: 'CRRSA መደበኛ ነባሪ ገጽታ',
    swatch: '#0E3A53',
    secondarySwatch: '#f8fafc',
  },
  {
    id: 'emerald',
    name: 'አረንጓዴ',
    subtitle: 'ለዓይን ምቹ አረንጓዴ ገጽታ',
    swatch: '#065F46',
    secondarySwatch: '#f2fbf7',
  },
  {
    id: 'indigo',
    name: 'ሮያል ሰማያዊ',
    subtitle: 'ደማቅ ሮያል ሰማያዊ ገጽታ',
    swatch: '#312E81',
    secondarySwatch: '#f5f6fc',
  },
  {
    id: 'amber',
    name: 'ወርቃማ ቡናማ',
    subtitle: 'ሞቅ ያለ ወርቃማ ቡናማ ገጽታ',
    swatch: '#78350F',
    secondarySwatch: '#fcf9f4',
  },
  {
    id: 'crimson',
    name: 'ክሪምሰን ቀይ',
    subtitle: 'ይፋዊ ቀይ ገጽታ',
    swatch: '#7F1D1D',
    secondarySwatch: '#fcf6f6',
  },
  {
    id: 'dark',
    name: 'ጨለማ ገጽታ (Dark)',
    subtitle: 'ለምሽትና ለዝቅተኛ ብርሃን ምቹ',
    swatch: '#0F172A',
    secondarySwatch: '#38BDF8',
    isDark: true,
  },
];

const VALID_THEME_IDS = new Set<DisplayThemeId>(DISPLAY_THEMES.map((t) => t.id));

export function getSavedDisplayTheme(): DisplayThemeId {
  try {
    const raw = localStorage.getItem(DISPLAY_THEME_STORAGE_KEY);
    if (raw && VALID_THEME_IDS.has(raw as DisplayThemeId)) {
      return raw as DisplayThemeId;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'navy';
}

export function applyDisplayTheme(themeId: DisplayThemeId) {
  const safeTheme: DisplayThemeId = VALID_THEME_IDS.has(themeId) ? themeId : 'navy';
  try {
    document.documentElement.setAttribute('data-theme', safeTheme);
    localStorage.setItem(DISPLAY_THEME_STORAGE_KEY, safeTheme);
  } catch {
    // Ignore DOM/storage access errors
  }
}
