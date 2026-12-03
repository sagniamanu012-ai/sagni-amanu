import {
  BarChart3,
  Calendar,
  CalendarDays,
  CalendarRange,
  ChevronUp,
  ClipboardList,
  Layers,
  Printer,
} from 'lucide-react';
import { ReactNode, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  CERTIFICATE_TYPE_LABELS,
  DATA_INTAKE_EVENT_ORDER,
  DATA_INTAKE_STAGES,
  DATA_INTAKE_STAGE_LABELS,
  DEFAULT_MONTHLY_CERTIFICATE_TARGETS,
  DEFAULT_OFFICE_SETTINGS,
  ETHIOPIAN_MONTHS,
  EVENT_CATEGORY_CELL_STYLES,
  EVENT_CATEGORY_LABELS,
  OFFICIAL_ANNUAL_CERTIFICATE_TARGETS,
  QUARTERS,
  TIMING_STATUS_LABELS,
} from '../data/crrsaPlanData';
import {
  AnnualCertificateTargets,
  AnnualEventTargets,
  CertificateType,
  DataIntakeMonthlyPlan,
  DataIntakeRecord,
  DataIntakeStage,
  EthiopianMonthId,
  EventCategory,
  MonthlyCertificateTargets,
  MonthlyEventTargets,
  OfficeSettings,
  QuarterId,
  RegistrationRecord,
  SpecialistId,
  SpecialistProfile,
  TimingStatus,
  UserRole,
} from '../types/crrsa';
import {
  EthiopianDate,
  formatEthiopianDate,
  getMonthIdFromCalendarMonth,
  getNearestWorkdayEthiopian,
  getTodayEthiopian,
  getWorkdayIndexInMonth,
} from '../utils/ethiopianCalendar';
import {
  buildMonthlyPlansFromAnnual,
  distributeMonthlyToWorkday,
  getSpecialistServiceScope,
  isSpecialistEligibleForAnyEvent,
  isSpecialistEligibleForCertServices,
  isSpecialistEligibleForDataIntake,
  isSpecialistEligibleForEvent,
} from '../utils/planDistribution';
import {
  MonthWeekBucket,
  buildWeeksForEthiopianMonth,
  computeDailyEventTarget,
  computeWeekPlanFromMonthlyTarget,
  getDynamicIntakeStagePlan,
  getFilteredEventAchieved,
  getFilteredIntakeStats,
  recordMatchesCertServiceType,
  recordMatchesEthiopianDate,
  recordMatchesWeek,
} from '../utils/planPeriodHelpers';
import { PrintFallbackPayload, triggerSectionPrint } from '../utils/printHelper';
import { CrrsaLogo } from './CrrsaLogo';
import { EthiopianDatePicker } from './EthiopianDatePicker';
import { PrintFallbackModal } from './PrintFallbackModal';
import { PrintSignatureFooter } from './PrintSignatureFooter';

interface AnnualPlanExecutionSectionProps {
  activeRole: UserRole;
  activeSpecialistId: SpecialistId;
  fiscalYear: string;
  officeSettings?: OfficeSettings;
  specialists: SpecialistProfile[];
  records: RegistrationRecord[];
  dataIntakeRecords: DataIntakeRecord[];
  dataIntakeMonthlyPlan: DataIntakeMonthlyPlan;
  annualEvents: AnnualEventTargets;
  annualCerts?: AnnualCertificateTargets;
  monthlyEvents?: MonthlyEventTargets[];
  monthlyCerts?: MonthlyCertificateTargets[];
  includeDataIntake?: boolean;
  alwaysOpen?: boolean;
  stickyHeader?: boolean;
  externalPeriod?: PeriodFilter;
  externalPeriodSeq?: number;
  onNavigateRegister?: () => void;
}

type PeriodFilter = 'all' | 'annual' | 'quarter' | 'month' | 'week' | 'daily';
type ConcretePeriod = 'annual' | 'quarter' | 'month' | 'week' | 'daily';
type RoleSectionFilter = 'all' | 'events' | 'cert_services' | 'intake';

const EVENT_CATS: EventCategory[] = ['birth', 'death', 'marriage', 'divorce', 'adoption'];
const TIMINGS: TimingStatus[] = ['timely', 'late', 'overdue'];
const CERT_TYPES: CertificateType[] = ['correction', 'renewal', 'copy', 'verification'];

const PERIOD_LABELS: Record<ConcretePeriod, string> = {
  annual: 'ዓመታዊ',
  quarter: 'የሩብ ዓመት',
  month: 'ወርሃዊ',
  week: 'ሳምንታዊ',
  daily: 'ዕለታዊ',
};

function formatPct(achieved: number, plan: number): string {
  if (plan === 0 && achieved === 0) return '—';
  if (plan <= 0) return achieved > 0 ? '100%' : '0%';
  const pct = Math.round((achieved / plan) * 1000) / 10;
  return `${pct}%`;
}

function PrintableTableCard({
  printTitle,
  headerTitle,
  headerSubtitle,
  rightSlot,
  officeSettings,
  specialistName,
  todayLabel,
  onTriggerPrint,
  children,
}: {
  printTitle: string;
  headerTitle: string;
  headerSubtitle: string;
  rightSlot?: ReactNode;
  officeSettings: OfficeSettings;
  specialistName: string;
  todayLabel: string;
  onTriggerPrint: (el: HTMLElement | null, title: string) => void;
  children: ReactNode;
}) {
  const cardRef = useRef<HTMLElement | null>(null);
  return (
    <section
      ref={cardRef}
      className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.05)] print-full"
    >
      <div className="hidden print:flex items-center justify-between gap-4 px-5 py-3 border-b-2 border-slate-800">
        <div className="flex items-center gap-3">
          <CrrsaLogo className="w-9 h-9 shrink-0" />
          <div>
            <div className="text-sm font-bold text-slate-900">{officeSettings.officeName}</div>
            <div className="text-[11px] text-slate-700">
              {officeSettings.teamName} · {officeSettings.fiscalYear} በጀት ዓመት · {headerSubtitle}
            </div>
          </div>
        </div>
        <div className="text-right text-xs font-bold text-[#0E3A53]">
          {headerTitle}
        </div>
      </div>

      <div className="px-5 py-3.5 bg-slate-50/90 border-b-2 border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div>
          <h4 className="text-sm sm:text-base font-extrabold text-[#0E3A53]">
            {headerTitle}
          </h4>
          <p className="text-xs text-slate-600 mt-0.5">{headerSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {rightSlot}
          <button
            type="button"
            onClick={() => onTriggerPrint(cardRef.current, printTitle)}
            className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>አትም / Print</span>
          </button>
        </div>
      </div>

      {children}

      <PrintSignatureFooter
        teamLeaderName={officeSettings.teamLeaderName}
        specialistName={specialistName}
        dateLabel={todayLabel}
        className="hidden print:grid"
      />
    </section>
  );
}

