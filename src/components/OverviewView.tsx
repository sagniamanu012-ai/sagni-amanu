import { Fragment } from 'react';
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Database,
  Layers,
  Table2,
  TrendingUp,
} from 'lucide-react';
import {
  CERTIFICATE_TYPE_LABELS,
  DATA_INTAKE_EVENT_ORDER,
  DATA_INTAKE_STAGES,
  DATA_INTAKE_STAGE_LABELS,
  DEFAULT_MONTHLY_CERTIFICATE_TARGETS,
  ETHIOPIAN_MONTHS,
  EVENT_CATEGORY_CELL_STYLES,
  EVENT_CATEGORY_LABELS,
  TIMING_STATUS_LABELS,
} from '../data/crrsaPlanData';
import {
  ActiveTab,
  AnnualCertificateTargets,
  AnnualEventTargets,
  CertificateType,
  DataIntakeMonthlyPlan,
  DataIntakeRecord,
  DataIntakeStage,
  EventCategory,
  MonthlyCertificateTargets,
  MonthlyEventTargets,
  OfficeSettings,
  PublicHolidayEntry,
  RegistrationRecord,
  SpecialistId,
  SpecialistLeaveEntry,
  SpecialistProfile,
  TimingStatus,
  UserRole,
} from '../types/crrsa';
import {
  EthiopianDate,
  ethiopianToJdn,
  formatEthiopianDate,
  getMonthIdFromCalendarMonth,
  getNearestWorkdayEthiopian,
  getTodayEthiopian,
  getWorkWeekFromEthiopianDate,
  getWorkdayIndexInMonth,
  isWeekendEthiopian,
  parseEthiopianDateCompact,
} from '../utils/ethiopianCalendar';
import {
  getHolidayForDate,
  getSpecialistLeaveForDate,
  isHolidayEthiopian,
} from '../utils/ethiopianHolidays';
import {
  distributeMonthlyToWorkday,
  getSpecialistServiceScope,
  isSpecialistEligibleForAnyEvent,
  isSpecialistEligibleForCertServices,
  isSpecialistEligibleForDataIntake,
} from '../utils/planDistribution';
import {
  getDynamicIntakeStagePlan,
  getRegisteredEventsCount,
  isCertServiceRecord,
  isNewEventRegistration,
  recordMatchesCertServiceType,
  recordMatchesEthiopianDate,
} from '../utils/planPeriodHelpers';
import { CrrsaLogo } from './CrrsaLogo';

interface OverviewViewProps {
  activeRole: UserRole;
  activeSpecialistId: SpecialistId;
  officeSettings: OfficeSettings;
  specialists: SpecialistProfile[];
  records: RegistrationRecord[];
  dataIntakeRecords: DataIntakeRecord[];
  dataIntakeMonthlyPlan: DataIntakeMonthlyPlan;
  annualEvents: AnnualEventTargets;
  annualCerts: AnnualCertificateTargets;
  monthlyEvents: MonthlyEventTargets[];
  monthlyCerts?: MonthlyCertificateTargets[];
  specialistLeaves?: SpecialistLeaveEntry[];
  customHolidays?: PublicHolidayEntry[];
  disabledHolidayIds?: string[];
  onNavigate: (tab: ActiveTab) => void;
  onQuickSelectSpecialist: (specialistId: SpecialistId) => void;
}


