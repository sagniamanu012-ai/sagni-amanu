import { Bell, Calendar, Check, FileText, Globe, Menu, Palette, Plus, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ActiveTab, UserRole } from '../types/crrsa';
import { DISPLAY_THEMES, DisplayThemeId } from '../utils/displayThemes';

export interface TopBarNotificationItem {
  id: string;
  title: string;
  message: string;
  tone: 'amber' | 'info' | 'rose';
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}

interface TopBarProps {
  activeTab: ActiveTab;
  activeRole: UserRole;
  fiscalYear: string;
  displayTheme: DisplayThemeId;
  onChangeDisplayTheme: (theme: DisplayThemeId) => void;
  notifications?: TopBarNotificationItem[];
  onOpenMobileMenu: () => void;
  onQuickRegister: () => void;
  onOpenInfoPortal: () => void;
}

const LEADER_TAB_TITLES: Record<ActiveTab, string> = {
  overview: 'አጠቃላይ እይታ እና የዕቅድ አፈጻጸም',
  'annual-plan': 'ለፈጻሚዎች ዓመታዊ ዕቅድ መስጫ',
  'plan-execution': 'እቅድና ክንውን (ዓመታዊ ዕቅድ እና የተመዘገበ ክንውን)',
  register: 'የፈጻሚዎች ሳምንታዊ ስታንዳርድ እይታ',
  cascading: 'የፈጻሚዎች ካስኪዲንግ ሰንጠረዥ',
  report: 'ሪፖርት — ለክፍለ ከተማ የሚላክ ሪፖርት',
  'info-portal': 'የወረዳ 02 የመረጃ እና ሰነዶች ድህረ-ገጽ (መረጃ)',
  settings: 'የሲስተሙ Admin · ባለሙያዎች እና ቅንብር',
};

const SPECIALIST_TAB_TITLES: Record<ActiveTab, string> = {
  overview: 'የእኔ ዕቅድ እና አፈጻጸም',
  'annual-plan': 'በኩነት ቡድን መሪ የተሰጠኝ ዕቅድ',
  'plan-execution': 'እቅድና ክንውን',
  register: 'የዕለት ስታንዳርድ ምዝገባ',
  cascading: 'የእኔ ካስኪዲንግ ሰንጠረዥ',
  report: 'ሪፖርት — ለቡድን መሪ የሚላክ ሪፖርት',
  'info-portal': 'የወረዳ 02 የመረጃ እና ሰነዶች ድህረ-ገጽ (መረጃ)',
  settings: 'ቅንብር',
};

