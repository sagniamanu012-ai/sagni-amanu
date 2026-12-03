import {
  Calendar,
  CalendarOff,
  Check,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Palette,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  CERTIFICATE_TYPE_LABELS,
  DATA_INTAKE_STAGE_LABELS,
  ETHIOPIAN_MONTHS,
  EVENT_CATEGORY_LABELS,
  TIMING_STATUS_LABELS,
} from '../data/crrsaPlanData';
import { AddSpecialistInput } from '../hooks/useCrrsaStore';
import {
  ArchivedFiscalYear,
  EthiopianMonthId,
  MidYearPlanRule,
  MidYearPlanRuleType,
  OfficeSettings,
  PublicHolidayEntry,
  RegistrationRecord,
  SpecialistId,
  SpecialistLeaveEntry,
  SpecialistProfile,
  SpecialistServiceScope,
} from '../types/crrsa';
import {
  EthiopianDate,
  compareEthiopianDates,
  countWorkdaysInEthiopianRange,
  formatEthiopianDate,
  formatEthiopianDateCompact,
  getCurrentEthiopianFiscalYear,
  getNearestWorkdayEthiopian,
  getTodayEthiopian,
} from '../utils/ethiopianCalendar';
import {
  getDefaultHolidaysForEthiopianYear,
  isHolidayEthiopian,
} from '../utils/ethiopianHolidays';
import {
  getSpecialistServiceScope,
  isSpecialistEligibleForAnyEvent,
} from '../utils/planDistribution';
import { DISPLAY_THEMES, DisplayThemeId } from '../utils/displayThemes';
import { PrintFallbackPayload, triggerSectionPrint } from '../utils/printHelper';
import { CrrsaLogo } from './CrrsaLogo';
import { EthiopianDatePicker } from './EthiopianDatePicker';
import { PrintFallbackModal } from './PrintFallbackModal';
import { PrintSignatureFooter } from './PrintSignatureFooter';

interface SettingsViewProps {
  officeSettings: OfficeSettings;
  specialists: SpecialistProfile[];
  records: RegistrationRecord[];
  specialistLeaves?: SpecialistLeaveEntry[];
  customHolidays?: PublicHolidayEntry[];
  disabledHolidayIds?: string[];
  archivedFiscalYears?: Record<string, ArchivedFiscalYear>;
  onUpdateOfficeSettings: (patch: Partial<OfficeSettings>) => void;
  onAddSpecialist: (input: AddSpecialistInput) => SpecialistProfile;
  onUpdateSpecialist: (id: SpecialistId, patch: Partial<SpecialistProfile>) => void;
  onRemoveSpecialist: (id: SpecialistId) => void;
  onAddSpecialistLeave?: (
    input: Omit<SpecialistLeaveEntry, 'id' | 'createdAt'>
  ) => SpecialistLeaveEntry;
  onRemoveSpecialistLeave?: (id: string) => void;
  onAddCustomHoliday?: (
    input: Omit<PublicHolidayEntry, 'id' | 'isCustom'>
  ) => PublicHolidayEntry;
  onRemoveCustomHoliday?: (id: string) => void;
  onToggleHolidayEnabled?: (holidayId: string) => void;
  onImportJson: (jsonText: string) => boolean;
  onResetAll: () => void;
  fullStateForBackup: unknown;
  displayTheme?: DisplayThemeId;
  onChangeDisplayTheme?: (theme: DisplayThemeId) => void;
}

