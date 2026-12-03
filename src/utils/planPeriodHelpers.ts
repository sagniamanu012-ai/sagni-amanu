import {
  DATA_INTAKE_EVENT_ORDER,
  DATA_INTAKE_STAGES,
  ETHIOPIAN_MONTHS,
} from '../data/crrsaPlanData';
import {
  CertificateType,
  DataIntakeMonthlyPlan,
  DataIntakeRecord,
  DataIntakeStage,
  EthiopianMonthId,
  EventCategory,
  MonthlyEventTargets,
  RegistrationRecord,
  SpecialistId,
  SpecialistProfile,
  TimingStatus,
} from '../types/crrsa';
import {
  EthiopianDate,
  ethiopianToJdn,
  getCalendarMonthFromMonthId,
  getDaysInEthiopianMonth,
  getMondayFirstWeekdayIndex,
  getMonthIdFromCalendarMonth,
  getWorkdayIndexInMonth,
  getWorkdaysCountInMonth,
  isWeekendEthiopian,
  parseEthiopianDateCompact,
} from './ethiopianCalendar';
import {
  distributeMonthlyToWorkday,
  isSpecialistEligibleForEvent,
} from './planDistribution';

export interface MonthWeekBucket {
  weekNum: number;
  label: string;
  dateRange: string;
  workdaysCount: number;
  totalWorkdaysInMonth: number;
  workdayIndices: number[];
  dayNumbers: Set<number>;
  calendarMonth: number;
}

