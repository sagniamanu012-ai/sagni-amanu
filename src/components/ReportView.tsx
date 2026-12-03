import {
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Layers,
  Printer,
  Send,
  Users,
} from 'lucide-react';
import { Fragment, ReactNode, useMemo, useRef, useState } from 'react';
import {
  CERTIFICATE_TYPE_LABELS,
  DATA_INTAKE_EVENT_ORDER,
  DATA_INTAKE_STAGES,
  DATA_INTAKE_STAGE_LABELS,
  DEFAULT_MONTHLY_CERTIFICATE_TARGETS,
  ETHIOPIAN_MONTHS,
  EVENT_CATEGORY_CELL_STYLES,
  EVENT_CATEGORY_LABELS,
  OFFICIAL_ANNUAL_CERTIFICATE_TARGETS,
  QUARTERS,
  TIMING_STATUS_LABELS,
  getQuarterByMonth,
  getRecordActualMinutesPerUnit,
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

interface ReportViewProps {
  activeRole: UserRole;
  activeSpecialistId: SpecialistId;
  officeSettings: OfficeSettings;
  specialists: SpecialistProfile[];
  records: RegistrationRecord[];
  dataIntakeRecords: DataIntakeRecord[];
  dataIntakeMonthlyPlan: DataIntakeMonthlyPlan;
  annualEvents: AnnualEventTargets;
  annualCerts?: AnnualCertificateTargets;
  monthlyEvents: MonthlyEventTargets[];
  monthlyCerts?: MonthlyCertificateTargets[];
}

type ReportPeriodType = 'daily' | 'weekly' | 'monthly' | 'quarter' | 'annual';
type ReportWorkFilter = 'all' | 'events' | 'cert_services' | 'intake';

const CERT_TYPES: CertificateType[] = ['correction', 'renewal', 'copy', 'verification'];

const EVENT_CATS: EventCategory[] = ['birth', 'death', 'marriage', 'divorce', 'adoption'];
const TIMINGS: TimingStatus[] = ['timely', 'late', 'overdue'];

function IndividualReportCard({
  title,
  printTitle,
  icon,
  summarySlot,
  recipientTitle,
  officeSettings,
  periodLabel,
  reportDateLabel,
  senderLabel,
  receiverLabel,
  teamLeaderName,
  specialistNameForFooter,
  onTriggerPrint,
  children,
}: {
  title: string;
  printTitle: string;
  icon?: ReactNode;
  summarySlot?: ReactNode;
  recipientTitle: string;
  officeSettings: OfficeSettings;
  periodLabel: string;
  reportDateLabel: string;
  senderLabel: string;
  receiverLabel: string;
  teamLeaderName: string;
  specialistNameForFooter: string;
  onTriggerPrint: (el: HTMLElement | null, docTitle: string) => void;
  children: ReactNode;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={cardRef}
      className="crrsa-individual-card border border-slate-300 rounded-xl overflow-hidden bg-white print-full"
    >
      {/* Individual Print-Only Masthead (Hidden on screen & hidden during full-report print) */}
      <div className="hidden crrsa-card-print-only-flex flex-col gap-3 p-5 border-b-2 border-slate-900 bg-white">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CrrsaLogo className="w-11 h-11 shrink-0" />
            <div>
              <div className="text-xs font-bold text-[#0E3A53] uppercase tracking-wide">
                {recipientTitle}
              </div>
              <div className="text-base font-extrabold text-slate-900">
                {officeSettings.officeName}
              </div>
              <div className="text-xs text-slate-600">
                {officeSettings.teamName} · {periodLabel} · የተዘጋጀበት ቀን፡ {reportDateLabel}
              </div>
            </div>
          </div>
          <div className="text-right text-xs font-extrabold text-[#0E3A53] max-w-xs">
            {title}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-300 text-xs">
          <div>
            <span className="font-semibold text-slate-600">ላኪ፡ </span>
            <span className="font-bold text-slate-900">{senderLabel}</span>
          </div>
          <div>
            <span className="font-semibold text-slate-600">ተቀባይ፡ </span>
            <span className="font-bold text-slate-900">{receiverLabel}</span>
          </div>
        </div>
      </div>

      {/* Card Header */}
      <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {icon ?? <FileSpreadsheet className="w-4 h-4 text-[#0E3A53] shrink-0" />}
          <h4 className="text-sm sm:text-base font-extrabold text-[#0E3A53] truncate">
            {title}
          </h4>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {summarySlot}
          <button
            type="button"
            onClick={() => onTriggerPrint(cardRef.current, printTitle)}
            className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>አትም / Print</span>
          </button>
        </div>
      </div>

      {children}

      {/* Individual Print-Only Signature Footer (Hidden on screen & hidden during full-report print) */}
      <PrintSignatureFooter
        teamLeaderName={teamLeaderName}
        specialistName={specialistNameForFooter}
        dateLabel={reportDateLabel}
        className="hidden crrsa-card-print-only-grid"
      />
    </div>
  );
}

export function ReportView({
  activeRole,
  activeSpecialistId,
  officeSettings,
  specialists,
  records,
  dataIntakeRecords,
  annualEvents,
  annualCerts = OFFICIAL_ANNUAL_CERTIFICATE_TARGETS,
  monthlyEvents,
  monthlyCerts = DEFAULT_MONTHLY_CERTIFICATE_TARGETS,
}: ReportViewProps) {
  const isLeader = activeRole === 'team_leader';
  const parsedFiscalYear = Number.parseInt(officeSettings.fiscalYear, 10) || 2019;
  const todayEth = useMemo(() => getNearestWorkdayEthiopian(getTodayEthiopian()), []);
  const currentMonthId = useMemo(
    () => (todayEth.month === 13 ? 'nehase' : getMonthIdFromCalendarMonth(todayEth.month)),
    [todayEth]
  );

  const [periodType, setPeriodType] = useState<ReportPeriodType>('monthly');
  const [selectedDailyDate, setSelectedDailyDate] = useState<EthiopianDate>(todayEth);
  const [selectedMonthId, setSelectedMonthId] = useState<EthiopianMonthId>(currentMonthId);
  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(1);
  const [selectedQuarterId, setSelectedQuarterId] = useState<QuarterId>(() =>
    getQuarterByMonth(currentMonthId)
  );
  const [leaderSpecialistScope, setLeaderSpecialistScope] = useState<'all' | SpecialistId>(
    'all'
  );
  const [workFilter, setWorkFilter] = useState<ReportWorkFilter>('all');

  const [printFallback, setPrintFallback] = useState<PrintFallbackPayload | null>(null);

  const effectiveMonthlyEvents = useMemo(() => {
    if (monthlyEvents && monthlyEvents.length > 0) return monthlyEvents;
    return buildMonthlyPlansFromAnnual(annualEvents, annualCerts, specialists).monthlyEvents;
  }, [monthlyEvents, annualEvents, annualCerts, specialists]);

  const effectiveMonthlyCerts = useMemo(() => {
    if (monthlyCerts && monthlyCerts.length > 0) return monthlyCerts;
    return buildMonthlyPlansFromAnnual(annualEvents, annualCerts, specialists).monthlyCerts;
  }, [monthlyCerts, annualEvents, annualCerts, specialists]);

  const effectiveSpecialistScope: 'all' | SpecialistId = isLeader
    ? leaderSpecialistScope
    : activeSpecialistId;

  const selectedSpecialist =
    effectiveSpecialistScope === 'all'
      ? null
      : specialists.find((s) => s.id === effectiveSpecialistScope) ?? null;

  const selectedScope = selectedSpecialist
    ? getSpecialistServiceScope(selectedSpecialist)
    : null;

  const canShowEvents = useMemo(() => {
    if (workFilter === 'cert_services' || workFilter === 'intake') return false;
    if (effectiveSpecialistScope === 'all') return true;
    return isSpecialistEligibleForAnyEvent(selectedSpecialist);
  }, [workFilter, effectiveSpecialistScope, selectedSpecialist]);

  const canShowCertServices = useMemo(() => {
    if (workFilter === 'events' || workFilter === 'intake') return false;
    if (effectiveSpecialistScope === 'all') return true;
    return isSpecialistEligibleForCertServices(selectedSpecialist);
  }, [workFilter, effectiveSpecialistScope, selectedSpecialist]);

  const canShowIntake = useMemo(() => {
    if (workFilter === 'events' || workFilter === 'cert_services') return false;
    if (effectiveSpecialistScope === 'all') return true;
    return isSpecialistEligibleForDataIntake(selectedSpecialist);
  }, [workFilter, effectiveSpecialistScope, selectedSpecialist]);

  const weeksInMonth = useMemo(
    () => buildWeeksForEthiopianMonth(selectedMonthId, parsedFiscalYear),
    [selectedMonthId, parsedFiscalYear]
  );

  const activeWeek = useMemo(
    () => weeksInMonth.find((w) => w.weekNum === selectedWeekNum) ?? weeksInMonth[0] ?? null,
    [weeksInMonth, selectedWeekNum]
  );

  const activeMonthIds = useMemo<EthiopianMonthId[]>(() => {
    if (periodType === 'annual') return ETHIOPIAN_MONTHS.map((m) => m.id);
    if (periodType === 'quarter') {
      return QUARTERS.find((q) => q.id === selectedQuarterId)?.months ?? [];
    }
    return [selectedMonthId];
  }, [periodType, selectedQuarterId, selectedMonthId]);

  const periodLabel = useMemo(() => {
    if (periodType === 'daily') {
      return `ዕለታዊ ሪፖርት (${formatEthiopianDate(selectedDailyDate)})`;
    }
    if (periodType === 'annual') return `ዓመታዊ ሪፖርት (${officeSettings.fiscalYear} ዓ/ም)`;
    if (periodType === 'quarter') {
      const q = QUARTERS.find((item) => item.id === selectedQuarterId);
      return `${q?.label ?? ''} ሪፖርት (${officeSettings.fiscalYear} ዓ/ም)`;
    }
    const mName = ETHIOPIAN_MONTHS.find((m) => m.id === selectedMonthId)?.name ?? '';
    if (periodType === 'monthly') {
      return `የ${mName} ወር ሪፖርት (${officeSettings.fiscalYear} ዓ/ም)`;
    }
    return activeWeek
      ? `የ${mName} · ${activeWeek.label} (${activeWeek.dateRange}) ሳምንታዊ ሪፖርት`
      : `የ${mName} ሳምንታዊ ሪፖርት`;
  }, [
    periodType,
    selectedDailyDate,
    officeSettings.fiscalYear,
    selectedQuarterId,
    selectedMonthId,
    activeWeek,
  ]);

  const targetScopeKey: 'woreda' | SpecialistId =
    effectiveSpecialistScope === 'all' ? 'woreda' : effectiveSpecialistScope;

  const isSelectedTimelyBirth =
    selectedScope === 'timely_birth' || selectedScope === 'timely_birth_both';

  const visibleEventCats = useMemo(() => {
    if (isSelectedTimelyBirth) return ['birth'] as EventCategory[];
    return EVENT_CATS;
  }, [isSelectedTimelyBirth]);

  const timingsForCat = (cat: EventCategory): TimingStatus[] =>
    isSelectedTimelyBirth && cat === 'birth' ? ['timely'] : TIMINGS;

  const matchesRecordPeriod = (r: {
    monthId: EthiopianMonthId;
    ethDate?: { year: number; month: number; day: number };
    dateEC: string;
  }) => {
    if (periodType === 'daily') {
      return recordMatchesEthiopianDate(r, selectedDailyDate);
    }
    if (periodType === 'weekly') {
      if (r.monthId !== selectedMonthId) return false;
      return activeWeek ? recordMatchesWeek(r, activeWeek) : true;
    }
    return activeMonthIds.includes(r.monthId);
  };

  const getEventTargetForPeriod = (cat: EventCategory, timing: TimingStatus): number => {
    if (periodType === 'daily') {
      return computeDailyEventTarget(
        effectiveMonthlyEvents,
        specialists,
        cat,
        timing,
        targetScopeKey,
        selectedDailyDate
      );
    }
    if (periodType === 'annual' && !isSelectedTimelyBirth) {
      return annualEvents[cat]?.[timing]?.[targetScopeKey] ?? 0;
    }
    if (periodType === 'annual' && targetScopeKey !== 'woreda') {
      return annualEvents[cat]?.[timing]?.[targetScopeKey] ?? 0;
    }
    if (periodType === 'weekly') {
      if (!activeWeek) return 0;
      const mRow = effectiveMonthlyEvents.find((m) => m.monthId === selectedMonthId);
      if (!mRow) return 0;
      if (targetScopeKey === 'woreda') {
        return specialists.reduce((sum, sp) => {
          if (!isSpecialistEligibleForEvent(sp, cat, timing)) return sum;
          return (
            sum +
            computeWeekPlanFromMonthlyTarget(mRow[cat][timing][sp.id] ?? 0, activeWeek)
          );
        }, 0);
      }
      return computeWeekPlanFromMonthlyTarget(
        mRow[cat][timing][targetScopeKey] ?? 0,
        activeWeek
      );
    }
    return activeMonthIds.reduce((sum, mId) => {
      const mRow = effectiveMonthlyEvents.find((m) => m.monthId === mId);
      return sum + (mRow?.[cat]?.[timing]?.[targetScopeKey] ?? 0);
    }, 0);
  };

  const getIntakeTargetForPeriod = (cat: EventCategory, stage: DataIntakeStage): number => {
    return getDynamicIntakeStagePlan(records, cat, stage, matchesRecordPeriod);
  };

  const getCertServiceTargetForPeriod = (
    ct: CertificateType,
    scopeKey: 'woreda' | SpecialistId = targetScopeKey
  ): number => {
    if (periodType === 'daily') {
      if (selectedDailyDate.month === 13) return 0;
      const mId = getMonthIdFromCalendarMonth(selectedDailyDate.month);
      const mRow = effectiveMonthlyCerts.find((m) => m.monthId === mId);
      if (!mRow) return 0;
      const { index, totalWorkdays } = getWorkdayIndexInMonth(selectedDailyDate);
      if (scopeKey === 'woreda') {
        return specialists.reduce((sum, sp) => {
          if (!isSpecialistEligibleForCertServices(sp)) return sum;
          return (
            sum +
            distributeMonthlyToWorkday(mRow[ct]?.[sp.id] ?? 0, totalWorkdays, index)
          );
        }, 0);
      }
      const spObj = specialists.find((s) => s.id === scopeKey);
      if (!isSpecialistEligibleForCertServices(spObj)) return 0;
      return distributeMonthlyToWorkday(mRow[ct]?.[scopeKey] ?? 0, totalWorkdays, index);
    }
    if (periodType === 'annual') {
      if (scopeKey === 'woreda') {
        return annualCerts[ct]?.woreda ?? 0;
      }
      const spObj = specialists.find((s) => s.id === scopeKey);
      if (!isSpecialistEligibleForCertServices(spObj)) return 0;
      return annualCerts[ct]?.[scopeKey] ?? 0;
    }
    if (periodType === 'weekly') {
      if (!activeWeek) return 0;
      const mRow = effectiveMonthlyCerts.find((m) => m.monthId === selectedMonthId);
      if (!mRow) return 0;
      if (scopeKey === 'woreda') {
        return specialists.reduce((sum, sp) => {
          if (!isSpecialistEligibleForCertServices(sp)) return sum;
          return (
            sum +
            computeWeekPlanFromMonthlyTarget(mRow[ct]?.[sp.id] ?? 0, activeWeek)
          );
        }, 0);
      }
      const spObj = specialists.find((s) => s.id === scopeKey);
      if (!isSpecialistEligibleForCertServices(spObj)) return 0;
      return computeWeekPlanFromMonthlyTarget(mRow[ct]?.[scopeKey] ?? 0, activeWeek);
    }
    if (scopeKey === 'woreda') {
      return activeMonthIds.reduce((sum, mId) => {
        const mRow = effectiveMonthlyCerts.find((m) => m.monthId === mId);
        return (
          sum +
          specialists.reduce((spSum, sp) => {
            if (!isSpecialistEligibleForCertServices(sp)) return spSum;
            return spSum + (mRow?.[ct]?.[sp.id] ?? 0);
          }, 0)
        );
      }, 0);
    }
    const spObj = specialists.find((s) => s.id === scopeKey);
    if (!isSpecialistEligibleForCertServices(spObj)) return 0;
    return activeMonthIds.reduce((sum, mId) => {
      const mRow = effectiveMonthlyCerts.find((m) => m.monthId === mId);
      return sum + (mRow?.[ct]?.[scopeKey] ?? 0);
    }, 0);
  };

  // Civil Registration report rows
  const eventReportRows = useMemo(() => {
    if (!canShowEvents) return [];
    const rows: {
      cat: EventCategory;
      timing: TimingStatus;
      plan: number;
      achieved: number;
      newCount: number;
      correctionCount: number;
      copyCount: number;
      renewalCount: number;
      remaining: number;
      pct: number;
    }[] = [];

    for (const cat of visibleEventCats) {
      for (const timing of timingsForCat(cat)) {
        const plan = getEventTargetForPeriod(cat, timing);
        const matching = records.filter(
          (r) =>
            r.kind === 'event' &&
            r.eventCategory === cat &&
            r.timingStatus === timing &&
            (effectiveSpecialistScope === 'all' || r.specialistId === effectiveSpecialistScope) &&
            matchesRecordPeriod(r)
        );
        const achieved = matching.reduce((s, r) => s + r.quantity, 0);
        const newCount = matching
          .filter((r) => !r.eventRegistrationType || r.eventRegistrationType === 'new')
          .reduce((s, r) => s + r.quantity, 0);
        const correctionCount = matching
          .filter((r) => r.eventRegistrationType === 'correction')
          .reduce((s, r) => s + r.quantity, 0);
        const copyCount = matching
          .filter((r) => r.eventRegistrationType === 'copy')
          .reduce((s, r) => s + r.quantity, 0);
        const renewalCount = matching
          .filter((r) => r.eventRegistrationType === 'renewal')
          .reduce((s, r) => s + r.quantity, 0);

        const remaining = Math.max(0, plan - achieved);
        const pct = plan > 0 ? Math.round((achieved / plan) * 1000) / 10 : achieved > 0 ? 100 : 0;

        rows.push({
          cat,
          timing,
          plan,
          achieved,
          newCount,
          correctionCount,
          copyCount,
          renewalCount,
          remaining,
          pct,
        });
      }
    }
    return rows;
  }, [
    canShowEvents,
    visibleEventCats,
    selectedScope,
    records,
    effectiveSpecialistScope,
    periodType,
    selectedDailyDate,
    selectedMonthId,
    activeWeek,
    activeMonthIds,
    annualEvents,
    effectiveMonthlyEvents,
    specialists,
  ]);

  const eventTotals = useMemo(() => {
    const plan = eventReportRows.reduce((s, r) => s + r.plan, 0);
    const achieved = eventReportRows.reduce((s, r) => s + r.achieved, 0);
    const newCount = eventReportRows.reduce((s, r) => s + r.newCount, 0);
    const correctionCount = eventReportRows.reduce((s, r) => s + r.correctionCount, 0);
    const copyCount = eventReportRows.reduce((s, r) => s + r.copyCount, 0);
    const renewalCount = eventReportRows.reduce((s, r) => s + r.renewalCount, 0);
    const remaining = Math.max(0, plan - achieved);
    const pct = plan > 0 ? Math.round((achieved / plan) * 1000) / 10 : achieved > 0 ? 100 : 0;
    return {
      plan,
      achieved,
      newCount,
      correctionCount,
      copyCount,
      renewalCount,
      remaining,
      pct,
    };
  }, [eventReportRows]);

  // Timely Events Only rows (ወቅታዊ ኩነት ብቻ)
  const timelyOnlyRows = useMemo(
    () => eventReportRows.filter((r) => r.timing === 'timely'),
    [eventReportRows]
  );

  const timelyOnlyTotals = useMemo(() => {
    const plan = timelyOnlyRows.reduce((s, r) => s + r.plan, 0);
    const achieved = timelyOnlyRows.reduce((s, r) => s + r.achieved, 0);
    const newCount = timelyOnlyRows.reduce((s, r) => s + r.newCount, 0);
    const correctionCount = timelyOnlyRows.reduce((s, r) => s + r.correctionCount, 0);
    const copyCount = timelyOnlyRows.reduce((s, r) => s + r.copyCount, 0);
    const renewalCount = timelyOnlyRows.reduce((s, r) => s + r.renewalCount, 0);
    const remaining = Math.max(0, plan - achieved);
    const pct = plan > 0 ? Math.round((achieved / plan) * 1000) / 10 : achieved > 0 ? 100 : 0;
    return {
      plan,
      achieved,
      newCount,
      correctionCount,
      copyCount,
      renewalCount,
      remaining,
      pct,
    };
  }, [timelyOnlyRows]);

  // Data Intake & Supply report rows
  const intakeReportRows = useMemo(() => {
    if (!canShowIntake) return [];
    return DATA_INTAKE_EVENT_ORDER.map((cat) => {
      const stagePlans: Record<DataIntakeStage, number> = {
        received: getIntakeTargetForPeriod(cat, 'received'),
        verified: getIntakeTargetForPeriod(cat, 'verified'),
        organized: getIntakeTargetForPeriod(cat, 'organized'),
        returned: getIntakeTargetForPeriod(cat, 'returned'),
      };
      const stageAchieved: Record<DataIntakeStage, number> = {
        received: 0,
        verified: 0,
        organized: 0,
        returned: 0,
      };
      let male = 0;
      let female = 0;

      for (const st of DATA_INTAKE_STAGES) {
        const stats = getFilteredIntakeStats(
          records,
          dataIntakeRecords,
          effectiveSpecialistScope,
          cat,
          st,
          matchesRecordPeriod,
          matchesRecordPeriod
        );
        stageAchieved[st] = stats.achieved;
        male += stats.male;
        female += stats.female;
      }

      const reasons = Array.from(
        new Set(
          dataIntakeRecords
            .filter(
              (r) =>
                (effectiveSpecialistScope === 'all' ||
                  r.specialistId === effectiveSpecialistScope) &&
                r.eventCategory === cat &&
                matchesRecordPeriod(r) &&
                (r.returnReason.trim() || r.remarks?.trim())
            )
            .map((r) => r.returnReason.trim() || r.remarks?.trim() || '')
            .filter(Boolean)
        )
      ).join('፣ ');

      const totalPlan = DATA_INTAKE_STAGES.reduce((s, st) => s + stagePlans[st], 0);
      const totalAchieved = DATA_INTAKE_STAGES.reduce((s, st) => s + stageAchieved[st], 0);
      const remaining = Math.max(0, totalPlan - totalAchieved);
      const pct =
        totalPlan > 0
          ? Math.round((totalAchieved / totalPlan) * 1000) / 10
          : totalAchieved > 0
            ? 100
            : 0;

      return {
        cat,
        stagePlans,
        stageAchieved,
        male,
        female,
        totalPlan,
        totalAchieved,
        remaining,
        pct,
        reasons: reasons || (stageAchieved.returned === 0 ? 'የለም' : '—'),
      };
    });
  }, [
    canShowIntake,
    records,
    dataIntakeRecords,
    effectiveSpecialistScope,
    periodType,
    selectedDailyDate,
    selectedMonthId,
    activeWeek,
    activeMonthIds,
  ]);

  const intakeTotals = useMemo(() => {
    const stagePlans: Record<DataIntakeStage, number> = {
      received: 0,
      verified: 0,
      organized: 0,
      returned: 0,
    };
    const stageAchieved: Record<DataIntakeStage, number> = {
      received: 0,
      verified: 0,
      organized: 0,
      returned: 0,
    };
    let male = 0;
    let female = 0;
    for (const row of intakeReportRows) {
      for (const st of DATA_INTAKE_STAGES) {
        stagePlans[st] += row.stagePlans[st];
        stageAchieved[st] += row.stageAchieved[st];
      }
      male += row.male;
      female += row.female;
    }
    const totalPlan = intakeReportRows.reduce((s, r) => s + r.totalPlan, 0);
    const basePlan = stagePlans.received;
    const totalAchieved = intakeReportRows.reduce((s, r) => s + r.totalAchieved, 0);
    const remaining = Math.max(0, totalPlan - totalAchieved);
    const pct =
      totalPlan > 0
        ? Math.round((totalAchieved / totalPlan) * 1000) / 10
        : totalAchieved > 0
          ? 100
          : 0;
    return { stagePlans, stageAchieved, male, female, basePlan, totalPlan, totalAchieved, remaining, pct };
  }, [intakeReportRows]);

  // Civil Certificate Services report rows (ዕርማት፣ እድሳት፣ ግልባጭ)
  const certServiceReportRows = useMemo(() => {
    if (!canShowCertServices) return [];
    const rows: {
      ct: CertificateType;
      plan: number;
      achieved: number;
      remaining: number;
      pct: number;
      avgMinutes: number;
      avgQuality: number;
    }[] = [];

    for (const ct of CERT_TYPES) {
      const plan = getCertServiceTargetForPeriod(ct);
      const matching = records.filter(
        (r) =>
          recordMatchesCertServiceType(r, ct) &&
          (effectiveSpecialistScope === 'all' || r.specialistId === effectiveSpecialistScope) &&
          matchesRecordPeriod(r)
      );
      const achieved = matching.reduce((s, r) => s + r.quantity, 0);
      if (ct === 'verification' && plan === 0 && achieved === 0) {
        continue;
      }
      const remaining = Math.max(0, plan - achieved);
      const pct = plan > 0 ? Math.round((achieved / plan) * 1000) / 10 : achieved > 0 ? 100 : 0;
      const avgMinutes =
        achieved > 0
          ? Math.round(
              (matching.reduce((s, r) => s + getRecordActualMinutesPerUnit(r) * r.quantity, 0) /
                achieved) *
                10
            ) / 10
          : 0;
      const avgQuality =
        achieved > 0
          ? Math.round(
              (matching.reduce((s, r) => s + r.qualityScore * r.quantity, 0) / achieved) * 10
            ) / 10
          : 0;

      rows.push({
        ct,
        plan,
        achieved,
        remaining,
        pct,
        avgMinutes,
        avgQuality,
      });
    }
    return rows;
  }, [
    canShowCertServices,
    records,
    effectiveSpecialistScope,
    periodType,
    selectedDailyDate,
    selectedMonthId,
    activeWeek,
    activeMonthIds,
    annualCerts,
    effectiveMonthlyCerts,
    specialists,
  ]);

  const certServiceTotals = useMemo(() => {
    const plan = certServiceReportRows.reduce((s, r) => s + r.plan, 0);
    const achieved = certServiceReportRows.reduce((s, r) => s + r.achieved, 0);
    const remaining = Math.max(0, plan - achieved);
    const pct = plan > 0 ? Math.round((achieved / plan) * 1000) / 10 : achieved > 0 ? 100 : 0;
    const withMin = certServiceReportRows.filter((r) => r.avgMinutes > 0);
    const avgMinutes =
      withMin.length > 0
        ? Math.round((withMin.reduce((s, r) => s + r.avgMinutes, 0) / withMin.length) * 10) / 10
        : 0;
    const withQual = certServiceReportRows.filter((r) => r.avgQuality > 0);
    const avgQuality =
      withQual.length > 0
        ? Math.round((withQual.reduce((s, r) => s + r.avgQuality, 0) / withQual.length) * 10) / 10
        : 0;
    return { plan, achieved, remaining, pct, avgMinutes, avgQuality };
  }, [certServiceReportRows]);

  // Specialist & BPR Standard Performance Summary rows (including all 5 event categories)
  const specialistPerformanceRows = useMemo(() => {
    const scopedSpecialists =
      effectiveSpecialistScope === 'all'
        ? specialists
        : specialists.filter((s) => s.id === effectiveSpecialistScope);

    return scopedSpecialists.map((sp) => {
      const spScope = getSpecialistServiceScope(sp);
      let plan = 0;
      let achieved = 0;

      const byCategory: Record<EventCategory, { plan: number; achieved: number }> = {
        birth: { plan: 0, achieved: 0 },
        death: { plan: 0, achieved: 0 },
        marriage: { plan: 0, achieved: 0 },
        divorce: { plan: 0, achieved: 0 },
        adoption: { plan: 0, achieved: 0 },
      };

      if (isSpecialistEligibleForAnyEvent(sp) && (workFilter === 'all' || workFilter === 'events')) {
        const isSpTimely =
          spScope === 'timely_birth' || spScope === 'timely_birth_both';
        const spCats = isSpTimely ? (['birth'] as EventCategory[]) : EVENT_CATS;
        for (const cat of spCats) {
          const spTimings =
            isSpTimely && cat === 'birth' ? (['timely'] as TimingStatus[]) : TIMINGS;
          for (const t of spTimings) {
            let tPlan = 0;
            if (periodType === 'daily') {
              tPlan = computeDailyEventTarget(
                effectiveMonthlyEvents,
                specialists,
                cat,
                t,
                sp.id,
                selectedDailyDate
              );
            } else if (periodType === 'annual') {
              tPlan = annualEvents[cat]?.[t]?.[sp.id] ?? 0;
            } else if (periodType === 'weekly' && activeWeek) {
              const mRow = effectiveMonthlyEvents.find((m) => m.monthId === selectedMonthId);
              tPlan = computeWeekPlanFromMonthlyTarget(mRow?.[cat]?.[t]?.[sp.id] ?? 0, activeWeek);
            } else {
              tPlan = activeMonthIds.reduce((s, mId) => {
                const mRow = effectiveMonthlyEvents.find((m) => m.monthId === mId);
                return s + (mRow?.[cat]?.[t]?.[sp.id] ?? 0);
              }, 0);
            }

            const tAchieved = getFilteredEventAchieved(
              records,
              sp.id,
              cat,
              t,
              matchesRecordPeriod
            );

            plan += tPlan;
            achieved += tAchieved;
            byCategory[cat].plan += tPlan;
            byCategory[cat].achieved += tAchieved;
          }
        }
      }

      let certPlan = 0;
      let certAchieved = 0;
      if (
        isSpecialistEligibleForCertServices(sp) &&
        (workFilter === 'all' || workFilter === 'cert_services')
      ) {
        for (const ct of CERT_TYPES) {
          const ctPlan = getCertServiceTargetForPeriod(ct, sp.id);
          const ctAchieved = records
            .filter(
              (r) =>
                r.specialistId === sp.id &&
                recordMatchesCertServiceType(r, ct) &&
                matchesRecordPeriod(r)
            )
            .reduce((s, r) => s + r.quantity, 0);
          certPlan += ctPlan;
          certAchieved += ctAchieved;
        }
        plan += certPlan;
        achieved += certAchieved;
      }

      if (isSpecialistEligibleForDataIntake(sp) && (workFilter === 'all' || workFilter === 'intake')) {
        for (const cat of DATA_INTAKE_EVENT_ORDER) {
          for (const st of DATA_INTAKE_STAGES) {
            const stPlan = getIntakeTargetForPeriod(cat, st);
            const stAchieved = getFilteredIntakeStats(
              records,
              dataIntakeRecords,
              sp.id,
              cat,
              st,
              matchesRecordPeriod,
              matchesRecordPeriod
            ).achieved;
            plan += stPlan;
            achieved += stAchieved;
            byCategory[cat].plan += stPlan;
            byCategory[cat].achieved += stAchieved;
          }
        }
      }

      const spStdRecords = records.filter(
        (r) => r.specialistId === sp.id && matchesRecordPeriod(r)
      );
      const stdQty = spStdRecords.reduce((s, r) => s + r.quantity, 0);
      const avgMinutes =
        stdQty > 0
          ? Math.round(
              (spStdRecords.reduce((s, r) => s + getRecordActualMinutesPerUnit(r) * r.quantity, 0) /
                stdQty) *
                10
            ) / 10
          : 0;
      const avgQuality =
        stdQty > 0
          ? Math.round(
              (spStdRecords.reduce((s, r) => s + r.qualityScore * r.quantity, 0) / stdQty) * 10
            ) / 10
          : 0;

      const pct = plan > 0 ? Math.round((achieved / plan) * 1000) / 10 : achieved > 0 ? 100 : 0;

      return {
        sp,
        spScope,
        plan,
        achieved,
        certPlan,
        certAchieved,
        remaining: Math.max(0, plan - achieved),
        pct,
        byCategory,
        avgMinutes,
        avgQuality,
      };
    });
  }, [
    specialists,
    effectiveSpecialistScope,
    workFilter,
    periodType,
    selectedDailyDate,
    activeWeek,
    selectedMonthId,
    activeMonthIds,
    annualEvents,
    annualCerts,
    effectiveMonthlyEvents,
    effectiveMonthlyCerts,
    records,
    dataIntakeRecords,
  ]);

  const specialistPerfTotals = useMemo(() => {
    const achieved = specialistPerformanceRows.reduce((s, r) => s + r.achieved, 0);
    const certAchieved = specialistPerformanceRows.reduce((s, r) => s + r.certAchieved, 0);
    const byCategory: Record<EventCategory, { plan: number; achieved: number }> = {
      birth: { plan: 0, achieved: 0 },
      death: { plan: 0, achieved: 0 },
      marriage: { plan: 0, achieved: 0 },
      divorce: { plan: 0, achieved: 0 },
      adoption: { plan: 0, achieved: 0 },
    };

    const isMultiSpecialistAll =
      effectiveSpecialistScope === 'all' && specialistPerformanceRows.length > 1;

    const plan = isMultiSpecialistAll
      ? (canShowEvents ? eventTotals.plan : 0) +
        (canShowCertServices ? certServiceTotals.plan : 0) +
        (canShowIntake ? intakeTotals.totalPlan : 0)
      : specialistPerformanceRows.reduce((s, r) => s + r.plan, 0);

    const certPlan = isMultiSpecialistAll
      ? canShowCertServices
        ? certServiceTotals.plan
        : 0
      : specialistPerformanceRows.reduce((s, r) => s + r.certPlan, 0);

    for (const row of specialistPerformanceRows) {
      for (const cat of EVENT_CATS) {
        if (!isMultiSpecialistAll) {
          byCategory[cat].plan += row.byCategory[cat].plan;
        }
        byCategory[cat].achieved += row.byCategory[cat].achieved;
      }
    }

    if (isMultiSpecialistAll) {
      for (const cat of EVENT_CATS) {
        const evCatPlan = canShowEvents
          ? eventReportRows
              .filter((r) => r.cat === cat)
              .reduce((s, r) => s + r.plan, 0)
          : 0;
        const inCatPlan = canShowIntake
          ? intakeReportRows.find((r) => r.cat === cat)?.totalPlan ?? 0
          : 0;
        byCategory[cat].plan = evCatPlan + inCatPlan;
      }
    }

    const remaining = Math.max(0, plan - achieved);
    const pct = plan > 0 ? Math.round((achieved / plan) * 1000) / 10 : achieved > 0 ? 100 : 0;

    const withMinutes = specialistPerformanceRows.filter((r) => r.avgMinutes > 0);
    const avgMinutes =
      withMinutes.length > 0
        ? Math.round(
            (withMinutes.reduce((s, r) => s + r.avgMinutes, 0) / withMinutes.length) * 10
          ) / 10
        : 0;
    const withQuality = specialistPerformanceRows.filter((r) => r.avgQuality > 0);
    const avgQuality =
      withQuality.length > 0
        ? Math.round(
            (withQuality.reduce((s, r) => s + r.avgQuality, 0) / withQuality.length) * 10
          ) / 10
        : 0;
    return {
      plan,
      achieved,
      certPlan,
      certAchieved,
      remaining,
      pct,
      byCategory,
      avgMinutes,
      avgQuality,
    };
  }, [
    specialistPerformanceRows,
    effectiveSpecialistScope,
    canShowEvents,
    canShowCertServices,
    canShowIntake,
    eventTotals.plan,
    certServiceTotals.plan,
    intakeTotals.totalPlan,
    eventReportRows,
    intakeReportRows,
  ]);

  const grandTotalPlan =
    (canShowEvents ? eventTotals.plan : 0) +
    (canShowCertServices ? certServiceTotals.plan : 0) +
    (canShowIntake ? intakeTotals.totalPlan : 0);
  const grandTotalAchieved =
    (canShowEvents
      ? canShowCertServices
        ? eventTotals.newCount
        : eventTotals.achieved
      : 0) +
    (canShowCertServices ? certServiceTotals.achieved : 0) +
    (canShowIntake ? intakeTotals.totalAchieved : 0);
  const grandTotalPct =
    grandTotalPlan > 0
      ? Math.round((grandTotalAchieved / grandTotalPlan) * 1000) / 10
      : grandTotalAchieved > 0
        ? 100
        : 0;

  const recipientTitle = isLeader
    ? 'ለልደታ ክፍለ ከተማ CRRSA ጽ/ቤት የሚላክ ሪፖርት'
    : 'ለወረዳ 02 የኩነት ቡድን መሪ የሚላክ ሪፖርት';

  const specialistDisplayName = selectedSpecialist
    ? selectedSpecialist.fullName.trim()
      ? `${selectedSpecialist.codeLabel} (${selectedSpecialist.fullName})`
      : selectedSpecialist.codeLabel
    : '';

  const senderLabel = isLeader
    ? officeSettings.teamLeaderName.trim()
      ? `${officeSettings.teamLeaderName} (የወረዳ 02 የኩነት ቡድን መሪ)`
      : 'የወረዳ 02 የኩነት ቡድን መሪ'
    : specialistDisplayName;

  const receiverLabel = isLeader
    ? 'የልደታ ክፍለ ከተማ CRRSA ጽ/ቤት'
    : officeSettings.teamLeaderName.trim()
      ? `${officeSettings.teamLeaderName} (የወረዳ 02 የኩነት ቡድን መሪ)`
      : 'የወረዳ 02 የኩነት ቡድን መሪ';

  const reportDateLabel = formatEthiopianDate(todayEth);

  const handlePrintElement = (el: HTMLElement | null, docTitle: string) => {
    triggerSectionPrint(el, docTitle, setPrintFallback);
  };

  const sectionOrderPrefix = (baseOrder: number): number => baseOrder;
  const timelyCardNum = canShowEvents ? 2 : 1;
  const certServiceCardNum = (canShowEvents ? 2 : 0) + 1;
  const intakeCardNum = (canShowEvents ? 2 : 0) + (canShowCertServices ? 1 : 0) + 1;
  const bprCardNum =
    (canShowEvents ? 2 : 0) + (canShowCertServices ? 1 : 0) + (canShowIntake ? 1 : 0) + 1;

  return (
    <div className="space-y-6">
      {/* Controls Toolbar */}
      <section className="xl:sticky xl:top-[69px] xl:z-20 rounded-xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.06)] no-print">
        {/* Tier 1: Top Institutional Header Banner */}
        <div className="rounded-t-[11px] bg-[#0E3A53] px-5 py-4 sm:px-6 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-sky-200/90">
              <span>{officeSettings.officeName}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 text-sky-100 font-semibold">
                <Send className="w-3 h-3 shrink-0" />
                <span>{recipientTitle}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{officeSettings.fiscalYear} በጀት ዓመት</span>
            </div>
            <h2 className="text-base sm:text-lg lg:text-xl font-bold text-white tracking-tight text-balance">
              {isLeader
                ? 'ለክፍለ ከተማ የሚላኩ ዕለታዊ፣ ሳምንታዊ፣ ወርሃዊ፣ የሩብ ዓመት እና ዓመታዊ ሪፖርቶች'
                : 'ለቡድን መሪ የሚላኩ ዕለታዊ፣ ሳምንታዊ፣ ወርሃዊ፣ የሩብ ዓመት እና ዓመታዊ ሪፖርቶች'}
            </h2>
            <p className="text-xs text-sky-100/80">
              {periodLabel} · ላኪ፡ {senderLabel} · ተቀባይ፡ {receiverLabel}
            </p>
          </div>

        </div>

        {/* Tier 2: Period Tabs + Sub-selectors */}
        <div className="rounded-b-[11px] bg-slate-50/75 px-5 py-3.5 sm:px-6 space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/75 rounded-lg w-fit">
              {[
                { id: 'daily' as ReportPeriodType, label: 'ዕለታዊ ሪፖርት', icon: Clock },
                { id: 'weekly' as ReportPeriodType, label: 'ሳምንታዊ ሪፖርት', icon: CalendarDays },
                { id: 'monthly' as ReportPeriodType, label: 'ወርሃዊ ሪፖርት', icon: Calendar },
                { id: 'quarter' as ReportPeriodType, label: 'የሩብ ዓመት ሪፖርት', icon: CalendarRange },
                { id: 'annual' as ReportPeriodType, label: 'ዓመታዊ ሪፖርት', icon: Layers },
              ].map((item) => {
                const Icon = item.icon;
                const active = periodType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPeriodType(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#0E3A53] font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden xl:flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600 shrink-0">
              <span>
                <span className="font-sans text-slate-500">ዕቅድ: </span>
                <strong className="text-slate-900">{grandTotalPlan.toLocaleString()}</strong>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span>
                <span className="font-sans text-slate-500">ክንውን: </span>
                <strong className="text-[#0E3A53]">{grandTotalAchieved.toLocaleString()}</strong>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <strong className="text-emerald-700">
                {grandTotalPlan === 0 && grandTotalAchieved === 0 ? '—' : `${grandTotalPct}%`}
              </strong>
            </div>
          </div>

          {(periodType !== 'annual' ||
            isLeader ||
            Number(isSpecialistEligibleForAnyEvent(selectedSpecialist)) +
              Number(isSpecialistEligibleForCertServices(selectedSpecialist)) +
              Number(isSpecialistEligibleForDataIntake(selectedSpecialist)) >
              1) && (
            <div className="pt-2.5 border-t border-slate-200/80 flex flex-wrap items-center gap-2.5">
              {periodType === 'daily' && (
                <div className="w-56">
                  <EthiopianDatePicker
                    value={selectedDailyDate}
                    onChange={setSelectedDailyDate}
                  />
                </div>
              )}

              {periodType === 'weekly' && (
                <>
                  <select
                    aria-label="ወር ምረጥ"
                    value={selectedMonthId}
                    onChange={(e) => {
                      setSelectedMonthId(e.target.value as EthiopianMonthId);
                      setSelectedWeekNum(1);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                  >
                    {ETHIOPIAN_MONTHS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="ሳምንት ምረጥ"
                    value={selectedWeekNum}
                    onChange={(e) => setSelectedWeekNum(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                  >
                    {weeksInMonth.map((w) => (
                      <option key={w.weekNum} value={w.weekNum}>
                        {w.label} ({w.dateRange})
                      </option>
                    ))}
                  </select>
                </>
              )}

              {periodType === 'monthly' && (
                <select
                  aria-label="ወር ምረጥ"
                  value={selectedMonthId}
                  onChange={(e) => setSelectedMonthId(e.target.value as EthiopianMonthId)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  {ETHIOPIAN_MONTHS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}

              {periodType === 'quarter' && (
                <select
                  aria-label="ሩብ ዓመት ምረጥ"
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

              {isLeader && (
                <select
                  aria-label="የባለሙያ ምርጫ"
                  value={leaderSpecialistScope}
                  onChange={(e) =>
                    setLeaderSpecialistScope(e.target.value as 'all' | SpecialistId)
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  <option value="all">አጠቃላይ ወረዳ 02 (ሁሉም ባለሙያዎች)</option>
                  {specialists.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.codeLabel}
                      {sp.fullName.trim() ? ` — ${sp.fullName}` : ''}
                    </option>
                  ))}
                </select>
              )}

              {(isLeader ||
                Number(isSpecialistEligibleForAnyEvent(selectedSpecialist)) +
                  Number(isSpecialistEligibleForCertServices(selectedSpecialist)) +
                  Number(isSpecialistEligibleForDataIntake(selectedSpecialist)) >
                  1) && (
                <select
                  aria-label="የስራ መደብ ማጣሪያ"
                  value={workFilter}
                  onChange={(e) => setWorkFilter(e.target.value as ReportWorkFilter)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  <option value="all">ሁሉም ስራዎች</option>
                  {(isLeader || isSpecialistEligibleForAnyEvent(selectedSpecialist)) && (
                    <option value="events">የኩነት ምዝገባ ስራዎች ብቻ</option>
                  )}
                  {(isLeader || isSpecialistEligibleForCertServices(selectedSpecialist)) && (
                    <option value="cert_services">የኩነት አገልግሎት ብቻ</option>
                  )}
                  {(isLeader || isSpecialistEligibleForDataIntake(selectedSpecialist)) && (
                    <option value="intake">የመረጃ ቅበላና አቅርቦት ስራዎች ብቻ</option>
                  )}
                </select>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Printable Official Report Document */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-full shadow-[0_2px_8px_rgba(15,23,42,0.06)]">
        {/* Official Report Header */}
        <div className="p-5 sm:p-6 border-b-2 border-slate-900 bg-slate-50/70 print:bg-white space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <CrrsaLogo className="w-12 h-12 shrink-0" />
              <div>
                <div className="text-xs font-bold text-[#0E3A53] uppercase tracking-wide">
                  {recipientTitle}
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
                  {officeSettings.officeName}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {officeSettings.teamName} · {periodLabel} · የተዘጋጀበት ቀን፡ {reportDateLabel}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center font-mono tabular-nums text-xs shrink-0">
              <div className="rounded-lg border border-slate-300 bg-white px-3 py-2">
                <div className="text-[11px] text-slate-500">ጠቅላላ ዕቅድ</div>
                <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                  {grandTotalPlan.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-slate-300 bg-white px-3 py-2">
                <div className="text-[11px] text-slate-500">ጠቅላላ ክንውን</div>
                <div className="text-sm font-extrabold text-[#0E3A53] mt-0.5">
                  {grandTotalAchieved.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-slate-300 bg-white px-3 py-2">
                <div className="text-[11px] text-slate-500">አፈጻጸም</div>
                <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
                  {grandTotalPlan === 0 && grandTotalAchieved === 0 ? '—' : `${grandTotalPct}%`}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-300 text-xs">
            <div>
              <span className="font-semibold text-slate-600">ላኪ፡ </span>
              <span className="font-bold text-slate-900">{senderLabel}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-600">ተቀባይ፡ </span>
              <span className="font-bold text-slate-900">{receiverLabel}</span>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-8 print:p-3 print:space-y-5">
          {/* =============================================================== */}
          {/* 1. MERGED CIVIL EVENTS PLAN & EXECUTION TABLE                   */}
          {/* =============================================================== */}
          {canShowEvents && eventReportRows.length > 0 && (
            <IndividualReportCard
              title={`${sectionOrderPrefix(1)}. የኩነት ምዝገባ ዕቅድ እና ክንውን ሰንጠረዥ (${periodLabel})`}
              printTitle={`CRRSA_ወረዳ02_የኩነት_ምዝገባ_ዕቅድና_ክንውን_${periodType}`}
              icon={<FileSpreadsheet className="w-4 h-4 text-[#0E3A53] shrink-0" />}
              summarySlot={
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                  <span className="font-bold text-slate-800">
                    ዕቅድ፡ {eventTotals.plan.toLocaleString()}
                  </span>
                  <span className="font-bold text-emerald-700">
                    ክንውን፡ {eventTotals.achieved.toLocaleString()} (
                    {eventTotals.plan === 0 && eventTotals.achieved === 0
                      ? '—'
                      : `${eventTotals.pct}%`}
                    )
                  </span>
                </div>
              }
              recipientTitle={recipientTitle}
              officeSettings={officeSettings}
              periodLabel={periodLabel}
              reportDateLabel={reportDateLabel}
              senderLabel={senderLabel}
              receiverLabel={receiverLabel}
              teamLeaderName={officeSettings.teamLeaderName}
              specialistNameForFooter={isLeader ? '' : specialistDisplayName}
              onTriggerPrint={handlePrintElement}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse border border-slate-900">
                  <thead>
                    <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold print:bg-slate-200 print:text-slate-900">
                      <th className="py-2.5 px-4 border border-slate-900">የኩነት ዝርዝር</th>
                      <th className="py-2.5 px-4 border border-slate-900">የኩነቱ አይነት</th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        የተሰጠ ዕቅድ
                      </th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">አዲስ</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">እርማት</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">ግልባጭ</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">እድሳት</th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        ጠቅላላ ክንውን
                      </th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">ቀሪ</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">አፈጻጸም (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900">
                    {visibleEventCats.map((cat) => {
                      const rowsForCat = eventReportRows.filter((r) => r.cat === cat);
                      const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                      return rowsForCat.map((r, idx) => (
                        <tr
                          key={`rep-ev-merged-${cat}-${r.timing}`}
                          className={`${catStyle.subCellBg} ${catStyle.rowHover} ${
                            idx === rowsForCat.length - 1 ? 'border-b-2 border-slate-900' : ''
                          }`}
                        >
                          {idx === 0 && (
                            <td
                              rowSpan={rowsForCat.length}
                              className={`py-2.5 px-4 border border-slate-900 font-bold align-middle whitespace-nowrap ${catStyle.cellBg}`}
                            >
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                                  aria-hidden="true"
                                />
                                <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                              </span>
                            </td>
                          )}
                          <td className="py-2 px-4 border border-slate-900 text-slate-900 whitespace-nowrap">
                            {TIMING_STATUS_LABELS[r.timing]}
                          </td>
                          <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-slate-900">
                            {r.plan.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                            {r.newCount.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                            {r.correctionCount.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                            {r.copyCount.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                            {r.renewalCount.toLocaleString()}
                          </td>
                          <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                            {r.achieved.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                            {r.remaining.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {r.plan === 0 && r.achieved === 0 ? '—' : `${r.pct}%`}
                          </td>
                        </tr>
                      ));
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                      <td colSpan={2} className="py-2.5 px-4 border border-slate-900">
                        ጠቅላላ የኩነት ምዝገባ ዕቅድና ክንውን ድምር
                      </td>
                      <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-900">
                        {eventTotals.plan.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {eventTotals.newCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {eventTotals.correctionCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {eventTotals.copyCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {eventTotals.renewalCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                        {eventTotals.achieved.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {eventTotals.remaining.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {eventTotals.plan === 0 && eventTotals.achieved === 0
                          ? '—'
                          : `${eventTotals.pct}%`}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </IndividualReportCard>
          )}

          {/* =============================================================== */}
          {/* 2. TIMELY EVENTS ONLY TABLE (ወቅታዊ ኩነት ብቻ)                     */}
          {/* =============================================================== */}
          {canShowEvents && timelyOnlyRows.length > 0 && (
            <IndividualReportCard
              title={`${timelyCardNum}. ወቅታዊ ኩነት (በወቅቱ) ብቻ — ዕቅድ እና ክንውን ሰንጠረዥ (${periodLabel})`}
              printTitle={`CRRSA_ወረዳ02_ወቅታዊ_ኩነት_ብቻ_${periodType}`}
              icon={<CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
              summarySlot={
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                  <span className="font-bold text-slate-800">
                    ዕቅድ (በወቅቱ)፡ {timelyOnlyTotals.plan.toLocaleString()}
                  </span>
                  <span className="font-bold text-emerald-700">
                    ክንውን፡ {timelyOnlyTotals.achieved.toLocaleString()} (
                    {timelyOnlyTotals.plan === 0 && timelyOnlyTotals.achieved === 0
                      ? '—'
                      : `${timelyOnlyTotals.pct}%`}
                    )
                  </span>
                </div>
              }
              recipientTitle={recipientTitle}
              officeSettings={officeSettings}
              periodLabel={periodLabel}
              reportDateLabel={reportDateLabel}
              senderLabel={senderLabel}
              receiverLabel={receiverLabel}
              teamLeaderName={officeSettings.teamLeaderName}
              specialistNameForFooter={isLeader ? '' : specialistDisplayName}
              onTriggerPrint={handlePrintElement}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse border border-slate-900">
                  <thead>
                    <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold print:bg-slate-200 print:text-slate-900">
                      <th className="py-2.5 px-4 border border-slate-900">የኩነት ዓይነት</th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        ዕቅድ (በወቅቱ)
                      </th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">አዲስ</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">እርማት</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">ግልባጭ</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">እድሳት</th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        ጠቅላላ ክንውን
                      </th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">ቀሪ</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">አፈጻጸም (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900">
                    {timelyOnlyRows.map((r) => {
                      const catStyle = EVENT_CATEGORY_CELL_STYLES[r.cat];
                      return (
                        <tr
                          key={`rep-timely-only-${r.cat}`}
                          className={`${catStyle.subCellBg} ${catStyle.rowHover}`}
                        >
                          <td
                            className={`py-2.5 px-4 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <span
                                className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                                aria-hidden="true"
                              />
                              <span>{EVENT_CATEGORY_LABELS[r.cat]}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-slate-900">
                            {r.plan.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                            {r.newCount.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                            {r.correctionCount.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                            {r.copyCount.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                            {r.renewalCount.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                            {r.achieved.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                            {r.remaining.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums font-semibold text-emerald-800">
                            {r.plan === 0 && r.achieved === 0 ? '—' : `${r.pct}%`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                      <td className="py-2.5 px-4 border border-slate-900">
                        ጠቅላላ የወቅታዊ ኩነት ድምር
                      </td>
                      <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums">
                        {timelyOnlyTotals.plan.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {timelyOnlyTotals.newCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {timelyOnlyTotals.correctionCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {timelyOnlyTotals.copyCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {timelyOnlyTotals.renewalCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                        {timelyOnlyTotals.achieved.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums">
                        {timelyOnlyTotals.remaining.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums text-emerald-800">
                        {timelyOnlyTotals.plan === 0 && timelyOnlyTotals.achieved === 0
                          ? '—'
                          : `${timelyOnlyTotals.pct}%`}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </IndividualReportCard>
          )}

          {/* =============================================================== */}
          {/* CIVIL CERTIFICATE SERVICES TABLE (ዕርማት፣ እድሳት፣ ግልባጭ)          */}
          {/* =============================================================== */}
          {canShowCertServices && certServiceReportRows.length > 0 && (
            <IndividualReportCard
              title={`${certServiceCardNum}. የኩነት አገልግሎት (ዕርማት፣ እድሳት፣ ግልባጭ) ዕቅድ እና ክንውን (${periodLabel})`}
              printTitle={`CRRSA_ወረዳ02_የሲቪል_ማስረጃዎች_አገልግሎት_${periodType}`}
              icon={<FileSpreadsheet className="w-4 h-4 text-[#0E3A53] shrink-0" />}
              summarySlot={
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                  <span className="font-bold text-slate-800">
                    ዕቅድ፡ {certServiceTotals.plan.toLocaleString()}
                  </span>
                  <span className="font-bold text-emerald-700">
                    ክንውን፡ {certServiceTotals.achieved.toLocaleString()} (
                    {certServiceTotals.plan === 0 && certServiceTotals.achieved === 0
                      ? '—'
                      : `${certServiceTotals.pct}%`}
                    )
                  </span>
                </div>
              }
              recipientTitle={recipientTitle}
              officeSettings={officeSettings}
              periodLabel={periodLabel}
              reportDateLabel={reportDateLabel}
              senderLabel={senderLabel}
              receiverLabel={receiverLabel}
              teamLeaderName={officeSettings.teamLeaderName}
              specialistNameForFooter={isLeader ? '' : specialistDisplayName}
              onTriggerPrint={handlePrintElement}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse border border-slate-900 tabular-nums">
                  <thead>
                    <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold print:bg-slate-200 print:text-slate-900">
                      <th className="py-2.5 px-4 border border-slate-900">የአገልግሎት ዓይነት</th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        የተሰጠ ዕቅድ
                      </th>
                      <th className="py-2.5 px-4 border border-slate-900 text-right bg-[#164b68] print:bg-slate-300">
                        ክንውን
                      </th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">ቀሪ</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">አፈጻጸም (%)</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">አማካይ ጊዜ (ደቂቃ)</th>
                      <th className="py-2.5 px-3 border border-slate-900 text-right">አማካይ ጥራት (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900">
                    {certServiceReportRows.map((row) => (
                      <tr key={`rep-cert-srv-${row.ct}`} className="bg-white hover:bg-slate-50/80">
                        <td className="py-2.5 px-4 border border-slate-900 font-bold text-slate-900 whitespace-nowrap">
                          {CERTIFICATE_TYPE_LABELS[row.ct]}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-slate-900">
                          {row.plan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                          {row.achieved.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-slate-700">
                          {row.remaining.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono font-semibold text-emerald-800">
                          {row.plan === 0 && row.achieved === 0 ? '—' : `${row.pct}%`}
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-slate-800 whitespace-nowrap">
                          {row.avgMinutes > 0 ? `${row.avgMinutes} ደቂቃ` : '—'}
                        </td>
                        <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-slate-800">
                          {row.avgQuality > 0 ? `${row.avgQuality}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                      <td className="py-2.5 px-4 border border-slate-900">
                        ጠቅላላ የኩነት አገልግሎት ድምር
                      </td>
                      <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                        {certServiceTotals.plan.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                        {certServiceTotals.achieved.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                        {certServiceTotals.remaining.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-emerald-800">
                        {certServiceTotals.plan === 0 && certServiceTotals.achieved === 0
                          ? '—'
                          : `${certServiceTotals.pct}%`}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono whitespace-nowrap">
                        {certServiceTotals.avgMinutes > 0
                          ? `${certServiceTotals.avgMinutes} ደቂቃ`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                        {certServiceTotals.avgQuality > 0 ? `${certServiceTotals.avgQuality}%` : '—'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </IndividualReportCard>
          )}

          {/* =============================================================== */}
          {/* 3. MERGED DATA INTAKE PLAN & EXECUTION TABLE                   */}
          {/* =============================================================== */}
          {canShowIntake && intakeReportRows.length > 0 && (
            <IndividualReportCard
              title={`${intakeCardNum}. የመረጃ ቅበላና አቅርቦት ዕቅድ እና ክንውን ሰንጠረዥ (${periodLabel})`}
              printTitle={`CRRSA_ወረዳ02_መረጃ_ቅበላ_ዕቅድና_ክንውን_${periodType}`}
              icon={<FileSpreadsheet className="w-4 h-4 text-[#0E3A53] shrink-0" />}
              summarySlot={
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                  <span className="font-bold text-slate-700">
                    መነሻ ዕቅድ (ኩነቶች)፡ {intakeTotals.basePlan.toLocaleString()}
                  </span>
                  <span className="font-bold text-slate-800">
                    3 ደረጃ ድምር፡ {intakeTotals.totalPlan.toLocaleString()}
                  </span>
                  <span className="font-bold text-emerald-700">
                    ክንውን፡ {intakeTotals.totalAchieved.toLocaleString()} (
                    {intakeTotals.totalPlan === 0 && intakeTotals.totalAchieved === 0
                      ? '—'
                      : `${intakeTotals.pct}%`}
                    )
                  </span>
                </div>
              }
              recipientTitle={recipientTitle}
              officeSettings={officeSettings}
              periodLabel={periodLabel}
              reportDateLabel={reportDateLabel}
              senderLabel={senderLabel}
              receiverLabel={receiverLabel}
              teamLeaderName={officeSettings.teamLeaderName}
              specialistNameForFooter={isLeader ? '' : specialistDisplayName}
              onTriggerPrint={handlePrintElement}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse border border-slate-900 tabular-nums">
                  <thead>
                    <tr className="bg-[#0E3A53] text-white border-b border-slate-900 text-[12px] font-extrabold print:bg-slate-200 print:text-slate-900">
                      <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 align-middle">
                        የኩነት ዓይነት
                      </th>
                      {DATA_INTAKE_STAGES.map((st) => (
                        <th
                          key={st}
                          colSpan={2}
                          className="py-2 px-2 border border-slate-900 text-center whitespace-nowrap"
                        >
                          {DATA_INTAKE_STAGE_LABELS[st]}
                        </th>
                      ))}
                      <th colSpan={2} className="py-2 px-2 border border-slate-900 text-center whitespace-nowrap">
                        ፆታ
                      </th>
                      <th
                        colSpan={4}
                        className="py-2 px-2.5 border border-slate-900 text-center whitespace-nowrap bg-[#164b68] print:bg-slate-300"
                      >
                        ጠቅላላ ማጠቃለያ
                      </th>
                      <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 align-middle">
                        የተመላሽ ምክንያት
                      </th>
                    </tr>
                    <tr className="bg-[#164b68] text-white border-b-2 border-slate-950 text-[11px] font-bold print:bg-slate-100 print:text-slate-900">
                      {DATA_INTAKE_STAGES.map((st) => (
                        <Fragment key={`rep-di-sub-${st}`}>
                          <th className="py-1.5 px-2 border border-slate-900 text-right">ዕቅድ</th>
                          <th className="py-1.5 px-2 border border-slate-900 text-right">ክንውን</th>
                        </Fragment>
                      ))}
                      <th className="py-1.5 px-2 border border-slate-900 text-right">ወንድ</th>
                      <th className="py-1.5 px-2 border border-slate-900 text-right">ሴት</th>
                      <th className="py-1.5 px-2.5 border border-slate-900 text-right">ዕቅድ</th>
                      <th className="py-1.5 px-2.5 border border-slate-900 text-right">ክንውን</th>
                      <th className="py-1.5 px-2.5 border border-slate-900 text-right">ቀሪ</th>
                      <th className="py-1.5 px-2.5 border border-slate-900 text-right whitespace-nowrap">
                        አፈጻጸም (%)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900">
                    {intakeReportRows.map((row) => {
                      const catStyle = EVENT_CATEGORY_CELL_STYLES[row.cat];
                      return (
                        <tr
                          key={`rep-di-merged-${row.cat}`}
                          className={`${catStyle.subCellBg} ${catStyle.rowHover}`}
                        >
                          <td
                            className={`py-2.5 px-3 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <span
                                className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                                aria-hidden="true"
                              />
                              <span>{EVENT_CATEGORY_LABELS[row.cat]}</span>
                            </span>
                          </td>
                          {DATA_INTAKE_STAGES.map((st) => (
                            <Fragment key={st}>
                              <td className="py-2.5 px-2 border border-slate-900 text-right font-mono text-slate-900">
                                {row.stagePlans[st].toLocaleString()}
                              </td>
                              <td className="py-2.5 px-2 border border-slate-900 text-right font-mono font-semibold text-[#0E3A53]">
                                {row.stageAchieved[st].toLocaleString()}
                              </td>
                            </Fragment>
                          ))}
                          <td className="py-2.5 px-2 border border-slate-900 text-right font-mono text-slate-800">
                            {row.male.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2 border border-slate-900 text-right font-mono text-slate-800">
                            {row.female.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-slate-900">
                            {row.totalPlan.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                            {row.totalAchieved.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-slate-700">
                            {row.remaining.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-semibold text-emerald-800">
                            {row.totalPlan === 0 && row.totalAchieved === 0 ? '—' : `${row.pct}%`}
                          </td>
                          <td className="py-2.5 px-3 border border-slate-900 text-slate-700">
                            {row.reasons}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                      <td className="py-2.5 px-3 border border-slate-900">
                        ጠቅላላ የመረጃ ቅበላ ድምር
                      </td>
                      {DATA_INTAKE_STAGES.map((st) => (
                        <Fragment key={`tot-di-${st}`}>
                          <td className="py-2.5 px-2 border border-slate-900 text-right font-mono">
                            {intakeTotals.stagePlans[st].toLocaleString()}
                          </td>
                          <td className="py-2.5 px-2 border border-slate-900 text-right font-mono text-[#0E3A53]">
                            {intakeTotals.stageAchieved[st].toLocaleString()}
                          </td>
                        </Fragment>
                      ))}
                      <td className="py-2.5 px-2 border border-slate-900 text-right font-mono">
                        {intakeTotals.male.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2 border border-slate-900 text-right font-mono">
                        {intakeTotals.female.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                        {intakeTotals.totalPlan.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-[#0E3A53]">
                        {intakeTotals.totalAchieved.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                        {intakeTotals.remaining.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-emerald-800">
                        {intakeTotals.totalPlan === 0 && intakeTotals.totalAchieved === 0
                          ? '—'
                          : `${intakeTotals.pct}%`}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-slate-700">—</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </IndividualReportCard>
          )}

          {/* =============================================================== */}
          {/* 4. SPECIALIST & BPR STANDARD PERFORMANCE SUMMARY (ALL EVENTS)   */}
          {/* =============================================================== */}
          <IndividualReportCard
            title={`${bprCardNum}. የባለሙያዎች እና BPR ስታንዳርድ አፈጻጸም ማጠቃለያ (${periodLabel})`}
            printTitle={`CRRSA_ወረዳ02_የባለሙያዎች_BPR_አፈጻጸም_${periodType}`}
            icon={<Users className="w-4 h-4 text-[#0E3A53] shrink-0" />}
            summarySlot={
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                <span className="font-bold text-slate-800">
                  ዕቅድ፡ {specialistPerfTotals.plan.toLocaleString()}
                </span>
                <span className="font-bold text-[#0E3A53]">
                  ክንውን፡ {specialistPerfTotals.achieved.toLocaleString()}
                </span>
              </div>
            }
            recipientTitle={recipientTitle}
            officeSettings={officeSettings}
            periodLabel={periodLabel}
            reportDateLabel={reportDateLabel}
            senderLabel={senderLabel}
            receiverLabel={receiverLabel}
            teamLeaderName={officeSettings.teamLeaderName}
            specialistNameForFooter={isLeader ? '' : specialistDisplayName}
            onTriggerPrint={handlePrintElement}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse border border-slate-900 tabular-nums">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b border-slate-900 text-[12px] font-extrabold print:bg-slate-200 print:text-slate-900">
                    <th rowSpan={2} className="py-2.5 px-3.5 border border-slate-900 align-middle">
                      ባለሙያ / መለያ
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 align-middle">
                      የስራ ዘርፍ
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 text-right align-middle">
                      የተሰጠ ዕቅድ
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 text-right align-middle">
                      የተመዘገበ ክንውን
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 text-right align-middle">
                      ቀሪ
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 text-right align-middle">
                      አፈጻጸም (%)
                    </th>
                    <th
                      colSpan={EVENT_CATS.length}
                      className="py-2 px-3 border border-slate-900 text-center bg-[#164b68] print:bg-slate-300"
                    >
                      የኩነት ዓይነቶች (ክንውን / ዕቅድ)
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 text-right align-middle whitespace-nowrap">
                      የሲቪል ማስረጃ (ክንውን/ዕቅድ)
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 text-right align-middle">
                      አማካይ ጊዜ (ደቂቃ)
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 text-right align-middle">
                      አማካይ ጥራት (%)
                    </th>
                  </tr>
                  <tr className="bg-[#164b68] text-white border-b-2 border-slate-950 text-[11px] font-bold print:bg-slate-100 print:text-slate-900">
                    {EVENT_CATS.map((cat) => (
                      <th
                        key={`bpr-cat-hdr-${cat}`}
                        className="py-1.5 px-2.5 border border-slate-900 text-center whitespace-nowrap"
                      >
                        {EVENT_CATEGORY_LABELS[cat]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {specialistPerformanceRows.map((row) => (
                    <tr key={row.sp.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3.5 border border-slate-900 font-bold text-slate-900 whitespace-nowrap">
                        {row.sp.codeLabel}
                        {row.sp.fullName.trim() ? ` — ${row.sp.fullName}` : ''}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-slate-700 whitespace-nowrap">
                        {row.spScope === 'events_certs'
                          ? 'ኩነት ምዝገባ እና የሲቪል ማስረጃ'
                          : row.spScope === 'both'
                            ? 'ኩነት ምዝገባ እና መረጃ ቅበላ'
                            : row.spScope === 'timely_birth_both'
                              ? 'ወቅታዊ ልደት እና መረጃ ቅበላ'
                              : row.spScope === 'certificates'
                                ? 'የመረጃ ቅበላና አቅርቦት'
                                : row.spScope === 'timely_birth'
                                  ? 'ወቅታዊ ልደት'
                                  : 'የኩነት ምዝገባ'}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                        {row.plan.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                        {row.achieved.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-slate-700">
                        {row.remaining.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono font-semibold">
                        {row.plan === 0 && row.achieved === 0 ? '—' : `${row.pct}%`}
                      </td>
                      {EVENT_CATS.map((cat) => {
                        const stat = row.byCategory[cat];
                        const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                        const hasActivity = stat.plan > 0 || stat.achieved > 0;
                        return (
                          <td
                            key={`${row.sp.id}-cat-${cat}`}
                            className={`py-2 px-2.5 border border-slate-900 text-right font-mono ${catStyle.subCellBg}`}
                          >
                            {hasActivity ? (
                              <div>
                                <div className="font-bold text-[#0E3A53]">
                                  {stat.achieved.toLocaleString()}
                                </div>
                                <div className="text-[10.5px] text-slate-600">
                                  / {stat.plan.toLocaleString()}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-2 px-2.5 border border-slate-900 text-right font-mono">
                        {row.certPlan > 0 || row.certAchieved > 0 ? (
                          <div>
                            <div className="font-bold text-[#0E3A53]">
                              {row.certAchieved.toLocaleString()}
                            </div>
                            <div className="text-[10.5px] text-slate-600">
                              / {row.certPlan.toLocaleString()}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-slate-800 whitespace-nowrap">
                        {row.avgMinutes > 0 ? `${row.avgMinutes} ደቂቃ` : '—'}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-slate-800">
                        {row.avgQuality > 0 ? `${row.avgQuality}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                {specialistPerformanceRows.length > 1 && (
                  <tfoot>
                    <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                      <td colSpan={2} className="py-2.5 px-3.5 border border-slate-900">
                        ጠቅላላ የባለሙያዎች ድምር
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                        {specialistPerfTotals.plan.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-[#0E3A53]">
                        {specialistPerfTotals.achieved.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                        {specialistPerfTotals.remaining.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono text-emerald-800">
                        {specialistPerfTotals.plan === 0 && specialistPerfTotals.achieved === 0
                          ? '—'
                          : `${specialistPerfTotals.pct}%`}
                      </td>
                      {EVENT_CATS.map((cat) => {
                        const stat = specialistPerfTotals.byCategory[cat];
                        return (
                          <td
                            key={`tot-bpr-${cat}`}
                            className="py-2 px-2.5 border border-slate-900 text-right font-mono"
                          >
                            <div className="text-[#0E3A53]">{stat.achieved.toLocaleString()}</div>
                            <div className="text-[10.5px] text-slate-600 font-normal">
                              / {stat.plan.toLocaleString()}
                            </div>
                          </td>
                        );
                      })}
                      <td className="py-2 px-2.5 border border-slate-900 text-right font-mono">
                        <div className="text-[#0E3A53]">
                          {specialistPerfTotals.certAchieved.toLocaleString()}
                        </div>
                        <div className="text-[10.5px] text-slate-600 font-normal">
                          / {specialistPerfTotals.certPlan.toLocaleString()}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono whitespace-nowrap">
                        {specialistPerfTotals.avgMinutes > 0
                          ? `${specialistPerfTotals.avgMinutes} ደቂቃ`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono">
                        {specialistPerfTotals.avgQuality > 0
                          ? `${specialistPerfTotals.avgQuality}%`
                          : '—'}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </IndividualReportCard>
        </div>

        <PrintSignatureFooter
          teamLeaderName={officeSettings.teamLeaderName}
          specialistName={isLeader ? '' : specialistDisplayName}
          dateLabel={reportDateLabel}
        />
      </section>

      <PrintFallbackModal
        payload={printFallback}
        onClose={() => setPrintFallback(null)}
      />
    </div>
  );
}
