import { Edit3, Eye, Lock, Printer, Target } from 'lucide-react';
import { Fragment, KeyboardEvent, useMemo, useRef, useState } from 'react';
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
  QUARTERS,
  TIMING_STATUS_LABELS,
} from '../data/crrsaPlanData';
import {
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
  ethiopianToJdn,
  getCalendarMonthFromMonthId,
  getDaysInEthiopianMonth,
  getMondayFirstWeekdayIndex,
  getMonthIdFromCalendarMonth,
  getNearestWorkdayEthiopian,
  getTodayEthiopian,
  getWorkdaysCountInMonth,
  isWeekendEthiopian,
  parseEthiopianDateCompact,
} from '../utils/ethiopianCalendar';
import {
  distributeMonthlyToWorkday,
  getSpecialistServiceScope,
  isSpecialistEligibleForAnyEvent,
  isSpecialistEligibleForCertServices,
  isSpecialistEligibleForDataIntake,
  isSpecialistEligibleForEvent,
  sanitizeNonNegativeInt,
} from '../utils/planDistribution';
import {
  getDynamicIntakeStagePlan,
  isNewEventRegistration,
  recordMatchesCertServiceType,
  recordMatchesWeek,
} from '../utils/planPeriodHelpers';
import { PrintFallbackPayload, triggerSectionPrint } from '../utils/printHelper';
import { CrrsaLogo } from './CrrsaLogo';
import { PrintFallbackModal } from './PrintFallbackModal';
import { PrintSignatureFooter } from './PrintSignatureFooter';

interface MonthlyPlanMatrixProps {
  activeRole: UserRole;
  activeSpecialistId: SpecialistId;
  officeSettings?: OfficeSettings;
  specialists: SpecialistProfile[];
  records: RegistrationRecord[];
  dataIntakeRecords: DataIntakeRecord[];
  dataIntakeMonthlyPlan: DataIntakeMonthlyPlan;
  monthlyEvents: MonthlyEventTargets[];
  monthlyCerts?: MonthlyCertificateTargets[];
  onUpdateMonthlyEventTarget?: (
    monthId: EthiopianMonthId,
    eventCategory: keyof Omit<MonthlyEventTargets, 'monthId'>,
    timingStatus: TimingStatus,
    specialistKey: SpecialistId,
    value: number
  ) => void;
  onUpdateMonthlyCertTarget?: (
    monthId: EthiopianMonthId,
    certType: CertificateType,
    specialistKey: SpecialistId,
    value: number
  ) => void;
  onUpdateDataIntakeMonthlyPlanCell?: (
    monthId: EthiopianMonthId,
    eventCategory: EventCategory,
    stage: DataIntakeStage,
    value: number
  ) => void;
  onNavigateAnnualPlan?: () => void;
  hideExecutionTable?: boolean;
}

const EVENT_CATS: EventCategory[] = ['birth', 'death', 'marriage', 'divorce', 'adoption'];
const TIMINGS: TimingStatus[] = ['timely', 'late', 'overdue'];
const CERT_TYPES: CertificateType[] = ['correction', 'renewal', 'copy', 'verification'];

function blockDecimalKeys(e: KeyboardEvent<HTMLInputElement>) {
  if (['.', ',', '-', '+', 'e', 'E'].includes(e.key)) {
    e.preventDefault();
  }
}

interface MonthWeekBucket {
  weekNum: number;
  label: string;
  dateRange: string;
  workdaysCount: number;
  totalWorkdaysInMonth: number;
  workdayIndices: number[];
  dayNumbers: Set<number>;
  calendarMonth: number;
}

interface PeriodDisplayUnit {
  key: string;
  title: string;
  subtitle?: string;
  monthId: EthiopianMonthId;
  week: MonthWeekBucket | null;
}

function buildWeeksForEthiopianMonth(
  monthId: EthiopianMonthId,
  fiscalYearNum: number
): MonthWeekBucket[] {
  const monthMeta = ETHIOPIAN_MONTHS.find((m) => m.id === monthId);
  const monthName = monthMeta?.name ?? '';
  const { year, month } = getCalendarMonthFromMonthId(monthId, fiscalYearNum);
  const daysInMonth = getDaysInEthiopianMonth(year, month);
  const totalWorkdaysInMonth = getWorkdaysCountInMonth(year, month);

  const buckets: {
    mondayJdn: number;
    workdayIndices: number[];
    firstWorkday: number;
    lastWorkday: number;
    dayNumbers: Set<number>;
  }[] = [];
  const bucketByMondayJdn = new Map<number, (typeof buckets)[number]>();

  let wdIndex = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const candidate: EthiopianDate = { year, month, day: d };
    if (!isWeekendEthiopian(candidate)) {
      const wdMonFirst = getMondayFirstWeekdayIndex(candidate);
      const mondayJdn = ethiopianToJdn(year, month, d) - wdMonFirst;
      let bucket = bucketByMondayJdn.get(mondayJdn);
      if (!bucket) {
        bucket = {
          mondayJdn,
          workdayIndices: [],
          firstWorkday: d,
          lastWorkday: d,
          dayNumbers: new Set<number>(),
        };
        bucketByMondayJdn.set(mondayJdn, bucket);
        buckets.push(bucket);
      }
      bucket.workdayIndices.push(wdIndex);
      bucket.lastWorkday = d;
      bucket.dayNumbers.add(d);
      wdIndex++;
    }
  }

  // Assign weekend days (Sat/Sun) to their corresponding week bucket in the month
  for (let d = 1; d <= daysInMonth; d++) {
    const candidate: EthiopianDate = { year, month, day: d };
    if (isWeekendEthiopian(candidate) && buckets.length > 0) {
      const wdMonFirst = getMondayFirstWeekdayIndex(candidate);
      const mondayJdn = ethiopianToJdn(year, month, d) - wdMonFirst;
      const matching = bucketByMondayJdn.get(mondayJdn);
      if (matching) {
        matching.dayNumbers.add(d);
      } else if (d < buckets[0].firstWorkday) {
        buckets[0].dayNumbers.add(d);
      } else {
        buckets[buckets.length - 1].dayNumbers.add(d);
      }
    }
  }

  return buckets.map((b, idx) => ({
    weekNum: idx + 1,
    label: `${idx + 1}ኛ ሳምንት`,
    dateRange:
      b.firstWorkday === b.lastWorkday
        ? `${monthName} ${b.firstWorkday}`
        : `${monthName} ${b.firstWorkday} - ${b.lastWorkday}`,
    workdaysCount: b.workdayIndices.length,
    totalWorkdaysInMonth,
    workdayIndices: b.workdayIndices,
    dayNumbers: b.dayNumbers,
    calendarMonth: month,
  }));
}

function computeWeekPlanFromMonthlyTarget(
  monthlyTarget: number,
  week: MonthWeekBucket
): number {
  return week.workdayIndices.reduce(
    (sum, idx) =>
      sum + distributeMonthlyToWorkday(monthlyTarget, week.totalWorkdaysInMonth, idx),
    0
  );
}