export function AnnualPlanExecutionSection({
  activeRole,
  activeSpecialistId,
  fiscalYear,
  officeSettings = DEFAULT_OFFICE_SETTINGS,
  specialists,
  records,
  dataIntakeRecords,
  annualEvents,
  annualCerts = OFFICIAL_ANNUAL_CERTIFICATE_TARGETS,
  monthlyEvents: providedMonthlyEvents,
  monthlyCerts: providedMonthlyCerts,
  includeDataIntake = true,
  alwaysOpen = false,
  stickyHeader = false,
  externalPeriod,
  externalPeriodSeq,
  onNavigateRegister,
}: AnnualPlanExecutionSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const showContent = alwaysOpen || isOpen;

  const isLeader = activeRole === 'team_leader';
  const activeSpecialist = specialists.find((s) => s.id === activeSpecialistId);
  const [leaderSpecialistScope, setLeaderSpecialistScope] = useState<'all' | SpecialistId>('all');

  useEffect(() => {
    if (
      leaderSpecialistScope !== 'all' &&
      !specialists.some((s) => s.id === leaderSpecialistScope)
    ) {
      setLeaderSpecialistScope('all');
    }
  }, [leaderSpecialistScope, specialists]);

  const isSingleSpecialistView = !isLeader || leaderSpecialistScope !== 'all';
  const viewedSpecialist = isLeader
    ? leaderSpecialistScope === 'all'
      ? undefined
      : specialists.find((s) => s.id === leaderSpecialistScope)
    : activeSpecialist;
  const viewedSpecialistId: SpecialistId = viewedSpecialist?.id ?? activeSpecialistId;

  const canDoEvents = isSingleSpecialistView
    ? isSpecialistEligibleForAnyEvent(viewedSpecialist)
    : true;
  const canDoCertServices = isSingleSpecialistView
    ? isSpecialistEligibleForCertServices(viewedSpecialist)
    : true;
  const canDoIntake =
    includeDataIntake &&
    (isSingleSpecialistView ? isSpecialistEligibleForDataIntake(viewedSpecialist) : true);
  const viewedScope = getSpecialistServiceScope(viewedSpecialist);
  const isTimelyOnly =
    isSingleSpecialistView &&
    (viewedScope === 'timely_birth' || viewedScope === 'timely_birth_both');

  const parsedFiscalYear = Number.parseInt(fiscalYear, 10) || 2019;
  const todayEth = useMemo(() => getNearestWorkdayEthiopian(getTodayEthiopian()), []);
  const defaultMonthId: EthiopianMonthId =
    todayEth.month === 13 ? 'nehase' : getMonthIdFromCalendarMonth(todayEth.month);
  const defaultQuarterId: QuarterId =
    ETHIOPIAN_MONTHS.find((m) => m.id === defaultMonthId)?.quarterId ?? 'q1';

  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>(
    externalPeriod ?? (alwaysOpen ? 'all' : 'annual')
  );

  useEffect(() => {
    if (externalPeriod) {
      setPeriodFilter(externalPeriod);
    }
  }, [externalPeriod, externalPeriodSeq]);
  const [roleSectionFilter, setRoleSectionFilter] = useState<RoleSectionFilter>('all');
  const [selectedQuarterId, setSelectedQuarterId] = useState<QuarterId>(defaultQuarterId);
  const [selectedMonthId, setSelectedMonthId] = useState<EthiopianMonthId>(defaultMonthId);
  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(1);
  const [selectedDailyDate, setSelectedDailyDate] = useState<EthiopianDate>(todayEth);

  const [printFallback, setPrintFallback] = useState<PrintFallbackPayload | null>(null);

  const monthlyEvents = useMemo(() => {
    if (providedMonthlyEvents && providedMonthlyEvents.length > 0) {
      return providedMonthlyEvents;
    }
    return buildMonthlyPlansFromAnnual(
      annualEvents,
      annualCerts,
      specialists
    ).monthlyEvents;
  }, [providedMonthlyEvents, annualEvents, annualCerts, specialists]);

  const monthlyCerts = useMemo(() => {
    if (providedMonthlyCerts && providedMonthlyCerts.length > 0) {
      return providedMonthlyCerts;
    }
    if (annualCerts === OFFICIAL_ANNUAL_CERTIFICATE_TARGETS) {
      return DEFAULT_MONTHLY_CERTIFICATE_TARGETS;
    }
    return buildMonthlyPlansFromAnnual(
      annualEvents,
      annualCerts,
      specialists
    ).monthlyCerts;
  }, [providedMonthlyCerts, annualEvents, annualCerts, specialists]);

  const weeksInSelectedMonth = useMemo(
    () => buildWeeksForEthiopianMonth(selectedMonthId, parsedFiscalYear),
    [selectedMonthId, parsedFiscalYear]
  );

  // Sync week number to today's week initially / when month changes
  useEffect(() => {
    if (weeksInSelectedMonth.length === 0) return;
    if (selectedMonthId === defaultMonthId) {
      const todayWeek = weeksInSelectedMonth.find((w) => w.dayNumbers.has(todayEth.day));
      if (todayWeek) {
        setSelectedWeekNum(todayWeek.weekNum);
        return;
      }
    }
    if (!weeksInSelectedMonth.some((w) => w.weekNum === selectedWeekNum)) {
      setSelectedWeekNum(weeksInSelectedMonth[0].weekNum);
    }
  }, [weeksInSelectedMonth, selectedMonthId, defaultMonthId, todayEth.day, selectedWeekNum]);

  const activeWeekBucket: MonthWeekBucket | null = useMemo(() => {
    return (
      weeksInSelectedMonth.find((w) => w.weekNum === selectedWeekNum) ??
      weeksInSelectedMonth[0] ??
      null
    );
  }, [weeksInSelectedMonth, selectedWeekNum]);

  const eventSpecialists = useMemo(
    () => specialists.filter(isSpecialistEligibleForAnyEvent),
    [specialists]
  );

  const certServiceSpecialists = useMemo(
    () => specialists.filter(isSpecialistEligibleForCertServices),
    [specialists]
  );

  const visibleCertTypes = useMemo(
    () =>
      CERT_TYPES.filter(
        (ct) =>
          ct !== 'verification' ||
          (annualCerts[ct]?.woreda ?? 0) > 0
      ),
    [annualCerts]
  );

  const visibleEventCats = useMemo(
    () => (isTimelyOnly ? (['birth'] as EventCategory[]) : EVENT_CATS),
    [isTimelyOnly]
  );

  const timingsForRow = (cat: EventCategory): TimingStatus[] =>
    isTimelyOnly && cat === 'birth' ? ['timely'] : TIMINGS;

  const availableRoleFilters: RoleSectionFilter[] = useMemo(() => {
    const list: RoleSectionFilter[] = ['all'];
    if (canDoEvents) list.push('events');
    if (canDoCertServices) list.push('cert_services');
    if (canDoIntake) list.push('intake');
    return list;
  }, [canDoEvents, canDoCertServices, canDoIntake]);

  const effectiveRoleFilter: RoleSectionFilter =
    availableRoleFilters.includes(roleSectionFilter)
      ? roleSectionFilter
      : availableRoleFilters[0];

  const showIntakeTables =
    canDoIntake && (effectiveRoleFilter === 'all' || effectiveRoleFilter === 'intake');
  const showEventTables =
    canDoEvents && (effectiveRoleFilter === 'all' || effectiveRoleFilter === 'events');
  const showCertServiceTables =
    canDoCertServices && (effectiveRoleFilter === 'all' || effectiveRoleFilter === 'cert_services');

  const periodsToRender: ConcretePeriod[] = useMemo(() => {
    if (periodFilter === 'all') {
      return ['daily', 'week', 'month', 'quarter', 'annual'];
    }
    return [periodFilter];
  }, [periodFilter]);

  const getPeriodContextLabel = (period: ConcretePeriod): string => {
    if (period === 'annual') return `${fiscalYear} ዓ/ም`;
    if (period === 'quarter') {
      return QUARTERS.find((q) => q.id === selectedQuarterId)?.label ?? '';
    }
    if (period === 'month') {
      return `${ETHIOPIAN_MONTHS.find((m) => m.id === selectedMonthId)?.name ?? ''} ወር`;
    }
    if (period === 'week') {
      const mName = ETHIOPIAN_MONTHS.find((m) => m.id === selectedMonthId)?.name ?? '';
      return activeWeekBucket
        ? `${mName} · ${activeWeekBucket.label} (${activeWeekBucket.dateRange})`
        : mName;
    }
    return formatEthiopianDate(selectedDailyDate);
  };

  const getEventTargetForPeriod = (
    period: ConcretePeriod,
    cat: EventCategory,
    timing: TimingStatus,
    key: 'woreda' | SpecialistId
  ): number => {
    if (period === 'annual') {
      return annualEvents[cat][timing][key] ?? 0;
    }
    if (period === 'quarter') {
      const qMonths = QUARTERS.find((q) => q.id === selectedQuarterId)?.months ?? [];
      return qMonths.reduce((sum, mId) => {
        const row = monthlyEvents.find((m) => m.monthId === mId);
        return sum + (row ? (row[cat][timing][key] ?? 0) : 0);
      }, 0);
    }
    if (period === 'month') {
      const row = monthlyEvents.find((m) => m.monthId === selectedMonthId);
      return row ? (row[cat][timing][key] ?? 0) : 0;
    }
    if (period === 'week') {
      if (!activeWeekBucket) return 0;
      const row = monthlyEvents.find((m) => m.monthId === selectedMonthId);
      if (!row) return 0;
      if (key === 'woreda') {
        return eventSpecialists.reduce((sum, sp) => {
          if (!isSpecialistEligibleForEvent(sp, cat, timing)) return sum;
          return (
            sum +
            computeWeekPlanFromMonthlyTarget(
              row[cat][timing][sp.id] ?? 0,
              activeWeekBucket
            )
          );
        }, 0);
      }
      return computeWeekPlanFromMonthlyTarget(
        row[cat][timing][key] ?? 0,
        activeWeekBucket
      );
    }
    return computeDailyEventTarget(
      monthlyEvents,
      specialists,
      cat,
      timing,
      key,
      selectedDailyDate
    );
  };

  const getEventAchievedForPeriod = (
    period: ConcretePeriod,
    specialistScope: 'all' | SpecialistId,
    cat: EventCategory,
    timing: TimingStatus
  ): number => {
    const qMonths = QUARTERS.find((q) => q.id === selectedQuarterId)?.months ?? [];
    return getFilteredEventAchieved(records, specialistScope, cat, timing, (r) => {
      if (period === 'annual') return true;
      if (period === 'quarter') return qMonths.includes(r.monthId);
      if (period === 'month') return r.monthId === selectedMonthId;
      if (period === 'week') {
        if (r.monthId !== selectedMonthId) return false;
        return activeWeekBucket ? recordMatchesWeek(r, activeWeekBucket) : true;
      }
      return recordMatchesEthiopianDate(r, selectedDailyDate);
    });
  };

  const getIntakeStatsForPeriod = (
    period: ConcretePeriod,
    cat: EventCategory,
    st: DataIntakeStage
  ) => {
    const qMonths = QUARTERS.find((q) => q.id === selectedQuarterId)?.months ?? [];

    const matchMonthPeriod = (rec: {
      monthId: EthiopianMonthId;
      ethDate?: EthiopianDate;
      dateEC: string;
    }) => {
      if (period === 'annual') return true;
      if (period === 'quarter') return qMonths.includes(rec.monthId);
      if (period === 'month') return rec.monthId === selectedMonthId;
      if (period === 'week') {
        if (rec.monthId !== selectedMonthId) return false;
        return activeWeekBucket ? recordMatchesWeek(rec, activeWeekBucket) : true;
      }
      return recordMatchesEthiopianDate(rec, selectedDailyDate);
    };

    const plan = getDynamicIntakeStagePlan(records, cat, st, matchMonthPeriod);

    const scopeId: 'all' | SpecialistId = isSingleSpecialistView ? viewedSpecialistId : 'all';
    const stats = getFilteredIntakeStats(
      records,
      dataIntakeRecords,
      scopeId,
      cat,
      st,
      matchMonthPeriod,
      matchMonthPeriod
    );

    return { plan, ...stats };
  };

  const getCertServiceTargetForPeriod = (
    period: ConcretePeriod,
    ct: CertificateType,
    key: 'woreda' | SpecialistId
  ): number => {
    if (period === 'annual') {
      return annualCerts[ct]?.[key] ?? 0;
    }
    if (period === 'quarter') {
      const qMonths = QUARTERS.find((q) => q.id === selectedQuarterId)?.months ?? [];
      return qMonths.reduce((sum, mId) => {
        const row = monthlyCerts.find((m) => m.monthId === mId);
        return sum + (row ? (row[ct]?.[key] ?? 0) : 0);
      }, 0);
    }
    if (period === 'month') {
      const row = monthlyCerts.find((m) => m.monthId === selectedMonthId);
      return row ? (row[ct]?.[key] ?? 0) : 0;
    }
    if (period === 'week') {
      if (!activeWeekBucket) return 0;
      const row = monthlyCerts.find((m) => m.monthId === selectedMonthId);
      if (!row) return 0;
      if (key === 'woreda') {
        return certServiceSpecialists.reduce((sum, sp) => {
          return (
            sum +
            computeWeekPlanFromMonthlyTarget(
              row[ct]?.[sp.id] ?? 0,
              activeWeekBucket
            )
          );
        }, 0);
      }
      return computeWeekPlanFromMonthlyTarget(
        row[ct]?.[key] ?? 0,
        activeWeekBucket
      );
    }
    if (selectedDailyDate.month === 13) return 0;
    const mId = getMonthIdFromCalendarMonth(selectedDailyDate.month);
    const mRow = monthlyCerts.find((m) => m.monthId === mId);
    if (!mRow) return 0;
    const { index, totalWorkdays } = getWorkdayIndexInMonth(selectedDailyDate);
    if (key === 'woreda') {
      return certServiceSpecialists.reduce((sum, sp) => {
        return (
          sum +
          distributeMonthlyToWorkday(mRow[ct]?.[sp.id] ?? 0, totalWorkdays, index)
        );
      }, 0);
    }
    return distributeMonthlyToWorkday(mRow[ct]?.[key] ?? 0, totalWorkdays, index);
  };

  const getCertServiceAchievedForPeriod = (
    period: ConcretePeriod,
    specialistScope: 'all' | SpecialistId,
    ct: CertificateType
  ): number => {
    const qMonths = QUARTERS.find((q) => q.id === selectedQuarterId)?.months ?? [];
    return records
      .filter((r) => {
        if (!recordMatchesCertServiceType(r, ct)) {
          return false;
        }
        if (specialistScope !== 'all' && r.specialistId !== specialistScope) return false;
        if (period === 'annual') return true;
        if (period === 'quarter') return qMonths.includes(r.monthId);
        if (period === 'month') return r.monthId === selectedMonthId;
        if (period === 'week') {
          if (r.monthId !== selectedMonthId) return false;
          return activeWeekBucket ? recordMatchesWeek(r, activeWeekBucket) : true;
        }
        return recordMatchesEthiopianDate(r, selectedDailyDate);
      })
      .reduce((sum, r) => sum + r.quantity, 0);
  };

  if (!canDoIntake && !canDoEvents && !canDoCertServices) return null;

  const specialistNameForFooter =
    isSingleSpecialistView && viewedSpecialist
      ? viewedSpecialist.fullName.trim()
        ? `${viewedSpecialist.codeLabel} (${viewedSpecialist.fullName})`
        : viewedSpecialist.codeLabel
      : '';

  const renderPeriodBlock = (period: ConcretePeriod, periodIndex: number) => {
    const pTitle = PERIOD_LABELS[period];
    const pSub = getPeriodContextLabel(period);

    // Precompute intake totals for this period
    const intakeByStagePlan: Record<DataIntakeStage, number> = {
      received: 0,
      verified: 0,
      organized: 0,
      returned: 0,
    };
    const intakeByStageAch: Record<DataIntakeStage, { achieved: number; male: number; female: number }> = {
      received: { achieved: 0, male: 0, female: 0 },
      verified: { achieved: 0, male: 0, female: 0 },
      organized: { achieved: 0, male: 0, female: 0 },
      returned: { achieved: 0, male: 0, female: 0 },
    };
    let intakeTotalPlan = 0;
    let intakeTotalAch = 0;

    if (showIntakeTables) {
      for (const cat of DATA_INTAKE_EVENT_ORDER) {
        for (const st of DATA_INTAKE_STAGES) {
          const s = getIntakeStatsForPeriod(period, cat, st);
          intakeByStagePlan[st] += s.plan;
          intakeByStageAch[st].achieved += s.achieved;
          intakeByStageAch[st].male += s.male;
          intakeByStageAch[st].female += s.female;
          intakeTotalPlan += s.plan;
          intakeTotalAch += s.achieved;
        }
      }
    }

    // Precompute event totals for this period
    let woredaEventPlan = 0;
    let woredaEventAch = 0;
    const bySpEventPlan: Record<string, number> = {};
    const bySpEventAch: Record<string, number> = {};
    for (const sp of eventSpecialists) {
      bySpEventPlan[sp.id] = 0;
      bySpEventAch[sp.id] = 0;
    }

    if (showEventTables) {
      for (const cat of visibleEventCats) {
        for (const timing of timingsForRow(cat)) {
          woredaEventPlan += getEventTargetForPeriod(period, cat, timing, 'woreda');
          woredaEventAch += getEventAchievedForPeriod(period, 'all', cat, timing);
          for (const sp of eventSpecialists) {
            if (isSpecialistEligibleForEvent(sp, cat, timing)) {
              bySpEventPlan[sp.id] += getEventTargetForPeriod(period, cat, timing, sp.id);
              bySpEventAch[sp.id] += getEventAchievedForPeriod(period, sp.id, cat, timing);
            }
          }
        }
      }
    }

    // Precompute certificate services totals for this period
    let woredaCertPlan = 0;
    let woredaCertAch = 0;
    const bySpCertPlan: Record<string, number> = {};
    const bySpCertAch: Record<string, number> = {};
    for (const sp of certServiceSpecialists) {
      bySpCertPlan[sp.id] = 0;
      bySpCertAch[sp.id] = 0;
    }
    if (showCertServiceTables) {
      for (const ct of visibleCertTypes) {
        woredaCertPlan += getCertServiceTargetForPeriod(period, ct, 'woreda');
        woredaCertAch += getCertServiceAchievedForPeriod(period, 'all', ct);
        for (const sp of certServiceSpecialists) {
          bySpCertPlan[sp.id] += getCertServiceTargetForPeriod(period, ct, sp.id);
          bySpCertAch[sp.id] += getCertServiceAchievedForPeriod(period, sp.id, ct);
        }
      }
    }

    const todayFormatted = formatEthiopianDate(todayEth);
    const handlePrintCard = (el: HTMLElement | null, title: string) => {
      triggerSectionPrint(el, title, setPrintFallback);
    };

    const selectedPeriodSpPlan = isSingleSpecialistView
      ? bySpEventPlan[viewedSpecialistId] ?? 0
      : woredaEventPlan;
    const selectedPeriodSpAch = isSingleSpecialistView
      ? bySpEventAch[viewedSpecialistId] ?? 0
      : woredaEventAch;
    const selectedPeriodCertPlan = isSingleSpecialistView
      ? bySpCertPlan[viewedSpecialistId] ?? 0
      : woredaCertPlan;
    const selectedPeriodCertAch = isSingleSpecialistView
      ? bySpCertAch[viewedSpecialistId] ?? 0
      : woredaCertAch;

    return (
      <div key={period} className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-3 rounded-xl bg-[#0E3A53] text-white no-print">
          <div className="flex items-center gap-2.5">
            <Layers className="w-4 h-4 shrink-0 text-sky-200" />
            <h3 className="text-sm sm:text-base font-extrabold tracking-wide">
              {periodsToRender.length > 1 ? `${periodIndex + 1}. ` : ''}
              {pTitle} ዕቅድ እና ክንውን ({pSub})
            </h3>
          </div>
          <div className="text-xs text-sky-100 font-medium">
            {specialistNameForFooter
              ? `${specialistNameForFooter} · ${pTitle} ዕቅድ እና ክንውን በአንድ ሰንጠረዥ`
              : `${pTitle} ዕቅድ እና ክንውን በአንድ ሰንጠረዥ`}
          </div>
        </div>

        {/* ================================================================ */}
        {/* ROLE 1: DATA INTAKE & SUPPLY SPECIALIST                          */}
        {/* ================================================================ */}
        {showIntakeTables && (
          <PrintableTableCard
            printTitle={`የመረጃ_ቅበላና_አቅርቦት_${pTitle}_ዕቅድና_ክንውን_${fiscalYear}`}
            headerTitle={`የመረጃ ቅበላና አቅርቦት ባለሙያ — ${pTitle} ዕቅድ እና ክንውን ሰንጠረዥ`}
            headerSubtitle={`${pSub} · ${pTitle} ዕቅድ፣ የተመዘገበ ክንውን፣ ቀሪ እና የአፈጻጸም መቶኛ (%)`}
            officeSettings={officeSettings}
            specialistName={specialistNameForFooter}
            todayLabel={todayFormatted}
            onTriggerPrint={handlePrintCard}
            rightSlot={
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                <span className="font-bold text-slate-700">
                  መነሻ ዕቅድ (ኩነቶች)፡ {intakeByStagePlan.received.toLocaleString()}
                </span>
                <span className="font-bold text-slate-800">
                  3 ደረጃ ድምር፡ {intakeTotalPlan.toLocaleString()}
                </span>
                <span className="font-bold text-[#0E3A53]">
                  ክንውን፡ {intakeTotalAch.toLocaleString()}
                </span>
                <span className="font-bold text-emerald-700">
                  አፈጻጸም፡ {formatPct(intakeTotalAch, intakeTotalPlan)}
                </span>
                {onNavigateRegister && (
                  <button
                    type="button"
                    onClick={onNavigateRegister}
                    className="no-print inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-[#0E3A53] hover:underline whitespace-nowrap"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>ዝርዝር መመዝገቢያ</span>
                  </button>
                )}
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse border border-slate-900 tabular-nums">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b border-slate-900 text-[12px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 align-middle">
                      የኩነት ዓይነት
                    </th>
                    {DATA_INTAKE_STAGES.map((st) => (
                      <th
                        key={st}
                        colSpan={2}
                        className="py-2 px-2.5 border border-slate-900 text-center whitespace-nowrap"
                      >
                        {DATA_INTAKE_STAGE_LABELS[st]}
                      </th>
                    ))}
                    <th
                      colSpan={4}
                      className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap bg-[#164b68] print:bg-slate-300"
                    >
                      ጠቅላላ {pTitle} ድምር
                    </th>
                  </tr>
                  <tr className="bg-[#164b68] text-white border-b-2 border-slate-950 text-[11px] font-bold print:bg-slate-100 print:text-slate-900">
                    {DATA_INTAKE_STAGES.map((st) => (
                      <Fragment key={`sub-${st}`}>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ዕቅድ</th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ክንውን</th>
                      </Fragment>
                    ))}
                    <th className="py-1.5 px-2.5 border border-slate-900 text-right">ዕቅድ</th>
                    <th className="py-1.5 px-2.5 border border-slate-900 text-right">ክንውን</th>
                    <th className="py-1.5 px-2.5 border border-slate-900 text-right">ቀሪ</th>
                    <th className="py-1.5 px-2.5 border border-slate-900 text-right whitespace-nowrap">
                      አፈጻጸም (%)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {DATA_INTAKE_EVENT_ORDER.map((cat) => {
                    const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                    let rowPlan = 0;
                    let rowAch = 0;
                    const stageStats = DATA_INTAKE_STAGES.map((st) => {
                      const s = getIntakeStatsForPeriod(period, cat, st);
                      rowPlan += s.plan;
                      rowAch += s.achieved;
                      return { st, ...s };
                    });
                    const rowRemaining = Math.max(0, rowPlan - rowAch);
                    return (
                      <tr key={`daily-comb-in-${cat}`} className={`${catStyle.subCellBg} ${catStyle.rowHover}`}>
                        <td className={`py-2.5 px-3 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}>
                          <span className="inline-flex items-center gap-2">
                            <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`} aria-hidden="true" />
                            <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                          </span>
                        </td>
                        {stageStats.map(({ st, plan, achieved, male, female }) => (
                          <Fragment key={st}>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-slate-900">
                              {plan.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                              <span className={achieved > 0 ? 'font-bold text-[#0E3A53]' : 'text-slate-700'}>
                                {achieved.toLocaleString()}
                              </span>
                              {(male > 0 || female > 0) && (
                                <span className="block text-[10px] text-slate-600">
                                  (ወ:{male}·ሴ:{female})
                                </span>
                              )}
                            </td>
                          </Fragment>
                        ))}
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-slate-900">
                          {rowPlan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                          {rowAch.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-slate-800">
                          {rowRemaining.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-emerald-800">
                          {formatPct(rowAch, rowPlan)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td className="py-2.5 px-3 border border-slate-900">ጠቅላላ {pTitle} ድምር</td>
                    {DATA_INTAKE_STAGES.map((st) => (
                      <Fragment key={`tot-${st}`}>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                          {intakeByStagePlan[st].toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-[#0E3A53]">
                          {intakeByStageAch[st].achieved.toLocaleString()}
                        </td>
                      </Fragment>
                    ))}
                    <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                      {intakeTotalPlan.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-[#0E3A53]">
                      {intakeTotalAch.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                      {Math.max(0, intakeTotalPlan - intakeTotalAch).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-emerald-800">
                      {formatPct(intakeTotalAch, intakeTotalPlan)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </PrintableTableCard>
        )}

        {/* ================================================================ */}
        {/* ROLE 2: CIVIL REGISTRAR SPECIALIST                               */}
        {/* ================================================================ */}
        {showEventTables && (
          <PrintableTableCard
            printTitle={`የክብር_መዝገብ_ሹም_${pTitle}_ዕቅድና_ክንውን_${fiscalYear}`}
            headerTitle={`የክብር መዝገብ ሹም ባለሙያ — ${pTitle} ዕቅድ እና ክንውን ሰንጠረዥ`}
            headerSubtitle={`${pSub} · የኩነት ምዝገባ ${pTitle} ዕቅድ፣ የተመዘገበ ክንውን፣ ቀሪ እና አፈጻጸም (%)`}
            officeSettings={officeSettings}
            specialistName={specialistNameForFooter}
            todayLabel={todayFormatted}
            onTriggerPrint={handlePrintCard}
            rightSlot={
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                <span className="font-bold text-slate-800">
                  ዕቅድ፡ {selectedPeriodSpPlan.toLocaleString()}
                </span>
                <span className="font-bold text-[#0E3A53]">
                  ክንውን፡ {selectedPeriodSpAch.toLocaleString()}
                </span>
                <span className="font-bold text-emerald-700">
                  አፈጻጸም፡ {formatPct(selectedPeriodSpAch, selectedPeriodSpPlan)}
                </span>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse border border-slate-900 tabular-nums">
                <thead>
                  {!isSingleSpecialistView ? (
                    <>
                      <tr className="bg-[#0E3A53] text-white border-b border-slate-900 text-[12px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                        <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 align-middle">
                          የኩነት ዝርዝር
                        </th>
                        <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 align-middle">
                          የኩነቱ አይነት
                        </th>
                        <th
                          colSpan={4}
                          className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap bg-[#164b68] print:bg-slate-300"
                        >
                          ወረዳ ጠቅላላ ({pTitle})
                        </th>
                        {eventSpecialists.map((sp) => (
                          <th
                            key={sp.id}
                            colSpan={2}
                            className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap"
                          >
                            {sp.fullName.trim()
                              ? `${sp.codeLabel} (${sp.fullName})`
                              : sp.codeLabel}
                          </th>
                        ))}
                      </tr>
                      <tr className="bg-[#164b68] text-white border-b-2 border-slate-950 text-[11px] font-bold print:bg-slate-100 print:text-slate-900">
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ዕቅድ</th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ክንውን</th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ቀሪ</th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right whitespace-nowrap">
                          አፈጻጸም (%)
                        </th>
                        {eventSpecialists.map((sp) => (
                          <Fragment key={`sp-sub-${sp.id}`}>
                            <th className="py-1.5 px-2.5 border border-slate-900 text-right">ዕቅድ</th>
                            <th className="py-1.5 px-2.5 border border-slate-900 text-right">ክንውን</th>
                          </Fragment>
                        ))}
                      </tr>
                    </>
                  ) : (
                    <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                      <th className="py-2.5 px-4 border border-slate-900">የኩነት ዝርዝር</th>
                      <th className="py-2.5 px-4 border border-slate-900">የኩነቱ አይነት</th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                        {isLeader && specialistNameForFooter
                          ? `የ${specialistNameForFooter} ${pTitle} ዕቅድ`
                          : `የእኔ ${pTitle} ዕቅድ`}
                      </th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                        የተመዘገበ ክንውን
                      </th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right">ቀሪ</th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                        አፈጻጸም (%)
                      </th>
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {visibleEventCats.map((cat) => {
                    const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                    const rowTimings = timingsForRow(cat);
                    const catPlanTotal = rowTimings.reduce((s, t) => {
                      const key = isSingleSpecialistView ? viewedSpecialistId : 'woreda';
                      return s + getEventTargetForPeriod(period, cat, t, key);
                    }, 0);
                    const catAchTotal = rowTimings.reduce(
                      (s, t) =>
                        s +
                        getEventAchievedForPeriod(
                          period,
                          isSingleSpecialistView ? viewedSpecialistId : 'all',
                          cat,
                          t
                        ),
                      0
                    );

                    return (
                      <Fragment key={`ev-daily-comb-${cat}`}>
                        {rowTimings.map((timing, tIdx) => {
                          const woredaPlan = getEventTargetForPeriod(period, cat, timing, 'woreda');
                          const woredaAch = getEventAchievedForPeriod(period, 'all', cat, timing);
                          const woredaRem = Math.max(0, woredaPlan - woredaAch);

                          const myPlan = getEventTargetForPeriod(
                            period,
                            cat,
                            timing,
                            viewedSpecialistId
                          );
                          const myAch = getEventAchievedForPeriod(
                            period,
                            viewedSpecialistId,
                            cat,
                            timing
                          );
                          const myRem = Math.max(0, myPlan - myAch);

                          return (
                            <tr
                              key={`ev-daily-comb-${cat}-${timing}`}
                              className={`${catStyle.subCellBg} ${catStyle.rowHover} ${
                                tIdx === rowTimings.length - 1 ? 'border-b-2 border-slate-900' : ''
                              }`}
                            >
                              {tIdx === 0 && (
                                <td
                                  rowSpan={rowTimings.length}
                                  className={`py-2.5 px-3 border border-slate-900 font-bold align-top whitespace-nowrap ${catStyle.cellBg}`}
                                >
                                  <div className="inline-flex items-center gap-2">
                                    <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`} aria-hidden="true" />
                                    <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                                  </div>
                                  <div className="text-[11px] font-mono text-[#0E3A53] mt-0.5 pl-4">
                                    ዕቅድ: {catPlanTotal.toLocaleString()} · ክንውን: {catAchTotal.toLocaleString()}
                                  </div>
                                </td>
                              )}
                              <td className="py-2.5 px-3 border border-slate-900 text-slate-900 whitespace-nowrap">
                                {TIMING_STATUS_LABELS[timing]}
                              </td>
                              {!isSingleSpecialistView ? (
                                <>
                                  <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-slate-900">
                                    {woredaPlan.toLocaleString()}
                                  </td>
                                  <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                                    {woredaAch.toLocaleString()}
                                  </td>
                                  <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-slate-700">
                                    {woredaRem.toLocaleString()}
                                  </td>
                                  <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-emerald-800">
                                    {formatPct(woredaAch, woredaPlan)}
                                  </td>
                                  {eventSpecialists.map((sp) => {
                                    const eligible = isSpecialistEligibleForEvent(sp, cat, timing);
                                    const spPlan = getEventTargetForPeriod(period, cat, timing, sp.id);
                                    const spAch = getEventAchievedForPeriod(period, sp.id, cat, timing);
                                    return (
                                      <Fragment key={`sp-cell-${sp.id}`}>
                                        <td
                                          className={`py-2.5 px-2.5 border border-slate-900 text-right font-mono ${
                                            !eligible ? 'bg-slate-200/60 text-slate-400' : 'text-slate-900'
                                          }`}
                                        >
                                          {eligible ? spPlan.toLocaleString() : '—'}
                                        </td>
                                        <td
                                          className={`py-2.5 px-2.5 border border-slate-900 text-right font-mono ${
                                            !eligible
                                              ? 'bg-slate-200/60 text-slate-400'
                                              : spAch > 0
                                                ? 'text-[#0E3A53] font-bold'
                                                : 'text-slate-700'
                                          }`}
                                        >
                                          {eligible ? spAch.toLocaleString() : '—'}
                                        </td>
                                      </Fragment>
                                    );
                                  })}
                                </>
                              ) : (
                                <>
                                  <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-slate-900">
                                    {myPlan.toLocaleString()}
                                  </td>
                                  <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                                    {myAch.toLocaleString()}
                                  </td>
                                  <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-700">
                                    {myRem.toLocaleString()}
                                  </td>
                                  <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-emerald-800">
                                    {formatPct(myAch, myPlan)}
                                  </td>
                                </>
                              )}
                            </tr>
                          );
                        })}
                      </Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td colSpan={2} className="py-2.5 px-3 border border-slate-900">
                      ጠቅላላ {pTitle} የኩነት ድምር
                    </td>
                    {!isSingleSpecialistView ? (
                      <>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                          {woredaEventPlan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-[#0E3A53]">
                          {woredaEventAch.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                          {Math.max(0, woredaEventPlan - woredaEventAch).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-emerald-800">
                          {formatPct(woredaEventAch, woredaEventPlan)}
                        </td>
                        {eventSpecialists.map((sp) => (
                          <Fragment key={`tot-sp-${sp.id}`}>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                              {(bySpEventPlan[sp.id] ?? 0).toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-[#0E3A53]">
                              {(bySpEventAch[sp.id] ?? 0).toLocaleString()}
                            </td>
                          </Fragment>
                        ))}
                      </>
                    ) : (
                      <>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          {(bySpEventPlan[viewedSpecialistId] ?? 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                          {(bySpEventAch[viewedSpecialistId] ?? 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          {Math.max(
                            0,
                            (bySpEventPlan[viewedSpecialistId] ?? 0) -
                              (bySpEventAch[viewedSpecialistId] ?? 0)
                          ).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                          {formatPct(
                            bySpEventAch[viewedSpecialistId] ?? 0,
                            bySpEventPlan[viewedSpecialistId] ?? 0
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>
          </PrintableTableCard>
        )}

        {/* ================================================================ */}
        {/* ROLE 3: CIVIL CERTIFICATE SERVICES (ዕርማት፣ እድሳት፣ ግልባጭ)          */}
        {/* ================================================================ */}
        {showCertServiceTables && (
          <PrintableTableCard
            printTitle={`የሲቪል_ማስረጃዎች_${pTitle}_ዕቅድና_ክንውን_${fiscalYear}`}
            headerTitle={`የሲቪል ምዝገባ ማስረጃዎች (ዕርማት፣ እድሳት፣ ግልባጭ) — ${pTitle} ዕቅድ እና ክንውን ሰንጠረዥ`}
            headerSubtitle={`${pSub} · የማስረጃ አገልግሎት ${pTitle} ዕቅድ፣ የተመዘገበ ክንውን፣ ቀሪ እና አፈጻጸም (%)`}
            officeSettings={officeSettings}
            specialistName={specialistNameForFooter}
            todayLabel={todayFormatted}
            onTriggerPrint={handlePrintCard}
            rightSlot={
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                <span className="font-bold text-slate-800">
                  ዕቅድ፡ {selectedPeriodCertPlan.toLocaleString()}
                </span>
                <span className="font-bold text-[#0E3A53]">
                  ክንውን፡ {selectedPeriodCertAch.toLocaleString()}
                </span>
                <span className="font-bold text-emerald-700">
                  አፈጻጸም፡ {formatPct(selectedPeriodCertAch, selectedPeriodCertPlan)}
                </span>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse border border-slate-900 tabular-nums">
                <thead>
                  {!isSingleSpecialistView ? (
                    <>
                      <tr className="bg-[#0E3A53] text-white border-b border-slate-900 text-[12px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                        <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 align-middle">
                          የማስረጃ አገልግሎት
                        </th>
                        <th
                          colSpan={4}
                          className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap bg-[#164b68] print:bg-slate-300"
                        >
                          ወረዳ ጠቅላላ ({pTitle})
                        </th>
                        {certServiceSpecialists.map((sp) => (
                          <th
                            key={sp.id}
                            colSpan={2}
                            className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap"
                          >
                            {sp.fullName.trim()
                              ? `${sp.codeLabel} (${sp.fullName})`
                              : sp.codeLabel}
                          </th>
                        ))}
                      </tr>
                      <tr className="bg-[#164b68] text-white border-b-2 border-slate-950 text-[11px] font-bold print:bg-slate-100 print:text-slate-900">
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ዕቅድ</th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ክንውን</th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ቀሪ</th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right whitespace-nowrap">
                          አፈጻጸም (%)
                        </th>
                        {certServiceSpecialists.map((sp) => (
                          <Fragment key={`cert-sp-sub-${sp.id}`}>
                            <th className="py-1.5 px-2.5 border border-slate-900 text-right">ዕቅድ</th>
                            <th className="py-1.5 px-2.5 border border-slate-900 text-right">ክንውን</th>
                          </Fragment>
                        ))}
                      </tr>
                    </>
                  ) : (
                    <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                      <th className="py-2.5 px-4 border border-slate-900">የማስረጃ አገልግሎት</th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                        {isLeader && specialistNameForFooter
                          ? `የ${specialistNameForFooter} ${pTitle} ዕቅድ`
                          : `የእኔ ${pTitle} ዕቅድ`}
                      </th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                        የተመዘገበ ክንውን
                      </th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right">ቀሪ</th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                        አፈጻጸም (%)
                      </th>
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {visibleCertTypes.map((ct) => {
                    const woredaPlan = getCertServiceTargetForPeriod(period, ct, 'woreda');
                    const woredaAch = getCertServiceAchievedForPeriod(period, 'all', ct);
                    const woredaRem = Math.max(0, woredaPlan - woredaAch);
                    const myPlan = getCertServiceTargetForPeriod(period, ct, viewedSpecialistId);
                    const myAch = getCertServiceAchievedForPeriod(period, viewedSpecialistId, ct);
                    const myRem = Math.max(0, myPlan - myAch);

                    return (
                      <tr key={`cert-comb-${ct}`} className="bg-amber-50/40 hover:bg-amber-100/50">
                        <td className="py-2.5 px-4 border border-slate-900 font-bold bg-amber-100/60 text-amber-950 whitespace-nowrap">
                          {CERTIFICATE_TYPE_LABELS[ct]}
                        </td>
                        {!isSingleSpecialistView ? (
                          <>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-slate-900">
                              {woredaPlan.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                              {woredaAch.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-slate-700">
                              {woredaRem.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-emerald-800">
                              {formatPct(woredaAch, woredaPlan)}
                            </td>
                            {certServiceSpecialists.map((sp) => {
                              const spPlan = getCertServiceTargetForPeriod(period, ct, sp.id);
                              const spAch = getCertServiceAchievedForPeriod(period, sp.id, ct);
                              return (
                                <Fragment key={`cert-sp-cell-${sp.id}`}>
                                  <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-slate-900">
                                    {spPlan.toLocaleString()}
                                  </td>
                                  <td
                                    className={`py-2.5 px-2.5 border border-slate-900 text-right font-mono ${
                                      spAch > 0 ? 'text-[#0E3A53] font-bold' : 'text-slate-700'
                                    }`}
                                  >
                                    {spAch.toLocaleString()}
                                  </td>
                                </Fragment>
                              );
                            })}
                          </>
                        ) : (
                          <>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-slate-900">
                              {myPlan.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                              {myAch.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-700">
                              {myRem.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-emerald-800">
                              {formatPct(myAch, myPlan)}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td className="py-2.5 px-4 border border-slate-900">
                      ጠቅላላ {pTitle} የማስረጃዎች ድምር
                    </td>
                    {!isSingleSpecialistView ? (
                      <>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                          {woredaCertPlan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-[#0E3A53]">
                          {woredaCertAch.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                          {Math.max(0, woredaCertPlan - woredaCertAch).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-emerald-800">
                          {formatPct(woredaCertAch, woredaCertPlan)}
                        </td>
                        {certServiceSpecialists.map((sp) => (
                          <Fragment key={`tot-cert-sp-${sp.id}`}>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                              {(bySpCertPlan[sp.id] ?? 0).toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-[#0E3A53]">
                              {(bySpCertAch[sp.id] ?? 0).toLocaleString()}
                            </td>
                          </Fragment>
                        ))}
                      </>
                    ) : (
                      <>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          {(bySpCertPlan[viewedSpecialistId] ?? 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                          {(bySpCertAch[viewedSpecialistId] ?? 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          {Math.max(
                            0,
                            (bySpCertPlan[viewedSpecialistId] ?? 0) -
                              (bySpCertAch[viewedSpecialistId] ?? 0)
                          ).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                          {formatPct(
                            bySpCertAch[viewedSpecialistId] ?? 0,
                            bySpCertPlan[viewedSpecialistId] ?? 0
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>
          </PrintableTableCard>
        )}

      </div>
    );
  };

  return (
    <div className="space-y-5 print-full">
      {/* Header & Controls Bar */}
      {!alwaysOpen && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
          <div className="space-y-0.5">
            <h3 className="text-sm sm:text-base font-semibold text-slate-900">
              ዕለታዊ፣ ሳምንታዊ፣ ወርሃዊ፣ የሩብ ዓመት እና ዓመታዊ ዕቅድ እና ክንውን (በተለያየ ሰንጠረዥ)
            </h3>
            <p className="text-xs text-slate-500">
              {canDoIntake && canDoEvents
                ? 'የመረጃ ቅበላና አቅርቦት ባለሙያ እና የክብር መዝገብ ሹም ባለሙያ ዕቅድ እና ክንውን በየራሳቸው ሰንጠረዥ ለማየት በተኑን ይጫኑ'
                : 'ዕለታዊ፣ ሳምንታዊ፣ ወርሃዊ፣ የሩብ ዓመት እና ዓመታዊ ዕቅድ እና ክንውን በተለያየ ሰንጠረዥ ለማየት በተኑን ይጫኑ'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto ${
              isOpen
                ? 'bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200'
                : 'bg-[#0E3A53] text-white hover:bg-[#09293b]'
            }`}
          >
            {isOpen ? (
              <>
                <ChevronUp className="w-4 h-4" />
                <span>ዕቅድ እና ክንውን ዝጋ</span>
              </>
            ) : (
              <>
                <BarChart3 className="w-4 h-4" />
                <span>ዕቅድ እና ክንውን አሳይ</span>
              </>
            )}
          </button>
        </section>
      )}

      {showContent && (
        <section
          className={`${
            stickyHeader ? 'xl:sticky xl:top-[69px] xl:z-20' : ''
          } rounded-xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.06)] no-print`}
        >
          {/* Tier 1: Top Institutional Header Banner */}
          <div className="rounded-t-[11px] bg-[#0E3A53] px-5 py-4 sm:px-6 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-sky-200/90">
                <span>{officeSettings.officeName}</span>
                <span aria-hidden="true">·</span>
                <span>{officeSettings.teamName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{fiscalYear} በጀት ዓመት</span>
              </div>
              <h3 className="text-base sm:text-lg lg:text-xl font-bold text-white tracking-tight text-balance">
                {isLeader
                  ? 'እቅድና ክንውን (ዕለታዊ፣ ሳምንታዊ፣ ወርሃዊ፣ የሩብ ዓመት እና ዓመታዊ)'
                  : `የባለሙያ እቅድና ክንውን — ${specialistNameForFooter} (ዕለታዊ፣ ሳምንታዊ፣ ወርሃዊ፣ የሩብ ዓመት እና ዓመታዊ)`}
              </h3>
              <p className="text-xs text-sky-100/80">
                {isLeader
                  ? 'የመረጃ ቅበላና አቅርቦት ባለሙያ እና የክብር መዝገብ ሹም ባለሙያ ዕቅድ እና ክንውን በተለያየ ሰንጠረዥ'
                  : 'ዕለታዊ፣ ሳምንታዊ፣ ወርሃዊ፣ የሩብ ዓመት እና ዓመታዊ ዕቅድ እና ክንውን በተለያየ ሰንጠረዥ'}
              </p>
            </div>

          </div>

          {/* Tier 2: Period Switcher, Sector Filter & Context Pickers */}
          <div className="rounded-b-[11px] bg-slate-50/75 px-5 py-3.5 sm:px-6 space-y-3">
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/75 rounded-lg w-fit">
                {(
                  [
                    { id: 'all' as PeriodFilter, label: 'ሁሉም (ዕለታዊ–ዓመታዊ)', icon: Layers },
                    { id: 'daily' as PeriodFilter, label: 'ዕለታዊ', icon: CalendarDays },
                    { id: 'week' as PeriodFilter, label: 'ሳምንታዊ', icon: CalendarRange },
                    { id: 'month' as PeriodFilter, label: 'ወርሃዊ', icon: CalendarRange },
                    { id: 'quarter' as PeriodFilter, label: 'የሩብ ዓመት', icon: Calendar },
                    { id: 'annual' as PeriodFilter, label: 'ዓመታዊ', icon: BarChart3 },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = periodFilter === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPeriodFilter(id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-[#0E3A53] font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 font-medium'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {availableRoleFilters.length > 2 && (
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/75 rounded-lg w-fit">
                  {availableRoleFilters.map((filterId) => {
                    const labelMap: Record<RoleSectionFilter, string> = {
                      all: 'ሁሉም ዘርፎች',
                      events: 'የኩነት ምዝገባ',
                      cert_services: 'የኩነት',
                      intake: 'የመረጃ ቅበላና አቅርቦት',
                    };
                    const active = effectiveRoleFilter === filterId;
                    return (
                      <button
                        key={filterId}
                        type="button"
                        onClick={() => setRoleSectionFilter(filterId)}
                        className={`px-3 py-1.5 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-[#0E3A53] font-semibold shadow-xs'
                            : 'text-slate-600 hover:text-slate-900 font-medium'
                        }`}
                      >
                        {labelMap[filterId]}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {(isLeader || periodFilter !== 'annual') && (
              <div className="pt-2.5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  {isLeader && (
                    <select
                      aria-label="ባለሙያ ምረጥ"
                      value={leaderSpecialistScope}
                      onChange={(e) =>
                        setLeaderSpecialistScope(e.target.value as 'all' | SpecialistId)
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                    >
                      <option value="all">ሁሉም ባለሙያዎች (ወረዳ 02)</option>
                      {specialists.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.codeLabel}
                          {sp.fullName.trim() ? ` — ${sp.fullName}` : ''}
                        </option>
                      ))}
                    </select>
                  )}

                  {(periodFilter === 'all' || periodFilter === 'daily') && (
                    <div className="min-w-[210px]">
                      <EthiopianDatePicker
                        value={selectedDailyDate}
                        onChange={(d) => setSelectedDailyDate(getNearestWorkdayEthiopian(d))}
                      />
                    </div>
                  )}

                  {(periodFilter === 'all' ||
                    periodFilter === 'month' ||
                    periodFilter === 'week') && (
                    <select
                      aria-label="ወር ምርጫ"
                      value={selectedMonthId}
                      onChange={(e) => setSelectedMonthId(e.target.value as EthiopianMonthId)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                    >
                      {ETHIOPIAN_MONTHS.map((m) => (
                        <option key={m.id} value={m.id}>
                          ወር፡ {m.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {(periodFilter === 'all' || periodFilter === 'week') && (
                    <select
                      aria-label="ሳምንት ምርጫ"
                      value={activeWeekBucket?.weekNum ?? 1}
                      onChange={(e) => setSelectedWeekNum(Number(e.target.value))}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                    >
                      {weeksInSelectedMonth.map((w) => (
                        <option key={w.weekNum} value={w.weekNum}>
                          {w.label} ({w.dateRange})
                        </option>
                      ))}
                    </select>
                  )}

                  {(periodFilter === 'all' || periodFilter === 'quarter') && (
                    <select
                      aria-label="ሩብ ዓመት ምርጫ"
                      value={selectedQuarterId}
                      onChange={(e) => setSelectedQuarterId(e.target.value as QuarterId)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                    >
                      {QUARTERS.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                  <span>
                    {periodsToRender.length === 1
                      ? `${PERIOD_LABELS[periodsToRender[0]]} ሰንጠረዥ`
                      : '5 የጊዜ ሰሌዳዎች (ዕለታዊ — ዓመታዊ)'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {showContent && (
        <div className="space-y-8 print-full">
          {/* Print Institutional Header */}
          <section className="hidden print:flex items-center justify-between gap-4 border-b-2 border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <CrrsaLogo className="w-10 h-10 shrink-0" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {officeSettings.officeName}
                </h2>
                <p className="text-xs text-slate-700">
                  {officeSettings.teamName} · {fiscalYear} ዓ/ም · እቅድና ክንውን ሰንጠረዥ
                </p>
              </div>
            </div>
            <div className="text-xs text-right text-slate-700">
              {specialistNameForFooter || 'የኩነት ቡድን መሪ እይታ'}
            </div>
          </section>

          {periodsToRender.map((p, idx) => renderPeriodBlock(p, idx))}
        </div>
      )}

      <PrintFallbackModal
        payload={printFallback}
        onClose={() => setPrintFallback(null)}
      />
    </div>
  );
}