export function TopBar({
  activeTab,
  activeRole,
  fiscalYear,
  displayTheme,
  onChangeDisplayTheme,
  notifications = [],
  onOpenMobileMenu,
  onQuickRegister,
  onOpenInfoPortal,
}: TopBarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notifOpen && !themeOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifOpen && notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (themeOpen && themeRef.current && !themeRef.current.contains(e.target as Node)) {
        setThemeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen, themeOpen]);

  const activeThemeOption =
    DISPLAY_THEMES.find((t) => t.id === displayTheme) ?? DISPLAY_THEMES[0];

  const title =
    activeRole === 'team_leader'
      ? LEADER_TAB_TITLES[activeTab]
      : SPECIALIST_TAB_TITLES[activeTab];

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 no-print">
      <div className="min-h-[68px] px-4 sm:px-6 py-2 flex items-center justify-between gap-4 sm:gap-6">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 shrink-0"
            aria-label="ማውጫ ክፈት"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5 shrink-0 select-none">
            <img
              src="/assets/aistudio/images_7712f952.jfif"
              alt="CRRSA የሲቪል ምዝገባ እና የነዋሪነት አገልግሎት ኤጀንሲ — የልደታ ክፍለ ከተማ ወረዳ 02 ጽ/ቤት"
              className="h-10 w-10 sm:h-11 sm:w-11 rounded-lg object-cover shrink-0 shadow-xs"
            />
            <div className="hidden sm:flex flex-col leading-tight">
              <span className="text-sm font-bold text-[#0E3A53] tracking-tight">
                CRRSA
              </span>
              <span className="text-[11px] font-medium text-slate-600">
                የልደታ ክ/ከተማ ወረዳ 02 ጽ/ቤት
              </span>
            </div>
          </div>

          <span
            className="hidden md:block h-8 w-px bg-slate-200 shrink-0"
            aria-hidden="true"
          />

          <div className="hidden md:flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-500 whitespace-nowrap">
              {activeRole === 'team_leader' ? 'የኩነት ቡድን' : 'ፈጻሚ'} ({fiscalYear} ዓ.ም)
            </span>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <h1 className="font-semibold text-slate-900 truncate">{title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Display Color Theme Switcher */}
          <div ref={themeRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setThemeOpen((v) => !v);
                setNotifOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors text-xs font-medium whitespace-nowrap"
              aria-label="የዲስፕሌይ ከለር ምርጫ"
              title="የዲስፕሌይ ከለር"
            >
              <Palette className="w-4 h-4 text-[#0E3A53] shrink-0" />
              <span
                className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                style={{ backgroundColor: activeThemeOption.swatch }}
                aria-hidden="true"
              />
              <span className="hidden xl:inline">ከለር</span>
            </button>

            {themeOpen && (
              <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
                <div className="px-4 py-3 bg-[#0E3A53] text-white flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Palette className="w-4 h-4 text-sky-200" />
                    <span>የዲስፕሌይ ከለር ምርጫ</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setThemeOpen(false)}
                    className="p-1 rounded hover:bg-white/10 text-sky-100"
                    aria-label="ዝጋ"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="p-2.5 space-y-1.5">
                  {DISPLAY_THEMES.map((theme) => {
                    const isSelected = theme.id === displayTheme;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => {
                          onChangeDisplayTheme(theme.id);
                          setThemeOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg border text-left transition-colors ${
                          isSelected
                            ? 'border-[#0E3A53] bg-[#0E3A53]/5'
                            : 'border-transparent hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-6 h-6 rounded-full border border-slate-300 flex items-center justify-center shrink-0 shadow-xs"
                            style={{ backgroundColor: theme.swatch }}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: theme.secondarySwatch }}
                            />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {theme.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {theme.subtitle}
                            </div>
                          </div>
                        </div>
                        {isSelected && (
                          <Check className="w-4 h-4 text-[#0E3A53] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Notification Bell for all users */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className={`relative p-2 rounded-lg border transition-colors ${
                notifications.length > 0
                  ? 'border-amber-300 bg-amber-50/70 text-[#0E3A53] hover:bg-amber-100/80'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
              aria-label="ማሳወቂያዎች"
            >
              <Bell className="w-4 h-4" />
              {notifications.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs">
                  {notifications.length}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
                <div className="px-4 py-3 bg-[#0E3A53] text-white flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Bell className="w-4 h-4 text-sky-200" />
                    <span>የሲስተም ማሳወቂያዎች</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="p-1 rounded hover:bg-white/10 text-sky-100"
                    aria-label="ዝጋ"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-3 space-y-2.5 max-h-96 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                      <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#0E3A53]" />
                        <span>በዚህ ሰዓት አዲስ ማሳወቂያ የለም</span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        ሁሌም በየወሩ መጀመሪያ ቀን (1ኛ ቀን) ላይ «ሪፖርት አርግ የወሩን ስራ» የሚል ማሳወቂያ ለሁሉም ተጠቃሚዎች በራሱ ይደርሳል።
                      </p>
                    </div>
                  ) : (
                    notifications.map((item) => {
                      const toneStyle =
                        item.tone === 'amber'
                          ? 'bg-amber-50 border-amber-200 text-amber-950'
                          : item.tone === 'rose'
                            ? 'bg-rose-50 border-rose-200 text-rose-950'
                            : 'bg-sky-50 border-sky-200 text-slate-900';
                      return (
                        <div
                          key={item.id}
                          className={`p-3 rounded-lg border text-xs space-y-2 ${toneStyle}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-bold flex items-center gap-1.5">
                              {item.tone === 'amber' ? (
                                <FileText className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              ) : (
                                <Sparkles className="w-3.5 h-3.5 text-[#0E3A53] shrink-0" />
                              )}
                              <span>{item.title}</span>
                            </div>
                            {item.onDismiss && (
                              <button
                                type="button"
                                onClick={item.onDismiss}
                                className="text-[11px] text-slate-500 hover:text-slate-900 shrink-0"
                              >
                                አይቻለሁ
                              </button>
                            )}
                          </div>
                          <p className="text-[11px] opacity-90 leading-relaxed">
                            {item.message}
                          </p>
                          {item.actionLabel && item.onAction && (
                            <button
                              type="button"
                              onClick={() => {
                                item.onAction?.();
                                setNotifOpen(false);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#0E3A53] text-white text-[11px] font-semibold hover:bg-[#09293b]"
                            >
                              <span>{item.actionLabel}</span>
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {!(activeRole === 'team_leader' && activeTab === 'overview') && (
            <button
              type="button"
              onClick={onOpenInfoPortal}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 border ${
                activeTab === 'info-portal'
                  ? 'bg-[#0E3A53] text-white border-[#0E3A53]'
                  : 'bg-white text-[#0E3A53] border-[#0E3A53]/40 hover:bg-slate-50'
              }`}
            >
              <Globe className="w-4 h-4 shrink-0" />
              <span>መረጃ</span>
            </button>
          )}

          {activeRole === 'specialist' && (
            <button
              type="button"
              onClick={onQuickRegister}
              className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg bg-[#0E3A53] text-white text-xs sm:text-sm font-medium hover:bg-[#09293b] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3A53]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>አዲስ ምዝገባ</span>
            </button>
          )}
        </div>
      </div>

      <div className="md:hidden border-t border-slate-100 bg-slate-50/70 px-4 py-1.5 flex items-center gap-2 text-xs min-w-0">
        <span className="text-slate-500 whitespace-nowrap">
          {activeRole === 'team_leader' ? 'የኩነት ቡድን' : 'ፈጻሚ'} ({fiscalYear} ዓ.ም)
        </span>
        <span className="text-slate-300" aria-hidden="true">
          /
        </span>
        <span className="font-semibold text-slate-900 truncate">{title}</span>
      </div>
    </header>
  );
}