export function SettingsView({
  officeSettings,
  specialists,
  records,
  specialistLeaves = [],
  displayTheme = 'navy',
  onChangeDisplayTheme,
  customHolidays = [],
  disabledHolidayIds = [],
  archivedFiscalYears = {},
  onUpdateOfficeSettings,
  onAddSpecialist,
  onUpdateSpecialist,
  onRemoveSpecialist,
  onAddSpecialistLeave,
  onRemoveSpecialistLeave,
  onAddCustomHoliday,
  onRemoveCustomHoliday,
  onToggleHolidayEnabled,
  onImportJson,
  onResetAll,
  fullStateForBackup,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeSpecialistsPrintRef = useRef<HTMLElement | null>(null);
  const [printFallback, setPrintFallback] = useState<PrintFallbackPayload | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<SpecialistId | null>(null);

  const todayRaw = getTodayEthiopian();
  const defaultWorkday = getNearestWorkdayEthiopian(todayRaw);
  const printDateLabel = formatEthiopianDate(defaultWorkday);
  const realFiscalYear = getCurrentEthiopianFiscalYear(todayRaw);

  // Leave form state
  const [leaveSpecialistId, setLeaveSpecialistId] = useState<SpecialistId>(
    specialists[0]?.id ?? 'b1'
  );
  const [leaveStartDate, setLeaveStartDate] = useState<EthiopianDate>(defaultWorkday);
  const [leaveEndDate, setLeaveEndDate] = useState<EthiopianDate>(defaultWorkday);
  const [leaveReason, setLeaveReason] = useState<string>('የዓመት ዕረፍት ፈቃድ');

  // Holiday form state
  const [holidayYearView, setHolidayYearView] = useState<number>(todayRaw.year);
  const [customHolidayDate, setCustomHolidayDate] = useState<EthiopianDate>(defaultWorkday);
  const [customHolidayName, setCustomHolidayName] = useState<string>('');

  const systemHolidaysForYear = useMemo(
    () => getDefaultHolidaysForEthiopianYear(holidayYearView),
    [holidayYearView]
  );

  const customHolidaysForYear = useMemo(
    () => customHolidays.filter((h) => h.date.year === holidayYearView),
    [customHolidays, holidayYearView]
  );

  const getScopeDisplayLabel = (scope: SpecialistServiceScope): string => {
    if (scope === 'events_certs') return 'የክብር መዝገብ ሹም (ሁሉም ኩነቶች + የኩነት)';
    if (scope === 'timely_birth') return 'የጤና ጣቢያ ባለሙያ (ወቅታዊ ልደት ብቻ)';
    if (scope === 'timely_birth_both')
      return 'የጤና ጣቢያ ባለሙያ (ወቅታዊ ልደት + መረጃ ቅበላና አቅርቦት)';
    if (scope === 'certificates') return 'የመረጃ ቅበላና አቅርቦት ባለሙያ';
    if (scope === 'both') return 'ሁለቱም ስራዎች (መረጃ ቅበላና አቅርቦት + ኩነት)';
    return 'የክብር መዝገብ ሹም (የኩነት ምዝገባ ብቻ)';
  };

  const handlePrintActiveSpecialists = () => {
    triggerSectionPrint(
      activeSpecialistsPrintRef.current,
      `CRRSA_ወረዳ02_በስራ_ላይ_ያሉ_ባለሙያዎች_${officeSettings.fiscalYear}`,
      setPrintFallback
    );
  };

  // Mid-year distribution rule defaults from officeSettings
  const savedMidYearRule: MidYearPlanRule = officeSettings.midYearPlanRule ?? {
    ruleType: 'redistribute_remaining_months',
    effectiveStartMonthId: 'hidar',
    customSharePercent: 100,
  };

  // Add specialist form state
  const [newCodeLabel, setNewCodeLabel] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newTitle, setNewTitle] = useState('የክብር መዝገብ ሹም ባለሙያ');
  const [newStationNote, setNewStationNote] = useState('ወረዳ 02');
  const [newPassword, setNewPassword] = useState('');
  const [newServiceScope, setNewServiceScope] = useState<SpecialistServiceScope>('events');
  const [newDistRule, setNewDistRule] = useState<MidYearPlanRuleType>(
    savedMidYearRule.ruleType
  );
  const [newStartMonthId, setNewStartMonthId] = useState<EthiopianMonthId>(
    savedMidYearRule.effectiveStartMonthId
  );
  const [newCustomSharePct, setNewCustomSharePct] = useState<number>(
    savedMidYearRule.customSharePercent ?? 100
  );

  // Admin PIN draft & confirmation state
  const [leaderPinDraft, setLeaderPinDraft] = useState<string>(officeSettings.leaderPin ?? '');
  const [showLeaderPin, setShowLeaderPin] = useState(false);

  useEffect(() => {
    setLeaderPinDraft(officeSettings.leaderPin ?? '');
  }, [officeSettings.leaderPin]);

  // Specialist password drafts (Admin assign / reset)
  const [spPasswordDrafts, setSpPasswordDrafts] = useState<Record<SpecialistId, string>>({});
  const [spPasswordVisible, setSpPasswordVisible] = useState<Record<SpecialistId, boolean>>({});

  const showMessage = (type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleApproveLeaderPin = () => {
    const cleanPin = leaderPinDraft.trim();
    onUpdateOfficeSettings({ leaderPin: cleanPin });
    setLeaderPinDraft(cleanPin);
    showMessage(
      'success',
      cleanPin
        ? 'የAdmin (ቡድን መሪ) የይለፍ ቁጥር በተሳካ ሁኔታ ጸድቋል።'
        : 'የAdmin (ቡድን መሪ) የይለፍ ቁጥር ተነስቷል (ያለ የይለፍ ቁጥር)።'
    );
  };

  const handleAssignSpecialistPassword = (sp: SpecialistProfile) => {
    const draft = (spPasswordDrafts[sp.id] ?? '').trim();
    if (!draft) {
      showMessage(
        'error',
        `እባክዎ ለ«${sp.codeLabel}» የሚሰጥ አዲስ ፓስወርድ ያስገቡ።`
      );
      return;
    }
    onUpdateSpecialist(sp.id, { password: draft });
    setSpPasswordDrafts((prev) => ({ ...prev, [sp.id]: '' }));
    showMessage(
      'success',
      `ለ${sp.codeLabel}${sp.fullName.trim() ? ` (${sp.fullName})` : ''} የመግቢያ ፓስወርድ በተሳካ ሁኔታ ተሰጥቷል።`
    );
  };

  const handleResetSpecialistPassword = (sp: SpecialistProfile) => {
    onUpdateSpecialist(sp.id, { password: '' });
    setSpPasswordDrafts((prev) => ({ ...prev, [sp.id]: '' }));
    showMessage(
      'success',
      `የ${sp.codeLabel}${sp.fullName.trim() ? ` (${sp.fullName})` : ''} ፓስወርድ ሪሴት (Reset) ተደርጓል።`
    );
  };

  const nextDefaultCodeLabel = (() => {
    if (newServiceScope === 'certificates') {
      const certCount = specialists.filter(
        (s) => getSpecialistServiceScope(s) === 'certificates'
      ).length;
      return certCount === 0
        ? 'የመረጃ ቅበላና አቅርቦት ባለሙያ'
        : `የመረጃ ቅበላና አቅርቦት ባለሙያ ${certCount + 1}`;
    }
    const eventCount = specialists.filter(isSpecialistEligibleForAnyEvent).length;
    return `የክብር መዝገብ ባለሙያ ${eventCount + 1}${
      newServiceScope === 'timely_birth' || newServiceScope === 'timely_birth_both'
        ? ' (ጤና ጣቢያ)'
        : ''
    }`;
  })();

  const handleSelectNewScope = (scope: SpecialistServiceScope) => {
    setNewServiceScope(scope);
    setNewStationNote('ወረዳ 02');
    if (scope === 'certificates') {
      setNewTitle('የመረጃ ቅበላና አቅርቦት ባለሙያ');
    } else if (scope === 'events_certs') {
      setNewTitle('የክብር መዝገብ ሹም ባለሙያ (ኩነቶች እና የኩነት)');
    } else if (scope === 'timely_birth') {
      setNewTitle('የጤና ጣቢያ የክብር መዝገብ ሹም ባለሙያ');
    } else if (scope === 'timely_birth_both') {
      setNewTitle('የጤና ጣቢያ የክብር መዝገብ እና የመረጃ ቅበላ ባለሙያ');
    } else if (scope === 'both') {
      setNewTitle('የክብር መዝገብ ሹም እና የመረጃ ቅበላና አቅርቦት ባለሙያ');
    } else {
      setNewTitle('የክብር መዝገብ ሹም ባለሙያ');
    }
  };

  const handleAddSpecialistSubmit = (e: FormEvent) => {
    e.preventDefault();
    const created = onAddSpecialist({
      codeLabel: newCodeLabel.trim() || nextDefaultCodeLabel,
      fullName: newFullName.trim(),
      title: newTitle.trim(),
      stationNote: newStationNote.trim(),
      password: newPassword.trim() || undefined,
      serviceScope: newServiceScope,
      timelyBirthOnly:
        newServiceScope === 'timely_birth' || newServiceScope === 'timely_birth_both',
      distributionRule: newDistRule,
      effectiveStartMonthId: newStartMonthId,
      customSharePercent: newCustomSharePct,
    });
    setNewCodeLabel('');
    setNewFullName('');
    setNewPassword('');
    handleSelectNewScope('events');
    const ruleTextMap: Record<MidYearPlanRuleType, string> = {
      redistribute_remaining_months: 'ከተመረጠው ወር ጀምሮ የቀሩት ወራት እቅድ እኩል ተከፋፍሏል',
      redistribute_all_equally: 'ሙሉ ዓመታዊ እቅዱ ለሁሉም እኩል ተከፋፍሏል',
      add_custom_target: 'የነባር ባለሙያዎች ሳይነካ አዲስ ተጨማሪ ኢላማ ተሰጥቷል',
      manual_zero: 'መነሻ 0 ተሰጥቷል (በዓመታዊ ዕቅድ መስጫ ላይ በእጅ ማስተካከል ይቻላል)',
    };
    showMessage(
      'success',
      `${created.codeLabel}${created.fullName ? ` (${created.fullName})` : ''} ተጨምሯል። ${ruleTextMap[newDistRule]}።`
    );
  };

  const handleDownloadBackup = () => {
    const json = JSON.stringify(fullStateForBackup, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CRRSA_Woreda02_Backup_${officeSettings.fiscalYear}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showMessage('success', 'የመረጃ መጠባበቂያ (JSON) በተሳካ ሁኔታ ወርዷል።');
  };

  const handleExportRecordsCsv = () => {
    const headers = [
      'ቀን (EC)',
      'ወር',
      'ባለሙያ',
      'የፈጻሚ ስም',
      'መደብ',
      'ዝርዝር',
      'ጊዜ ሁኔታ',
      'መጠን',
      'ለ1 ኩነት የወሰደው (ደቂቃ)',
      'ጠቅላላ ሰዓት',
      'ጥራት (%)',
      'የተግባሩ ሁኔታ',
    ];

    const rows = records.map((r) => {
      const sp = specialists.find((s) => s.id === r.specialistId);
      const monthName =
        ETHIOPIAN_MONTHS.find((m) => m.id === r.monthId)?.name ?? r.monthId;
      const minsPerUnit =
        typeof r.minutesPerUnit === 'number'
          ? r.minutesPerUnit
          : Math.round(((r.timeSpentHours * 60) / Math.max(1, r.quantity)) * 10) / 10;
      return [
        r.dateEC,
        monthName,
        sp?.codeLabel ?? r.specialistId,
        sp?.fullName ?? '',
        r.kind === 'event'
          ? 'ኩነት'
          : r.dataIntakeTask
            ? 'መረጃ ቅበላና አቅርቦት'
            : 'የሲቪል ማስረጃ አገልግሎት',
        r.kind === 'event'
          ? EVENT_CATEGORY_LABELS[r.eventCategory!]
          : r.eventCategory
            ? `${EVENT_CATEGORY_LABELS[r.eventCategory]} — ${
                r.dataIntakeTask
                  ? DATA_INTAKE_STAGE_LABELS[r.dataIntakeTask]
                  : r.certificateType
                    ? CERTIFICATE_TYPE_LABELS[r.certificateType]
                    : '—'
              }`
            : r.dataIntakeTask
              ? DATA_INTAKE_STAGE_LABELS[r.dataIntakeTask]
              : r.certificateType
                ? CERTIFICATE_TYPE_LABELS[r.certificateType]
                : '—',
        r.kind === 'event' ? TIMING_STATUS_LABELS[r.timingStatus!] : '—',
        String(r.quantity),
        String(minsPerUnit),
        String(r.timeSpentHours),
        String(r.qualityScore),
        r.taskStatus,
      ];
    });

    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' +
      [headers.map(escapeCell).join(','), ...rows.map((row) => row.map(escapeCell).join(','))].join(
        '\n'
      );

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CRRSA_Woreda02_Records_${officeSettings.fiscalYear}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showMessage('success', 'የምዝገባ መዝገቡ በCSV መልክ ወርዷል።');
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const ok = onImportJson(text);
      if (ok) {
        showMessage('success', 'መረጃው ከመጠባበቂያ ፋይል በተሳካ ሁኔታ ተመልሷል።');
      } else {
        showMessage('error', 'የተመረጠው ፋይል ትክክለኛ የCRRSA መጠባበቂያ JSON አይደለም።');
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 max-w-6xl">
      {/* System Admin Identity Header */}
      <section className="bg-[#0E3A53] text-white rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-xs font-medium text-sky-200">
              የሲስተሙ አስተዳዳሪ (System Admin)
            </div>
            <h2 className="text-base sm:text-lg font-bold mt-0.5">
              የኩነት ቡድን መሪ — የፈጻሚዎች እና የስርዓት አስተዳደር
            </h2>
            <p className="text-xs text-slate-200 mt-0.5">
              የቡድን መሪ የሲስተሙ ሙሉ አስተዳዳሪ በመሆኑ የፈለገውን ያህል ፈጻሚ (ባለሙያ) መጨመር፣ ማስተካከል፣ ማስወገድ እና የይለፍ ቁጥር ማቀናበር ይችላል።
            </p>
          </div>
        </div>
        <div className="rounded-lg bg-white/10 px-3.5 py-2 text-xs shrink-0 tabular-nums">
          ጠቅላላ ፈጻሚዎች: <strong className="font-mono text-sm">{specialists.length}</strong>
        </div>
      </section>

      {statusMessage && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Section 1: Add New Specialist Form ONLY */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
        <div className="px-5 py-4 bg-slate-50/90 border-b-2 border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
              የፈጻሚዎች (ባለሙያዎች) አስተዳደር — አዲስ መጨመሪያ
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              አዲስ ፈጻሚ ሲጨምሩ በጎን ማውጫ፣ በዓመታዊ ዕቅድ መስጫ፣ በወርሃዊ ዕቅድ እና በካስኪዲንግ ሰንጠረዥ ላይ በቀጥታ ይታያል።
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAddSpecialistSubmit}
          className="p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-[#0E3A53]">
            <UserPlus className="w-4 h-4" />
            <span>አዲስ ፈጻሚ (የክብር መዝገብ ወይም የመረጃ ቅበላና አቅርቦት ባለሙያ) ጨምር</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label
                htmlFor="new-sp-code"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                የፈጻሚ መለያ / ኮድ
              </label>
              <input
                id="new-sp-code"
                type="text"
                placeholder={nextDefaultCodeLabel}
                value={newCodeLabel}
                onChange={(e) => setNewCodeLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-sp-name"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                የፈጻሚ ሙሉ ስም
              </label>
              <input
                id="new-sp-name"
                type="text"
                placeholder="ሙሉ ስም ያስገቡ..."
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-sp-title"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                የስራ መደብ / መጠሪያ
              </label>
              <input
                id="new-sp-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-sp-station"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                የስራ ቦታ / ማስታወሻ
              </label>
              <input
                id="new-sp-station"
                type="text"
                value={newStationNote}
                onChange={(e) => setNewStationNote(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="text-xs font-bold text-[#0E3A53]">
                አዲስ መዝጋቢ በዓመቱ መሃል ሲጨመር የእቅድ ክፍፍል ደንብ (የቡድን መሪ ውሳኔ)
              </div>
              <span className="text-[11px] font-medium text-slate-600">
                በዓመቱ መሃል ሲገቡ ዓመታዊ ዕቅዱ እንዴት እንደሚከፋፈል ይምረጡ
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label
                  htmlFor="new-sp-dist-rule"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  የዓመታዊ ዕቅድ ክፍፍል ዘዴ
                </label>
                <select
                  id="new-sp-dist-rule"
                  value={newDistRule}
                  onChange={(e) => {
                    const rule = e.target.value as MidYearPlanRuleType;
                    setNewDistRule(rule);
                    onUpdateOfficeSettings({
                      midYearPlanRule: {
                        ruleType: rule,
                        effectiveStartMonthId: newStartMonthId,
                        customSharePercent: newCustomSharePct,
                      },
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  <option value="redistribute_remaining_months">
                    ከተመረጠው ወር ጀምሮ የቀሩትን ወራት ዕቅድ ለነባርና አዲስ እኩል አከፋፍል (ያለፉት ወራት አይነኩም)
                  </option>
                  <option value="redistribute_all_equally">
                    ሙሉውን የወረዳ ዓመታዊ ዕቅድ (12 ወራት) ለሁሉም ባለሙያዎች እንደገና እኩል አከፋፍል
                  </option>
                  <option value="add_custom_target">
                    የነባር ባለሙያዎችን ዕቅድ ሳይነካ ለአዲሱ መዝጋቢ ተጨማሪ ዕቅድ ስጥ
                  </option>
                  <option value="manual_zero">
                    መነሻ 0 ስጥ (የቡድን መሪ በዓመታዊ ዕቅድ መስጫ ላይ በእጅ ይሰጣል)
                  </option>
                </select>
              </div>

              {newDistRule === 'redistribute_remaining_months' ||
              newDistRule === 'add_custom_target' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="new-sp-start-month"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      የሚጀምርበት ወር
                    </label>
                    <select
                      id="new-sp-start-month"
                      value={newStartMonthId}
                      onChange={(e) => {
                        const m = e.target.value as EthiopianMonthId;
                        setNewStartMonthId(m);
                        onUpdateOfficeSettings({
                          midYearPlanRule: {
                            ruleType: newDistRule,
                            effectiveStartMonthId: m,
                            customSharePercent: newCustomSharePct,
                          },
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                    >
                      {ETHIOPIAN_MONTHS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {newDistRule === 'add_custom_target' && (
                    <div>
                      <label
                        htmlFor="new-sp-custom-pct"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        የኢላማ ድርሻ (%)
                      </label>
                      <input
                        id="new-sp-custom-pct"
                        type="number"
                        min={1}
                        max={200}
                        value={newCustomSharePct}
                        onChange={(e) => {
                          const pct = Math.max(1, Math.min(200, Number(e.target.value) || 100));
                          setNewCustomSharePct(pct);
                          onUpdateOfficeSettings({
                            midYearPlanRule: {
                              ruleType: newDistRule,
                              effectiveStartMonthId: newStartMonthId,
                              customSharePercent: pct,
                            },
                          });
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-end text-[11px] text-slate-600 pb-1">
                  {newDistRule === 'redistribute_all_equally'
                    ? 'ከሐምሌ እስከ ሰኔ ያለው ሙሉ የወረዳ ዕቅድ ለሁሉም እኩል ይከፋፈላል።'
                    : 'አዲሱ ባለሙያ በ0 ዕቅድ ይጨመራል፤ ቡድን መሪው በዓመታዊ ዕቅድ መስጫ ላይ ይሞላል።'}
                </div>
              )}
            </div>

            <div className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2">
              <strong>የውሳኔው ውጤት፡</strong>{' '}
              {newDistRule === 'redistribute_remaining_months'
                ? `ከ${ETHIOPIAN_MONTHS.find((m) => m.id === newStartMonthId)?.name ?? ''} በፊት ያሉ ወራት ሳይነኩ፣ ከ${ETHIOPIAN_MONTHS.find((m) => m.id === newStartMonthId)?.name ?? ''} እስከ ሰኔ ያለው የወረዳ ዕቅድ ለነባርና ለአዲሱ መዝጋቢ እኩል ተከፋፍሎ አዲስ ዓመታዊ ድምር ይሰላል።`
                : newDistRule === 'redistribute_all_equally'
                  ? 'ሙሉው የወረዳ ዓመታዊ ዕቅድ ከሐምሌ እስከ ሰኔ ለሁሉም ብቁ ባለሙያዎች በሙሉ ቁጥር እኩል ይከፋፈላል።'
                  : newDistRule === 'add_custom_target'
                    ? `የነባር ባለሙያዎች ወርሃዊና ዓመታዊ ዕቅድ ሳይቀነስ፣ ለአዲሱ መዝጋቢ ከ${ETHIOPIAN_MONTHS.find((m) => m.id === newStartMonthId)?.name ?? ''} ጀምሮ የአንድ ባለሙያ ${newCustomSharePct}% አዲስ ኢላማ ወደ ወረዳው ድምር ይጨመራል።`
                    : 'የነባር ባለሙያዎች ዕቅድ ሳይቀየር አዲሱ መዝጋቢ 0 ኢላማ ይሰጠውና የቡድን መሪው በዓመታዊ ዕቅድ መስጫ ገጽ ላይ በእጅ ያስገባል።'}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-700">የአገልግሎት ሚና፡</span>
                <select
                  aria-label="የአዲስ ፈጻሚ የአገልግሎት ሚና"
                  value={newServiceScope}
                  onChange={(e) =>
                    handleSelectNewScope(e.target.value as SpecialistServiceScope)
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  <option value="events_certs">
                    የክብር መዝገብ ሹም (ሁሉም ኩነቶች + የኩነት)
                  </option>
                  <option value="events">የክብር መዝገብ ሹም (የኩነት ምዝገባ ብቻ)</option>
                  <option value="timely_birth">
                    የጤና ጣቢያ የክብር መዝገብ ሹም (ወቅታዊ ልደት ብቻ)
                  </option>
                  <option value="timely_birth_both">
                    የጤና ጣቢያ የክብር መዝገብ ሹም — ወቅታዊ ልደት + መረጃ ቅበላና አቅርቦት
                  </option>
                  <option value="certificates">የመረጃ ቅበላና አቅርቦት ባለሙያ</option>
                  <option value="both">
                    ሁለቱም ስራዎች ተፈቅዷል (የክብር መዝገብ + መረጃ ቅበላና አቅርቦት)
                  </option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="new-sp-password"
                  className="text-xs font-medium text-slate-700 whitespace-nowrap"
                >
                  የመግቢያ ፓስወርድ (አማራጭ)፡
                </label>
                <input
                  id="new-sp-password"
                  type="password"
                  placeholder="ባዶ ወይም ፓስወርድ..."
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-40 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap self-start lg:self-auto"
            >
              <UserPlus className="w-4 h-4" />
              <span>ፈጻሚ ጨምር</span>
            </button>
          </div>
        </form>
      </section>

      {/* Dedicated Team Leader Mid-Year Plan Distribution Rule Section */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
        <div className="px-5 py-4 bg-slate-50/90 border-b-2 border-slate-200">
          <h2 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
            አዲስ መዝጋቢ በዓመቱ መሃል ሲጨመር የእቅድ ክፍፍል ደንብ (ነባሪ ውሳኔ)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            የቡድን መሪ አዲስ መዝጋቢ በዓመቱ መሃል ሲጨምሩ ዓመታዊ እቅዱ በምን መልኩ እንደሚከፋፈል ነባሪውን ደንብ እዚህ ይወስናሉ።
          </p>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {(
            [
              {
                id: 'redistribute_remaining_months' as MidYearPlanRuleType,
                title: '1. ከተመረጠው ወር ጀምሮ የቀሩትን ወራት እኩል አከፋፍል (የሚመከር)',
                desc: 'ያለፉት ወራት የነባር ባለሙያዎች ዕቅድ ሳይነካ፣ ከመግቢያው ወር እስከ ሰኔ ያለው የወረዳ ዕቅድ ለነባርና ለአዲሱ መዝጋቢ እኩል ይከፋፈላል።',
              },
              {
                id: 'redistribute_all_equally' as MidYearPlanRuleType,
                title: '2. ሙሉ ዓመታዊ ዕቅዱን (12 ወራት) እንደገና እኩል አከፋፍል',
                desc: 'የ12ቱ ወራት ሙሉ የወረዳ ዓመታዊ ዕቅድ ለሁሉም ብቁ ባለሙያዎች ከሐምሌ እስከ ሰኔ እንደገና እኩል ይከፋፈላል።',
              },
              {
                id: 'add_custom_target' as MidYearPlanRuleType,
                title: '3. ነባሮቹን ሳይነካ ለአዲሱ መዝጋቢ ተጨማሪ ዕቅድ ጨምር',
                desc: 'የነባር ባለሙያዎች ዕቅድ እንዳለ ሆኖ ለአዲሱ መዝጋቢ ከተመረጠው ወር ጀምሮ ተጨማሪ ኢላማ በመስጠት የወረዳውን ድምር ያሳድጋል።',
              },
              {
                id: 'manual_zero' as MidYearPlanRuleType,
                title: '4. በ0 አስጀምርና ቡድን መሪው በእጅ ይስጡ',
                desc: 'አዲሱ መዝጋቢ መነሻ 0 ይሰጠውና የቡድን መሪው በዓመታዊ ዕቅድ መስጫ ገጽ ላይ በራሳቸው ምርጫ ይሞላሉ።',
              },
            ] as const
          ).map((opt) => {
            const isSelected = savedMidYearRule.ruleType === opt.id;
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-[#0E3A53] bg-[#0E3A53]/[0.04]'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="office-midyear-rule"
                  checked={isSelected}
                  onChange={() => {
                    setNewDistRule(opt.id);
                    onUpdateOfficeSettings({
                      midYearPlanRule: {
                        ruleType: opt.id,
                        effectiveStartMonthId: savedMidYearRule.effectiveStartMonthId,
                        customSharePercent: savedMidYearRule.customSharePercent ?? 100,
                      },
                    });
                    showMessage('success', 'የዓመቱ መሃል የዕቅድ ክፍፍል ደንብ ተቀምጧል።');
                  }}
                  className="mt-0.5 text-[#0E3A53] focus:ring-[#0E3A53]"
                />
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-900">{opt.title}</div>
                  <div className="text-[11px] text-slate-600 leading-relaxed">{opt.desc}</div>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      {/* Section 2: Active Specialists Table (Separate Card & Crisp Table) */}
      <section
        ref={activeSpecialistsPrintRef}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.05)] print-full"
      >
        <div className="hidden print:flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-900 bg-white">
          <div className="flex items-center gap-3">
            <CrrsaLogo className="w-10 h-10 shrink-0" />
            <div>
              <div className="text-sm font-bold text-slate-900">{officeSettings.officeName}</div>
              <div className="text-xs text-slate-600">
                {officeSettings.teamName} · {officeSettings.fiscalYear} በጀት ዓመት · የታተመበት ቀን፡ {printDateLabel}
              </div>
            </div>
          </div>
          <div className="text-right text-xs font-extrabold text-[#0E3A53]">
            በስራ ላይ ያሉ (Active) ባለሙያዎች ሰንጠረዥ ({specialists.length})
          </div>
        </div>

        <div className="px-5 py-4 bg-slate-50/90 border-b-2 border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 print:hidden">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
              በስራ ላይ ያሉ (Active) ባለሙያዎች ሰንጠረዥ ({specialists.length})
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              የተመዘገቡ ንቁ ባለሙያዎች ዝርዝር፣ የስራ መደብ፣ የአገልግሎት ሚና እና የማስተካከያ ሰንጠረዥ
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-bold font-mono tabular-nums text-[#0E3A53]">
              {specialists.length} ንቁ ባለሙያዎች
            </span>
            <button
              type="button"
              onClick={handlePrintActiveSpecialists}
              className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span>አትም / Print</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse border border-slate-900 tabular-nums">
            <thead>
              <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                <th className="py-3 px-3 border border-slate-900 text-center w-12">ተ.ቁ</th>
                <th className="py-3 px-3 border border-slate-900 min-w-[140px]">መለያ / ኮድ</th>
                <th className="py-3 px-3 border border-slate-900 min-w-[160px]">የፈጻሚ ስም</th>
                <th className="py-3 px-3 border border-slate-900 min-w-[160px]">መጠሪያ</th>
                <th className="py-3 px-3 border border-slate-900 min-w-[110px]">የስራ ቦታ</th>
                <th className="py-3 px-3 border border-slate-900 min-w-[230px]">የአገልግሎት ሚና</th>
                <th className="py-3 px-3 border border-slate-900 text-right w-20">ምዝገባ</th>
                <th className="py-3 px-3 border border-slate-900 text-center w-28 print:hidden">ተግባር</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900">
              {specialists.map((sp, idx) => {
                const spRecordCount = records.filter((r) => r.specialistId === sp.id).length;
                const canRemove = specialists.length > 1;
                const spScope = getSpecialistServiceScope(sp);

                return (
                  <tr
                    key={sp.id}
                    className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'} hover:bg-sky-50/50 transition-colors`}
                  >
                    <td className="py-2.5 px-3 border border-slate-900 text-center font-mono font-bold text-slate-700">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 border border-slate-900">
                      <span className="hidden print:inline font-semibold text-slate-900">
                        {sp.codeLabel}
                      </span>
                      <input
                        id={`sp-code-${sp.id}`}
                        aria-label={`መለያ / ኮድ (${sp.codeLabel})`}
                        type="text"
                        value={sp.codeLabel}
                        onChange={(e) =>
                          onUpdateSpecialist(sp.id, { codeLabel: e.target.value })
                        }
                        className="print:hidden w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0E3A53] focus:border-[#0E3A53] focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 px-3 border border-slate-900">
                      <span className="hidden print:inline text-slate-900">
                        {sp.fullName.trim() || '—'}
                      </span>
                      <input
                        id={`sp-name-${sp.id}`}
                        aria-label={`የፈጻሚ ስም (${sp.codeLabel})`}
                        type="text"
                        placeholder="ሙሉ ስም ያስገቡ..."
                        value={sp.fullName}
                        onChange={(e) =>
                          onUpdateSpecialist(sp.id, { fullName: e.target.value })
                        }
                        className="print:hidden w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 px-3 border border-slate-900">
                      <span className="hidden print:inline text-slate-900">
                        {sp.title}
                      </span>
                      <input
                        id={`sp-title-${sp.id}`}
                        aria-label={`መጠሪያ (${sp.codeLabel})`}
                        type="text"
                        value={sp.title}
                        onChange={(e) => onUpdateSpecialist(sp.id, { title: e.target.value })}
                        className="print:hidden w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 px-3 border border-slate-900">
                      <span className="hidden print:inline text-slate-900">
                        {sp.stationNote}
                      </span>
                      <input
                        id={`sp-station-${sp.id}`}
                        aria-label={`የስራ ቦታ (${sp.codeLabel})`}
                        type="text"
                        value={sp.stationNote}
                        onChange={(e) =>
                          onUpdateSpecialist(sp.id, { stationNote: e.target.value })
                        }
                        className="print:hidden w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 px-3 border border-slate-900 space-y-1.5">
                      <span className="hidden print:inline text-slate-900">
                        {getScopeDisplayLabel(spScope)}
                      </span>
                      <select
                        id={`sp-scope-${sp.id}`}
                        aria-label={`የአገልግሎት ሚና (${sp.codeLabel})`}
                        value={spScope}
                        onChange={(e) => {
                          const nextScope = e.target.value as SpecialistServiceScope;
                          onUpdateSpecialist(sp.id, {
                            serviceScope: nextScope,
                            timelyBirthOnly:
                              nextScope === 'timely_birth' || nextScope === 'timely_birth_both',
                          });
                        }}
                        className="print:hidden w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                      >
                        <option value="events_certs">
                          የክብር መዝገብ ሹም (ሁሉም ኩነቶች + የኩነት)
                        </option>
                        <option value="events">የክብር መዝገብ ሹም (የኩነት ምዝገባ ብቻ)</option>
                        <option value="timely_birth">
                          የጤና ጣቢያ ባለሙያ (ወቅታዊ ልደት ብቻ)
                        </option>
                        {!sp.id.startsWith('c') && (
                          <option value="timely_birth_both">
                            የጤና ጣቢያ ባለሙያ (ወቅታዊ ልደት + መረጃ ቅበላና አቅርቦት)
                          </option>
                        )}
                        <option value="certificates">የመረጃ ቅበላና አቅርቦት ባለሙያ</option>
                        <option value="both">
                          ሁለቱም ስራዎች ተፈቅዷል (የክብር መዝገብ + መረጃ ቅበላና አቅርቦት)
                        </option>
                      </select>
                      {(spScope === 'timely_birth' || spScope === 'timely_birth_both') ? (
                        <label className="print:hidden inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={spScope === 'timely_birth_both'}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              const nextScope: SpecialistServiceScope = checked
                                ? 'timely_birth_both'
                                : 'timely_birth';
                              onUpdateSpecialist(sp.id, {
                                serviceScope: nextScope,
                                timelyBirthOnly: true,
                              });
                              showMessage(
                                'success',
                                checked
                                  ? `${sp.codeLabel} (ጤና ጣቢያ) በወቅታዊ ልደት ምዝገባ በተጨማሪ የመረጃ ቅበላና አቅርቦት ስራ እንዲሰራ ተፈቅዶለታል።`
                                  : `${sp.codeLabel} (ጤና ጣቢያ) ወደ ወቅታዊ ልደት ምዝገባ ብቻ ተመልሷል።`
                              );
                            }}
                            className="rounded border-slate-300 text-[#0E3A53] focus:ring-[#0E3A53]"
                          />
                          <span>የመረጃ ቅበላና አቅርቦት ስራ ይፈቀድለት</span>
                        </label>
                      ) : (
                        <label className="print:hidden inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={spScope === 'both'}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              const baseSingleScope: SpecialistServiceScope = sp.id.startsWith('c')
                                ? 'certificates'
                                : sp.id === 'b1' || sp.id === 'b2'
                                  ? 'events_certs'
                                  : 'events';
                              const nextScope: SpecialistServiceScope = checked
                                ? 'both'
                                : baseSingleScope;
                              onUpdateSpecialist(sp.id, {
                                serviceScope: nextScope,
                                timelyBirthOnly: false,
                              });
                              showMessage(
                                'success',
                                checked
                                  ? `${sp.codeLabel} ሁለቱንም ስራዎች (የክብር መዝገብ + የመረጃ ቅበላና አቅርቦት) እንዲሰራ ተፈቅዶለታል።`
                                  : sp.id.startsWith('c')
                                    ? `${sp.codeLabel} ወደ የመረጃ ቅበላና አቅርቦት ብቻ ተመልሷል።`
                                    : `${sp.codeLabel} ወደ ${baseSingleScope === 'events_certs' ? 'ኩነቶች እና የኩነት' : 'የኩነት ምዝገባ ብቻ'} ተመልሷል።`
                              );
                            }}
                            className="rounded border-slate-300 text-[#0E3A53] focus:ring-[#0E3A53]"
                          />
                          <span>ሁለቱም ስራዎች ይፈቀዱለት</span>
                        </label>
                      )}
                      {sp.addedMidYearMonthId && (
                        <div className="text-[10.5px] font-medium text-[#0E3A53]">
                          በዓመቱ መሃል ተጨምሯል (ከ
                          {ETHIOPIAN_MONTHS.find((m) => m.id === sp.addedMidYearMonthId)?.name ??
                            sp.addedMidYearMonthId}
                          )
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                      {spRecordCount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 border border-slate-900 text-center whitespace-nowrap print:hidden">
                      {canRemove ? (
                        confirmRemoveId === sp.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onRemoveSpecialist(sp.id);
                                setConfirmRemoveId(null);
                                showMessage('success', `${sp.codeLabel} ከዝርዝሩ ተወግዷል።`);
                              }}
                              className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-medium hover:bg-red-700"
                            >
                              አረጋግጥ
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="px-2 py-1 rounded border border-slate-300 text-[11px] text-slate-600 hover:bg-slate-50"
                            >
                              ተው
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(sp.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 text-red-700 text-[11px] font-medium hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>አስወግድ</span>
                          </button>
                        )
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <PrintSignatureFooter
          teamLeaderName={officeSettings.teamLeaderName}
          dateLabel={printDateLabel}
          className="hidden print:grid"
        />
      </section>

      {/* Specialist Password Management Section (Assign & Reset by Team Leader) */}
      <section className="no-print bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
        <div className="px-5 py-4 bg-slate-50/90 border-b-2 border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0E3A53] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#0E3A53]" />
              <span>የባለሙያዎች የይለፍ ቃል (Password) መስጫ እና ሪሴት</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              የቡድን መሪ ለእያንዳንዱ ባለሙያ የመግቢያ ፓስወርድ መስጠት፣ ማዘመን እና ሪሴት (Reset) ማድረግ ይችላል። ባለሙያውም በጎን ማውጫው በራሱ ፓስወርዱን መቀየር ይችላል።
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-[#0E3A53] bg-white border border-slate-200 px-3 py-1 rounded-lg shrink-0">
            {specialists.filter((s) => Boolean(s.password?.trim())).length} / {specialists.length} ፓስወርድ ያላቸው
          </span>
        </div>

        <div className="divide-y divide-slate-200">
          {specialists.map((sp) => {
            const hasPassword = Boolean(sp.password?.trim());
            const draft = spPasswordDrafts[sp.id] ?? '';
            const isVisible = Boolean(spPasswordVisible[sp.id]);

            return (
              <div
                key={`pwd-${sp.id}`}
                className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <div className="text-xs font-bold text-slate-900">
                    {sp.codeLabel}
                    {sp.fullName.trim() ? (
                      <span className="font-medium text-slate-600"> — {sp.fullName}</span>
                    ) : null}
                  </div>
                  {hasPassword ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                      <Lock className="w-3 h-3" />
                      <span>ፓስወርድ ተሰጥቷል</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-medium">
                      <span>ፓስወርድ አልተሰጠም</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <div className="relative flex-1 sm:w-56">
                    <input
                      id={`sp-pwd-input-${sp.id}`}
                      aria-label={`የ${sp.codeLabel} አዲስ ፓስወርድ`}
                      type={isVisible ? 'text' : 'password'}
                      value={draft}
                      onChange={(e) =>
                        setSpPasswordDrafts((prev) => ({
                          ...prev,
                          [sp.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAssignSpecialistPassword(sp);
                        }
                      }}
                      placeholder={
                        hasPassword ? 'አዲስ ፓስወርድ ለመስጠት...' : 'ፓስወርድ ያስገቡ...'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-8 py-1.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSpPasswordVisible((prev) => ({
                          ...prev,
                          [sp.id]: !isVisible,
                        }))
                      }
                      aria-label={isVisible ? 'ፓስወርድ ደብቅ' : 'ፓስወርድ አሳይ'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {isVisible ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAssignSpecialistPassword(sp)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{hasPassword ? 'ፓስወርድ ቀይር' : 'ፓስወርድ ስጥ'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!hasPassword}
                    onClick={() => handleResetSpecialistPassword(sp)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                      hasPassword
                        ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>ሪሴት (Reset)</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Office & Fiscal Year Settings */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            የጽ/ቤት፣ የአስተዳዳሪ (Admin) እና የበጀት ዓመት መረጃ
          </h2>
          <p className="text-xs text-slate-500">
            በካስኪዲንግ ሰንጠረዥ፣ በሪፖርት ራስጌ እና በAdmin መግቢያ ላይ የሚታዩ መረጃዎች
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label
              htmlFor="set-office-name"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              የጽ/ቤቱ ሙሉ ስም
            </label>
            <input
              id="set-office-name"
              type="text"
              value={officeSettings.officeName}
              onChange={(e) => onUpdateOfficeSettings({ officeName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="set-fiscal-year"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              በጀት ዓመት (ዓ.ም)
            </label>
            <input
              id="set-fiscal-year"
              type="text"
              value={officeSettings.fiscalYear}
              onChange={(e) => onUpdateOfficeSettings({ fiscalYear: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#0E3A53] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="set-leader-name"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              የኩነት ቡድን መሪ (የሲስተሙ Admin) ሙሉ ስም
            </label>
            <input
              id="set-leader-name"
              type="text"
              placeholder="የቡድን መሪውን ሙሉ ስም ያስገቡ..."
              value={officeSettings.teamLeaderName ?? ''}
              onChange={(e) => onUpdateOfficeSettings({ teamLeaderName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="set-leader-pin"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              የAdmin (ቡድን መሪ) የይለፍ ቁጥር (አማራጭ)
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="set-leader-pin"
                  type={showLeaderPin ? 'text' : 'password'}
                  inputMode="numeric"
                  placeholder="ባዶ ከሆነ ያለ ቁጥር..."
                  value={leaderPinDraft}
                  onChange={(e) => setLeaderPinDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApproveLeaderPin();
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-8 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowLeaderPin((prev) => !prev)}
                  aria-label={showLeaderPin ? 'የይለፍ ቁጥር ደብቅ' : 'የይለፍ ቁጥር አሳይ'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showLeaderPin ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={handleApproveLeaderPin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>አፅድቅ</span>
              </button>
            </div>
            <div className="mt-1.5 text-[11px]">
              {leaderPinDraft.trim() !== (officeSettings.leaderPin ?? '').trim() ? (
                <span className="text-amber-700 font-medium">
                  ለውጡን ለማስቀመጥ «አፅድቅ» የሚለውን ይጫኑ
                </span>
              ) : (officeSettings.leaderPin ?? '').trim() ? (
                <span className="text-emerald-700 font-medium">
                  የጸደቀ የAdmin የይለፍ ቁጥር ተቀምጧል
                </span>
              ) : (
                <span className="text-slate-500">ያለ የይለፍ ቁጥር (ነፃ መግቢያ)</span>
              )}
            </div>
          </div>
        </div>

        {/* Automatic Fiscal Year Rollover Settings */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={officeSettings.autoFiscalYearRollover ?? true}
              onChange={(e) =>
                onUpdateOfficeSettings({ autoFiscalYearRollover: e.target.checked })
              }
              className="mt-0.5 rounded border-slate-300 text-[#0E3A53] focus:ring-[#0E3A53]"
            />
            <div className="space-y-1">
              <div className="text-xs sm:text-sm font-semibold text-slate-900 flex flex-wrap items-center gap-2">
                <span>የበጀት ዓመት ሲያልቅ በራሱ ወደ ሚቀጥለው በጀት ዓመት ይዘዋወር</span>
                <span className="px-2 py-0.5 rounded bg-[#0E3A53]/10 text-[#0E3A53] text-[11px] font-mono">
                  አሁን ያለው፡ {realFiscalYear} ዓ.ም
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                በኢትዮጵያ የበጀት ዓመት አቆጣጠር መሠረት (ሐምሌ 1 – ሰኔ 30)፣ የ2019 በጀት ዓመት ሰኔ 30 ሲጠናቀቅ ሲስተሙ የዓመቱን መረጃዎች በአርካይቭ አስቀምጦ በራሱ ወደ {Number(officeSettings.fiscalYear || 2019) + 1} በጀት ዓመት ያሸጋግራል።
              </p>
            </div>
          </label>

          {Object.keys(archivedFiscalYears).length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                በአርካይቭ የተቀመጡ ያለፉ በጀት ዓመታት
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.values(archivedFiscalYears).map((arch) => (
                  <button
                    key={arch.fiscalYear}
                    type="button"
                    onClick={() => {
                      const json = JSON.stringify(arch, null, 2);
                      const blob = new Blob([json], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `crrsa_archive_${arch.fiscalYear}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 hover:bg-slate-100"
                  >
                    <Download className="w-3.5 h-3.5 text-[#0E3A53]" />
                    <span>
                      {arch.fiscalYear} ዓ.ም ({arch.recordsCount + arch.dataIntakeRecordsCount} መዝገቦች)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Specialist Leave Settings */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-slate-200 pb-3 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <CalendarOff className="w-4 h-4 text-amber-600" />
              <span>የባለሙያዎች ፈቃድ (ስራ ላይ ያልሆኑበት ቀናት) ማስተዳደሪያ</span>
            </h2>
            <p className="text-xs text-slate-500">
              ባለሙያ ፍቃድ ሲወጣ ከቀን እስከ ቀን እና ምክንያቱን እዚህ ይመዝግቡ። በተመዘገቡት ቀናት ሲስተሙ በራሱ የባለሙያው ስታንዳርድ ምዝገባ ላይ «ፍቃድ ላይ» ብሎ ያልፋል።
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-[#0E3A53] bg-slate-100 px-2.5 py-1 rounded-lg shrink-0">
            {specialistLeaves.length} ፈቃዶች
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!onAddSpecialistLeave) return;
            const targetSp = specialists.find((s) => s.id === leaveSpecialistId);
            if (!targetSp) {
              showMessage('error', 'እባክዎ ባለሙያ ይምረጡ።');
              return;
            }
            const start =
              compareEthiopianDates(leaveStartDate, leaveEndDate) <= 0
                ? leaveStartDate
                : leaveEndDate;
            const end =
              compareEthiopianDates(leaveStartDate, leaveEndDate) <= 0
                ? leaveEndDate
                : leaveStartDate;
            onAddSpecialistLeave({
              specialistId: targetSp.id,
              startDate: start,
              endDate: end,
              reason: leaveReason.trim() || 'ፈቃድ ላይ',
            });
            showMessage(
              'success',
              `${targetSp.codeLabel} ከ${formatEthiopianDateCompact(start)} እስከ ${formatEthiopianDateCompact(end)} ድረስ «ፍቃድ ላይ» ተመዝግቧል።`
            );
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label
                htmlFor="leave-specialist"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                ባለሙያ ይምረጡ
              </label>
              <select
                id="leave-specialist"
                value={leaveSpecialistId}
                onChange={(e) => setLeaveSpecialistId(e.target.value as SpecialistId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              >
                {specialists.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.codeLabel}
                    {sp.fullName.trim() ? ` (${sp.fullName})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                ከቀን (የፈቃድ መጀመሪያ)
              </span>
              <EthiopianDatePicker
                value={leaveStartDate}
                onChange={(d) => {
                  setLeaveStartDate(d);
                  if (compareEthiopianDates(d, leaveEndDate) > 0) {
                    setLeaveEndDate(d);
                  }
                }}
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                እስከ ቀን (የፈቃድ መጨረሻ)
              </span>
              <EthiopianDatePicker
                value={leaveEndDate}
                onChange={(d) => setLeaveEndDate(d)}
              />
            </div>

            <div>
              <label
                htmlFor="leave-reason"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                የፈቃድ ምክንያት / ማስታወሻ
              </label>
              <input
                id="leave-reason"
                type="text"
                placeholder="ምሳሌ፡ የዓመት ዕረፍት፣ ህመም..."
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-500 mr-1">ፈጣን ምርጫ፡</span>
              {['የዓመት ዕረፍት ፈቃድ', 'የህመም ፈቃድ', 'የወሊድ ፈቃድ', 'የቤተሰብ ፈቃድ', 'ስልጠና / ስብሰባ'].map(
                (preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setLeaveReason(preset)}
                    className={`px-2.5 py-1 rounded-md border transition-colors ${
                      leaveReason === preset
                        ? 'bg-[#0E3A53] text-white border-[#0E3A53]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                )
              )}
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>ፈቃድ መዝግብ</span>
            </button>
          </div>
        </form>

        {specialistLeaves.length > 0 && (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200">
                  <th className="py-2.5 px-3 text-left">ባለሙያ</th>
                  <th className="py-2.5 px-3 text-left">ከቀን</th>
                  <th className="py-2.5 px-3 text-left">እስከ ቀን</th>
                  <th className="py-2.5 px-3 text-center">የስራ ቀናት</th>
                  <th className="py-2.5 px-3 text-left">ምክንያት</th>
                  <th className="py-2.5 px-3 text-center">እርምጃ</th>
                </tr>
              </thead>
              <tbody>
                {specialistLeaves.map((lv) => {
                  const sp = specialists.find((s) => s.id === lv.specialistId);
                  const workdays = countWorkdaysInEthiopianRange(
                    lv.startDate,
                    lv.endDate,
                    (d) => isHolidayEthiopian(d, customHolidays, disabledHolidayIds)
                  );
                  return (
                    <tr key={lv.id} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {sp?.codeLabel ?? lv.specialistId}
                        {sp?.fullName.trim() ? ` (${sp.fullName})` : ''}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">
                        {formatEthiopianDateCompact(lv.startDate)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">
                        {formatEthiopianDateCompact(lv.endDate)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-amber-800">
                        {workdays} ቀን
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{lv.reason}</td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveSpecialistLeave?.(lv.id);
                            showMessage('success', 'የፈቃድ መዝገቡ ተሰርዟል።');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 text-red-700 text-[11px] font-medium hover:bg-red-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>ሰርዝ</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Public Holidays Settings */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-slate-200 pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-rose-600" />
              <span>የበአል ቀናት (Public Holidays) ማስተዳደሪያ</span>
            </h2>
            <p className="text-xs text-slate-500">
              በበአል ቀናት ስራ ስለሌለ ሲስተሙ በራሱ «የበአል ቀን» ብሎ ያልፋል እና የሳምንት ጥቅል ስታንዳርድ ስሌት ላይ አያካትተውም። ተጨማሪ በአላትን እዚህ ማከል ይችላሉ።
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Calendar className="w-4 h-4 text-slate-400" />
            <select
              aria-label="የበአል ዓመት ምርጫ"
              value={holidayYearView}
              onChange={(e) => setHolidayYearView(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 focus:border-[#0E3A53] focus:outline-none"
            >
              {[todayRaw.year - 1, todayRaw.year, todayRaw.year + 1, todayRaw.year + 2].map(
                (yr) => (
                  <option key={yr} value={yr}>
                    {yr} ዓ.ም
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        {/* Add Custom Holiday */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!onAddCustomHoliday) return;
            const cleanName = customHolidayName.trim();
            if (!cleanName) {
              showMessage('error', 'እባክዎ የበአሉን ስም ያስገቡ።');
              return;
            }
            onAddCustomHoliday({
              name: cleanName,
              date: customHolidayDate,
            });
            setHolidayYearView(customHolidayDate.year);
            setCustomHolidayName('');
            showMessage(
              'success',
              `«${cleanName}» (${formatEthiopianDateCompact(customHolidayDate)}) በበአል ቀናት ዝርዝር ውስጥ ተጨምሯል።`
            );
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end p-3.5 rounded-xl bg-slate-50 border border-slate-200"
        >
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              ተጨማሪ የበአል ቀን
            </span>
            <EthiopianDatePicker
              value={customHolidayDate}
              onChange={(d) => setCustomHolidayDate(d)}
            />
          </div>

          <div>
            <label
              htmlFor="custom-holiday-name"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              የበአሉ ስም
            </label>
            <input
              id="custom-holiday-name"
              type="text"
              placeholder="ምሳሌ፡ ኢድ አል-ፈጥር፣ ልዩ የበአል ቀን..."
              value={customHolidayName}
              onChange={(e) => setCustomHolidayName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
            />
          </div>

          <div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>የበአል ቀን ጨምር</span>
            </button>
          </div>
        </form>

        {/* System + Custom Holidays Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {systemHolidaysForYear.map((hol) => {
            const isDisabled = disabledHolidayIds.includes(hol.id);
            return (
              <label
                key={hol.id}
                className={`flex items-start justify-between gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                  isDisabled
                    ? 'bg-slate-50 border-slate-200 opacity-60'
                    : 'bg-rose-50/50 border-rose-200'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">{hol.name}</div>
                  <div className="text-[11px] font-mono text-slate-600">
                    {formatEthiopianDate(hol.date)}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={!isDisabled}
                  onChange={() => onToggleHolidayEnabled?.(hol.id)}
                  className="mt-0.5 rounded border-slate-300 text-[#0E3A53] focus:ring-[#0E3A53] shrink-0"
                />
              </label>
            );
          })}

          {customHolidaysForYear.map((hol) => (
            <div
              key={hol.id}
              className="flex items-start justify-between gap-2.5 p-3 rounded-lg border bg-rose-50 border-rose-300"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-bold text-rose-950 truncate">{hol.name}</div>
                <div className="text-[11px] font-mono text-rose-800">
                  {formatEthiopianDate(hol.date)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRemoveCustomHoliday?.(hol.id)}
                className="p-1 rounded text-rose-700 hover:bg-rose-100 shrink-0"
                aria-label="በአል አስወግድ"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Display Color Theme Selector */}
      {onChangeDisplayTheme && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-slate-200 pb-3 flex items-center gap-2.5">
            <Palette className="w-5 h-5 text-[#0E3A53] shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                የዲስፕሌይ ከለር ምርጫ (Display Color Theme)
              </h2>
              <p className="text-xs text-slate-500">
                ለአሳሽዎ ገጽታ የሚስማማውን የዲስፕሌይ ከለር ከዚህ በታች ወይም ከላይ ከራስጌው ላይ መምረጥ ይችላሉ።
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {DISPLAY_THEMES.map((theme) => {
              const isSelected = theme.id === displayTheme;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onChangeDisplayTheme(theme.id)}
                  className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition-all ${
                    isSelected
                      ? 'border-[#0E3A53] bg-[#0E3A53]/5 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-lg border border-slate-300 flex items-center justify-center shrink-0 shadow-xs"
                      style={{ backgroundColor: theme.swatch }}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/60"
                        style={{ backgroundColor: theme.secondarySwatch }}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {theme.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {theme.subtitle}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-[#0E3A53] text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Data Backup, Export, Reset */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            መረጃ ማስቀመጫ (Backup) እና ወደ Excel/CSV መላኪያ
          </h2>
          <p className="text-xs text-slate-500">
            መረጃዎ በአሳሽዎ ውስጥ በቀጥታ ይቀመጣል። ለደህንነት ሲባል JSON መጠባበቂያ ማውረድ ወይም ወደ Excel (CSV) መላክ ይችላሉ።
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportRecordsCsv}
            disabled={records.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>ምዝገባዎችን በCSV አውርድ ({records.length})</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-medium hover:bg-[#09293b] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>ሙሉ መጠባበቂያ (JSON) አውርድ</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-slate-500" />
            <span>ከJSON መጠባበቂያ መልስ</span>
          </button>
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-slate-500">
            ሁሉንም የተመዘገቡ መረጃዎች አጥፍቶ ወደ መጀመሪያው የ2019 ዓ.ም PDF ካስኬድ ዕቅድ መመለስ
          </div>
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                  showMessage('success', 'ሁሉም መረጃ ወደ መጀመሪያው የ2019 ዓ.ም ዕቅድ ተመልሷል።');
                }}
                className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 whitespace-nowrap"
              >
                አረጋግጥና አጥፋ
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                ተው
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>መረጃን ዳግም አስጀምር</span>
            </button>
          )}
        </div>
      </section>
      <PrintFallbackModal
        payload={printFallback}
        onClose={() => setPrintFallback(null)}
      />
    </div>
  );
}
