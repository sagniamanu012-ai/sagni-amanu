import { Check, Edit2, Plus, Printer, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { FormEvent, ReactNode, useMemo, useRef, useState } from 'react';
import {
  DATA_INTAKE_EVENT_ORDER,
  DATA_INTAKE_STAGES,
  DATA_INTAKE_STAGE_LABELS,
  ETHIOPIAN_MONTHS,
  EVENT_CATEGORY_CELL_STYLES,
  EVENT_CATEGORY_LABELS,
  QUARTERS,
  getQuarterByMonth,
} from '../data/crrsaPlanData';
import {
  DataIntakeMonthlyPlan,
  DataIntakeRecord,
  DataIntakeStage,
  EthiopianMonthId,
  EventCategory,
  PublicHolidayEntry,
  QuarterId,
  RegistrationRecord,
  SpecialistId,
  SpecialistLeaveEntry,
  SpecialistProfile,
  UserRole,
} from '../types/crrsa';
import {
  EthiopianDate,
  formatEthiopianDateCompact,
  getCalendarMonthFromMonthId,
  getMonthIdFromCalendarMonth,
  getNearestWorkdayEthiopian,
  getTodayEthiopian,
  parseEthiopianDateCompact,
} from '../utils/ethiopianCalendar';
import {
  getHolidayForDate,
  getSpecialistLeaveForDate,
} from '../utils/ethiopianHolidays';
import { isSpecialistEligibleForCert } from '../utils/planDistribution';
import { getDynamicIntakeStagePlan } from '../utils/planPeriodHelpers';
import { PrintFallbackPayload, triggerSectionPrint } from '../utils/printHelper';
import { CrrsaLogo } from './CrrsaLogo';
import { EthiopianDatePicker } from './EthiopianDatePicker';
import { PrintFallbackModal } from './PrintFallbackModal';
import { PrintSignatureFooter } from './PrintSignatureFooter';

interface DataIntakeSupplyPanelProps {
  activeRole: UserRole;
  activeSpecialistId: SpecialistId;
  fiscalYear: string;
  officeName: string;
  teamLeaderName?: string;
  specialists: SpecialistProfile[];
  records?: RegistrationRecord[];
  dataIntakeRecords: DataIntakeRecord[];
  dataIntakeMonthlyPlan: DataIntakeMonthlyPlan;
  specialistLeaves?: SpecialistLeaveEntry[];
  customHolidays?: PublicHolidayEntry[];
  disabledHolidayIds?: string[];
  onAddDataIntakeRecord: (input: Omit<DataIntakeRecord, 'id' | 'createdAt'>) => void;
  onUpdateDataIntakeRecord: (
    id: string,
    patch: Partial<Omit<DataIntakeRecord, 'id' | 'createdAt'>>
  ) => void;
  onDeleteDataIntakeRecord: (id: string) => void;
  onUpdateDataIntakeMonthlyPlanCell: (
    monthId: EthiopianMonthId,
    eventCategory: EventCategory,
    stage: DataIntakeStage,
    value: number
  ) => void;
  onResetDataIntakePlanToDefault: () => void;
}

function formatIntakePercent(achieved: number, plan: number): string {
  if (plan <= 0) return '0';
  const pct = (achieved / plan) * 100;
  const rounded = Math.round(pct * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded}%`;
}

export function DataIntakeSupplyPanel({
  activeRole,
  activeSpecialistId,
  fiscalYear,
  officeName,
  teamLeaderName = '',
  specialists,
  records,
  dataIntakeRecords,
  dataIntakeMonthlyPlan,
  specialistLeaves = [],
  customHolidays = [],
  disabledHolidayIds = [],
  onAddDataIntakeRecord,
  onUpdateDataIntakeRecord,
  onDeleteDataIntakeRecord,
  onUpdateDataIntakeMonthlyPlanCell,
  onResetDataIntakePlanToDefault,
}: DataIntakeSupplyPanelProps) {
  const isLeader = activeRole === 'team_leader';
  const parsedFiscalYear = Number.parseInt(fiscalYear, 10) || 2019;
  const initialEthDate = useMemo(
    () => getNearestWorkdayEthiopian(getTodayEthiopian()),
    []
  );
  const initialMonthId = getMonthIdFromCalendarMonth(initialEthDate.month);

  // Target specialists eligible for Data Intake & Supply
  const intakeSpecialists = useMemo(
    () => specialists.filter(isSpecialistEligibleForCert),
    [specialists]
  );

  const [leaderSpecialistFilter, setLeaderSpecialistFilter] = useState<'all' | SpecialistId>(
    intakeSpecialists[0]?.id ?? 'all'
  );
  const effectiveSpecialistId: SpecialistId = isLeader
    ? leaderSpecialistFilter === 'all'
      ? intakeSpecialists[0]?.id ?? activeSpecialistId
      : leaderSpecialistFilter
    : activeSpecialistId;

  // Report period filter ('annual', quarterId, or single EthiopianMonthId)
  const [reportPeriod, setReportPeriod] = useState<'annual' | QuarterId | EthiopianMonthId>(
    initialMonthId
  );
  const [editingPlanMode, setEditingPlanMode] = useState(false);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [monthId, setMonthId] = useState<EthiopianMonthId>(initialMonthId);
  const [selectedEthDate, setSelectedEthDate] = useState<EthiopianDate>(initialEthDate);
  const [eventCategory, setEventCategory] = useState<EventCategory>('birth');
  const [stage, setStage] = useState<DataIntakeStage>('received');
  const [applyToAllThreeCoreStages, setApplyToAllThreeCoreStages] = useState<boolean>(true);
  const [maleCount, setMaleCount] = useState<number>(0);
  const [femaleCount, setFemaleCount] = useState<number>(0);
  const [returnReason, setReturnReason] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Ledger controls
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const printRef = useRef<HTMLElement | null>(null);
  const [printFallback, setPrintFallback] = useState<PrintFallbackPayload | null>(null);

  const activeSpecialistProfile = specialists.find(
    (s) => s.id === effectiveSpecialistId
  );

  const handleFormMonthChange = (nextMonthId: EthiopianMonthId) => {
    setMonthId(nextMonthId);
    const { year, month } = getCalendarMonthFromMonthId(nextMonthId, parsedFiscalYear);
    const workday = getNearestWorkdayEthiopian({ year, month, day: 1 });
    setSelectedEthDate(workday);
    setReportPeriod(nextMonthId);
  };

  const handleFormDateChange = (nextDate: EthiopianDate) => {
    const safe = getNearestWorkdayEthiopian(nextDate);
    setSelectedEthDate(safe);
    const mId = getMonthIdFromCalendarMonth(safe.month);
    setMonthId(mId);
    setReportPeriod(mId);
  };

  const resetForm = () => {
    setEditingId(null);
    setMaleCount(0);
    setFemaleCount(0);
    setReturnReason('');
  };

  const selectedDateHoliday = useMemo(
    () => getHolidayForDate(selectedEthDate, customHolidays, disabledHolidayIds),
    [selectedEthDate, customHolidays, disabledHolidayIds]
  );

  const selectedDateLeave = useMemo(
    () =>
      getSpecialistLeaveForDate(specialistLeaves, effectiveSpecialistId, selectedEthDate),
    [specialistLeaves, effectiveSpecialistId, selectedEthDate]
  );

  const isSelectedDateBlocked = Boolean(!editingId && (selectedDateHoliday || selectedDateLeave));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isLeader || isSelectedDateBlocked) return;
    const cleanMale = Math.max(0, Math.floor(Number(maleCount) || 0));
    const cleanFemale = Math.max(0, Math.floor(Number(femaleCount) || 0));
    if (cleanMale + cleanFemale <= 0) {
      setFeedbackMsg('እባክዎ ቢያንስ የወንድ (ወ) ወይም የሴት (ሴ) ብዛት ያስገቡ።');
      setTimeout(() => setFeedbackMsg(null), 3500);
      return;
    }

    const formattedDate = formatEthiopianDateCompact(selectedEthDate);
    const cleanReason = stage === 'returned' ? returnReason.trim() : '';

    if (editingId) {
      onUpdateDataIntakeRecord(editingId, {
        specialistId: activeSpecialistId,
        monthId,
        dateEC: formattedDate,
        ethDate: selectedEthDate,
        eventCategory,
        stage,
        maleCount: cleanMale,
        femaleCount: cleanFemale,
        returnReason: cleanReason,
      });
      setFeedbackMsg('የመረጃ ቅበላና አቅርቦት መዝገብ ተስተካክሏል።');
    } else if (applyToAllThreeCoreStages && stage !== 'returned') {
      const stagesToCreate: DataIntakeStage[] = ['received', 'verified', 'organized'];
      for (const st of stagesToCreate) {
        onAddDataIntakeRecord({
          specialistId: activeSpecialistId,
          monthId,
          dateEC: formattedDate,
          ethDate: selectedEthDate,
          eventCategory,
          stage: st,
          maleCount: cleanMale,
          femaleCount: cleanFemale,
          returnReason: '',
        });
      }
      setFeedbackMsg(
        'በቅጣ/ቅበላ፣ በተጣራ እና በተደራጀ መረጃ ደረጃዎች ላይ በተሳካ ሁኔታ ተመዝግቧል።'
      );
    } else {
      onAddDataIntakeRecord({
        specialistId: activeSpecialistId,
        monthId,
        dateEC: formattedDate,
        ethDate: selectedEthDate,
        eventCategory,
        stage,
        maleCount: cleanMale,
        femaleCount: cleanFemale,
        returnReason: cleanReason,
      });
      setFeedbackMsg('አዲስ የመረጃ ቅበላና አቅርቦት ክንውን በተሳካ ሁኔታ ተመዝግቧል።');
    }

    setReportPeriod(monthId);
    resetForm();
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const startEdit = (rec: DataIntakeRecord) => {
    if (isLeader) return;
    setEditingId(rec.id);
    setMonthId(rec.monthId);
    const parsedEth = rec.ethDate ?? parseEthiopianDateCompact(rec.dateEC);
    if (parsedEth) {
      setSelectedEthDate(getNearestWorkdayEthiopian(parsedEth));
    }
    setEventCategory(rec.eventCategory);
    setStage(rec.stage);
    setApplyToAllThreeCoreStages(false);
    setMaleCount(rec.maleCount);
    setFemaleCount(rec.femaleCount);
    setReturnReason(rec.returnReason ?? '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectedPeriodMonths: EthiopianMonthId[] = useMemo(() => {
    if (reportPeriod === 'annual') {
      return ETHIOPIAN_MONTHS.map((m) => m.id);
    }
    const quarter = QUARTERS.find((q) => q.id === reportPeriod);
    if (quarter) return quarter.months;
    return [reportPeriod as EthiopianMonthId];
  }, [reportPeriod]);

  const isSingleMonthView = selectedPeriodMonths.length === 1;
  const singleMonthId = isSingleMonthView ? selectedPeriodMonths[0] : null;

  const periodLabel = useMemo(() => {
    if (reportPeriod === 'annual') return `ዓመታዊ (${fiscalYear} ዓ/ም)`;
    const q = QUARTERS.find((item) => item.id === reportPeriod);
    if (q) return `${q.label} (${fiscalYear} ዓ/ም)`;
    const m = ETHIOPIAN_MONTHS.find((item) => item.id === reportPeriod);
    return m ? `${m.name} ወር ${fiscalYear} ዓ/ም` : reportPeriod;
  }, [reportPeriod, fiscalYear]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dataIntakeRecords.filter((rec) => {
      if (isLeader) {
        if (leaderSpecialistFilter !== 'all' && rec.specialistId !== leaderSpecialistFilter) {
          return false;
        }
      } else if (rec.specialistId !== activeSpecialistId) {
        return false;
      }
      if (!selectedPeriodMonths.includes(rec.monthId)) return false;
      if (!q) return true;
      const evLabel = EVENT_CATEGORY_LABELS[rec.eventCategory].toLowerCase();
      const stLabel = DATA_INTAKE_STAGE_LABELS[rec.stage].toLowerCase();
      const reason = (rec.returnReason ?? '').toLowerCase();
      return evLabel.includes(q) || stLabel.includes(q) || reason.includes(q);
    });
  }, [
    dataIntakeRecords,
    isLeader,
    leaderSpecialistFilter,
    activeSpecialistId,
    selectedPeriodMonths,
    searchQuery,
  ]);

  // Build 5-row matrix + total row matching the uploaded report table
  const matrixRows = useMemo(() => {
    return DATA_INTAKE_EVENT_ORDER.map((cat, idx) => {
      const stageStats = {} as Record<
        DataIntakeStage,
        { plan: number; male: number; female: number; pct: string }
      >;

      for (const st of DATA_INTAKE_STAGES) {
        const plan = records
          ? getDynamicIntakeStagePlan(records, cat, st, (r) =>
              selectedPeriodMonths.includes(r.monthId)
            )
          : selectedPeriodMonths.reduce(
              (sum, mId) => sum + (dataIntakeMonthlyPlan[mId]?.[cat]?.[st] ?? 0),
              0
            );
        const matching = filteredRecords.filter(
          (r) => r.eventCategory === cat && r.stage === st
        );
        const male = matching.reduce((s, r) => s + r.maleCount, 0);
        const female = matching.reduce((s, r) => s + r.femaleCount, 0);
        stageStats[st] = {
          plan,
          male,
          female,
          pct: formatIntakePercent(male + female, plan),
        };
      }

      const reasons = Array.from(
        new Set(
          filteredRecords
            .filter(
              (r) =>
                r.eventCategory === cat &&
                r.stage === 'returned' &&
                r.returnReason.trim() !== ''
            )
            .map((r) => r.returnReason.trim())
        )
      );

      return {
        index: idx + 1,
        eventCategory: cat,
        label: EVENT_CATEGORY_LABELS[cat],
        stages: stageStats,
        returnReasonsText:
          reasons.length > 0
            ? reasons.join('፣ ')
            : idx === 0 && stageStats.returned.male + stageStats.returned.female === 0
              ? 'የለም'
              : '',
      };
    });
  }, [selectedPeriodMonths, records, dataIntakeMonthlyPlan, filteredRecords]);

  const totalRow = useMemo(() => {
    const stageTotals = {} as Record<
      DataIntakeStage,
      { plan: number; male: number; female: number; pct: string }
    >;

    for (const st of DATA_INTAKE_STAGES) {
      const plan = matrixRows.reduce((s, row) => s + row.stages[st].plan, 0);
      const male = matrixRows.reduce((s, row) => s + row.stages[st].male, 0);
      const female = matrixRows.reduce((s, row) => s + row.stages[st].female, 0);
      stageTotals[st] = {
        plan,
        male,
        female,
        pct: formatIntakePercent(male + female, plan),
      };
    }
    return stageTotals;
  }, [matrixRows]);

  const currentFormMonthlyTarget = useMemo(() => {
    if (records) {
      return getDynamicIntakeStagePlan(
        records,
        eventCategory,
        stage,
        (r) => r.monthId === monthId
      );
    }
    return dataIntakeMonthlyPlan[monthId]?.[eventCategory]?.[stage] ?? 0;
  }, [records, dataIntakeMonthlyPlan, monthId, eventCategory, stage]);

  const currentFormMonthlyAchieved = useMemo(() => {
    return dataIntakeRecords
      .filter(
        (r) =>
          r.specialistId === activeSpecialistId &&
          r.monthId === monthId &&
          r.eventCategory === eventCategory &&
          r.stage === stage
      )
      .reduce((s, r) => s + r.maleCount + r.femaleCount, 0);
  }, [dataIntakeRecords, activeSpecialistId, monthId, eventCategory, stage]);

  const handlePrintReport = () => {
    const cleanTitle = `የመረጃ_ቅበላና_አቅርቦት_${periodLabel}`.replace(/\s+/g, '_');
    triggerSectionPrint(printRef.current, cleanTitle, setPrintFallback);
  };

  return (
    <div className="space-y-6 print-full">
      {/* Top: Data Intake & Supply Registration Form (Specialist Only) */}
      {!isLeader && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 no-print">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {editingId
                  ? 'የመረጃ ቅበላና አቅርቦት መዝገብ ማስተካከያ'
                  : 'የመረጃ ቅበላና አቅርቦት ባለሙያ የዕለት ስራ መመዝገቢያ'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                በ5ቱ ኩነቶች (ልደት፣ ሞት፣ ጋብቻ፣ ፍቺ፣ ጉዲፈቻ) የተከናወነውን ቅጣ/ቅበላ፣ የተጣራ፣ የተደራጀ እና ተመላሽ መረጃ በፆታ (ወ/ሴ) ይመዝግቡ።
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-1.5 flex items-center gap-3 text-xs tabular-nums">
                <span className="text-slate-600">
                  የወሩ ዕቅድ:{' '}
                  <strong className="text-slate-900 font-mono">
                    {currentFormMonthlyTarget}
                  </strong>
                </span>
                <span className="text-slate-600">
                  ክንውን:{' '}
                  <strong className="text-[#0E3A53] font-mono">
                    {currentFormMonthlyAchieved}
                  </strong>
                </span>
                <span className="text-slate-600">
                  በ%:{' '}
                  <strong className="text-emerald-700 font-mono">
                    {formatIntakePercent(
                      currentFormMonthlyAchieved,
                      currentFormMonthlyTarget
                    )}
                  </strong>
                </span>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>ሰርዝ</span>
                </button>
              )}
            </div>
          </div>

          {feedbackMsg && (
            <div
              role="status"
              className="mt-4 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{feedbackMsg}</span>
            </div>
          )}

          {selectedDateHoliday && (
            <div
              role="status"
              className="mt-4 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium"
            >
              የበአል ቀን ({selectedDateHoliday.name}) — ዛሬ ስራ ስለሌለ ሲስተሙ በራሱ «የበአል ቀን» ብሎ ያልፋል።
            </div>
          )}

          {!selectedDateHoliday && selectedDateLeave && (
            <div
              role="status"
              className="mt-4 px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs font-medium"
            >
              ፍቃድ ላይ — {activeSpecialistProfile?.codeLabel ?? 'ባለሙያው'} ከ
              {formatEthiopianDateCompact(selectedDateLeave.startDate)} እስከ{' '}
              {formatEthiopianDateCompact(selectedDateLeave.endDate)} ድረስ ስራ ላይ አይደሉም (
              {selectedDateLeave.reason || 'ፈቃድ'})።
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Month */}
              <div>
                <label
                  htmlFor="di-month"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  ወር
                </label>
                <select
                  id="di-month"
                  value={monthId}
                  onChange={(e) =>
                    handleFormMonthChange(e.target.value as EthiopianMonthId)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  {ETHIOPIAN_MONTHS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Ethiopian Date */}
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  ቀን (የኢትዮጵያ ቀን)
                </span>
                <EthiopianDatePicker
                  value={selectedEthDate}
                  onChange={handleFormDateChange}
                />
              </div>

              {/* Event Category */}
              <div>
                <label
                  htmlFor="di-event-cat"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  የኩነት ዓይነት
                </label>
                <select
                  id="di-event-cat"
                  value={eventCategory}
                  onChange={(e) => setEventCategory(e.target.value as EventCategory)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  {DATA_INTAKE_EVENT_ORDER.map((cat) => (
                    <option key={cat} value={cat}>
                      {EVENT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Stage */}
              <div>
                <label
                  htmlFor="di-stage"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  የስራ ደረጃ
                </label>
                <select
                  id="di-stage"
                  value={stage}
                  onChange={(e) => setStage(e.target.value as DataIntakeStage)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  {DATA_INTAKE_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {DATA_INTAKE_STAGE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
              <div className="lg:col-span-2">
                <label
                  htmlFor="di-male"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  ክንውን — ወንድ (ወ)
                </label>
                <input
                  id="di-male"
                  type="number"
                  min={0}
                  value={maleCount}
                  onChange={(e) => setMaleCount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <label
                  htmlFor="di-female"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  ክንውን — ሴት (ሴ)
                </label>
                <input
                  id="di-female"
                  type="number"
                  min={0}
                  value={femaleCount}
                  onChange={(e) => setFemaleCount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                />
              </div>

              <div className="lg:col-span-5">
                {stage === 'returned' ? (
                  <div>
                    <label
                      htmlFor="di-return-reason"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      ተመላሽ የተደረገባቸው ምክንያት
                    </label>
                    <input
                      id="di-return-reason"
                      type="text"
                      placeholder="ምሳሌ፡ የስም/የቀን መዛባት፣ ያልተሟላ መረጃ..."
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                    />
                  </div>
                ) : !editingId ? (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 cursor-pointer select-none w-full">
                    <input
                      type="checkbox"
                      checked={applyToAllThreeCoreStages}
                      onChange={(e) => setApplyToAllThreeCoreStages(e.target.checked)}
                      className="rounded border-slate-300 text-[#0E3A53] focus:ring-[#0E3A53]"
                    />
                    <span>
                      በሦስቱም ደረጃዎች (ቅጣ/ቅበላ፣ የተጣራ፣ የተደራጀ) በአንድ ጊዜ መዝግብ
                    </span>
                  </label>
                ) : null}
              </div>

              <div className="lg:col-span-3">
                <button
                  type="submit"
                  disabled={isSelectedDateBlocked}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0E3A53] text-white text-sm font-medium hover:bg-[#09293b] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>
                    {editingId
                      ? 'አስተካክል'
                      : selectedDateHoliday
                        ? 'የበአል ቀን'
                        : selectedDateLeave
                          ? 'ፍቃድ ላይ'
                          : 'መዝግብ'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Exact Data Intake & Supply Report Matrix matching q_ac15b05c.png */}
      <section
        ref={printRef}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden print-full"
      >
        {/* Controls Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
                የመረጃ ቅበላና አቅርቦት ባለሙያ የስራ ክንውን ሰንጠረዥ
              </h3>
              <p className="text-xs text-slate-500">
                ቅጣ (ቅበላ) የተደረገ፣ የተጣራ መረጃ፣ የተደራጀ መረጃ እና ተመላሽ የተደረገ ({periodLabel})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isLeader && intakeSpecialists.length > 1 && (
              <select
                aria-label="የመረጃ ቅበላ ባለሙያ ምርጫ"
                value={leaderSpecialistFilter}
                onChange={(e) => setLeaderSpecialistFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              >
                <option value="all">ሁሉም የመረጃ ቅበላ ባለሙያዎች</option>
                {intakeSpecialists.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.codeLabel}
                    {s.fullName.trim() ? ` (${s.fullName})` : ''}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="የሪፖርት ጊዜ"
              value={reportPeriod}
              onChange={(e) =>
                setReportPeriod(
                  e.target.value as 'annual' | QuarterId | EthiopianMonthId
                )
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
            >
              <option value="annual">ዓመታዊ ድምር ({fiscalYear} ዓ/ም)</option>
              <optgroup label="ሩብ ዓመታት">
                {QUARTERS.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="ወራት">
                {ETHIOPIAN_MONTHS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </optgroup>
            </select>

            {isLeader && isSingleMonthView && (
              <>
                <button
                  type="button"
                  onClick={() => setEditingPlanMode((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    editingPlanMode
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>{editingPlanMode ? 'ዕቅድ ማስተካከያ ዝጋ' : 'የወሩን ዕቅድ አስተካክል'}</span>
                </button>
                {editingPlanMode && (
                  <button
                    type="button"
                    onClick={onResetDataIntakePlanToDefault}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>መደበኛ ዕቅድ (75/13/12/5)</span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0E3A53] text-white text-xs font-medium hover:bg-[#09293b] transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>ሪፖርት አትም</span>
            </button>
          </div>
        </div>

        {/* Print Institutional Header */}
        <div className="hidden print:flex items-center justify-between gap-4 px-4 py-3 border-b-2 border-slate-800">
          <div className="flex items-center gap-3">
            <CrrsaLogo className="w-9 h-9 shrink-0" />
            <div>
              <div className="text-sm font-bold text-slate-900">{officeName}</div>
              <div className="text-xs font-semibold text-slate-700">
                የመረጃ ቅበላና አቅርቦት ባለሙያ የስራ ክንውን ሪፖርት — {periodLabel}
              </div>
            </div>
          </div>
          <div className="text-xs text-right text-slate-700">
            <div>
              ባለሙያ፡{' '}
              {activeSpecialistProfile?.fullName.trim()
                ? activeSpecialistProfile.fullName
                : activeSpecialistProfile?.codeLabel ?? 'የመረጃ ቅበላና አቅርቦት ባለሙያ'}
            </div>
            <div>የስራ ቦታ፡ ወረዳ 02</div>
          </div>
        </div>

        {/* Exact Report Table matching uploaded screenshot */}
        <div className="overflow-x-auto p-3 sm:p-4 print:p-2">
          <table className="w-full border-collapse border border-slate-900 text-xs text-center tabular-nums">
            <thead>
              <tr className="bg-[#0E3A53] text-white font-extrabold text-[12.5px] print:bg-[#c5d9a4] print:text-slate-900">
                <th
                  rowSpan={3}
                  className="border border-slate-900 px-2 py-2 align-middle w-10"
                >
                  ተ.ቁ.
                </th>
                <th
                  rowSpan={3}
                  className="border border-slate-900 px-3 py-2 align-middle min-w-[90px]"
                >
                  የኩነት ዓይነት
                </th>
                {DATA_INTAKE_STAGES.map((st) => (
                  <th
                    key={st}
                    colSpan={4}
                    className="border border-slate-900 px-2 py-2 font-extrabold"
                  >
                    {DATA_INTAKE_STAGE_LABELS[st]}
                  </th>
                ))}
                <th
                  rowSpan={3}
                  className="border border-slate-900 px-2.5 py-2 align-middle min-w-[140px]"
                >
                  ተመላሽ የተደረገባቸው ምክንያት ይገለጽ
                </th>
              </tr>
              <tr className="bg-[#164b68] text-white font-bold print:bg-[#c5d9a4] print:text-slate-900">
                {DATA_INTAKE_STAGES.map((st) => (
                  <th
                    key={`${st}-sub`}
                    colSpan={1}
                    rowSpan={2}
                    className="border border-slate-900 px-2 py-1.5 align-middle"
                  >
                    ዕቅድ
                  </th>
                )).reduce<ReactNode[]>((acc, planTh, idx) => {
                  const st = DATA_INTAKE_STAGES[idx];
                  acc.push(planTh);
                  acc.push(
                    <th
                      key={`${st}-ach`}
                      colSpan={2}
                      className="border border-slate-900 px-2 py-1"
                    >
                      ክንውን
                    </th>
                  );
                  acc.push(
                    <th
                      key={`${st}-pct`}
                      rowSpan={2}
                      className="border border-slate-900 px-2 py-1.5 align-middle"
                    >
                      በ%
                    </th>
                  );
                  return acc;
                }, [])}
              </tr>
              <tr className="bg-[#1e5c7d] text-white font-bold border-b-2 border-slate-950 print:bg-[#c5d9a4] print:text-slate-900">
                {DATA_INTAKE_STAGES.map((st) => (
                  <FragmentCells key={`${st}-gender`}>
                    <th className="border border-slate-900 px-2 py-1 w-10">ወ</th>
                    <th className="border border-slate-900 px-2 py-1 w-10">ሴ</th>
                  </FragmentCells>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white text-slate-900 divide-y divide-slate-900">
              {matrixRows.map((row) => {
                const catStyle = EVENT_CATEGORY_CELL_STYLES[row.eventCategory];
                return (
                  <tr key={row.eventCategory} className={`${catStyle.subCellBg} ${catStyle.rowHover}`}>
                    <td className="border border-slate-900 px-2 py-1.5 font-bold">
                      {row.index}
                    </td>
                    <td className={`border border-slate-900 px-3 py-1.5 font-bold text-left whitespace-nowrap ${catStyle.cellBg}`}>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                          aria-hidden="true"
                        />
                        <span>{row.label}</span>
                      </span>
                    </td>
                    {DATA_INTAKE_STAGES.map((st) => {
                      const cell = row.stages[st];
                      return (
                        <FragmentCells key={`${row.eventCategory}-${st}`}>
                          <td className="border border-slate-900 px-1.5 py-1.5 font-mono font-semibold">
                            {isLeader && editingPlanMode && singleMonthId ? (
                              <input
                                type="number"
                                min={0}
                                aria-label={`${row.label} ${DATA_INTAKE_STAGE_LABELS[st]} ዕቅድ`}
                                value={cell.plan}
                                onChange={(e) =>
                                  onUpdateDataIntakeMonthlyPlanCell(
                                    singleMonthId,
                                    row.eventCategory,
                                    st,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-14 rounded border border-amber-400 bg-white px-1 py-0.5 text-center font-mono text-xs text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                              />
                            ) : (
                              cell.plan
                            )}
                          </td>
                          <td className="border border-slate-900 px-2 py-1.5 font-mono">
                            {cell.male}
                          </td>
                          <td className="border border-slate-900 px-2 py-1.5 font-mono">
                            {cell.female}
                          </td>
                          <td className="border border-slate-900 px-2 py-1.5 font-mono font-bold text-[#0E3A53]">
                            {cell.pct}
                          </td>
                        </FragmentCells>
                      );
                    })}
                    <td className="border border-slate-900 px-2.5 py-1.5 text-left text-slate-800">
                      {row.returnReasonsText}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                <td className="border border-slate-900 px-2 py-2" />
                <td className="border border-slate-900 px-3 py-2 text-left">ድምር</td>
                {DATA_INTAKE_STAGES.map((st) => {
                  const tot = totalRow[st];
                  return (
                    <FragmentCells key={`tot-${st}`}>
                      <td className="border border-slate-900 px-2 py-2 font-mono">
                        {tot.plan}
                      </td>
                      <td className="border border-slate-900 px-2 py-2 font-mono">
                        {tot.male}
                      </td>
                      <td className="border border-slate-900 px-2 py-2 font-mono">
                        {tot.female}
                      </td>
                      <td className="border border-slate-900 px-2 py-2 font-mono text-[#0E3A53]">
                        {tot.pct}
                      </td>
                    </FragmentCells>
                  );
                })}
                <td className="border border-slate-900 px-2.5 py-2 text-left text-slate-700">
                  {totalRow.returned.male + totalRow.returned.female === 0 ? 'የለም' : ''}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <PrintSignatureFooter
          teamLeaderName={teamLeaderName}
          specialistName={
            activeSpecialistProfile?.fullName.trim()
              ? `${activeSpecialistProfile.codeLabel} (${activeSpecialistProfile.fullName})`
              : activeSpecialistProfile?.codeLabel ?? ''
          }
        />
      </section>

      {/* Recorded Data Intake Entries Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print shadow-[0_2px_6px_rgba(15,23,42,0.05)]">
        <div className="p-4 sm:p-5 bg-slate-50/90 border-b-2 border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
              የተመዘገቡ የመረጃ ቅበላና አቅርቦት መዝገቦች ({filteredRecords.length})
            </h3>
            <p className="text-xs text-slate-600">
              ለተመረጠው ጊዜ ({periodLabel}) የተመዘገቡ ዝርዝር መዝገቦች
            </p>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              placeholder="በኩነት፣ በደረጃ ወይም በምክንያት ፈልግ..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {filteredRecords.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              ለተመረጠው ጊዜ እስካሁን የተመዘገበ የመረጃ ቅበላና አቅርቦት መዝገብ የለም።
            </div>
          ) : (
            <table className="w-full text-xs text-left border-collapse border border-slate-900">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide">
                  <th className="py-3 px-4 border border-slate-900">ቀን</th>
                  <th className="py-3 px-4 border border-slate-900">የኩነት ዓይነት</th>
                  <th className="py-3 px-4 border border-slate-900">የስራ ደረጃ</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">ወንድ (ወ)</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">ሴት (ሴ)</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">ድምር</th>
                  <th className="py-3 px-4 border border-slate-900">ተመላሽ ምክንያት</th>
                  {!isLeader && <th className="py-3 px-4 border border-slate-900 text-right">ተግባር</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {filteredRecords.map((rec) => {
                  const catStyle = EVENT_CATEGORY_CELL_STYLES[rec.eventCategory];
                  return (
                    <tr key={rec.id} className={`${catStyle.subCellBg} ${catStyle.rowHover}`}>
                      <td className="py-2.5 px-4 border border-slate-900 font-medium text-slate-900 whitespace-nowrap">
                        {rec.dateEC}
                      </td>
                      <td className={`py-2.5 px-4 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}>
                        <span className="inline-flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                            aria-hidden="true"
                          />
                          <span>{EVENT_CATEGORY_LABELS[rec.eventCategory]}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-4 border border-slate-900 text-slate-800">
                        {DATA_INTAKE_STAGE_LABELS[rec.stage]}
                      </td>
                      <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">{rec.maleCount}</td>
                      <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">{rec.femaleCount}</td>
                      <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                        {rec.maleCount + rec.femaleCount}
                      </td>
                      <td className="py-2.5 px-4 border border-slate-900 text-slate-700">
                        {rec.returnReason.trim() ? rec.returnReason : '—'}
                      </td>
                      {!isLeader && (
                        <td className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                          {confirmDeleteId === rec.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteDataIntakeRecord(rec.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-medium hover:bg-red-700"
                              >
                                አረጋግጥ
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-0.5 rounded border border-slate-400 bg-white text-[11px] text-slate-700 hover:bg-slate-50"
                              >
                                ተው
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => startEdit(rec)}
                                className="p-1 text-slate-600 hover:text-[#0E3A53]"
                                aria-label="አስተካክል"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(rec.id)}
                                className="p-1 text-slate-600 hover:text-red-600"
                                aria-label="ሰርዝ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {printFallback && (
        <PrintFallbackModal
          payload={printFallback}
          onClose={() => setPrintFallback(null)}
        />
      )}
    </div>
  );
}

function FragmentCells({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