export function buildWeeksForEthiopianMonth(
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

export function computeWeekPlanFromMonthlyTarget(
  monthlyTarget: number,
  week: MonthWeekBucket
): number {
  return week.workdayIndices.reduce(
    (sum, idx) =>
      sum + distributeMonthlyToWorkday(monthlyTarget, week.totalWorkdaysInMonth, idx),
    0
  );
}

export function extractRecordEthDate(rec: {
  ethDate?: EthiopianDate;
  dateEC: string;
}): EthiopianDate | null {
  return rec.ethDate ?? parseEthiopianDateCompact(rec.dateEC);
}

export function recordMatchesEthiopianDate(
  rec: { ethDate?: EthiopianDate; dateEC: string },
  targetDate: EthiopianDate
): boolean {
  const recEth = extractRecordEthDate(rec);
  return Boolean(
    recEth &&
      recEth.year === targetDate.year &&
      recEth.month === targetDate.month &&
      recEth.day === targetDate.day
  );
}

export function recordMatchesWeek(
  rec: { monthId: EthiopianMonthId; ethDate?: EthiopianDate; dateEC: string },
  week: MonthWeekBucket
): boolean {
  const recEth = extractRecordEthDate(rec);
  if (recEth && recEth.month === week.calendarMonth) {
    return week.dayNumbers.has(recEth.day);
  }
  return week.weekNum === 1;
}

export function computeDailyEventTarget(
  monthlyEvents: MonthlyEventTargets[],
  specialists: SpecialistProfile[],
  cat: EventCategory,
  timing: TimingStatus,
  key: 'woreda' | SpecialistId,
  date: EthiopianDate
): number {
  if (date.month === 13) return 0;
  const mId = getMonthIdFromCalendarMonth(date.month);
  const mRow = monthlyEvents.find((m) => m.monthId === mId);
  if (!mRow) return 0;
  const { index, totalWorkdays } = getWorkdayIndexInMonth(date);
  if (key === 'woreda') {
    return specialists.reduce((sum, sp) => {
      if (!isSpecialistEligibleForEvent(sp, cat, timing)) return sum;
      return (
        sum +
        distributeMonthlyToWorkday(mRow[cat][timing][sp.id] ?? 0, totalWorkdays, index)
      );
    }, 0);
  }
  return distributeMonthlyToWorkday(mRow[cat][timing][key] ?? 0, totalWorkdays, index);
}

export function isNewEventRegistration(rec: RegistrationRecord): boolean {
  return (
    rec.kind === 'event' &&
    (!rec.eventRegistrationType || rec.eventRegistrationType === 'new')
  );
}

export function isLegacyCertServiceRecord(rec: RegistrationRecord): boolean {
  return (
    rec.kind === 'certificate' &&
    !rec.dataIntakeTask &&
    Boolean(rec.certificateType)
  );
}

export function recordMatchesCertServiceType(
  rec: RegistrationRecord,
  ct: CertificateType
): boolean {
  if (rec.kind === 'certificate' && !rec.dataIntakeTask && rec.certificateType === ct) {
    return true;
  }
  if (
    rec.kind === 'event' &&
    (ct === 'correction' || ct === 'renewal' || ct === 'copy') &&
    rec.eventRegistrationType === ct
  ) {
    return true;
  }
  return false;
}

export function isCertServiceRecord(rec: RegistrationRecord): boolean {
  return (
    isLegacyCertServiceRecord(rec) ||
    (rec.kind === 'event' &&
      (rec.eventRegistrationType === 'correction' ||
        rec.eventRegistrationType === 'renewal' ||
        rec.eventRegistrationType === 'copy'))
  );
}

export function getRegisteredEventsCount(
  records: RegistrationRecord[],
  matcher: (r: RegistrationRecord) => boolean,
  cat?: EventCategory
): number {
  return records
    .filter(
      (r) =>
        isNewEventRegistration(r) &&
        (!cat || r.eventCategory === cat) &&
        matcher(r)
    )
    .reduce((sum, r) => sum + r.quantity, 0);
}

export function getDynamicIntakeStagePlan(
  records: RegistrationRecord[],
  cat: EventCategory | undefined,
  stage: DataIntakeStage,
  matcher: (r: RegistrationRecord) => boolean
): number {
  if (stage === 'returned') return 0;
  return getRegisteredEventsCount(records, matcher, cat);
}

export function getDynamicIntakeMultiStagePlan(
  records: RegistrationRecord[],
  matcher: (r: RegistrationRecord) => boolean,
  cat?: EventCategory
): number {
  return DATA_INTAKE_STAGES.reduce(
    (sum, st) => sum + getDynamicIntakeStagePlan(records, cat, st, matcher),
    0
  );
}

export function computeDailyIntakeTarget(
  dataIntakeMonthlyPlan: DataIntakeMonthlyPlan,
  cat: EventCategory,
  stage: DataIntakeStage,
  date: EthiopianDate,
  records?: RegistrationRecord[]
): number {
  if (records) {
    return getDynamicIntakeStagePlan(records, cat, stage, (r) =>
      recordMatchesEthiopianDate(r, date)
    );
  }
  if (date.month === 13) return 0;
  const mId = getMonthIdFromCalendarMonth(date.month);
  const monthlyVal = dataIntakeMonthlyPlan[mId]?.[cat]?.[stage] ?? 0;
  const { index, totalWorkdays } = getWorkdayIndexInMonth(date);
  return distributeMonthlyToWorkday(monthlyVal, totalWorkdays, index);
}

export function getFilteredEventAchieved(
  records: RegistrationRecord[],
  specialistScope: 'all' | SpecialistId,
  cat: EventCategory,
  timing: TimingStatus,
  matcher: (r: RegistrationRecord) => boolean
): number {
  return records
    .filter((r) => {
      if (!isNewEventRegistration(r)) return false;
      if (specialistScope !== 'all' && r.specialistId !== specialistScope) return false;
      if (r.eventCategory !== cat || r.timingStatus !== timing) return false;
      return matcher(r);
    })
    .reduce((sum, r) => sum + r.quantity, 0);
}

export function getFilteredIntakeStats(
  records: RegistrationRecord[],
  dataIntakeRecords: DataIntakeRecord[],
  specialistScope: 'all' | SpecialistId,
  cat: EventCategory,
  stage: DataIntakeStage,
  recMatcher: (r: RegistrationRecord) => boolean,
  intakeMatcher: (r: DataIntakeRecord) => boolean
): { achieved: number; male: number; female: number; standardQty: number } {
  const scopedIntake = dataIntakeRecords.filter(
    (r) =>
      (specialistScope === 'all' || r.specialistId === specialistScope) &&
      r.eventCategory === cat &&
      r.stage === stage &&
      intakeMatcher(r)
  );
  const scopedStandard = records.filter(
    (r) =>
      (specialistScope === 'all' || r.specialistId === specialistScope) &&
      r.kind === 'certificate' &&
      r.eventCategory === cat &&
      r.dataIntakeTask === stage &&
      recMatcher(r)
  );
  const male = scopedIntake.reduce((s, r) => s + r.maleCount, 0);
  const female = scopedIntake.reduce((s, r) => s + r.femaleCount, 0);
  const standardQty = scopedStandard.reduce((s, r) => s + r.quantity, 0);
  return {
    achieved: male + female + standardQty,
    male,
    female,
    standardQty,
  };
}

export function sumIntakeAnnualPlan(plan: DataIntakeMonthlyPlan): number {
  let sum = 0;
  for (const m of ETHIOPIAN_MONTHS) {
    for (const cat of DATA_INTAKE_EVENT_ORDER) {
      for (const st of DATA_INTAKE_STAGES) {
        sum += plan[m.id]?.[cat]?.[st] ?? 0;
      }
    }
  }
  return sum;
}