export function OverviewView({
  activeRole,
  activeSpecialistId,
  officeSettings,
  specialists,
  records,
  dataIntakeRecords,
  annualEvents,
  annualCerts,
  monthlyEvents,
  monthlyCerts = DEFAULT_MONTHLY_CERTIFICATE_TARGETS,
  specialistLeaves = [],
  customHolidays = [],
  disabledHolidayIds = [],
}: OverviewViewProps) {
  const isLeader = activeRole === 'team_leader';
  const scopeKey: 'woreda' | SpecialistId = isLeader ? 'woreda' : activeSpecialistId;
  const activeSpecialist = specialists.find((s) => s.id === activeSpecialistId);
  const activeScope = getSpecialistServiceScope(activeSpecialist);
  const canDoEvents = isLeader || isSpecialistEligibleForAnyEvent(activeSpecialist);
  const canDoCertServices = isLeader || isSpecialistEligibleForCertServices(activeSpecialist);
  const canDoCerts = isLeader || isSpecialistEligibleForDataIntake(activeSpecialist);
  const isCertOnlySpecialist = !isLeader && canDoCerts && !canDoEvents && !canDoCertServices;
  const isDualSpecialist = !isLeader && canDoEvents && canDoCerts;
  const isEventsCertsSpecialist =
    !isLeader && canDoEvents && canDoCertServices && !canDoCerts;
  const isTimelyOnlySpecialist =
    !isLeader &&
    (activeScope === 'timely_birth' || activeScope === 'timely_birth_both');

  const visibleCertTypes: CertificateType[] = (
    ['correction', 'renewal', 'copy', 'verification'] as CertificateType[]
  ).filter(
    (ct) =>
      ct !== 'verification' ||
      (annualCerts.verification?.[scopeKey] ?? 0) > 0 ||
      records.some(
        (r) =>
          r.kind === 'certificate' &&
          !r.dataIntakeTask &&
          r.certificateType === 'verification' &&
          (isLeader || r.specialistId === activeSpecialistId)
      )
  );

  const scopedRecords = isLeader
    ? records
    : records.filter((r) => r.specialistId === activeSpecialistId);

  const totalEventPlan = !canDoEvents
    ? 0
    : Object.values(annualEvents).reduce(
        (sum, cat) =>
          sum +
          (cat.timely[scopeKey] ?? 0) +
          (cat.late[scopeKey] ?? 0) +
          (cat.overdue[scopeKey] ?? 0),
        0
      );
  const totalCertServicePlan = !canDoCertServices
    ? 0
    : (['correction', 'renewal', 'copy', 'verification'] as CertificateType[]).reduce(
        (sum, ct) => sum + (annualCerts[ct]?.[scopeKey] ?? 0),
        0
      );
  const annualIntakeBasePlan = !canDoCerts
    ? 0
    : getRegisteredEventsCount(records, () => true);
  const totalDataIntakePlan = !canDoCerts
    ? 0
    : DATA_INTAKE_EVENT_ORDER.reduce(
        (sum, cat) =>
          sum +
          DATA_INTAKE_STAGES.reduce(
            (sSt, st) => sSt + getDynamicIntakeStagePlan(records, cat, st, () => true),
            0
          ),
        0
      );
  const totalCertPlan = !canDoCerts ? 0 : totalDataIntakePlan;
  const grandTotalPlan = totalEventPlan + totalCertServicePlan + totalCertPlan;

  const scopedDataIntakeRecords = isLeader
    ? dataIntakeRecords
    : dataIntakeRecords.filter((r) => r.specialistId === activeSpecialistId);

  const eventRecords = scopedRecords.filter(isNewEventRegistration);
  const certServiceRecords = scopedRecords.filter(isCertServiceRecord);
  const certRecords = scopedRecords.filter(
    (r) => r.kind === 'certificate' && Boolean(r.dataIntakeTask)
  );

  const totalEventAchieved = eventRecords.reduce((s, r) => s + r.quantity, 0);
  const totalCertServiceAchieved = !canDoCertServices
    ? 0
    : certServiceRecords.reduce((s, r) => s + r.quantity, 0);
  const totalDataIntakeAchieved = !canDoCerts
    ? 0
    : scopedDataIntakeRecords.reduce((s, r) => s + r.maleCount + r.femaleCount, 0);
  const totalCertAchieved =
    certRecords.reduce((s, r) => s + r.quantity, 0) + totalDataIntakeAchieved;
  const grandTotalAchieved = totalEventAchieved + totalCertServiceAchieved + totalCertAchieved;

  const completionPct =
    grandTotalPlan > 0 ? Math.round((grandTotalAchieved / grandTotalPlan) * 1000) / 10 : 0;
  const eventCompletionPct =
    totalEventPlan > 0 ? Math.round((totalEventAchieved / totalEventPlan) * 1000) / 10 : 0;
  const certServiceCompletionPct =
    totalCertServicePlan > 0
      ? Math.round((totalCertServiceAchieved / totalCertServicePlan) * 1000) / 10
      : 0;
  const certCompletionPct =
    totalCertPlan > 0 ? Math.round((totalCertAchieved / totalCertPlan) * 1000) / 10 : 0;

  const eventCategories: EventCategory[] = isTimelyOnlySpecialist
    ? ['birth']
    : ['birth', 'death', 'marriage', 'divorce', 'adoption'];

  const timingsForCat = (cat: EventCategory): TimingStatus[] =>
    isTimelyOnlySpecialist && cat === 'birth' ? ['timely'] : ['timely', 'late', 'overdue'];

  // Daily (Today) & Weekly (This Week) targets & execution for Specialist Overview
  const rawTodayEth = getTodayEthiopian();
  const isCalendarWeekendToday = isWeekendEthiopian(rawTodayEth);
  const todayEth = getNearestWorkdayEthiopian(rawTodayEth);
  const todayWorkWeek = getWorkWeekFromEthiopianDate(todayEth);
  const weekStartJdn = ethiopianToJdn(
    todayWorkWeek.monday.year,
    todayWorkWeek.monday.month,
    todayWorkWeek.monday.day
  );
  const weekEndJdn = weekStartJdn + 6;

  const parseRecEth = (rec: { ethDate?: EthiopianDate; dateEC: string }): EthiopianDate | null =>
    rec.ethDate ?? parseEthiopianDateCompact(rec.dateEC);

  const isTodayRecord = (rec: { ethDate?: EthiopianDate; dateEC: string }): boolean => {
    const d = parseRecEth(rec);
    return Boolean(d && d.year === todayEth.year && d.month === todayEth.month && d.day === todayEth.day);
  };

  const isThisWeekRecord = (rec: { ethDate?: EthiopianDate; dateEC: string }): boolean => {
    const d = parseRecEth(rec);
    if (!d) return false;
    const j = ethiopianToJdn(d.year, d.month, d.day);
    return j >= weekStartJdn && j <= weekEndJdn;
  };

  const isHolidayDate = (d: EthiopianDate) =>
    isHolidayEthiopian(d, customHolidays, disabledHolidayIds);
  const todayHoliday = getHolidayForDate(todayEth, customHolidays, disabledHolidayIds);
  const todayLeave = !isLeader
    ? getSpecialistLeaveForDate(specialistLeaves, activeSpecialistId, todayEth)
    : null;

  const getDailyEventPlan = (cat: EventCategory, timing: TimingStatus): number => {
    if (todayEth.month === 13 || todayHoliday || todayLeave) return 0;
    const mId = getMonthIdFromCalendarMonth(todayEth.month);
    const mRow = monthlyEvents.find((m) => m.monthId === mId);
    const monthlyVal = mRow ? (mRow[cat][timing][activeSpecialistId] ?? 0) : 0;
    const { index, totalWorkdays } = getWorkdayIndexInMonth(todayEth, isHolidayDate);
    return distributeMonthlyToWorkday(monthlyVal, totalWorkdays, index);
  };

  const getDailyScopedEventPlan = (cat: EventCategory, timing: TimingStatus): number => {
    if (todayEth.month === 13 || todayHoliday || todayLeave) return 0;
    const mId = getMonthIdFromCalendarMonth(todayEth.month);
    const mRow = monthlyEvents.find((m) => m.monthId === mId);
    const monthlyVal = mRow ? (mRow[cat][timing][scopeKey] ?? 0) : 0;
    const { index, totalWorkdays } = getWorkdayIndexInMonth(todayEth, isHolidayDate);
    return distributeMonthlyToWorkday(monthlyVal, totalWorkdays, index);
  };

  const getWeeklyEventPlan = (cat: EventCategory, timing: TimingStatus): number => {
    return todayWorkWeek.days.reduce((sum, dayObj) => {
      if (dayObj.date.month === 13 || isHolidayDate(dayObj.date)) return sum;
      if (!isLeader && getSpecialistLeaveForDate(specialistLeaves, activeSpecialistId, dayObj.date)) {
        return sum;
      }
      const mId = getMonthIdFromCalendarMonth(dayObj.date.month);
      const mRow = monthlyEvents.find((m) => m.monthId === mId);
      const monthlyVal = mRow ? (mRow[cat][timing][activeSpecialistId] ?? 0) : 0;
      const { index, totalWorkdays } = getWorkdayIndexInMonth(dayObj.date, isHolidayDate);
      return sum + distributeMonthlyToWorkday(monthlyVal, totalWorkdays, index);
    }, 0);
  };

  const getDailyIntakePlan = (cat: EventCategory, stage: DataIntakeStage): number => {
    if (todayEth.month === 13 || todayHoliday || todayLeave) return 0;
    return getDynamicIntakeStagePlan(records, cat, stage, isTodayRecord);
  };

  const getDailyCertServicePlan = (ct: CertificateType): number => {
    if (todayEth.month === 13 || todayHoliday || todayLeave) return 0;
    const mId = getMonthIdFromCalendarMonth(todayEth.month);
    const mRow = monthlyCerts.find((m) => m.monthId === mId);
    const monthlyVal = mRow ? (mRow[ct]?.[scopeKey] ?? 0) : 0;
    const { index, totalWorkdays } = getWorkdayIndexInMonth(todayEth, isHolidayDate);
    return distributeMonthlyToWorkday(monthlyVal, totalWorkdays, index);
  };

  const getWeeklyCertServicePlan = (ct: CertificateType): number => {
    return todayWorkWeek.days.reduce((sum, dayObj) => {
      if (dayObj.date.month === 13 || isHolidayDate(dayObj.date)) return sum;
      if (!isLeader && getSpecialistLeaveForDate(specialistLeaves, activeSpecialistId, dayObj.date)) {
        return sum;
      }
      const mId = getMonthIdFromCalendarMonth(dayObj.date.month);
      const mRow = monthlyCerts.find((m) => m.monthId === mId);
      const monthlyVal = mRow ? (mRow[ct]?.[scopeKey] ?? 0) : 0;
      const { index, totalWorkdays } = getWorkdayIndexInMonth(dayObj.date, isHolidayDate);
      return sum + distributeMonthlyToWorkday(monthlyVal, totalWorkdays, index);
    }, 0);
  };

  const getCertServiceAchievedByMatcher = (
    ct: CertificateType,
    matcher: (r: RegistrationRecord) => boolean
  ): number =>
    certServiceRecords
      .filter((r) => recordMatchesCertServiceType(r, ct) && matcher(r))
      .reduce((s, r) => s + r.quantity, 0);

  const getWeeklyIntakePlan = (cat: EventCategory, stage: DataIntakeStage): number => {
    return todayWorkWeek.days.reduce((sum, dayObj) => {
      if (dayObj.date.month === 13 || isHolidayDate(dayObj.date)) return sum;
      if (!isLeader && getSpecialistLeaveForDate(specialistLeaves, activeSpecialistId, dayObj.date)) {
        return sum;
      }
      return (
        sum +
        getDynamicIntakeStagePlan(records, cat, stage, (r) =>
          recordMatchesEthiopianDate(r, dayObj.date)
        )
      );
    }, 0);
  };

  const getEventAchievedByMatcher = (
    cat: EventCategory,
    timing: TimingStatus,
    matcher: (r: RegistrationRecord) => boolean
  ): number =>
    eventRecords
      .filter((r) => r.eventCategory === cat && r.timingStatus === timing && matcher(r))
      .reduce((s, r) => s + r.quantity, 0);

  const getIntakeAchievedByMatcher = (
    cat: EventCategory,
    stage: DataIntakeStage,
    matcher: (r: { ethDate?: EthiopianDate; dateEC: string }) => boolean
  ): number => {
    const panelQty = scopedDataIntakeRecords
      .filter((r) => r.eventCategory === cat && r.stage === stage && matcher(r))
      .reduce((s, r) => s + r.maleCount + r.femaleCount, 0);
    const stdQty = certRecords
      .filter((r) => r.eventCategory === cat && r.dataIntakeTask === stage && matcher(r))
      .reduce((s, r) => s + r.quantity, 0);
    return panelQty + stdQty;
  };

  const dailyEventTotalPlan = !canDoEvents
    ? 0
    : eventCategories.reduce(
        (sum, cat) =>
          sum + timingsForCat(cat).reduce((s, t) => s + getDailyEventPlan(cat, t), 0),
        0
      );
  const scopedDailyEventTotalPlan = !canDoEvents
    ? 0
    : eventCategories.reduce(
        (sum, cat) =>
          sum + timingsForCat(cat).reduce((s, t) => s + getDailyScopedEventPlan(cat, t), 0),
        0
      );
  const dailyEventTotalAchieved = !canDoEvents
    ? 0
    : eventCategories.reduce(
        (sum, cat) =>
          sum +
          timingsForCat(cat).reduce(
            (s, t) => s + getEventAchievedByMatcher(cat, t, isTodayRecord),
            0
          ),
        0
      );

  const weeklyEventTotalPlan = !canDoEvents
    ? 0
    : eventCategories.reduce(
        (sum, cat) =>
          sum + timingsForCat(cat).reduce((s, t) => s + getWeeklyEventPlan(cat, t), 0),
        0
      );
  const weeklyEventTotalAchieved = !canDoEvents
    ? 0
    : eventCategories.reduce(
        (sum, cat) =>
          sum +
          timingsForCat(cat).reduce(
            (s, t) => s + getEventAchievedByMatcher(cat, t, isThisWeekRecord),
            0
          ),
        0
      );

  const dailyIntakeBasePlan = !canDoCerts
    ? 0
    : DATA_INTAKE_EVENT_ORDER.reduce(
        (sum, cat) => sum + getDailyIntakePlan(cat, 'received'),
        0
      );
  const dailyIntakeTotalPlan = !canDoCerts
    ? 0
    : DATA_INTAKE_EVENT_ORDER.reduce(
        (sum, cat) =>
          sum + DATA_INTAKE_STAGES.reduce((s, st) => s + getDailyIntakePlan(cat, st), 0),
        0
      );
  const dailyIntakeTotalAchieved = !canDoCerts
    ? 0
    : DATA_INTAKE_EVENT_ORDER.reduce(
        (sum, cat) =>
          sum +
          DATA_INTAKE_STAGES.reduce(
            (s, st) => s + getIntakeAchievedByMatcher(cat, st, isTodayRecord),
            0
          ),
        0
      );

  const dailyCertServiceTotalPlan = !canDoCertServices
    ? 0
    : visibleCertTypes.reduce((sum, ct) => sum + getDailyCertServicePlan(ct), 0);
  const dailyCertServiceTotalAchieved = !canDoCertServices
    ? 0
    : visibleCertTypes.reduce(
        (sum, ct) => sum + getCertServiceAchievedByMatcher(ct, isTodayRecord),
        0
      );

  const weeklyCertServiceTotalPlan = !canDoCertServices
    ? 0
    : visibleCertTypes.reduce((sum, ct) => sum + getWeeklyCertServicePlan(ct), 0);
  const weeklyCertServiceTotalAchieved = !canDoCertServices
    ? 0
    : visibleCertTypes.reduce(
        (sum, ct) => sum + getCertServiceAchievedByMatcher(ct, isThisWeekRecord),
        0
      );

  const weeklyIntakeBasePlan = !canDoCerts
    ? 0
    : DATA_INTAKE_EVENT_ORDER.reduce(
        (sum, cat) => sum + getWeeklyIntakePlan(cat, 'received'),
        0
      );
  const weeklyIntakeTotalPlan = !canDoCerts
    ? 0
    : DATA_INTAKE_EVENT_ORDER.reduce(
        (sum, cat) =>
          sum + DATA_INTAKE_STAGES.reduce((s, st) => s + getWeeklyIntakePlan(cat, st), 0),
        0
      );
  const weeklyIntakeTotalAchieved = !canDoCerts
    ? 0
    : DATA_INTAKE_EVENT_ORDER.reduce(
        (sum, cat) =>
          sum +
          DATA_INTAKE_STAGES.reduce(
            (s, st) => s + getIntakeAchievedByMatcher(cat, st, isThisWeekRecord),
            0
          ),
        0
      );

  const formatPct = (achieved: number, plan: number): string => {
    if (plan === 0 && achieved === 0) return '—';
    if (plan === 0 && achieved > 0) return '100%';
    return `${Math.round((achieved / plan) * 1000) / 10}%`;
  };

  return (
    <div className="space-y-6">
      {/* Executive Institutional Hero Masthead */}
      <section className="relative overflow-hidden rounded-2xl bg-[#0E3A53] text-white border border-[#0E3A53] shadow-sm">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)',
            backgroundSize: '20px 20px',
          }}
          aria-hidden="true"
        />
        <div className="relative p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="flex items-start gap-4 min-w-0">
            <CrrsaLogo className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 bg-white rounded-full p-1 shadow-sm" />
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-medium text-sky-200 flex flex-wrap items-center gap-2">
                <span>
                  {isLeader
                    ? `የኩነት ቡድን${
                        officeSettings.teamLeaderName.trim()
                          ? ` (${officeSettings.teamLeaderName})`
                          : ''
                      }`
                    : `${activeSpecialist?.codeLabel ?? ''}${
                        activeSpecialist?.fullName.trim()
                          ? ` — ${activeSpecialist.fullName}`
                          : ''
                      }`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{officeSettings.fiscalYear} በጀት ዓመት</span>
              </div>
              <h2 className="text-xl sm:text-2xl lg:text-[26px] font-bold tracking-tight text-white text-balance leading-snug">
                {officeSettings.officeName}
              </h2>
              {!isLeader && (
                <p className="text-xs sm:text-sm text-sky-100/90 max-w-2xl">
                  በኩነት ቡድን መሪ የተሰጠ ዓመታዊ፣ ወርሃዊና ዕለታዊ ዕቅድ እና የተመዘገበ ክንውን አጠቃላይ እይታ
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-5 lg:border-l lg:border-white/15 lg:pl-6 shrink-0 tabular-nums">
            <div>
              <div className="text-[11px] font-medium text-sky-200">የዛሬ ቀን</div>
              <div className="text-sm sm:text-base font-bold text-white mt-0.5">
                {formatEthiopianDate(todayEth)}
              </div>
              {isCalendarWeekendToday && (
                <div className="text-[11px] text-sky-200/90">ቀጣዩ የስራ ቀን</div>
              )}
              {todayHoliday && (
                <div className="text-[11px] font-semibold text-rose-200">
                  የበአል ቀን ({todayHoliday.name})
                </div>
              )}
              {!todayHoliday && todayLeave && (
                <div className="text-[11px] font-semibold text-amber-200">
                  ፍቃድ ላይ ({todayLeave.reason || 'ስራ ላይ አይደሉም'})
                </div>
              )}
            </div>
            <div className="h-9 w-px bg-white/15 hidden sm:block" aria-hidden="true" />
            <div>
              <div className="text-[11px] font-medium text-sky-200">የዚህ ሳምንት ቀናት</div>
              <div className="text-sm sm:text-base font-bold font-mono text-white mt-0.5">
                {todayWorkWeek.days[0].compact} – {todayWorkWeek.days[4].compact}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* KPI Strip: Events, Civil Certificates & Data Intake Separated */}
      <section
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          isEventsCertsSpecialist
            ? 'xl:grid-cols-4'
            : 'md:grid-cols-3'
        } gap-4`}
      >
        {isLeader || isDualSpecialist ? (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 transition-colors">
            <div className="h-1 bg-[#0E3A53]" aria-hidden="true" />
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="text-xs font-semibold text-slate-600">
                  {isLeader ? 'ዓመታዊ ጠቅላላ ዕቅድ — ኩነት' : 'የተሰጠኝ ዓመታዊ ዕቅድ — ኩነት'}
                </div>
                <div className="w-8 h-8 rounded-lg bg-[#0E3A53]/8 text-[#0E3A53] flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                  {totalEventPlan.toLocaleString()}
                </span>
                <span className="text-xs font-medium text-slate-500">ኩነት</span>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-500 tabular-nums">
                {isLeader
                  ? `የሲቪል ማስረጃ: ${totalCertServicePlan.toLocaleString()} · ድምር: ${(totalEventPlan + totalCertServicePlan).toLocaleString()}`
                  : isTimelyOnlySpecialist
                    ? 'ወቅታዊ ልደት ብቻ'
                    : 'በወቅቱ · በዘገየ · ጊዜ ገደቡ ያለፈ'}
              </div>
            </div>
          </div>
        ) : isEventsCertsSpecialist ? (
          <>
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 transition-colors">
              <div className="h-1 bg-[#0E3A53]" aria-hidden="true" />
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs font-semibold text-slate-600">
                    የተሰጠኝ ዓመታዊ ዕቅድ — ኩነት
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-[#0E3A53]/8 text-[#0E3A53] flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                    {totalEventPlan.toLocaleString()}
                  </span>
                  <span className="text-xs font-medium text-slate-500">ኩነት</span>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-500 tabular-nums">
                  ልደት · ሞት · ጋብቻ · ፍቺ · ጉዲፈቻ
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 transition-colors">
              <div className="h-1 bg-teal-600" aria-hidden="true" />
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-xs font-semibold text-slate-600">
                    የኩነት አገልግሎት ዕቅድ
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                    <Table2 className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                    {totalCertServicePlan.toLocaleString()}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    አገልግሎት (ድምር {(totalEventPlan + totalCertServicePlan).toLocaleString()})
                  </span>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-500 tabular-nums">
                  ዕርማት · እድሳት · ግልባጭ
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 transition-colors">
            <div className="h-1 bg-[#0E3A53]" aria-hidden="true" />
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="text-xs font-semibold text-slate-600">
                  {isCertOnlySpecialist
                    ? 'ዓመታዊ ጠቅላላ ዕቅድ — መረጃ ቅበላና አቅርቦት'
                    : 'ዓመታዊ ጠቅላላ ዕቅድ — ኩነት'}
                </div>
                <div className="w-8 h-8 rounded-lg bg-[#0E3A53]/8 text-[#0E3A53] flex items-center justify-center shrink-0">
                  {isCertOnlySpecialist ? (
                    <Database className="w-4 h-4" />
                  ) : (
                    <Layers className="w-4 h-4" />
                  )}
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                  {(isCertOnlySpecialist ? annualIntakeBasePlan : totalEventPlan).toLocaleString()}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  {isCertOnlySpecialist ? 'ኩነት (መነሻ)' : 'ኩነት'}
                </span>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-500 tabular-nums">
                {isCertOnlySpecialist
                  ? `በክብር መዝገብ ሹም ምዝገባ ላይ የተመሰረተ · 3 ደረጃ ድምር: ${totalDataIntakePlan.toLocaleString()}`
                  : isTimelyOnlySpecialist
                    ? `ወቅታዊ ልደት: ${totalEventPlan.toLocaleString()}`
                    : `የኩነት ምዝገባ ዕቅድ: ${totalEventPlan.toLocaleString()}`}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 transition-colors">
          <div className="h-1 bg-indigo-600" aria-hidden="true" />
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="text-xs font-semibold text-slate-600">እስካሁን የተመዘገበ ክንውን</div>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            {isLeader || isDualSpecialist ? (
              <div className="mt-3 space-y-2 tabular-nums">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-slate-600">
                    {isLeader ? 'ኩነት / የሲቪል ማስረጃ' : 'ኩነት'}
                  </span>
                  <span className="text-xl font-bold text-[#0E3A53] font-mono">
                    {isLeader
                      ? `${totalEventAchieved.toLocaleString()} / ${totalCertServiceAchieved.toLocaleString()}`
                      : totalEventAchieved.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 border-t border-slate-100 pt-2">
                  <span className="text-xs text-slate-600">መረጃ ቅበላና አቅርቦት</span>
                  <span className="text-xl font-bold text-[#0E3A53] font-mono">
                    {totalCertAchieved.toLocaleString()}
                  </span>
                </div>
              </div>
            ) : isEventsCertsSpecialist ? (
              <div className="mt-3 space-y-2 tabular-nums">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-slate-600">ኩነት</span>
                  <span className="text-xl font-bold text-[#0E3A53] font-mono">
                    {totalEventAchieved.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2 border-t border-slate-100 pt-2">
                  <span className="text-xs text-slate-600">የሲቪል ማስረጃ</span>
                  <span className="text-xl font-bold text-[#0E3A53] font-mono">
                    {totalCertServiceAchieved.toLocaleString()}
                  </span>
                </div>
              </div>
            ) : (
              <>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-[#0E3A53] font-mono tabular-nums tracking-tight">
                    {grandTotalAchieved.toLocaleString()}
                  </span>
                  <span className="text-xs font-medium text-slate-500">መዝገብ</span>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-500 tabular-nums">
                  {isCertOnlySpecialist
                    ? `የመረጃ ቅበላና አቅርቦት ክንውን: ${totalCertAchieved.toLocaleString()}`
                    : `የኩነት ክንውን: ${totalEventAchieved.toLocaleString()}`}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 transition-colors">
          <div className="h-1 bg-emerald-600" aria-hidden="true" />
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="text-xs font-semibold text-slate-600">አጠቃላይ የዕቅድ አፈጻጸም</div>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            {isLeader || isDualSpecialist ? (
              <div className="mt-3 space-y-3 tabular-nums">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-600">
                      {isLeader ? 'ኩነት እና ማስረጃ' : 'ኩነት'}
                    </span>
                    <span className="font-bold text-emerald-700 font-mono">
                      {isLeader
                        ? formatPct(
                            totalEventAchieved + totalCertServiceAchieved,
                            totalEventPlan + totalCertServicePlan
                          )
                        : `${eventCompletionPct}%`}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0E3A53] rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          isLeader && totalEventPlan + totalCertServicePlan > 0
                            ? Math.round(
                                ((totalEventAchieved + totalCertServiceAchieved) /
                                  (totalEventPlan + totalCertServicePlan)) *
                                  1000
                              ) / 10
                            : eventCompletionPct
                        )}%`,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-600">መረጃ ቅበላና አቅርቦት</span>
                    <span className="font-bold text-emerald-700 font-mono">
                      {certCompletionPct}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, certCompletionPct)}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : isEventsCertsSpecialist ? (
              <div className="mt-3 space-y-3 tabular-nums">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-600">ኩነት</span>
                    <span className="font-bold text-emerald-700 font-mono">
                      {eventCompletionPct}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0E3A53] rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, eventCompletionPct)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-600">የሲቪል ማስረጃ</span>
                    <span className="font-bold text-emerald-700 font-mono">
                      {certServiceCompletionPct}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, certServiceCompletionPct)}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-emerald-700 font-mono tabular-nums tracking-tight">
                    {completionPct}%
                  </span>
                  <span className="text-xs font-medium text-slate-500">ከዓመታዊ ዕቅድ</span>
                </div>
                <div className="mt-3.5 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, completionPct)}%` }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Specialist Only: Daily (Today) & Weekly (This Week) Plan & Execution Tables */}
      {!isLeader && (
        <div className="space-y-6">
          {/* 1. Daily / Today Plan & Execution Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53] flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-[#0E3A53]" />
                  <span>የዛሬ (ቀናዊ) ዕቅድ እና አፈጻጸም</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {formatEthiopianDate(todayEth)}
                  {isCalendarWeekendToday ? ' (ቀጣዩ የስራ ቀን)' : ''} · የዛሬ ዕቅድ፣ ዛሬ የተሰራ ክንውን፣ ቀሪ እና አፈጻጸም (%)
                </p>
              </div>
              <div className="flex items-center gap-5 text-xs tabular-nums self-start sm:self-auto">
                <div>
                  <span className="text-slate-500">የዛሬ ዕቅድ: </span>
                  <span className="font-mono font-bold text-slate-900">
                    {(dailyEventTotalPlan + dailyCertServiceTotalPlan + dailyIntakeBasePlan).toLocaleString()}
                  </span>
                  {canDoCerts && dailyIntakeTotalPlan > 0 && (
                    <span className="text-slate-500 ml-1">
                      (3 ደረጃ: {dailyIntakeTotalPlan.toLocaleString()})
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500">ክንውን: </span>
                  <span className="font-mono font-bold text-[#0E3A53]">
                    {(dailyEventTotalAchieved + dailyCertServiceTotalAchieved + dailyIntakeTotalAchieved).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">አፈጻጸም: </span>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatPct(
                      dailyEventTotalAchieved + dailyCertServiceTotalAchieved + dailyIntakeTotalAchieved,
                      dailyEventTotalPlan + dailyCertServiceTotalPlan + dailyIntakeTotalPlan
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-5 p-4 sm:p-5">
              {canDoEvents && (
                <div className="overflow-x-auto rounded-lg border border-slate-300">
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-300 text-xs font-extrabold text-[#0E3A53]">
                    የክብር መዝገብ ሹም — የዛሬ (ቀናዊ) ዕቅድ እና ክንውን ሰንጠረዥ
                  </div>
                  <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                    <thead>
                      <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] sm:text-[13px] font-extrabold tracking-wide">
                        <th className="py-2.5 px-4 border border-slate-900">የኩነት አይነት</th>
                        <th className="py-2.5 px-4 border border-slate-900">የጊዜ ሁኔታ</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">የዛሬ ዕቅድ</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">ዛሬ የተሰራ ክንውን</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">ቀሪ</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900">
                      {eventCategories.map((cat) => {
                        const rowTimings = timingsForCat(cat);
                        const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                        return rowTimings.map((timing, tIdx) => {
                          const plan = getDailyEventPlan(cat, timing);
                          const achieved = getEventAchievedByMatcher(cat, timing, isTodayRecord);
                          const remaining = Math.max(0, plan - achieved);
                          return (
                            <tr key={`daily-ev-comb-${cat}-${timing}`} className={`${catStyle.subCellBg} ${catStyle.rowHover}`}>
                              {tIdx === 0 && (
                                <td
                                  rowSpan={rowTimings.length}
                                  className={`py-2.5 px-4 border border-slate-900 font-bold align-middle whitespace-nowrap ${catStyle.cellBg}`}
                                >
                                  <span className="inline-flex items-center gap-2">
                                    <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`} aria-hidden="true" />
                                    <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                                  </span>
                                </td>
                              )}
                              <td className="py-2.5 px-4 border border-slate-900 text-slate-800 whitespace-nowrap">
                                {TIMING_STATUS_LABELS[timing]}
                              </td>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-slate-900">
                                {plan.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-semibold text-[#0E3A53]">
                                {achieved.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-700">
                                {remaining.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800 font-semibold">
                                {formatPct(achieved, plan)}
                              </td>
                            </tr>
                          );
                        });
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                        <td colSpan={2} className="py-2.5 px-4 border border-slate-900">
                          ጠቅላላ የዛሬ ዕቅድና ክንውን ድምር
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          {dailyEventTotalPlan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                          {dailyEventTotalAchieved.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          {Math.max(0, dailyEventTotalPlan - dailyEventTotalAchieved).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                          {formatPct(dailyEventTotalAchieved, dailyEventTotalPlan)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {canDoCertServices && (
                <div className="overflow-x-auto rounded-lg border border-slate-300">
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-300 text-xs font-extrabold text-[#0E3A53]">
                    የኩነት አገልግሎት — የዛሬ (ቀናዊ) ዕቅድ እና ክንውን ሰንጠረዥ
                  </div>
                  <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                    <thead>
                      <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] sm:text-[13px] font-extrabold tracking-wide">
                        <th className="py-2.5 px-4 border border-slate-900">የአገልግሎት አይነት</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">የዛሬ ዕቅድ</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">ዛሬ የተሰራ ክንውን</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">ቀሪ</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900">
                      {visibleCertTypes.map((ct) => {
                        const plan = getDailyCertServicePlan(ct);
                        const achieved = getCertServiceAchievedByMatcher(ct, isTodayRecord);
                        const remaining = Math.max(0, plan - achieved);
                        return (
                          <tr key={`daily-cs-${ct}`} className="bg-teal-50/40 hover:bg-teal-50/80">
                            <td className="py-2.5 px-4 border border-slate-900 font-bold text-slate-900 whitespace-nowrap">
                              {CERTIFICATE_TYPE_LABELS[ct]}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-slate-900">
                              {plan.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-semibold text-[#0E3A53]">
                              {achieved.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-700">
                              {remaining.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800 font-semibold">
                              {formatPct(achieved, plan)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                        <td className="py-2.5 px-4 border border-slate-900">ጠቅላላ የሲቪል ማስረጃ ድምር</td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          {dailyCertServiceTotalPlan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                          {dailyCertServiceTotalAchieved.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          {Math.max(0, dailyCertServiceTotalPlan - dailyCertServiceTotalAchieved).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                          {formatPct(dailyCertServiceTotalAchieved, dailyCertServiceTotalPlan)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {canDoCerts && (
                <div className="overflow-x-auto rounded-lg border border-slate-300">
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#0E3A53]">
                    <span>የመረጃ ቅበላና አቅርቦት — የዛሬ (ቀናዊ) ዕቅድ እና ክንውን ሰንጠረዥ</span>
                    <span className="font-medium text-slate-600 tabular-nums">
                      የዛሬ የክብር መዝገብ ሹም ምዝገባ (መነሻ ዕቅድ):{' '}
                      <strong className="font-mono text-[#0E3A53]">
                        {dailyIntakeBasePlan.toLocaleString()}
                      </strong>
                    </span>
                  </div>
                  <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                    <thead>
                      <tr className="bg-[#0E3A53] text-white border-b border-slate-900 text-[12px] font-extrabold tracking-wide">
                        <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 align-middle">
                          የኩነት ዓይነት
                        </th>
                        {DATA_INTAKE_STAGES.map((st) => (
                          <th key={st} colSpan={2} className="py-2 px-2.5 border border-slate-900 text-center whitespace-nowrap">
                            {DATA_INTAKE_STAGE_LABELS[st]}
                          </th>
                        ))}
                        <th colSpan={4} className="py-2 px-3 border border-slate-900 text-center whitespace-nowrap bg-[#164b68]">
                          ጠቅላላ የዛሬ ድምር
                        </th>
                      </tr>
                      <tr className="bg-[#164b68] text-white border-b-2 border-slate-950 text-[11px] font-bold">
                        {DATA_INTAKE_STAGES.map((st) => (
                          <Fragment key={`daily-sub-${st}`}>
                            <th className="py-1.5 px-2.5 border border-slate-900 text-right">ዕቅድ</th>
                            <th className="py-1.5 px-2.5 border border-slate-900 text-right">ክንውን</th>
                          </Fragment>
                        ))}
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ዕቅድ</th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ክንውን</th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">ቀሪ</th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right whitespace-nowrap">አፈጻጸም (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900">
                      {DATA_INTAKE_EVENT_ORDER.map((cat) => {
                        const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                        const rowPlan = DATA_INTAKE_STAGES.reduce(
                          (s, st) => s + getDailyIntakePlan(cat, st),
                          0
                        );
                        const rowAchieved = DATA_INTAKE_STAGES.reduce(
                          (s, st) => s + getIntakeAchievedByMatcher(cat, st, isTodayRecord),
                          0
                        );
                        return (
                          <tr key={`daily-di-comb-${cat}`} className={`${catStyle.subCellBg} ${catStyle.rowHover}`}>
                            <td className={`py-2.5 px-3 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}>
                              <span className="inline-flex items-center gap-2">
                                <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`} aria-hidden="true" />
                                <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                              </span>
                            </td>
                            {DATA_INTAKE_STAGES.map((st) => {
                              const stPlan = getDailyIntakePlan(cat, st);
                              const stAch = getIntakeAchievedByMatcher(cat, st, isTodayRecord);
                              return (
                                <Fragment key={st}>
                                  <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-slate-900">
                                    {stPlan.toLocaleString()}
                                  </td>
                                  <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-slate-800">
                                    <span className={stAch > 0 ? 'text-[#0E3A53] font-semibold' : ''}>
                                      {stAch.toLocaleString()}
                                    </span>
                                  </td>
                                </Fragment>
                              );
                            })}
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-bold text-slate-900">
                              {rowPlan.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono font-semibold text-[#0E3A53]">
                              {rowAchieved.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-slate-700">
                              {Math.max(0, rowPlan - rowAchieved).toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-emerald-800 font-semibold">
                              {formatPct(rowAchieved, rowPlan)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                        <td className="py-2.5 px-3 border border-slate-900">ጠቅላላ የዛሬ ዕቅድና ክንውን ድምር</td>
                        {DATA_INTAKE_STAGES.map((st) => {
                          const stPlanSum = DATA_INTAKE_EVENT_ORDER.reduce(
                            (s, cat) => s + getDailyIntakePlan(cat, st),
                            0
                          );
                          const stAchSum = DATA_INTAKE_EVENT_ORDER.reduce(
                            (s, cat) => s + getIntakeAchievedByMatcher(cat, st, isTodayRecord),
                            0
                          );
                          return (
                            <Fragment key={`tot-daily-${st}`}>
                              <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                                {stPlanSum.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-[#0E3A53]">
                                {stAchSum.toLocaleString()}
                              </td>
                            </Fragment>
                          );
                        })}
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                          {dailyIntakeTotalPlan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-[#0E3A53]">
                          {dailyIntakeTotalAchieved.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono">
                          {Math.max(0, dailyIntakeTotalPlan - dailyIntakeTotalAchieved).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono text-emerald-800">
                          {formatPct(dailyIntakeTotalAchieved, dailyIntakeTotalPlan)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* 2. Weekly / This Week Plan & Execution Tables */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53] flex items-center gap-2">
                  <CalendarRange className="w-4 h-4 text-[#0E3A53]" />
                  <span>የዚህ ሳምንት (ሳምንታዊ) ዕቅድ እና አፈጻጸም</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  ከ{todayWorkWeek.days[0].compact} እስከ {todayWorkWeek.days[4].compact} (ሰኞ - ዓርብ · 5 የስራ ቀናት)
                </p>
              </div>
              <div className="flex items-center gap-5 text-xs tabular-nums self-start sm:self-auto">
                <div>
                  <span className="text-slate-500">የሳምንቱ ዕቅድ: </span>
                  <span className="font-mono font-bold text-slate-900">
                    {(weeklyEventTotalPlan + weeklyCertServiceTotalPlan + weeklyIntakeBasePlan).toLocaleString()}
                  </span>
                  {canDoCerts && weeklyIntakeTotalPlan > 0 && (
                    <span className="text-slate-500 ml-1">
                      (3 ደረጃ: {weeklyIntakeTotalPlan.toLocaleString()})
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500">ክንውን: </span>
                  <span className="font-mono font-bold text-[#0E3A53]">
                    {(weeklyEventTotalAchieved + weeklyCertServiceTotalAchieved + weeklyIntakeTotalAchieved).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">አፈጻጸም: </span>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatPct(
                      weeklyEventTotalAchieved + weeklyCertServiceTotalAchieved + weeklyIntakeTotalAchieved,
                      weeklyEventTotalPlan + weeklyCertServiceTotalPlan + weeklyIntakeTotalPlan
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-5 p-4 sm:p-5">
              {canDoEvents && (
                <div className="space-y-4">
                  {/* Weekly Events PLAN Table */}
                  <div className="overflow-x-auto rounded-lg border border-slate-300">
                    <div className="px-4 py-2 bg-slate-50 border-b border-slate-300 text-xs font-extrabold text-[#0E3A53]">
                      የክብር መዝገብ ሹም — ሳምንታዊ ዕቅድ ሰንጠረዥ
                    </div>
                    <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                      <thead>
                        <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] sm:text-[13px] font-extrabold tracking-wide">
                          <th className="py-2.5 px-4 border border-slate-900">የኩነት አይነት</th>
                          <th className="py-2.5 px-4 border border-slate-900">የጊዜ ሁኔታ</th>
                          <th className="py-2.5 px-4 border border-slate-900 text-right">የሳምንቱ ዕቅድ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900">
                        {eventCategories.map((cat) => {
                          const rowTimings = timingsForCat(cat);
                          const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                          return rowTimings.map((timing, tIdx) => {
                            const plan = getWeeklyEventPlan(cat, timing);
                            return (
                              <tr key={`weekly-ev-plan-${cat}-${timing}`} className={`${catStyle.subCellBg} ${catStyle.rowHover}`}>
                                {tIdx === 0 && (
                                  <td
                                    rowSpan={rowTimings.length}
                                    className={`py-2.5 px-4 border border-slate-900 font-bold align-middle whitespace-nowrap ${catStyle.cellBg}`}
                                  >
                                    <span className="inline-flex items-center gap-2">
                                      <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`} aria-hidden="true" />
                                      <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                                    </span>
                                  </td>
                                )}
                                <td className="py-2.5 px-4 border border-slate-900 text-slate-800 whitespace-nowrap">
                                  {TIMING_STATUS_LABELS[timing]}
                                </td>
                                <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                                  {plan.toLocaleString()}
                                </td>
                              </tr>
                            );
                          });
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                          <td colSpan={2} className="py-2.5 px-4 border border-slate-900">
                            ጠቅላላ የሳምንት ዕቅድ ድምር
                          </td>
                          <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                            {weeklyEventTotalPlan.toLocaleString()}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Weekly Events EXECUTION Table */}
                  <div className="overflow-x-auto rounded-lg border border-slate-300">
                    <div className="px-4 py-2 bg-slate-50 border-b border-slate-300 text-xs font-extrabold text-[#0E3A53]">
                      የክብር መዝገብ ሹም — ሳምንታዊ ክንውን ሰንጠረዥ
                    </div>
                    <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                      <thead>
                        <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] sm:text-[13px] font-extrabold tracking-wide">
                          <th className="py-2.5 px-4 border border-slate-900">የኩነት አይነት</th>
                          <th className="py-2.5 px-4 border border-slate-900">የጊዜ ሁኔታ</th>
                          <th className="py-2.5 px-4 border border-slate-900 text-right">በሳምንቱ የተሰራ ክንውን</th>
                          <th className="py-2.5 px-4 border border-slate-900 text-right">ቀሪ</th>
                          <th className="py-2.5 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900">
                        {eventCategories.map((cat) => {
                          const rowTimings = timingsForCat(cat);
                          const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                          return rowTimings.map((timing, tIdx) => {
                            const plan = getWeeklyEventPlan(cat, timing);
                            const achieved = getEventAchievedByMatcher(cat, timing, isThisWeekRecord);
                            const remaining = Math.max(0, plan - achieved);
                            return (
                              <tr key={`weekly-ev-exec-${cat}-${timing}`} className={`${catStyle.subCellBg} ${catStyle.rowHover}`}>
                                {tIdx === 0 && (
                                  <td
                                    rowSpan={rowTimings.length}
                                    className={`py-2.5 px-4 border border-slate-900 font-bold align-middle whitespace-nowrap ${catStyle.cellBg}`}
                                  >
                                    <span className="inline-flex items-center gap-2">
                                      <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`} aria-hidden="true" />
                                      <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                                    </span>
                                  </td>
                                )}
                                <td className="py-2.5 px-4 border border-slate-900 text-slate-800 whitespace-nowrap">
                                  {TIMING_STATUS_LABELS[timing]}
                                </td>
                                <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-semibold text-[#0E3A53]">
                                  {achieved.toLocaleString()}
                                </td>
                                <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-700">
                                  {remaining.toLocaleString()}
                                </td>
                                <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800 font-semibold">
                                  {formatPct(achieved, plan)}
                                </td>
                              </tr>
                            );
                          });
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                          <td colSpan={2} className="py-2.5 px-4 border border-slate-900">
                            ጠቅላላ የሳምንት ክንውን ድምር
                          </td>
                          <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                            {weeklyEventTotalAchieved.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                            {Math.max(0, weeklyEventTotalPlan - weeklyEventTotalAchieved).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                            {formatPct(weeklyEventTotalAchieved, weeklyEventTotalPlan)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {canDoCertServices && (
                <div className="overflow-x-auto rounded-lg border border-slate-300">
                  <div className="px-4 py-2 bg-slate-50 border-b border-slate-300 text-xs font-extrabold text-[#0E3A53]">
                    የኩነት አገልግሎት — ሳምንታዊ ዕቅድ እና ክንውን ሰንጠረዥ
                  </div>
                  <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                    <thead>
                      <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] sm:text-[13px] font-extrabold tracking-wide">
                        <th className="py-2.5 px-4 border border-slate-900">የአገልግሎት አይነት</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">የሳምንቱ ዕቅድ</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">በሳምንቱ የተሰራ ክንውን</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">ቀሪ</th>
                        <th className="py-2.5 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900">
                      {visibleCertTypes.map((ct) => {
                        const plan = getWeeklyCertServicePlan(ct);
                        const achieved = getCertServiceAchievedByMatcher(ct, isThisWeekRecord);
                        const remaining = Math.max(0, plan - achieved);
                        return (
                          <tr key={`weekly-cs-${ct}`} className="bg-teal-50/40 hover:bg-teal-50/80">
                            <td className="py-2.5 px-4 border border-slate-900 font-bold text-slate-900 whitespace-nowrap">
                              {CERTIFICATE_TYPE_LABELS[ct]}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-slate-900">
                              {plan.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-semibold text-[#0E3A53]">
                              {achieved.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-700">
                              {remaining.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800 font-semibold">
                              {formatPct(achieved, plan)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                        <td className="py-2.5 px-4 border border-slate-900">ጠቅላላ የሳምንት የሲቪል ማስረጃ ድምር</td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          {weeklyCertServiceTotalPlan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                          {weeklyCertServiceTotalAchieved.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          {Math.max(0, weeklyCertServiceTotalPlan - weeklyCertServiceTotalAchieved).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                          {formatPct(weeklyCertServiceTotalAchieved, weeklyCertServiceTotalPlan)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {canDoCerts && (
                <div className="space-y-4">
                  {/* Weekly Data Intake PLAN Table */}
                  <div className="overflow-x-auto rounded-lg border border-slate-300">
                    <div className="px-4 py-2 bg-slate-50 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#0E3A53]">
                      <span>የመረጃ ቅበላና አቅርቦት — ሳምንታዊ ዕቅድ ሰንጠረዥ</span>
                      <span className="font-medium text-slate-600 tabular-nums">
                        በሳምንቱ በክብር መዝገብ ሹም የተመዘገቡ ኩነቶች (መነሻ ዕቅድ):{' '}
                        <strong className="font-mono text-[#0E3A53]">
                          {weeklyIntakeBasePlan.toLocaleString()}
                        </strong>
                      </span>
                    </div>
                    <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                      <thead>
                        <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] sm:text-[13px] font-extrabold tracking-wide">
                          <th className="py-2.5 px-4 border border-slate-900">የኩነት ዓይነት</th>
                          {DATA_INTAKE_STAGES.map((st) => (
                            <th key={st} className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                              {DATA_INTAKE_STAGE_LABELS[st]} (ዕቅድ)
                            </th>
                          ))}
                          <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">ጠቅላላ የሳምንቱ ዕቅድ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900">
                        {DATA_INTAKE_EVENT_ORDER.map((cat) => {
                          const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                          const rowPlan = DATA_INTAKE_STAGES.reduce(
                            (s, st) => s + getWeeklyIntakePlan(cat, st),
                            0
                          );
                          return (
                            <tr key={`weekly-di-plan-${cat}`} className={`${catStyle.subCellBg} ${catStyle.rowHover}`}>
                              <td className={`py-2.5 px-4 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}>
                                <span className="inline-flex items-center gap-2">
                                  <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`} aria-hidden="true" />
                                  <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                                </span>
                              </td>
                              {DATA_INTAKE_STAGES.map((st) => (
                                <td key={st} className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-900">
                                  {getWeeklyIntakePlan(cat, st).toLocaleString()}
                                </td>
                              ))}
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-[#0E3A53]">
                                {rowPlan.toLocaleString()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                          <td className="py-2.5 px-4 border border-slate-900">ጠቅላላ የሳምንት ዕቅድ ድምር</td>
                          {DATA_INTAKE_STAGES.map((st) => {
                            const stPlanSum = DATA_INTAKE_EVENT_ORDER.reduce(
                              (s, cat) => s + getWeeklyIntakePlan(cat, st),
                              0
                            );
                            return (
                              <td key={st} className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                                {stPlanSum.toLocaleString()}
                              </td>
                            );
                          })}
                          <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                            {weeklyIntakeTotalPlan.toLocaleString()}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Weekly Data Intake EXECUTION Table */}
                  <div className="overflow-x-auto rounded-lg border border-slate-300">
                    <div className="px-4 py-2 bg-slate-50 border-b border-slate-300 text-xs font-extrabold text-[#0E3A53]">
                      የመረጃ ቅበላና አቅርቦት — ሳምንታዊ ክንውን ሰንጠረዥ
                    </div>
                    <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                      <thead>
                        <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] sm:text-[13px] font-extrabold tracking-wide">
                          <th className="py-2.5 px-4 border border-slate-900">የኩነት ዓይነት</th>
                          {DATA_INTAKE_STAGES.map((st) => (
                            <th key={st} className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                              {DATA_INTAKE_STAGE_LABELS[st]} (ክንውን)
                            </th>
                          ))}
                          <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">በሳምንቱ የተሰራ ክንውን</th>
                          <th className="py-2.5 px-4 border border-slate-900 text-right">ቀሪ</th>
                          <th className="py-2.5 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900">
                        {DATA_INTAKE_EVENT_ORDER.map((cat) => {
                          const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                          const rowPlan = DATA_INTAKE_STAGES.reduce(
                            (s, st) => s + getWeeklyIntakePlan(cat, st),
                            0
                          );
                          const rowAchieved = DATA_INTAKE_STAGES.reduce(
                            (s, st) => s + getIntakeAchievedByMatcher(cat, st, isThisWeekRecord),
                            0
                          );
                          return (
                            <tr key={`weekly-di-exec-${cat}`} className={`${catStyle.subCellBg} ${catStyle.rowHover}`}>
                              <td className={`py-2.5 px-4 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}>
                                <span className="inline-flex items-center gap-2">
                                  <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`} aria-hidden="true" />
                                  <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                                </span>
                              </td>
                              {DATA_INTAKE_STAGES.map((st) => {
                                const stAch = getIntakeAchievedByMatcher(cat, st, isThisWeekRecord);
                                return (
                                  <td key={st} className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-800">
                                    <span className={stAch > 0 ? 'text-[#0E3A53] font-semibold' : ''}>
                                      {stAch.toLocaleString()}
                                    </span>
                                  </td>
                                );
                              })}
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-semibold text-[#0E3A53]">
                                {rowAchieved.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-700">
                                {Math.max(0, rowPlan - rowAchieved).toLocaleString()}
                              </td>
                              <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800 font-semibold">
                                {formatPct(rowAchieved, rowPlan)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                          <td className="py-2.5 px-4 border border-slate-900">ጠቅላላ የሳምንት ክንውን ድምር</td>
                          {DATA_INTAKE_STAGES.map((st) => {
                            const stAchSum = DATA_INTAKE_EVENT_ORDER.reduce(
                              (s, cat) => s + getIntakeAchievedByMatcher(cat, st, isThisWeekRecord),
                              0
                            );
                            return (
                              <td key={st} className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                                {stAchSum.toLocaleString()}
                              </td>
                            );
                          })}
                          <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                            {weeklyIntakeTotalAchieved.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                            {Math.max(0, weeklyIntakeTotalPlan - weeklyIntakeTotalAchieved).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                            {formatPct(weeklyIntakeTotalAchieved, weeklyIntakeTotalPlan)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Annual Plan by Service Type (Live from Team Leader's Annual Plan) */}
      {canDoEvents && (
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
              {isLeader
                ? 'በኩነት አይነት የወረዳ 02 ዓመታዊ ዕቅድ'
                : isDualSpecialist
                  ? `የ${activeSpecialist?.codeLabel ?? ''} ዓመታዊ ዕቅድ (ኩነት እና መረጃ ቅበላና አቅርቦት)`
                  : `በኩነት አይነት የ${activeSpecialist?.codeLabel ?? ''} ዓመታዊ ዕቅድ`}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isDualSpecialist
                ? `የ${officeSettings.fiscalYear} በጀት ዓመት የኩነት ምዝገባ እና የመረጃ ቅበላና አቅርቦት ዓመታዊ ዕቅድ (ሙሉ ቁጥር)`
                : `የ${officeSettings.fiscalYear} በጀት ዓመት ዓመታዊ ዕቅድ (በወቅቱ፣ በዘገየ እና ጊዜ ገደቡ ያለፈ — ሙሉ ቁጥር)`}
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600">
            ጠቅላላ ዓመታዊ ዕቅድ:{' '}
            <span className="font-bold text-[#0E3A53]">{totalEventPlan.toLocaleString()}</span>
          </div>
        </div>

        <div className="overflow-x-auto space-y-6">
          {canDoEvents && (
            <table className="w-full text-sm text-left border-collapse border border-slate-900">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] sm:text-[13px] font-extrabold tracking-wide">
                  <th className="py-3 px-4 border border-slate-900">የኩነት አይነት</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">በወቅቱ</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">በዘገየ</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">ጊዜ ገደቡ ያለፈ</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">ጠቅላላ ዓመታዊ ዕቅድ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {eventCategories.map((cat) => {
                  const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                  const planTimely = annualEvents[cat].timely[scopeKey] ?? 0;
                  const planLate = annualEvents[cat].late[scopeKey] ?? 0;
                  const planOverdue = annualEvents[cat].overdue[scopeKey] ?? 0;
                  const totalCatPlan = planTimely + planLate + planOverdue;

                  return (
                    <tr key={cat} className={`${catStyle.subCellBg} ${catStyle.rowHover} transition-colors`}>
                      <td className={`py-3 px-4 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}>
                        <span className="inline-flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`} aria-hidden="true" />
                          <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                        {planTimely.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                        {planLate.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                        {planOverdue.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                        {totalCatPlan.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                  <td className="py-3 px-4 border border-slate-900">ድምር</td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                    {eventCategories
                      .reduce((s, cat) => s + (annualEvents[cat].timely[scopeKey] ?? 0), 0)
                      .toLocaleString()}
                  </td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                    {eventCategories
                      .reduce((s, cat) => s + (annualEvents[cat].late[scopeKey] ?? 0), 0)
                      .toLocaleString()}
                  </td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                    {eventCategories
                      .reduce((s, cat) => s + (annualEvents[cat].overdue[scopeKey] ?? 0), 0)
                      .toLocaleString()}
                  </td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                    {totalEventPlan.toLocaleString()}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </section>
      )}

      {/* Civil Certificate Services Annual Plan (For Civil Registrars b1/b2 & Team Leader) */}
      {canDoCertServices && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
                {isLeader
                  ? 'የሲቪል ምዝገባ ማስረጃዎች አገልግሎት የወረዳ 02 ዓመታዊ ዕቅድ'
                  : `የ${activeSpecialist?.codeLabel ?? ''} የኩነት ዓመታዊ ዕቅድ`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                የ{officeSettings.fiscalYear} በጀት ዓመት ዕቅድ (ዕርማት፣ እድሳት እና ግልባጭ)
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-600">
              ጠቅላላ ዓመታዊ ዕቅድ:{' '}
              <span className="font-bold text-[#0E3A53]">{totalCertServicePlan.toLocaleString()}</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse border border-slate-900 tabular-nums">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] sm:text-[13px] font-extrabold tracking-wide">
                  <th className="py-3 px-4 border border-slate-900">የአገልግሎት ዓይነት</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">ዓመታዊ ዕቅድ</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">እስካሁን ክንውን</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">ቀሪ</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {visibleCertTypes.map((ct) => {
                  const plan = annualCerts[ct]?.[scopeKey] ?? 0;
                  const achieved = certServiceRecords
                    .filter((r) => recordMatchesCertServiceType(r, ct))
                    .reduce((s, r) => s + r.quantity, 0);
                  return (
                    <tr key={`ann-cs-${ct}`} className="bg-teal-50/40 hover:bg-teal-50/80 transition-colors">
                      <td className="py-3 px-4 border border-slate-900 font-bold text-slate-900 whitespace-nowrap">
                        {CERTIFICATE_TYPE_LABELS[ct]}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono font-bold text-slate-900">
                        {plan.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono font-semibold text-[#0E3A53]">
                        {achieved.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono text-slate-700">
                        {Math.max(0, plan - achieved).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 border border-slate-900 text-right font-mono font-semibold text-emerald-800">
                        {formatPct(achieved, plan)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                  <td className="py-3 px-4 border border-slate-900">ድምር</td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                    {totalCertServicePlan.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                    {totalCertServiceAchieved.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono">
                    {Math.max(0, totalCertServicePlan - totalCertServiceAchieved).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                    {formatPct(totalCertServiceAchieved, totalCertServicePlan)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* Today's Completed Work — Detailed Summary Tables */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53] flex items-center gap-2">
              <Table2 className="w-4 h-4 text-[#0E3A53]" />
              <span>ዛሬ የተከናወኑ ስራዎች</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {formatEthiopianDate(todayEth)}
              {isCalendarWeekendToday ? ' (ቀጣዩ የስራ ቀን)' : ''} · ዛሬ የተከናወኑ ስራዎች ዝርዝር ሰንጠረዥ
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-600">
            {canDoEvents && canDoCertServices && (
              <>
                <div>
                  <span className="font-sans text-slate-500">ኩነት: </span>
                  <span className="font-bold text-slate-900">
                    {dailyEventTotalAchieved.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-slate-500">የሲቪል ማስረጃ: </span>
                  <span className="font-bold text-slate-900">
                    {dailyCertServiceTotalAchieved.toLocaleString()}
                  </span>
                </div>
              </>
            )}
            {canDoEvents && canDoCerts && (
              <>
                {!canDoCertServices && (
                  <div>
                    <span className="font-sans text-slate-500">ኩነት: </span>
                    <span className="font-bold text-slate-900">
                      {dailyEventTotalAchieved.toLocaleString()}
                    </span>
                  </div>
                )}
                <div>
                  <span className="font-sans text-slate-500">መረጃ ቅበላ: </span>
                  <span className="font-bold text-slate-900">
                    {dailyIntakeTotalAchieved.toLocaleString()}
                  </span>
                </div>
              </>
            )}
            <div className="px-3 py-1.5 rounded-lg bg-[#0E3A53]/8 border border-[#0E3A53]/15">
              <span className="font-sans font-medium text-slate-600">የዛሬ ጠቅላላ ክንውን: </span>
              <span className="font-bold text-[#0E3A53] text-sm">
                {(dailyEventTotalAchieved + dailyCertServiceTotalAchieved + dailyIntakeTotalAchieved).toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-5">
          {canDoEvents && (
            <div className="overflow-x-auto rounded-lg border border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#0E3A53]">
                  የኩነት ምዝገባ — ዛሬ የተከናወኑ ስራዎች (በኩነት ዓይነት እና በጊዜ ሁኔታ)
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  የዛሬ ክንውን:{' '}
                  <strong className="text-[#0E3A53]">
                    {dailyEventTotalAchieved.toLocaleString()}
                  </strong>
                </span>
              </div>
              <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] sm:text-[13px] font-extrabold tracking-wide">
                    <th className="py-2.5 px-4 border border-slate-900">የኩነት ዓይነት</th>
                    {(isTimelyOnlySpecialist
                      ? (['timely'] as TimingStatus[])
                      : (['timely', 'late', 'overdue'] as TimingStatus[])
                    ).map((t) => (
                      <th
                        key={`today-ev-th-${t}`}
                        className="py-2.5 px-3.5 border border-slate-900 text-right whitespace-nowrap"
                      >
                        {TIMING_STATUS_LABELS[t]}
                      </th>
                    ))}
                    <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap bg-[#164b68]">
                      የዛሬ ክንውን
                    </th>
                    <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                      የዛሬ ዕቅድ
                    </th>
                    <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                      አፈጻጸም (%)
                    </th>
                    <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                      ድርሻ (%)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {eventCategories.map((cat) => {
                    const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                    const timingCols = isTimelyOnlySpecialist
                      ? (['timely'] as TimingStatus[])
                      : (['timely', 'late', 'overdue'] as TimingStatus[]);
                    const rowAchieved = timingCols.reduce(
                      (s, t) =>
                        s +
                        (timingsForCat(cat).includes(t)
                          ? getEventAchievedByMatcher(cat, t, isTodayRecord)
                          : 0),
                      0
                    );
                    const rowPlan = timingCols.reduce(
                      (s, t) =>
                        s +
                        (timingsForCat(cat).includes(t)
                          ? getDailyScopedEventPlan(cat, t)
                          : 0),
                      0
                    );
                    const sharePct =
                      dailyEventTotalAchieved > 0
                        ? Math.round((rowAchieved / dailyEventTotalAchieved) * 1000) / 10
                        : 0;

                    return (
                      <tr
                        key={`today-summary-ev-${cat}`}
                        className={`${catStyle.subCellBg} ${catStyle.rowHover} transition-colors`}
                      >
                        <td
                          className={`py-2.5 px-4 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}
                        >
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                              aria-hidden="true"
                            />
                            <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                          </span>
                        </td>
                        {timingCols.map((t) => {
                          const supported = timingsForCat(cat).includes(t);
                          const val = supported
                            ? getEventAchievedByMatcher(cat, t, isTodayRecord)
                            : 0;
                          return (
                            <td
                              key={`today-ev-cell-${cat}-${t}`}
                              className="py-2.5 px-3.5 border border-slate-900 text-right font-mono"
                            >
                              {!supported ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                <span
                                  className={
                                    val > 0
                                      ? 'font-semibold text-[#0E3A53]'
                                      : 'text-slate-400'
                                  }
                                >
                                  {val.toLocaleString()}
                                </span>
                              )}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-[#0E3A53] bg-white/60">
                          {rowAchieved.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-700">
                          {rowPlan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-semibold text-emerald-800">
                          {formatPct(rowAchieved, rowPlan)}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          <div className="inline-flex items-center justify-end gap-2">
                            <div
                              className="hidden sm:block w-14 h-1.5 bg-slate-200 rounded-full overflow-hidden"
                              aria-hidden="true"
                            >
                              <div
                                className={`h-full rounded-full ${catStyle.swatchBg}`}
                                style={{ width: `${Math.min(100, sharePct)}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-slate-800 w-11 text-right">
                              {dailyEventTotalAchieved > 0 ? `${sharePct}%` : '—'}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td className="py-2.5 px-4 border border-slate-900">
                      ጠቅላላ የዛሬ ክንውን ድምር
                    </td>
                    {(isTimelyOnlySpecialist
                      ? (['timely'] as TimingStatus[])
                      : (['timely', 'late', 'overdue'] as TimingStatus[])
                    ).map((t) => {
                      const colSum = eventCategories.reduce(
                        (sum, cat) =>
                          timingsForCat(cat).includes(t)
                            ? sum + getEventAchievedByMatcher(cat, t, isTodayRecord)
                            : sum,
                        0
                      );
                      return (
                        <td
                          key={`today-ev-tot-${t}`}
                          className="py-2.5 px-3.5 border border-slate-900 text-right font-mono"
                        >
                          {colSum.toLocaleString()}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                      {dailyEventTotalAchieved.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                      {scopedDailyEventTotalPlan.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                      {formatPct(dailyEventTotalAchieved, scopedDailyEventTotalPlan)}
                    </td>
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-800">
                      {dailyEventTotalAchieved > 0 ? '100%' : '—'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {canDoCertServices && (
            <div className="overflow-x-auto rounded-lg border border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#0E3A53]">
                  የኩነት አገልግሎት — ዛሬ የተከናወኑ ስራዎች (ዕርማት፣ እድሳት፣ ግልባጭ)
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  የዛሬ ክንውን:{' '}
                  <strong className="text-[#0E3A53]">
                    {dailyCertServiceTotalAchieved.toLocaleString()}
                  </strong>
                </span>
              </div>
              <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] sm:text-[13px] font-extrabold tracking-wide">
                    <th className="py-2.5 px-4 border border-slate-900">የአገልግሎት ዓይነት</th>
                    <th className="py-2.5 px-4 border border-slate-900 text-right bg-[#164b68]">
                      የዛሬ ክንውን
                    </th>
                    <th className="py-2.5 px-4 border border-slate-900 text-right">የዛሬ ዕቅድ</th>
                    <th className="py-2.5 px-4 border border-slate-900 text-right">አፈጻጸም (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {visibleCertTypes.map((ct) => {
                    const rowPlan = getDailyCertServicePlan(ct);
                    const rowAchieved = getCertServiceAchievedByMatcher(ct, isTodayRecord);
                    return (
                      <tr key={`today-summary-cs-${ct}`} className="bg-teal-50/40 hover:bg-teal-50/80 transition-colors">
                        <td className="py-2.5 px-4 border border-slate-900 font-bold text-slate-900 whitespace-nowrap">
                          {CERTIFICATE_TYPE_LABELS[ct]}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-[#0E3A53] bg-white/60">
                          {rowAchieved.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-700">
                          {rowPlan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-semibold text-emerald-800">
                          {formatPct(rowAchieved, rowPlan)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td className="py-2.5 px-4 border border-slate-900">ጠቅላላ የዛሬ ክንውን ድምር</td>
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                      {dailyCertServiceTotalAchieved.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                      {dailyCertServiceTotalPlan.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                      {formatPct(dailyCertServiceTotalAchieved, dailyCertServiceTotalPlan)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {canDoCerts && (
            <div className="overflow-x-auto rounded-lg border border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#0E3A53]">
                  መረጃ ቅበላና አቅርቦት — ዛሬ የተከናወኑ ስራዎች (በኩነት ዓይነት እና በስራ ደረጃ)
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  የዛሬ ክንውን:{' '}
                  <strong className="text-[#0E3A53]">
                    {dailyIntakeTotalAchieved.toLocaleString()}
                  </strong>
                </span>
              </div>
              <table className="w-full text-xs sm:text-sm text-left border-collapse border border-slate-900 tabular-nums">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] sm:text-[13px] font-extrabold tracking-wide">
                    <th className="py-2.5 px-4 border border-slate-900">የኩነት ዓይነት</th>
                    {DATA_INTAKE_STAGES.map((st) => (
                      <th
                        key={`today-di-th-${st}`}
                        className="py-2.5 px-3 border border-slate-900 text-right whitespace-nowrap"
                      >
                        {DATA_INTAKE_STAGE_LABELS[st]}
                      </th>
                    ))}
                    <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap bg-[#164b68]">
                      የዛሬ ክንውን
                    </th>
                    <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                      የዛሬ ዕቅድ
                    </th>
                    <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                      አፈጻጸም (%)
                    </th>
                    <th className="py-2.5 px-4 border border-slate-900 text-right whitespace-nowrap">
                      ድርሻ (%)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {DATA_INTAKE_EVENT_ORDER.map((cat) => {
                    const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                    const rowAchieved = DATA_INTAKE_STAGES.reduce(
                      (s, st) => s + getIntakeAchievedByMatcher(cat, st, isTodayRecord),
                      0
                    );
                    const rowPlan = DATA_INTAKE_STAGES.reduce(
                      (s, st) => s + getDailyIntakePlan(cat, st),
                      0
                    );
                    const sharePct =
                      dailyIntakeTotalAchieved > 0
                        ? Math.round((rowAchieved / dailyIntakeTotalAchieved) * 1000) / 10
                        : 0;

                    return (
                      <tr
                        key={`today-summary-di-${cat}`}
                        className={`${catStyle.subCellBg} ${catStyle.rowHover} transition-colors`}
                      >
                        <td
                          className={`py-2.5 px-4 border border-slate-900 font-bold whitespace-nowrap ${catStyle.cellBg}`}
                        >
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                              aria-hidden="true"
                            />
                            <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                          </span>
                        </td>
                        {DATA_INTAKE_STAGES.map((st) => {
                          const stVal = getIntakeAchievedByMatcher(cat, st, isTodayRecord);
                          return (
                            <td
                              key={`today-di-cell-${cat}-${st}`}
                              className="py-2.5 px-3 border border-slate-900 text-right font-mono"
                            >
                              <span
                                className={
                                  stVal > 0
                                    ? 'font-semibold text-[#0E3A53]'
                                    : 'text-slate-400'
                                }
                              >
                                {stVal.toLocaleString()}
                              </span>
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-bold text-[#0E3A53] bg-white/60">
                          {rowAchieved.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-700">
                          {rowPlan.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono font-semibold text-emerald-800">
                          {formatPct(rowAchieved, rowPlan)}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                          <div className="inline-flex items-center justify-end gap-2">
                            <div
                              className="hidden sm:block w-14 h-1.5 bg-slate-200 rounded-full overflow-hidden"
                              aria-hidden="true"
                            >
                              <div
                                className={`h-full rounded-full ${catStyle.swatchBg}`}
                                style={{ width: `${Math.min(100, sharePct)}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-slate-800 w-11 text-right">
                              {dailyIntakeTotalAchieved > 0 ? `${sharePct}%` : '—'}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td className="py-2.5 px-4 border border-slate-900">
                      ጠቅላላ የዛሬ ክንውን ድምር
                    </td>
                    {DATA_INTAKE_STAGES.map((st) => {
                      const stSum = DATA_INTAKE_EVENT_ORDER.reduce(
                        (s, cat) => s + getIntakeAchievedByMatcher(cat, st, isTodayRecord),
                        0
                      );
                      return (
                        <td
                          key={`today-di-tot-${st}`}
                          className="py-2.5 px-3 border border-slate-900 text-right font-mono"
                        >
                          {stSum.toLocaleString()}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-[#0E3A53]">
                      {dailyIntakeTotalAchieved.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono">
                      {dailyIntakeTotalPlan.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-emerald-800">
                      {formatPct(dailyIntakeTotalAchieved, dailyIntakeTotalPlan)}
                    </td>
                    <td className="py-2.5 px-4 border border-slate-900 text-right font-mono text-slate-800">
                      {dailyIntakeTotalAchieved > 0 ? '100%' : '—'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