export function MonthlyPlanMatrix({
  activeRole,
  activeSpecialistId,
  officeSettings = DEFAULT_OFFICE_SETTINGS,
  specialists,
  records,
  dataIntakeRecords,
  monthlyEvents,
  monthlyCerts = DEFAULT_MONTHLY_CERTIFICATE_TARGETS,
  onUpdateMonthlyEventTarget,
  onUpdateMonthlyCertTarget,
  onNavigateAnnualPlan,
  hideExecutionTable = false,
}: MonthlyPlanMatrixProps) {
  const isLeader = activeRole === 'team_leader';
  const [section, setSection] = useState<'events' | 'cert_services' | 'certificates'>('events');
  const [selectedQuarter, setSelectedQuarter] = useState<'weekly' | 'all' | QuarterId>('q1');
  const [selectedWeekMonthId, setSelectedWeekMonthId] = useState<EthiopianMonthId>(() => {
    const today = getNearestWorkdayEthiopian(getTodayEthiopian());
    return today.month === 13 ? 'nehase' : getMonthIdFromCalendarMonth(today.month);
  });
  const [selectedWeekNum, setSelectedWeekNum] = useState<'all' | number>('all');
  const [editTargetsMode, setEditTargetsMode] = useState(false);

  const isWeekly = selectedQuarter === 'weekly';
  const parsedFiscalYear = Number.parseInt(officeSettings.fiscalYear, 10) || 2019;

  const planPrintRef = useRef<HTMLElement | null>(null);
  const executionPrintRef = useRef<HTMLElement | null>(null);
  const [printFallback, setPrintFallback] = useState<PrintFallbackPayload | null>(null);

  const visibleMonths = useMemo(() => {
    if (selectedQuarter === 'all' || selectedQuarter === 'weekly') return ETHIOPIAN_MONTHS;
    return ETHIOPIAN_MONTHS.filter((m) => m.quarterId === selectedQuarter);
  }, [selectedQuarter]);

  const weeksInSelectedMonth = useMemo(
    () => buildWeeksForEthiopianMonth(selectedWeekMonthId, parsedFiscalYear),
    [selectedWeekMonthId, parsedFiscalYear]
  );

  const visibleWeeks = useMemo(() => {
    if (selectedWeekNum === 'all') return weeksInSelectedMonth;
    return weeksInSelectedMonth.filter((w) => w.weekNum === selectedWeekNum);
  }, [weeksInSelectedMonth, selectedWeekNum]);

  const selectedWeekMonthName =
    ETHIOPIAN_MONTHS.find((m) => m.id === selectedWeekMonthId)?.name ?? '';

  const periodUnits: PeriodDisplayUnit[] = useMemo(() => {
    if (isWeekly) {
      return visibleWeeks.map((w) => ({
        key: `${selectedWeekMonthId}-w${w.weekNum}`,
        title: `${selectedWeekMonthName} · ${w.label}`,
        subtitle: `${w.dateRange} (${w.workdaysCount} የስራ ቀናት)`,
        monthId: selectedWeekMonthId,
        week: w,
      }));
    }
    return visibleMonths.map((m) => ({
      key: m.id,
      title: m.name,
      monthId: m.id,
      week: null,
    }));
  }, [isWeekly, visibleWeeks, visibleMonths, selectedWeekMonthId, selectedWeekMonthName]);

  const activeSpecialist = specialists.find((s) => s.id === activeSpecialistId);
  const activeScope = getSpecialistServiceScope(activeSpecialist);
  const isActiveTimelyOnly =
    activeScope === 'timely_birth' || activeScope === 'timely_birth_both';
  const canActiveDoEvents = isSpecialistEligibleForAnyEvent(activeSpecialist);
  const canActiveDoCertServices = isSpecialistEligibleForCertServices(activeSpecialist);
  const canActiveDoDataIntake = isSpecialistEligibleForDataIntake(activeSpecialist);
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
          monthlyCerts.some((m) => (m[ct]?.woreda ?? 0) > 0)
      ),
    [monthlyCerts]
  );

  const availableSections: ('events' | 'cert_services' | 'certificates')[] = useMemo(() => {
    if (isLeader) return ['events', 'cert_services', 'certificates'];
    const list: ('events' | 'cert_services' | 'certificates')[] = [];
    if (canActiveDoEvents) list.push('events');
    if (canActiveDoCertServices) list.push('cert_services');
    if (canActiveDoDataIntake) list.push('certificates');
    return list.length > 0 ? list : ['events'];
  }, [isLeader, canActiveDoEvents, canActiveDoCertServices, canActiveDoDataIntake]);

  const effectiveSection: 'events' | 'cert_services' | 'certificates' =
    availableSections.includes(section) ? section : availableSections[0];

  const quarterLabel = isWeekly
    ? selectedWeekNum === 'all'
      ? `ሳምንታዊ (${selectedWeekMonthName})`
      : `${selectedWeekMonthName} · ${selectedWeekNum}ኛ ሳምንት`
    : selectedQuarter === 'all'
      ? '12ቱ ወራት'
      : QUARTERS.find((q) => q.id === selectedQuarter)?.label ?? '';

  const recordMatchesWeek = (
    rec: { monthId: EthiopianMonthId; ethDate?: EthiopianDate; dateEC: string },
    week: MonthWeekBucket
  ): boolean => {
    const recEth = rec.ethDate ?? parseEthiopianDateCompact(rec.dateEC);
    if (recEth && recEth.month === week.calendarMonth) {
      return week.dayNumbers.has(recEth.day);
    }
    return week.weekNum === 1;
  };

  const getEventAchieved = (
    monthId: EthiopianMonthId,
    specialistId: 'all' | SpecialistId,
    cat: EventCategory,
    timing: TimingStatus,
    week: MonthWeekBucket | null = null
  ) => {
    return records
      .filter((r) => {
        if (r.monthId !== monthId) return false;
        if (specialistId !== 'all' && r.specialistId !== specialistId) return false;
        if (!isNewEventRegistration(r) || r.eventCategory !== cat || r.timingStatus !== timing) {
          return false;
        }
        return week ? recordMatchesWeek(r, week) : true;
      })
      .reduce((s, r) => s + r.quantity, 0);
  };

  const getCertServiceAchieved = (
    monthId: EthiopianMonthId,
    specialistId: 'all' | SpecialistId,
    ct: CertificateType,
    week: MonthWeekBucket | null = null
  ) => {
    return records
      .filter((r) => {
        if (r.monthId !== monthId) return false;
        if (specialistId !== 'all' && r.specialistId !== specialistId) return false;
        if (!recordMatchesCertServiceType(r, ct)) {
          return false;
        }
        return week ? recordMatchesWeek(r, week) : true;
      })
      .reduce((s, r) => s + r.quantity, 0);
  };

  const getDataIntakeAchieved = (
    monthId: EthiopianMonthId,
    specialistId: 'all' | SpecialistId,
    cat: EventCategory,
    stage: DataIntakeStage,
    week: MonthWeekBucket | null = null
  ) => {
    const standardQty = records
      .filter((r) => {
        if (r.monthId !== monthId) return false;
        if (specialistId !== 'all' && r.specialistId !== specialistId) return false;
        if (r.kind !== 'certificate' || r.eventCategory !== cat || r.dataIntakeTask !== stage) {
          return false;
        }
        return week ? recordMatchesWeek(r, week) : true;
      })
      .reduce((s, r) => s + r.quantity, 0);

    const panelQty = dataIntakeRecords
      .filter((r) => {
        if (r.monthId !== monthId) return false;
        if (specialistId !== 'all' && r.specialistId !== specialistId) return false;
        if (r.eventCategory !== cat || r.stage !== stage) return false;
        return week ? recordMatchesWeek(r, week) : true;
      })
      .reduce((s, r) => s + r.maleCount + r.femaleCount, 0);

    return standardQty + panelQty;
  };

  const getPeriodEventTarget = (
    unit: PeriodDisplayUnit,
    cat: EventCategory,
    timing: TimingStatus,
    key: 'woreda' | SpecialistId
  ): number => {
    const monthPlan = monthlyEvents.find((m) => m.monthId === unit.monthId);
    if (!monthPlan) return 0;
    const triplet = monthPlan[cat][timing];
    if (!unit.week) {
      return triplet[key] ?? 0;
    }
    if (key === 'woreda') {
      return eventSpecialists.reduce((sum, sp) => {
        if (!isSpecialistEligibleForEvent(sp, cat, timing)) return sum;
        return sum + computeWeekPlanFromMonthlyTarget(triplet[sp.id] ?? 0, unit.week!);
      }, 0);
    }
    return computeWeekPlanFromMonthlyTarget(triplet[key] ?? 0, unit.week);
  };

  const getPeriodCertServiceTarget = (
    unit: PeriodDisplayUnit,
    ct: CertificateType,
    key: 'woreda' | SpecialistId
  ): number => {
    const mCert = monthlyCerts.find((m) => m.monthId === unit.monthId);
    if (!mCert) return 0;
    const triplet = mCert[ct];
    if (!unit.week) {
      return triplet?.[key] ?? 0;
    }
    if (key === 'woreda') {
      return certServiceSpecialists.reduce((sum, sp) => {
        return sum + computeWeekPlanFromMonthlyTarget(triplet?.[sp.id] ?? 0, unit.week!);
      }, 0);
    }
    return computeWeekPlanFromMonthlyTarget(triplet?.[key] ?? 0, unit.week);
  };

  const getPeriodDataIntakeTarget = (
    unit: PeriodDisplayUnit,
    cat: EventCategory,
    stage: DataIntakeStage
  ): number => {
    const matcher = unit.week
      ? (r: RegistrationRecord) => r.monthId === unit.monthId && recordMatchesWeek(r, unit.week!)
      : (r: RegistrationRecord) => r.monthId === unit.monthId;
    return getDynamicIntakeStagePlan(records, cat, stage, matcher);
  };

  const visibleEventCats = useMemo(() => {
    if (!isLeader && isActiveTimelyOnly) {
      return ['birth'] as EventCategory[];
    }
    return EVENT_CATS;
  }, [isLeader, isActiveTimelyOnly]);

  const timingsForSpec = (cat: EventCategory) =>
    !isLeader && isActiveTimelyOnly && cat === 'birth'
      ? (['timely'] as TimingStatus[])
      : TIMINGS;

  // Totals for visible period units (Plan & Execution)
  const eventSummaryTotals = useMemo(() => {
    let woredaPlan = 0;
    let woredaAchieved = 0;
    const bySpPlan: Record<string, number> = {};
    const bySpAchieved: Record<string, number> = {};

    for (const sp of eventSpecialists) {
      bySpPlan[sp.id] = 0;
      bySpAchieved[sp.id] = 0;
    }

    for (const unit of periodUnits) {
      for (const cat of visibleEventCats) {
        for (const timing of timingsForSpec(cat)) {
          woredaPlan += getPeriodEventTarget(unit, cat, timing, 'woreda');
          woredaAchieved += getEventAchieved(unit.monthId, 'all', cat, timing, unit.week);
          for (const sp of eventSpecialists) {
            if (isSpecialistEligibleForEvent(sp, cat, timing)) {
              bySpPlan[sp.id] += getPeriodEventTarget(unit, cat, timing, sp.id);
              bySpAchieved[sp.id] += getEventAchieved(
                unit.monthId,
                sp.id,
                cat,
                timing,
                unit.week
              );
            }
          }
        }
      }
    }
    return { woredaPlan, woredaAchieved, bySpPlan, bySpAchieved };
  }, [periodUnits, monthlyEvents, visibleEventCats, eventSpecialists, records, isLeader, isActiveTimelyOnly]);

  const certServiceSummaryTotals = useMemo(() => {
    let woredaPlan = 0;
    let woredaAchieved = 0;
    const bySpPlan: Record<string, number> = {};
    const bySpAchieved: Record<string, number> = {};

    for (const sp of certServiceSpecialists) {
      bySpPlan[sp.id] = 0;
      bySpAchieved[sp.id] = 0;
    }

    for (const unit of periodUnits) {
      for (const ct of visibleCertTypes) {
        woredaPlan += getPeriodCertServiceTarget(unit, ct, 'woreda');
        woredaAchieved += getCertServiceAchieved(unit.monthId, 'all', ct, unit.week);
        for (const sp of certServiceSpecialists) {
          bySpPlan[sp.id] += getPeriodCertServiceTarget(unit, ct, sp.id);
          bySpAchieved[sp.id] += getCertServiceAchieved(unit.monthId, sp.id, ct, unit.week);
        }
      }
    }
    return { woredaPlan, woredaAchieved, bySpPlan, bySpAchieved };
  }, [periodUnits, monthlyCerts, visibleCertTypes, certServiceSpecialists, records]);

  const dataIntakeSummaryTotals = useMemo(() => {
    const planByStage: Record<DataIntakeStage, number> = {
      received: 0,
      verified: 0,
      organized: 0,
      returned: 0,
    };
    const achievedByStage: Record<DataIntakeStage, number> = {
      received: 0,
      verified: 0,
      organized: 0,
      returned: 0,
    };
    const scopeId = isLeader ? 'all' : activeSpecialistId;

    for (const unit of periodUnits) {
      for (const cat of DATA_INTAKE_EVENT_ORDER) {
        for (const st of DATA_INTAKE_STAGES) {
          planByStage[st] += getPeriodDataIntakeTarget(unit, cat, st);
          achievedByStage[st] += getDataIntakeAchieved(
            unit.monthId,
            scopeId,
            cat,
            st,
            unit.week
          );
        }
      }
    }

    const totalPlan = DATA_INTAKE_STAGES.reduce((s, st) => s + planByStage[st], 0);
    const basePlan = planByStage.received;
    const totalAchieved = DATA_INTAKE_STAGES.reduce((s, st) => s + achievedByStage[st], 0);
    return { planByStage, achievedByStage, totalPlan, basePlan, totalAchieved };
  }, [periodUnits, records, dataIntakeRecords, isLeader, activeSpecialistId]);

  const handlePrintPlan = () => {
    const periodWord = isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ';
    const title =
      effectiveSection === 'events'
        ? `የኩነት_ምዝገባ_ካስኬድ_${periodWord}_ዕቅድ_${quarterLabel}`
        : effectiveSection === 'cert_services'
          ? `የሲቪል_ማስረጃ_አገልግሎት_${periodWord}_ዕቅድ_${quarterLabel}`
          : `የመረጃ_ቅበላና_አቅርቦት_${periodWord}_ዕቅድ_${quarterLabel}`;
    triggerSectionPrint(planPrintRef.current, title, setPrintFallback);
  };

  const handlePrintExecution = () => {
    const periodWord = isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ';
    const title =
      effectiveSection === 'events'
        ? `የኩነት_ምዝገባ_${periodWord}_ክንውን_${quarterLabel}`
        : effectiveSection === 'cert_services'
          ? `የሲቪል_ማስረጃ_አገልግሎት_${periodWord}_ክንውን_${quarterLabel}`
          : `የመረጃ_ቅበላና_አቅርቦት_${periodWord}_ክንውን_${quarterLabel}`;
    triggerSectionPrint(executionPrintRef.current, title, setPrintFallback);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Section Switch */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(isLeader || canActiveDoEvents) && (
                <button
                  type="button"
                  onClick={() => setSection('events')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    effectiveSection === 'events'
                      ? 'bg-white text-[#0E3A53] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  የኩነት ምዝገባ ዕቅድ
                </button>
              )}
              {(isLeader || canActiveDoCertServices) && (
                <button
                  type="button"
                  onClick={() => setSection('cert_services')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    effectiveSection === 'cert_services'
                      ? 'bg-white text-[#0E3A53] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  የኩነት ዕቅድ
                </button>
              )}
              {(isLeader || canActiveDoDataIntake) && (
                <button
                  type="button"
                  onClick={() => setSection('certificates')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    effectiveSection === 'certificates'
                      ? 'bg-white text-[#0E3A53] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  የመረጃ ቅበላና አቅርቦት ዕቅድ
                </button>
              )}
            </div>

            {/* Period Filter: Weekly, All 12 Months, Q1-Q4 */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setSelectedQuarter('weekly');
                  setEditTargetsMode(false);
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedQuarter === 'weekly'
                    ? 'bg-white text-[#0E3A53] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ሳምንታዊ
              </button>
              <button
                type="button"
                onClick={() => setSelectedQuarter('all')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedQuarter === 'all'
                    ? 'bg-white text-[#0E3A53] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                12ቱ ወራት
              </button>
              {QUARTERS.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedQuarter(q.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedQuarter === q.id
                      ? 'bg-white text-[#0E3A53] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {isLeader ? (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onNavigateAnnualPlan && (
                <button
                  type="button"
                  onClick={onNavigateAnnualPlan}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <Target className="w-4 h-4 text-[#0E3A53]" />
                  <span>ዓመታዊ ዕቅድ እኩል አከፋፍል</span>
                </button>
              )}
              {!isWeekly && (
                <button
                  type="button"
                  onClick={() => setEditTargetsMode((v) => !v)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    editTargetsMode
                      ? 'border-[#0E3A53] bg-[#0E3A53] text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {editTargetsMode ? <Eye className="w-4 h-4" /> : <Edit3 className="w-4 h-4" />}
                  <span>{editTargetsMode ? 'ወደ እይታ ተመለስ' : 'የዕቅድ ቁጥሮችን አስተካክል'}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <Lock className="w-3.5 h-3.5 text-[#0E3A53]" />
              <span>
                የ{activeSpecialist?.codeLabel}
                {activeSpecialist?.fullName.trim() ? ` (${activeSpecialist.fullName})` : ''}{' '}
                {isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ዕቅድ (ሙሉ ቁጥር)
              </span>
            </div>
          )}
        </div>

        {isWeekly && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="weekly-month-select"
                  className="text-xs font-medium text-slate-600 whitespace-nowrap"
                >
                  ወር ምረጥ:
                </label>
                <select
                  id="weekly-month-select"
                  value={selectedWeekMonthId}
                  onChange={(e) => {
                    setSelectedWeekMonthId(e.target.value as EthiopianMonthId);
                    setSelectedWeekNum('all');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  {ETHIOPIAN_MONTHS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSelectedWeekNum('all')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedWeekNum === 'all'
                      ? 'bg-white text-[#0E3A53] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ሁሉም ሳምንታት ({weeksInSelectedMonth.length})
                </button>
                {weeksInSelectedMonth.map((w) => (
                  <button
                    key={w.weekNum}
                    type="button"
                    onClick={() => setSelectedWeekNum(w.weekNum)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      selectedWeekNum === w.weekNum
                        ? 'bg-white text-[#0E3A53] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <span className="text-[11px] text-slate-500">
              ሳምንታዊ ዕቅድ ከ{selectedWeekMonthName} ወር ዕቅድ በስራ ቀናት (ሰኞ-ዓርብ) በሙሉ ቁጥር የተከፋፈለ ነው
            </span>
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* TABLE 1: STANDALONE CASCADED PLAN TABLE (ዕቅድ ለብቻው)                */}
      {/* =================================================================== */}
      <section
        ref={planPrintRef}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden print-full"
      >
        {/* Print-only Institutional Header */}
        <div className="hidden print:flex items-center justify-between gap-4 px-5 py-3 border-b-2 border-slate-800">
          <div className="flex items-center gap-3">
            <CrrsaLogo className="w-9 h-9 shrink-0" />
            <div>
              <div className="text-sm font-bold text-slate-900">{officeSettings.officeName}</div>
              <div className="text-[11px] text-slate-700">
                {officeSettings.teamName} · {officeSettings.fiscalYear} በጀት ዓመት · {quarterLabel}
              </div>
            </div>
          </div>
          <div className="text-right text-xs font-bold text-[#0E3A53]">
            {effectiveSection === 'events'
              ? `የኩነት ምዝገባ ካስኬድ የተደረገ ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ዕቅድ`
              : effectiveSection === 'cert_services'
                ? `የሲቪል ማስረጃ አገልግሎት ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ዕቅድ`
                : `የመረጃ ቅበላና አቅርቦት ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ዕቅድ`}
          </div>
        </div>

        <div className="px-5 py-4 bg-slate-50/90 border-b-2 border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
              {effectiveSection === 'events'
                ? `${hideExecutionTable ? '' : '1. '}የኩነት ምዝገባ ካስኬድ የተደረገ ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ዕቅድ`
                : effectiveSection === 'cert_services'
                  ? `${hideExecutionTable ? '' : '1. '}የኩነት (ዕርማት፣ እድሳት፣ ግልባጭ) ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ዕቅድ`
                  : `${hideExecutionTable ? '' : '1. '}የመረጃ ቅበላና አቅርቦት ባለሙያ ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ዕቅድ`}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 no-print">
              {effectiveSection === 'certificates'
                ? `በክብር መዝገብ ሹሞች በተመዘገቡ ኩነቶች ላይ የተደገፈ ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ዕቅድ (መነሻ ኩነቶች: ${dataIntakeSummaryTotals.basePlan.toLocaleString()} · 3 ደረጃ ድምር: ${dataIntakeSummaryTotals.totalPlan.toLocaleString()})`
                : isWeekly
                  ? `የ${selectedWeekMonthName} ወር ካስኬድ የተደረገ ሳምንታዊ የዕቅድ ሰንጠረዥ ብቻ (በሙሉ ቁጥር)`
                  : isLeader && editTargetsMode
                    ? 'የባለሙያዎችን ወርሃዊ ኢላማዎች በሙሉ ቁጥር (ያለ ነጥብ) በቀጥታ ማስተካከል ይችላሉ'
                    : 'የየወሩ ካስኬድ የተደረገ የዕቅድ ሰንጠረዥ ብቻ (በሙሉ ቁጥር)'}
            </p>
          </div>
          <button
            type="button"
            onClick={handlePrintPlan}
            className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-medium hover:bg-[#09293b] transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>ዕቅድ አትም / Print</span>
          </button>
        </div>

        {effectiveSection === 'events' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse border border-slate-900">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                  <th className="py-3 px-4 border border-slate-900">
                    {isWeekly ? 'ሳምንት' : 'ወር'}
                  </th>
                  <th className="py-3 px-4 border border-slate-900">የኩነት ዝርዝር</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">
                    {isWeekly ? 'የሳምንቱ ድምር ዕቅድ' : 'የወሩ ድምር ዕቅድ'}
                  </th>
                  <th className="py-3 px-4 border border-slate-900">የኩነቱ አይነት</th>
                  {isLeader ? (
                    <>
                      <th className="py-3 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        {isWeekly ? 'ሳምንታዊ ዕቅድ' : 'ወርሃዊ ዕቅድ'}
                      </th>
                      {eventSpecialists.map((sp) => (
                        <th
                          key={sp.id}
                          className="py-3 px-4 border border-slate-900 text-right"
                        >
                          {sp.fullName.trim()
                            ? `${sp.codeLabel} (${sp.fullName})`
                            : sp.codeLabel}
                        </th>
                      ))}
                    </>
                  ) : (
                    <th className="py-3 px-4 border border-slate-900 text-right">
                      {isWeekly ? 'የእኔ ሳምንታዊ ዕቅድ (ሙሉ ቁጥር)' : 'የእኔ ወርሃዊ ዕቅድ (ሙሉ ቁጥር)'}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {periodUnits.map((unit) => {
                  const totalUnitRows = visibleEventCats.reduce(
                    (acc, c) => acc + timingsForSpec(c).length,
                    0
                  );

                  return (
                    <Fragment key={`plan-${unit.key}`}>
                      {visibleEventCats.map((cat, catIdx) => {
                        const rowTimings = timingsForSpec(cat);
                        const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                        const catTotalTarget = rowTimings.reduce((s, t) => {
                          const key = isLeader ? 'woreda' : activeSpecialistId;
                          return s + getPeriodEventTarget(unit, cat, t, key);
                        }, 0);

                        return rowTimings.map((timing, tIdx) => {
                          const woredaTarget = getPeriodEventTarget(unit, cat, timing, 'woreda');
                          const myTarget = !isLeader
                            ? getPeriodEventTarget(unit, cat, timing, activeSpecialistId)
                            : 0;

                          return (
                            <tr
                              key={`plan-${unit.key}-${cat}-${timing}`}
                              className={`${catStyle.subCellBg} ${catStyle.rowHover} ${
                                catIdx === visibleEventCats.length - 1 &&
                                tIdx === rowTimings.length - 1
                                  ? 'border-b-2 border-slate-900'
                                  : ''
                              }`}
                            >
                              {catIdx === 0 && tIdx === 0 && (
                                <td
                                  rowSpan={totalUnitRows}
                                  className="py-3 px-4 border border-slate-900 font-bold text-slate-900 align-top bg-slate-50 whitespace-nowrap"
                                >
                                  <div>{unit.title}</div>
                                  {unit.subtitle && (
                                    <div className="text-[11px] font-normal text-slate-600 mt-0.5 tabular-nums">
                                      {unit.subtitle}
                                    </div>
                                  )}
                                </td>
                              )}
                              {tIdx === 0 && (
                                <>
                                  <td
                                    rowSpan={rowTimings.length}
                                    className={`py-3 px-4 border border-slate-900 font-bold align-middle whitespace-nowrap ${catStyle.cellBg}`}
                                  >
                                    <span className="inline-flex items-center gap-2">
                                      <span
                                        className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                                        aria-hidden="true"
                                      />
                                      <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                                    </span>
                                  </td>
                                  <td
                                    rowSpan={rowTimings.length}
                                    className={`py-3 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold align-middle ${catStyle.cellBg}`}
                                  >
                                    {catTotalTarget}
                                  </td>
                                </>
                              )}
                              <td className="py-2 px-4 border border-slate-900 text-slate-900 whitespace-nowrap">
                                {TIMING_STATUS_LABELS[timing]}
                              </td>

                              {isLeader ? (
                                <>
                                  <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                                    {woredaTarget}
                                  </td>
                                  {eventSpecialists.map((sp) => {
                                    const eligible = isSpecialistEligibleForEvent(
                                      sp,
                                      cat,
                                      timing
                                    );
                                    const targetVal = getPeriodEventTarget(
                                      unit,
                                      cat,
                                      timing,
                                      sp.id
                                    );
                                    return (
                                      <td
                                        key={sp.id}
                                        className={`py-2 px-4 border border-slate-900 text-right font-mono tabular-nums ${
                                          !eligible
                                            ? 'bg-slate-200/70 text-slate-400'
                                            : 'text-slate-900 font-semibold'
                                        }`}
                                      >
                                        {!eligible ? (
                                          '—'
                                        ) : editTargetsMode && !isWeekly ? (
                                          <input
                                            type="number"
                                            inputMode="numeric"
                                            min={0}
                                            step={1}
                                            onKeyDown={blockDecimalKeys}
                                            value={targetVal}
                                            onChange={(e) =>
                                              onUpdateMonthlyEventTarget?.(
                                                unit.monthId,
                                                cat,
                                                timing,
                                                sp.id,
                                                sanitizeNonNegativeInt(
                                                  e.target.value.replace(/[^\d]/g, '')
                                                )
                                              )
                                            }
                                            className="w-16 text-right rounded border border-slate-400 bg-white px-1.5 py-0.5 text-xs text-slate-900"
                                          />
                                        ) : (
                                          targetVal
                                        )}
                                      </td>
                                    );
                                  })}
                                </>
                              ) : (
                                <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                                  {myTarget}
                                </td>
                              )}
                            </tr>
                          );
                        });
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                  <td colSpan={4} className="py-3 px-4 border border-slate-900">
                    ጠቅላላ የዕቅድ ድምር ({quarterLabel})
                  </td>
                  {isLeader ? (
                    <>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                        {eventSummaryTotals.woredaPlan.toLocaleString()}
                      </td>
                      {eventSpecialists.map((sp) => (
                        <td
                          key={sp.id}
                          className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums"
                        >
                          {(eventSummaryTotals.bySpPlan[sp.id] ?? 0).toLocaleString()}
                        </td>
                      ))}
                    </>
                  ) : (
                    <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                      {(eventSummaryTotals.bySpPlan[activeSpecialistId] ?? 0).toLocaleString()}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        ) : effectiveSection === 'cert_services' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse border border-slate-900">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                  <th className="py-3 px-4 border border-slate-900">
                    {isWeekly ? 'ሳምንት' : 'ወር'}
                  </th>
                  <th className="py-3 px-4 border border-slate-900">የማስረጃ አገልግሎት</th>
                  {isLeader ? (
                    <>
                      <th className="py-3 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        {isWeekly ? 'ሳምንታዊ ዕቅድ' : 'ወርሃዊ ዕቅድ'}
                      </th>
                      {certServiceSpecialists.map((sp) => (
                        <th
                          key={sp.id}
                          className="py-3 px-4 border border-slate-900 text-right"
                        >
                          {sp.fullName.trim()
                            ? `${sp.codeLabel} (${sp.fullName})`
                            : sp.codeLabel}
                        </th>
                      ))}
                    </>
                  ) : (
                    <th className="py-3 px-4 border border-slate-900 text-right">
                      {isWeekly ? 'የእኔ ሳምንታዊ ዕቅድ (ሙሉ ቁጥር)' : 'የእኔ ወርሃዊ ዕቅድ (ሙሉ ቁጥር)'}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {periodUnits.map((unit) => (
                  <Fragment key={`plan-cert-${unit.key}`}>
                    {visibleCertTypes.map((ct, ctIdx) => {
                      const woredaTarget = getPeriodCertServiceTarget(unit, ct, 'woreda');
                      const myTarget = !isLeader
                        ? getPeriodCertServiceTarget(unit, ct, activeSpecialistId)
                        : 0;
                      return (
                        <tr
                          key={`plan-cert-${unit.key}-${ct}`}
                          className={`bg-amber-50/40 hover:bg-amber-100/50 ${
                            ctIdx === visibleCertTypes.length - 1
                              ? 'border-b-2 border-slate-900'
                              : ''
                          }`}
                        >
                          {ctIdx === 0 && (
                            <td
                              rowSpan={visibleCertTypes.length}
                              className="py-3 px-4 border border-slate-900 font-bold text-slate-900 align-top bg-slate-50 whitespace-nowrap"
                            >
                              <div>{unit.title}</div>
                              {unit.subtitle && (
                                <div className="text-[11px] font-normal text-slate-600 mt-0.5 tabular-nums">
                                  {unit.subtitle}
                                </div>
                              )}
                            </td>
                          )}
                          <td className="py-2.5 px-4 border border-slate-900 font-bold bg-amber-100/60 text-amber-950 whitespace-nowrap">
                            {CERTIFICATE_TYPE_LABELS[ct]}
                          </td>
                          {isLeader ? (
                            <>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                                {woredaTarget}
                              </td>
                              {certServiceSpecialists.map((sp) => {
                                const targetVal = getPeriodCertServiceTarget(unit, ct, sp.id);
                                return (
                                  <td
                                    key={sp.id}
                                    className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-900 font-semibold"
                                  >
                                    {editTargetsMode && !isWeekly && onUpdateMonthlyCertTarget ? (
                                      <input
                                        type="number"
                                        inputMode="numeric"
                                        min={0}
                                        step={1}
                                        onKeyDown={blockDecimalKeys}
                                        value={targetVal}
                                        onChange={(e) =>
                                          onUpdateMonthlyCertTarget(
                                            unit.monthId,
                                            ct,
                                            sp.id,
                                            sanitizeNonNegativeInt(
                                              e.target.value.replace(/[^\d]/g, '')
                                            )
                                          )
                                        }
                                        className="w-16 text-right rounded border border-slate-400 bg-white px-1.5 py-0.5 text-xs text-slate-900"
                                      />
                                    ) : (
                                      targetVal
                                    )}
                                  </td>
                                );
                              })}
                            </>
                          ) : (
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                              {myTarget}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                  <td colSpan={2} className="py-3 px-4 border border-slate-900">
                    ጠቅላላ የኩነት ዕቅድ ({quarterLabel})
                  </td>
                  {isLeader ? (
                    <>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                        {certServiceSummaryTotals.woredaPlan.toLocaleString()}
                      </td>
                      {certServiceSpecialists.map((sp) => (
                        <td
                          key={sp.id}
                          className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums"
                        >
                          {(certServiceSummaryTotals.bySpPlan[sp.id] ?? 0).toLocaleString()}
                        </td>
                      ))}
                    </>
                  ) : (
                    <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                      {(certServiceSummaryTotals.bySpPlan[activeSpecialistId] ?? 0).toLocaleString()}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse border border-slate-900">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                  <th className="py-3 px-4 border border-slate-900">
                    {isWeekly ? 'ሳምንት' : 'ወር'}
                  </th>
                  <th className="py-3 px-4 border border-slate-900">የኩነት ዓይነት</th>
                  <th className="py-3 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                    {isWeekly ? 'የሳምንቱ ድምር ዕቅድ' : 'የወሩ ድምር ዕቅድ'}
                  </th>
                  {DATA_INTAKE_STAGES.map((st) => (
                    <th
                      key={st}
                      className="py-3 px-4 border border-slate-900 text-right whitespace-nowrap"
                    >
                      {DATA_INTAKE_STAGE_LABELS[st]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {periodUnits.map((unit) => {
                  return (
                    <Fragment key={`plan-di-${unit.key}`}>
                      {DATA_INTAKE_EVENT_ORDER.map((cat, idx) => {
                        const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                        const rowSum = DATA_INTAKE_STAGES.reduce(
                          (s, st) => s + getPeriodDataIntakeTarget(unit, cat, st),
                          0
                        );

                        return (
                          <tr
                            key={`plan-${unit.key}-${cat}`}
                            className={`${catStyle.subCellBg} ${catStyle.rowHover} ${
                              idx === DATA_INTAKE_EVENT_ORDER.length - 1
                                ? 'border-b-2 border-slate-900'
                                : ''
                            }`}
                          >
                            {idx === 0 && (
                              <td
                                rowSpan={DATA_INTAKE_EVENT_ORDER.length}
                                className="py-3 px-4 border border-slate-900 font-bold text-slate-900 align-top bg-slate-50 whitespace-nowrap"
                              >
                                <div>{unit.title}</div>
                                {unit.subtitle && (
                                  <div className="text-[11px] font-normal text-slate-600 mt-0.5 tabular-nums">
                                    {unit.subtitle}
                                  </div>
                                )}
                              </td>
                            )}
                            <td className={`py-2.5 px-4 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}>
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                                  aria-hidden="true"
                                />
                                <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                              </span>
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                              {rowSum.toLocaleString()}
                            </td>
                            {DATA_INTAKE_STAGES.map((st) => {
                              const targetVal = getPeriodDataIntakeTarget(unit, cat, st);
                              return (
                                <td
                                  key={st}
                                  className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-900 font-semibold"
                                >
                                  {targetVal.toLocaleString()}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                  <td colSpan={2} className="py-3 px-4 border border-slate-900">
                    ጠቅላላ የዕቅድ ድምር ({quarterLabel})
                  </td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                    {dataIntakeSummaryTotals.totalPlan.toLocaleString()}
                  </td>
                  {DATA_INTAKE_STAGES.map((st) => (
                    <td
                      key={st}
                      className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums"
                    >
                      {dataIntakeSummaryTotals.planByStage[st].toLocaleString()}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <PrintSignatureFooter
          teamLeaderName={officeSettings.teamLeaderName}
          specialistName={
            isLeader
              ? ''
              : activeSpecialist?.fullName.trim()
                ? `${activeSpecialist.codeLabel} (${activeSpecialist.fullName})`
                : activeSpecialist?.codeLabel ?? ''
          }
        />
      </section>

      {/* =================================================================== */}
      {/* TABLE 2: SEPARATE MONTHLY ACHIEVEMENT & COMPARISON TABLE (ክንውን)   */}
      {/* =================================================================== */}
      {!hideExecutionTable && (
      <section
        ref={executionPrintRef}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden print-full"
      >
        <div className="hidden print:flex items-center justify-between gap-4 px-5 py-3 border-b-2 border-slate-800">
          <div className="flex items-center gap-3">
            <CrrsaLogo className="w-9 h-9 shrink-0" />
            <div>
              <div className="text-sm font-bold text-slate-900">{officeSettings.officeName}</div>
              <div className="text-[11px] text-slate-700">
                {officeSettings.teamName} · {officeSettings.fiscalYear} በጀት ዓመት · {quarterLabel}
              </div>
            </div>
          </div>
          <div className="text-right text-xs font-bold text-[#0E3A53]">
            {effectiveSection === 'events'
              ? `የኩነት ምዝገባ ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ክንውን እና ንጽጽር`
              : effectiveSection === 'cert_services'
                ? `የሲቪል ማስረጃ አገልግሎት ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ክንውን`
                : `የመረጃ ቅበላና አቅርቦት ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ክንውን`}
          </div>
        </div>

        <div className="px-5 py-4 bg-slate-50/90 border-b-2 border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
              {effectiveSection === 'events'
                ? `2. የኩነት ምዝገባ ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ክንውን ሰንጠረዥ`
                : effectiveSection === 'cert_services'
                  ? `2. የኩነት ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ክንውን ሰንጠረዥ`
                  : `2. የመረጃ ቅበላና አቅርቦት ባለሙያ ${isWeekly ? 'ሳምንታዊ' : 'ወርሃዊ'} ክንውን ሰንጠረዥ`}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 no-print">
              {isWeekly
                ? `በ${selectedWeekMonthName} በየሳምንቱ የተመዘገበ ክንውን፣ ቀሪ እና አፈጻጸም (%) (ራሱን የቻለ የክንውን ሰንጠረዥ)`
                : 'በየወሩ የተመዘገበ ክንውን፣ ቀሪ እና አፈጻጸም (%) (ራሱን የቻለ የክንውን ሰንጠረዥ)'}
            </p>
          </div>
          <button
            type="button"
            onClick={handlePrintExecution}
            className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Printer className="w-3.5 h-3.5 text-[#0E3A53]" />
            <span>ክንውን አትም / Print</span>
          </button>
        </div>

        {effectiveSection === 'events' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse border border-slate-900">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                  <th className="py-3 px-4 border border-slate-900">
                    {isWeekly ? 'ሳምንት' : 'ወር'}
                  </th>
                  <th className="py-3 px-4 border border-slate-900">የኩነት ዝርዝር</th>
                  <th className="py-3 px-4 border border-slate-900">የኩነቱ አይነት</th>
                  {isLeader ? (
                    <>
                      <th className="py-3 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        {isWeekly ? 'ሳምንታዊ ክንውን' : 'ወርሃዊ ክንውን'}
                      </th>
                      <th className="py-3 px-4 border border-slate-900 text-right">ቀሪ</th>
                      <th className="py-3 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                      {eventSpecialists.map((sp) => (
                        <th
                          key={sp.id}
                          className="py-3 px-4 border border-slate-900 text-right"
                        >
                          {sp.fullName.trim()
                            ? `${sp.codeLabel} (${sp.fullName})`
                            : sp.codeLabel}
                        </th>
                      ))}
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        የተመዘገበ ክንውን
                      </th>
                      <th className="py-3 px-4 border border-slate-900 text-right">ቀሪ</th>
                      <th className="py-3 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {periodUnits.map((unit) => {
                  const totalUnitRows = visibleEventCats.reduce(
                    (acc, c) => acc + timingsForSpec(c).length,
                    0
                  );

                  return (
                    <Fragment key={`exec-${unit.key}`}>
                      {visibleEventCats.map((cat, catIdx) => {
                        const rowTimings = timingsForSpec(cat);
                        const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                        const catTotalAchieved = rowTimings.reduce((s, t) => {
                          const scope = isLeader ? 'all' : activeSpecialistId;
                          return s + getEventAchieved(unit.monthId, scope, cat, t, unit.week);
                        }, 0);

                        return rowTimings.map((timing, tIdx) => {
                          const woredaTarget = getPeriodEventTarget(unit, cat, timing, 'woreda');
                          const actAll = getEventAchieved(unit.monthId, 'all', cat, timing, unit.week);
                          const remainingAll = Math.max(0, woredaTarget - actAll);

                          const myTarget = !isLeader
                            ? getPeriodEventTarget(unit, cat, timing, activeSpecialistId)
                            : 0;
                          const myAchieved = !isLeader
                            ? getEventAchieved(
                                unit.monthId,
                                activeSpecialistId,
                                cat,
                                timing,
                                unit.week
                              )
                            : 0;
                          const myPct =
                            myTarget > 0
                              ? Math.round((myAchieved / myTarget) * 1000) / 10
                              : myAchieved > 0
                                ? 100
                                : 0;

                          return (
                            <tr
                              key={`exec-${unit.key}-${cat}-${timing}`}
                              className={`${catStyle.subCellBg} ${catStyle.rowHover} ${
                                catIdx === visibleEventCats.length - 1 &&
                                tIdx === rowTimings.length - 1
                                  ? 'border-b-2 border-slate-900'
                                  : ''
                              }`}
                            >
                              {catIdx === 0 && tIdx === 0 && (
                                <td
                                  rowSpan={totalUnitRows}
                                  className="py-3 px-4 border border-slate-900 font-bold text-slate-900 align-top bg-slate-50 whitespace-nowrap"
                                >
                                  <div>{unit.title}</div>
                                  {unit.subtitle && (
                                    <div className="text-[11px] font-normal text-slate-600 mt-0.5 tabular-nums">
                                      {unit.subtitle}
                                    </div>
                                  )}
                                </td>
                              )}
                              {tIdx === 0 && (
                                <td
                                  rowSpan={rowTimings.length}
                                  className={`py-3 px-4 border border-slate-900 font-bold align-top whitespace-nowrap ${catStyle.cellBg}`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                                      aria-hidden="true"
                                    />
                                    <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                                  </div>
                                  <div className="text-[11px] text-[#0E3A53] font-mono tabular-nums mt-0.5 pl-4">
                                    ክንውን: {catTotalAchieved}
                                  </div>
                                </td>
                              )}
                              <td className="py-2 px-4 border border-slate-900 text-slate-900 whitespace-nowrap">
                                {TIMING_STATUS_LABELS[timing]}
                              </td>

                              {isLeader ? (
                                <>
                                  <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                                    {actAll}
                                  </td>
                                  <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                                    {remainingAll}
                                  </td>
                                  <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800 font-medium">
                                    {woredaTarget === 0 && actAll === 0
                                      ? '—'
                                      : `${
                                          woredaTarget > 0
                                            ? Math.round((actAll / woredaTarget) * 1000) / 10
                                            : 100
                                        }%`}
                                  </td>
                                  {eventSpecialists.map((sp) => {
                                    const eligible = isSpecialistEligibleForEvent(
                                      sp,
                                      cat,
                                      timing
                                    );
                                    const achievedVal = getEventAchieved(
                                      unit.monthId,
                                      sp.id,
                                      cat,
                                      timing,
                                      unit.week
                                    );
                                    return (
                                      <td
                                        key={sp.id}
                                        className={`py-2 px-4 border border-slate-900 text-right font-mono tabular-nums ${
                                          !eligible
                                            ? 'bg-slate-200/70 text-slate-400'
                                            : achievedVal > 0
                                              ? 'text-[#0E3A53] font-bold'
                                              : 'text-slate-700'
                                        }`}
                                      >
                                        {!eligible ? '—' : achievedVal}
                                      </td>
                                    );
                                  })}
                                </>
                              ) : (
                                <>
                                  <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                                    {myAchieved}
                                  </td>
                                  <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                                    {Math.max(0, myTarget - myAchieved)}
                                  </td>
                                  <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800 font-medium">
                                    {myTarget === 0 && myAchieved === 0 ? '—' : `${myPct}%`}
                                  </td>
                                </>
                              )}
                            </tr>
                          );
                        });
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                  <td colSpan={3} className="py-3 px-4 border border-slate-900">
                    ጠቅላላ ክንውን ({quarterLabel})
                  </td>
                  {isLeader ? (
                    <>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                        {eventSummaryTotals.woredaAchieved.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                        {Math.max(
                          0,
                          eventSummaryTotals.woredaPlan - eventSummaryTotals.woredaAchieved
                        ).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                        {eventSummaryTotals.woredaPlan > 0
                          ? `${
                              Math.round(
                                (eventSummaryTotals.woredaAchieved /
                                  eventSummaryTotals.woredaPlan) *
                                  1000
                              ) / 10
                            }%`
                          : '—'}
                      </td>
                      {eventSpecialists.map((sp) => (
                        <td
                          key={sp.id}
                          className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums"
                        >
                          {(eventSummaryTotals.bySpAchieved[sp.id] ?? 0).toLocaleString()}
                        </td>
                      ))}
                    </>
                  ) : (
                    <>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                        {(
                          eventSummaryTotals.bySpAchieved[activeSpecialistId] ?? 0
                        ).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                        {Math.max(
                          0,
                          (eventSummaryTotals.bySpPlan[activeSpecialistId] ?? 0) -
                            (eventSummaryTotals.bySpAchieved[activeSpecialistId] ?? 0)
                        ).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                        {(eventSummaryTotals.bySpPlan[activeSpecialistId] ?? 0) > 0
                          ? `${
                              Math.round(
                                ((eventSummaryTotals.bySpAchieved[activeSpecialistId] ?? 0) /
                                  (eventSummaryTotals.bySpPlan[activeSpecialistId] ?? 1)) *
                                  1000
                              ) / 10
                            }%`
                          : '—'}
                      </td>
                    </>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        ) : effectiveSection === 'cert_services' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse border border-slate-900">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                  <th className="py-3 px-4 border border-slate-900">
                    {isWeekly ? 'ሳምንት' : 'ወር'}
                  </th>
                  <th className="py-3 px-4 border border-slate-900">የማስረጃ አገልግሎት</th>
                  {isLeader ? (
                    <>
                      <th className="py-3 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        {isWeekly ? 'ሳምንታዊ ክንውን' : 'ወርሃዊ ክንውን'}
                      </th>
                      <th className="py-3 px-4 border border-slate-900 text-right">ቀሪ</th>
                      <th className="py-3 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                      {certServiceSpecialists.map((sp) => (
                        <th
                          key={sp.id}
                          className="py-3 px-4 border border-slate-900 text-right"
                        >
                          {sp.fullName.trim()
                            ? `${sp.codeLabel} (${sp.fullName})`
                            : sp.codeLabel}
                        </th>
                      ))}
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        የተመዘገበ ክንውን
                      </th>
                      <th className="py-3 px-4 border border-slate-900 text-right">ቀሪ</th>
                      <th className="py-3 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {periodUnits.map((unit) => (
                  <Fragment key={`exec-cert-${unit.key}`}>
                    {visibleCertTypes.map((ct, ctIdx) => {
                      const woredaTarget = getPeriodCertServiceTarget(unit, ct, 'woreda');
                      const actAll = getCertServiceAchieved(unit.monthId, 'all', ct, unit.week);
                      const remainingAll = Math.max(0, woredaTarget - actAll);
                      const myTarget = !isLeader
                        ? getPeriodCertServiceTarget(unit, ct, activeSpecialistId)
                        : 0;
                      const myAchieved = !isLeader
                        ? getCertServiceAchieved(unit.monthId, activeSpecialistId, ct, unit.week)
                        : 0;
                      const myPct =
                        myTarget > 0
                          ? Math.round((myAchieved / myTarget) * 1000) / 10
                          : myAchieved > 0
                            ? 100
                            : 0;

                      return (
                        <tr
                          key={`exec-cert-${unit.key}-${ct}`}
                          className={`bg-amber-50/40 hover:bg-amber-100/50 ${
                            ctIdx === visibleCertTypes.length - 1
                              ? 'border-b-2 border-slate-900'
                              : ''
                          }`}
                        >
                          {ctIdx === 0 && (
                            <td
                              rowSpan={visibleCertTypes.length}
                              className="py-3 px-4 border border-slate-900 font-bold text-slate-900 align-top bg-slate-50 whitespace-nowrap"
                            >
                              <div>{unit.title}</div>
                              {unit.subtitle && (
                                <div className="text-[11px] font-normal text-slate-600 mt-0.5 tabular-nums">
                                  {unit.subtitle}
                                </div>
                              )}
                            </td>
                          )}
                          <td className="py-2.5 px-4 border border-slate-900 font-bold bg-amber-100/60 text-amber-950 whitespace-nowrap">
                            {CERTIFICATE_TYPE_LABELS[ct]}
                          </td>
                          {isLeader ? (
                            <>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                                {actAll}
                              </td>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                                {remainingAll}
                              </td>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800 font-medium">
                                {woredaTarget === 0 && actAll === 0
                                  ? '—'
                                  : `${
                                      woredaTarget > 0
                                        ? Math.round((actAll / woredaTarget) * 1000) / 10
                                        : 100
                                    }%`}
                              </td>
                              {certServiceSpecialists.map((sp) => {
                                const achievedVal = getCertServiceAchieved(
                                  unit.monthId,
                                  sp.id,
                                  ct,
                                  unit.week
                                );
                                return (
                                  <td
                                    key={sp.id}
                                    className={`py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums ${
                                      achievedVal > 0
                                        ? 'text-[#0E3A53] font-bold'
                                        : 'text-slate-700'
                                    }`}
                                  >
                                    {achievedVal}
                                  </td>
                                );
                              })}
                            </>
                          ) : (
                            <>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                                {myAchieved}
                              </td>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                                {Math.max(0, myTarget - myAchieved)}
                              </td>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800 font-medium">
                                {myTarget === 0 && myAchieved === 0 ? '—' : `${myPct}%`}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                  <td colSpan={2} className="py-3 px-4 border border-slate-900">
                    ጠቅላላ ክንውን ({quarterLabel})
                  </td>
                  {isLeader ? (
                    <>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                        {certServiceSummaryTotals.woredaAchieved.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                        {Math.max(
                          0,
                          certServiceSummaryTotals.woredaPlan -
                            certServiceSummaryTotals.woredaAchieved
                        ).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                        {certServiceSummaryTotals.woredaPlan > 0
                          ? `${
                              Math.round(
                                (certServiceSummaryTotals.woredaAchieved /
                                  certServiceSummaryTotals.woredaPlan) *
                                  1000
                              ) / 10
                            }%`
                          : '—'}
                      </td>
                      {certServiceSpecialists.map((sp) => (
                        <td
                          key={sp.id}
                          className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums"
                        >
                          {(certServiceSummaryTotals.bySpAchieved[sp.id] ?? 0).toLocaleString()}
                        </td>
                      ))}
                    </>
                  ) : (
                    <>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                        {(
                          certServiceSummaryTotals.bySpAchieved[activeSpecialistId] ?? 0
                        ).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                        {Math.max(
                          0,
                          (certServiceSummaryTotals.bySpPlan[activeSpecialistId] ?? 0) -
                            (certServiceSummaryTotals.bySpAchieved[activeSpecialistId] ?? 0)
                        ).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                        {(certServiceSummaryTotals.bySpPlan[activeSpecialistId] ?? 0) > 0
                          ? `${
                              Math.round(
                                ((certServiceSummaryTotals.bySpAchieved[activeSpecialistId] ?? 0) /
                                  (certServiceSummaryTotals.bySpPlan[activeSpecialistId] ?? 1)) *
                                  1000
                              ) / 10
                            }%`
                          : '—'}
                      </td>
                    </>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse border border-slate-900">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                  <th className="py-3 px-4 border border-slate-900">
                    {isWeekly ? 'ሳምንት' : 'ወር'}
                  </th>
                  <th className="py-3 px-4 border border-slate-900">የኩነት ዓይነት</th>
                  {DATA_INTAKE_STAGES.map((st) => (
                    <th
                      key={st}
                      className="py-3 px-4 border border-slate-900 text-right whitespace-nowrap"
                    >
                      {DATA_INTAKE_STAGE_LABELS[st]} (ክንውን)
                    </th>
                  ))}
                  <th className="py-3 px-4 border border-slate-900 text-right whitespace-nowrap bg-[#164b68] print:bg-slate-300">
                    ጠቅላላ ክንውን
                  </th>
                  <th className="py-3 px-4 border border-slate-900 text-right">ቀሪ</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {periodUnits.map((unit) => {
                  const scopeId = isLeader ? 'all' : activeSpecialistId;

                  return (
                    <Fragment key={`exec-di-${unit.key}`}>
                      {DATA_INTAKE_EVENT_ORDER.map((cat, idx) => {
                        const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                        const rowPlan = DATA_INTAKE_STAGES.reduce(
                          (s, st) => s + getPeriodDataIntakeTarget(unit, cat, st),
                          0
                        );
                        const rowAchieved = DATA_INTAKE_STAGES.reduce(
                          (s, st) =>
                            s + getDataIntakeAchieved(unit.monthId, scopeId, cat, st, unit.week),
                          0
                        );
                        const rowRemaining = Math.max(0, rowPlan - rowAchieved);
                        const rowPct =
                          rowPlan > 0
                            ? Math.round((rowAchieved / rowPlan) * 1000) / 10
                            : rowAchieved > 0
                              ? 100
                              : 0;

                        return (
                          <tr
                            key={`exec-${unit.key}-${cat}`}
                            className={`${catStyle.subCellBg} ${catStyle.rowHover} ${
                              idx === DATA_INTAKE_EVENT_ORDER.length - 1
                                ? 'border-b-2 border-slate-900'
                                : ''
                            }`}
                          >
                            {idx === 0 && (
                              <td
                                rowSpan={DATA_INTAKE_EVENT_ORDER.length}
                                className="py-3 px-4 border border-slate-900 font-bold text-slate-900 align-top bg-slate-50 whitespace-nowrap"
                              >
                                <div>{unit.title}</div>
                                {unit.subtitle && (
                                  <div className="text-[11px] font-normal text-slate-600 mt-0.5 tabular-nums">
                                    {unit.subtitle}
                                  </div>
                                )}
                              </td>
                            )}
                            <td className={`py-2.5 px-4 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}>
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                                  aria-hidden="true"
                                />
                                <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                              </span>
                            </td>
                            {DATA_INTAKE_STAGES.map((st) => {
                              const stAch = getDataIntakeAchieved(
                                unit.monthId,
                                scopeId,
                                cat,
                                st,
                                unit.week
                              );
                              return (
                                <td
                                  key={st}
                                  className={`py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums ${
                                    stAch > 0 ? 'text-[#0E3A53] font-bold' : 'text-slate-700'
                                  }`}
                                >
                                  {stAch}
                                </td>
                              );
                            })}
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                              {rowAchieved}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                              {rowRemaining}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800 font-medium">
                              {rowPlan === 0 && rowAchieved === 0 ? '—' : `${rowPct}%`}
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                  <td colSpan={2} className="py-3 px-4 border border-slate-900">
                    ጠቅላላ ክንውን ({quarterLabel})
                  </td>
                  {DATA_INTAKE_STAGES.map((st) => (
                    <td
                      key={st}
                      className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums"
                    >
                      {dataIntakeSummaryTotals.achievedByStage[st].toLocaleString()}
                    </td>
                  ))}
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                    {dataIntakeSummaryTotals.totalAchieved.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                    {Math.max(
                      0,
                      dataIntakeSummaryTotals.totalPlan - dataIntakeSummaryTotals.totalAchieved
                    ).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                    {dataIntakeSummaryTotals.totalPlan > 0
                      ? `${
                          Math.round(
                            (dataIntakeSummaryTotals.totalAchieved /
                              dataIntakeSummaryTotals.totalPlan) *
                              1000
                          ) / 10
                        }%`
                      : '—'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <PrintSignatureFooter
          teamLeaderName={officeSettings.teamLeaderName}
          specialistName={
            isLeader
              ? ''
              : activeSpecialist?.fullName.trim()
                ? `${activeSpecialist.codeLabel} (${activeSpecialist.fullName})`
                : activeSpecialist?.codeLabel ?? ''
          }
        />
      </section>
      )}

      <PrintFallbackModal
        payload={printFallback}
        onClose={() => setPrintFallback(null)}
      />
    </div>
  );
}
