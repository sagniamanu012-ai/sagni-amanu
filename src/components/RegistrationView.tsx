import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { CrrsaLogo } from './CrrsaLogo';
import { PrintFallbackModal } from './PrintFallbackModal';
import { PrintSignatureFooter } from './PrintSignatureFooter';
import { PrintFallbackPayload, triggerSectionPrint } from '../utils/printHelper';
import {
  CERTIFICATE_TYPE_LABELS,
  DATA_INTAKE_EVENT_ORDER,
  DATA_INTAKE_STAGES,
  DATA_INTAKE_STAGE_LABELS,
  DATA_INTAKE_STANDARD_MINUTES,
  ETHIOPIAN_MONTHS,
  EVENT_CATEGORY_CELL_STYLES,
  EVENT_CATEGORY_LABELS,
  EVENT_REGISTRATION_TYPE_LABELS,
  EVENT_STANDARD_MINUTES,
  TIMING_STATUS_LABELS,
  getRecordActualMinutesPerUnit,
  getStandardMinutesForRecord,
} from '../data/crrsaPlanData';
import {
  CertificateType,
  DataIntakeMonthlyPlan,
  DataIntakeStage,
  EthiopianMonthId,
  EventCategory,
  EventRegistrationType,
  MonthlyCertificateTargets,
  MonthlyEventTargets,
  PublicHolidayEntry,
  RegistrationRecord,
  SpecialistId,
  SpecialistLeaveEntry,
  SpecialistProfile,
  TimingStatus,
  UserRole,
} from '../types/crrsa';
import {
  ETHIOPIAN_CALENDAR_MONTHS,
  EthiopianDate,
  formatEthiopianDateCompact,
  getCalendarMonthFromMonthId,
  getMonthIdFromCalendarMonth,
  getNearestWorkdayEthiopian,
  getTodayEthiopian,
  getWorkWeekFromEthiopianDate,
  getWorkdayIndexInMonth,
  parseEthiopianDateCompact,
  shiftEthiopianDateByDays,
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
  isSpecialistEligibleForEvent,
  sanitizeNonNegativeInt,
} from '../utils/planDistribution';
import {
  getDynamicIntakeStagePlan,
  getRegisteredEventsCount,
  isNewEventRegistration,
  recordMatchesCertServiceType,
  recordMatchesEthiopianDate,
} from '../utils/planPeriodHelpers';
import { EthiopianDatePicker } from './EthiopianDatePicker';

interface RegistrationViewProps {
  activeRole: UserRole;
  activeSpecialistId: SpecialistId;
  fiscalYear: string;
  officeName?: string;
  teamLeaderName?: string;
  specialists: SpecialistProfile[];
  records: RegistrationRecord[];
  dataIntakeMonthlyPlan: DataIntakeMonthlyPlan;
  monthlyEvents: MonthlyEventTargets[];
  monthlyCerts: MonthlyCertificateTargets[];
  specialistLeaves?: SpecialistLeaveEntry[];
  customHolidays?: PublicHolidayEntry[];
  disabledHolidayIds?: string[];
  initialSpecialistId?: SpecialistId;
  onAddRecord: (input: Omit<RegistrationRecord, 'id' | 'createdAt'>) => void;
  onUpdateRecord: (
    id: string,
    patch: Partial<Omit<RegistrationRecord, 'id' | 'createdAt'>>
  ) => void;
  onDeleteRecord: (id: string) => void;
}

function formatMinutesAsClock(totalMinutes: number): string {
  const rounded = Math.max(0, Math.round(totalMinutes));
  const whole = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return `${whole}:${String(mins).padStart(2, '0')}`;
}

function formatNum(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function isSameEthDate(a: EthiopianDate, b: EthiopianDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

export function RegistrationView({
  activeRole,
  activeSpecialistId,
  fiscalYear,
  officeName = 'የልደታ ክፍለ ከተማ ወረዳ 02 የሲቪል ምዝገባ እና የነዋሪነት አገልግሎት ጽ/ቤት',
  teamLeaderName = '',
  specialists,
  records,
  dataIntakeMonthlyPlan,
  monthlyEvents,
  monthlyCerts,
  specialistLeaves = [],
  customHolidays = [],
  disabledHolidayIds = [],
  initialSpecialistId,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
}: RegistrationViewProps) {
  const isLeader = activeRole === 'team_leader';
  const weeklyPrintRef = useRef<HTMLElement | null>(null);
  const [printFallback, setPrintFallback] = useState<PrintFallbackPayload | null>(null);
  const parsedFiscalYear = Number.parseInt(fiscalYear, 10) || 2019;
  const initialEthDate = useMemo(
    () => getNearestWorkdayEthiopian(getTodayEthiopian()),
    []
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const specialistId: SpecialistId = activeSpecialistId;

  const [selectedEthDate, setSelectedEthDate] = useState<EthiopianDate>(initialEthDate);
  const [monthId, setMonthId] = useState<EthiopianMonthId>(
    getMonthIdFromCalendarMonth(initialEthDate.month)
  );
  const [kind, setKind] = useState<'event' | 'certificate'>('event');
  const [eventCategory, setEventCategory] = useState<EventCategory>('birth');
  const [timingStatus, setTimingStatus] = useState<TimingStatus>('timely');
  const [eventRegistrationType, setEventRegistrationType] =
    useState<EventRegistrationType>('new');
  const [dataIntakeTask, setDataIntakeTask] = useState<DataIntakeStage>('received');
  const [quantity, setQuantity] = useState<number>(1);
  const [startTime, setStartTime] = useState<string>('2:30');
  const [endTime, setEndTime] = useState<string>('11:30');
  const [minutesPerUnit, setMinutesPerUnit] = useState<number>(EVENT_STANDARD_MINUTES.birth);
  const [qualityScore, setQualityScore] = useState<number>(100);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Weekly table navigation & filters
  const [weekAnchorDate, setWeekAnchorDate] = useState<EthiopianDate>(initialEthDate);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterServiceKind, setFilterServiceKind] = useState<
    'all' | 'event' | 'intake'
  >('all');
  const [leaderFilterSpecialist, setLeaderFilterSpecialist] = useState<'all' | SpecialistId>(
    initialSpecialistId ?? 'all'
  );
  const filterSpecialist: 'all' | SpecialistId = isLeader
    ? leaderFilterSpecialist
    : activeSpecialistId;
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (isLeader && initialSpecialistId) {
      setLeaderFilterSpecialist(initialSpecialistId);
    }
  }, [isLeader, initialSpecialistId]);

  const activeSpecialistProfile = specialists.find((s) => s.id === specialistId);
  const specScope = getSpecialistServiceScope(activeSpecialistProfile);
  const canDoEvents = isSpecialistEligibleForAnyEvent(activeSpecialistProfile);
  const canDoCertServices = isSpecialistEligibleForCertServices(activeSpecialistProfile);
  const canDoDataIntake = isSpecialistEligibleForDataIntake(activeSpecialistProfile);
  const canDoMultipleModes = canDoEvents && canDoDataIntake;
  const isHealthCenter =
    specScope === 'timely_birth' || specScope === 'timely_birth_both';
  const isCertOnlySpecialist = !canDoEvents && canDoDataIntake;

  const effectiveFilterServiceKind: 'all' | 'event' | 'intake' =
    isLeader || canDoMultipleModes
      ? filterServiceKind
      : isCertOnlySpecialist
        ? 'intake'
        : 'event';

  useEffect(() => {
    if (canDoEvents && canDoDataIntake) {
      if (isHealthCenter && kind === 'event') {
        setEventCategory('birth');
        setTimingStatus('timely');
      }
      if (!editingId) {
        if (kind === 'event') {
          setMinutesPerUnit(
            isHealthCenter
              ? EVENT_STANDARD_MINUTES.birth
              : EVENT_STANDARD_MINUTES[eventCategory]
          );
        } else {
          setMinutesPerUnit(DATA_INTAKE_STANDARD_MINUTES[dataIntakeTask]);
        }
      }
    } else if (isCertOnlySpecialist) {
      setKind('certificate');
      if (!editingId) {
        setMinutesPerUnit(DATA_INTAKE_STANDARD_MINUTES[dataIntakeTask]);
      }
    } else if (isHealthCenter) {
      setKind('event');
      setEventCategory('birth');
      setTimingStatus('timely');
      if (!editingId) {
        setMinutesPerUnit(EVENT_STANDARD_MINUTES.birth);
      }
    } else {
      setKind('event');
      if (!editingId) {
        setMinutesPerUnit(EVENT_STANDARD_MINUTES[eventCategory]);
      }
    }
  }, [
    canDoEvents,
    canDoDataIntake,
    isCertOnlySpecialist,
    isHealthCenter,
    editingId,
    kind,
    dataIntakeTask,
    eventCategory,
  ]);

  const currentStandardMinutes = useMemo(() => {
    const resolved = isCertOnlySpecialist
      ? 'certificate'
      : canDoEvents && canDoDataIntake
        ? kind
        : 'event';
    if (resolved === 'certificate') {
      return DATA_INTAKE_STANDARD_MINUTES[dataIntakeTask];
    }
    if (isHealthCenter) return EVENT_STANDARD_MINUTES.birth;
    return EVENT_STANDARD_MINUTES[eventCategory];
  }, [
    canDoEvents,
    canDoDataIntake,
    isCertOnlySpecialist,
    kind,
    dataIntakeTask,
    isHealthCenter,
    eventCategory,
  ]);

  const handleMonthChange = (newMonthId: EthiopianMonthId) => {
    setMonthId(newMonthId);
    const { year, month } = getCalendarMonthFromMonthId(newMonthId, parsedFiscalYear);
    const firstWorkday = getNearestWorkdayEthiopian({ year, month, day: 1 });
    setSelectedEthDate(firstWorkday);
    setWeekAnchorDate(firstWorkday);
  };

  const handleEthDateChange = (newDate: EthiopianDate) => {
    const safeWorkday = getNearestWorkdayEthiopian(newDate);
    setSelectedEthDate(safeWorkday);
    setWeekAnchorDate(safeWorkday);
    setMonthId(getMonthIdFromCalendarMonth(safeWorkday.month));
  };

  const effectiveKind: 'event' | 'certificate' =
    canDoEvents && canDoDataIntake
      ? kind
      : isCertOnlySpecialist
        ? 'certificate'
        : 'event';

  // Live target vs achieved helper for currently selected form item
  const isConsolidatedCertType =
    canDoCertServices &&
    (eventRegistrationType === 'correction' ||
      eventRegistrationType === 'renewal' ||
      eventRegistrationType === 'copy');

  const currentMonthlyTarget = useMemo(() => {
    if (effectiveKind === 'event') {
      if (isConsolidatedCertType) {
        const mc = monthlyCerts.find((item) => item.monthId === monthId);
        const certKey = eventRegistrationType as CertificateType;
        return mc ? (mc[certKey]?.[specialistId] ?? 0) : 0;
      }
      const m = monthlyEvents.find((item) => item.monthId === monthId);
      return m ? (m[eventCategory][timingStatus][specialistId] ?? 0) : 0;
    }
    return getDynamicIntakeStagePlan(
      records,
      eventCategory,
      dataIntakeTask,
      (r) => r.monthId === monthId
    );
  }, [
    effectiveKind,
    isConsolidatedCertType,
    eventRegistrationType,
    monthId,
    eventCategory,
    timingStatus,
    dataIntakeTask,
    specialistId,
    monthlyEvents,
    monthlyCerts,
    records,
  ]);

  const currentDailyIntakeTarget = useMemo(
    () =>
      getDynamicIntakeStagePlan(
        records,
        eventCategory,
        dataIntakeTask,
        (r) => recordMatchesEthiopianDate(r, selectedEthDate)
      ),
    [records, eventCategory, dataIntakeTask, selectedEthDate]
  );

  const currentDailyIntakeAllEvents = useMemo(
    () =>
      getRegisteredEventsCount(records, (r) =>
        recordMatchesEthiopianDate(r, selectedEthDate)
      ),
    [records, selectedEthDate]
  );

  const currentMonthlyAchieved = useMemo(() => {
    return records
      .filter((r) => {
        if (r.specialistId !== specialistId || r.monthId !== monthId) {
          return false;
        }
        if (effectiveKind === 'event') {
          if (isConsolidatedCertType) {
            return recordMatchesCertServiceType(r, eventRegistrationType as CertificateType);
          }
          return (
            (canDoCertServices ? isNewEventRegistration(r) : r.kind === 'event') &&
            r.eventCategory === eventCategory &&
            r.timingStatus === timingStatus
          );
        }
        return (
          r.kind === 'certificate' &&
          r.dataIntakeTask === dataIntakeTask &&
          (!r.eventCategory || r.eventCategory === eventCategory)
        );
      })
      .reduce((sum, r) => sum + r.quantity, 0);
  }, [
    records,
    specialistId,
    monthId,
    effectiveKind,
    isConsolidatedCertType,
    canDoCertServices,
    eventRegistrationType,
    eventCategory,
    timingStatus,
    dataIntakeTask,
  ]);

  const resetFormFields = () => {
    setEditingId(null);
    setEventRegistrationType('new');
    setQuantity(1);
    setStartTime('2:30');
    setEndTime('11:30');
    setMinutesPerUnit(currentStandardMinutes);
    setQualityScore(100);
  };

  const selectedDateHoliday = useMemo(
    () => getHolidayForDate(selectedEthDate, customHolidays, disabledHolidayIds),
    [selectedEthDate, customHolidays, disabledHolidayIds]
  );

  const selectedDateLeave = useMemo(
    () => getSpecialistLeaveForDate(specialistLeaves, specialistId, selectedEthDate),
    [specialistLeaves, specialistId, selectedEthDate]
  );

  const isSelectedDateBlocked = Boolean(!editingId && (selectedDateHoliday || selectedDateLeave));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isLeader || isSelectedDateBlocked) return;
    const cleanQty = Math.max(1, Math.round(Number(quantity) || 1));
    const cleanMinutes = Math.max(1, Math.round(Number(minutesPerUnit) || currentStandardMinutes));
    const cleanHours = Math.round(((cleanMinutes * cleanQty) / 60) * 100) / 100;
    const cleanQuality = Math.min(100, Math.max(0, Number(qualityScore) || 100));
    const formattedDate = formatEthiopianDateCompact(selectedEthDate);

    const resolvedKind: 'event' | 'certificate' = effectiveKind;

    const payload: Omit<RegistrationRecord, 'id' | 'createdAt'> = {
      specialistId,
      monthId,
      kind: resolvedKind,
      eventCategory:
        resolvedKind === 'event'
          ? isHealthCenter
            ? 'birth'
            : eventCategory
          : eventCategory,
      timingStatus:
        resolvedKind === 'event' ? (isHealthCenter ? 'timely' : timingStatus) : undefined,
      eventRegistrationType: resolvedKind === 'event' ? eventRegistrationType : undefined,
      dataIntakeTask: resolvedKind === 'certificate' ? dataIntakeTask : undefined,
      certificateType: undefined,
      quantity: cleanQty,
      startTime: startTime.trim() || '2:30',
      endTime: endTime.trim() || '11:30',
      minutesPerUnit: cleanMinutes,
      timeSpentHours: cleanHours,
      qualityScore: cleanQuality,
      taskStatus: 'ተካፋይ',
      dateEC: formattedDate,
      ethDate: selectedEthDate,
      referenceCode: '',
      remarks: '',
    };

    if (editingId) {
      onUpdateRecord(editingId, payload);
      setFeedbackMsg('መዝገቡ በተሳካ ሁኔታ ተስተካክሏል።');
    } else {
      onAddRecord(payload);
      setFeedbackMsg('አዲስ የስታንዳርድ ክንውን በተሳካ ሁኔታ ተመዝግቧል።');
    }

    setWeekAnchorDate(selectedEthDate);
    resetFormFields();
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const startEdit = (rec: RegistrationRecord) => {
    if (isLeader) return;
    setEditingId(rec.id);
    setMonthId(rec.monthId);
    const parsedEth = rec.ethDate ?? parseEthiopianDateCompact(rec.dateEC);
    if (parsedEth) {
      const safe = getNearestWorkdayEthiopian(parsedEth);
      setSelectedEthDate(safe);
      setWeekAnchorDate(safe);
    } else {
      const { year, month } = getCalendarMonthFromMonthId(rec.monthId, parsedFiscalYear);
      const safe = getNearestWorkdayEthiopian({ year, month, day: 1 });
      setSelectedEthDate(safe);
      setWeekAnchorDate(safe);
    }
    if (rec.kind === 'certificate' && !rec.dataIntakeTask) {
      setKind('event');
      setEventCategory(rec.eventCategory ?? 'birth');
      setTimingStatus(rec.timingStatus ?? 'timely');
      setEventRegistrationType(
        rec.certificateType === 'correction' ||
          rec.certificateType === 'renewal' ||
          rec.certificateType === 'copy'
          ? rec.certificateType
          : 'correction'
      );
    } else {
      setKind(rec.kind);
      if (rec.eventCategory) setEventCategory(rec.eventCategory);
      if (rec.timingStatus) setTimingStatus(rec.timingStatus);
      setEventRegistrationType(rec.eventRegistrationType ?? 'new');
      if (rec.dataIntakeTask) setDataIntakeTask(rec.dataIntakeTask);
    }
    setQuantity(rec.quantity);
    setStartTime(rec.startTime ?? '2:30');
    setEndTime(rec.endTime ?? '11:30');
    setMinutesPerUnit(getRecordActualMinutesPerUnit(rec));
    setQualityScore(rec.qualityScore);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getMonthlyTotalForScope = (
    spec: 'all' | SpecialistId,
    mId: EthiopianMonthId,
    kindScope: 'all' | 'event' | 'cert_service' | 'intake' = 'all'
  ): number => {
    const key = spec === 'all' ? 'woreda' : spec;
    const specProfile = spec === 'all' ? null : specialists.find((s) => s.id === spec);
    let total = 0;

    if (
      (kindScope === 'all' || kindScope === 'event') &&
      (!specProfile || isSpecialistEligibleForAnyEvent(specProfile))
    ) {
      const ev = monthlyEvents.find((item) => item.monthId === mId);
      if (ev) {
        const cats: EventCategory[] = ['birth', 'death', 'marriage', 'divorce', 'adoption'];
        const timings: TimingStatus[] = ['timely', 'late', 'overdue'];
        for (const c of cats) {
          for (const t of timings) {
            if (!specProfile || isSpecialistEligibleForEvent(specProfile, c, t)) {
              total += ev[c][t][key] ?? 0;
            }
          }
        }
      }
    }

    if (
      (kindScope === 'all' || kindScope === 'cert_service') &&
      (!specProfile || isSpecialistEligibleForCertServices(specProfile))
    ) {
      const cert = monthlyCerts.find((item) => item.monthId === mId);
      if (cert) {
        const certKeys: CertificateType[] = ['correction', 'renewal', 'copy', 'verification'];
        for (const ct of certKeys) {
          total += cert[ct][key] ?? 0;
        }
      }
    }

    if (
      (kindScope === 'all' || kindScope === 'intake') &&
      (!specProfile || isSpecialistEligibleForDataIntake(specProfile))
    ) {
      total += getRegisteredEventsCount(records, (r) => r.monthId === mId);
    }
    return total;
  };

  const weekInfo = useMemo(
    () => getWorkWeekFromEthiopianDate(weekAnchorDate),
    [weekAnchorDate]
  );

  const weekMonthName =
    ETHIOPIAN_CALENDAR_MONTHS.find((m) => m.number === weekInfo.monday.month)?.name ?? '';

  const isHolidayDate = (d: EthiopianDate) =>
    isHolidayEthiopian(d, customHolidays, disabledHolidayIds);

  const getDailyPlanForDate = (d: EthiopianDate): number => {
    if (isHolidayDate(d)) return 0;
    const mId = getMonthIdFromCalendarMonth(d.month);
    const { index, totalWorkdays } = getWorkdayIndexInMonth(d, isHolidayDate);
    if (filterSpecialist === 'all') {
      const eventTotal =
        effectiveFilterServiceKind === 'intake'
          ? 0
          : specialists.reduce((sum, sp) => {
              if (getSpecialistLeaveForDate(specialistLeaves, sp.id, d)) return sum;
              return (
                sum +
                distributeMonthlyToWorkday(
                  getMonthlyTotalForScope(sp.id, mId, 'event'),
                  totalWorkdays,
                  index
                )
              );
            }, 0);

      const certServiceTotal =
        effectiveFilterServiceKind === 'intake'
          ? 0
          : specialists.reduce((sum, sp) => {
              if (
                !isSpecialistEligibleForCertServices(sp) ||
                getSpecialistLeaveForDate(specialistLeaves, sp.id, d)
              ) {
                return sum;
              }
              return (
                sum +
                distributeMonthlyToWorkday(
                  getMonthlyTotalForScope(sp.id, mId, 'cert_service'),
                  totalWorkdays,
                  index
                )
              );
            }, 0);

      const activeIntakeSpecialists = specialists.filter(
        (sp) =>
          isSpecialistEligibleForDataIntake(sp) &&
          !getSpecialistLeaveForDate(specialistLeaves, sp.id, d)
      );
      const intakeTotal =
        effectiveFilterServiceKind === 'event' || activeIntakeSpecialists.length === 0
          ? 0
          : getRegisteredEventsCount(records, (r) => recordMatchesEthiopianDate(r, d));
      return eventTotal + certServiceTotal + intakeTotal;
    }
    if (getSpecialistLeaveForDate(specialistLeaves, filterSpecialist, d)) {
      return 0;
    }
    const specProfile = specialists.find((s) => s.id === filterSpecialist);
    const evPlan =
      effectiveFilterServiceKind === 'all' || effectiveFilterServiceKind === 'event'
        ? distributeMonthlyToWorkday(
            getMonthlyTotalForScope(filterSpecialist, mId, 'event'),
            totalWorkdays,
            index
          )
        : 0;
    const csPlan =
      effectiveFilterServiceKind === 'all' || effectiveFilterServiceKind === 'event'
        ? distributeMonthlyToWorkday(
            getMonthlyTotalForScope(filterSpecialist, mId, 'cert_service'),
            totalWorkdays,
            index
          )
        : 0;
    const intakePlan =
      (effectiveFilterServiceKind === 'all' || effectiveFilterServiceKind === 'intake') &&
      isSpecialistEligibleForDataIntake(specProfile)
        ? getRegisteredEventsCount(records, (r) => recordMatchesEthiopianDate(r, d))
        : 0;
    return evPlan + csPlan + intakePlan;
  };

  const weekRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return weekInfo.days.map((dayObj) => {
      const holiday = getHolidayForDate(dayObj.date, customHolidays, disabledHolidayIds);
      const leave =
        filterSpecialist !== 'all'
          ? getSpecialistLeaveForDate(specialistLeaves, filterSpecialist, dayObj.date)
          : null;
      const allOnLeaveSpecialists =
        filterSpecialist === 'all'
          ? specialists.filter((sp) =>
              Boolean(getSpecialistLeaveForDate(specialistLeaves, sp.id, dayObj.date))
            )
          : [];

      const dayRecords = records.filter((rec) => {
        if (filterSpecialist !== 'all' && rec.specialistId !== filterSpecialist) return false;
        if (
          effectiveFilterServiceKind === 'event' &&
          rec.kind !== 'event' &&
          !(rec.kind === 'certificate' && !rec.dataIntakeTask)
        ) {
          return false;
        }
        if (
          effectiveFilterServiceKind === 'intake' &&
          (rec.kind !== 'certificate' || !rec.dataIntakeTask)
        ) {
          return false;
        }

        const recEth = rec.ethDate ?? parseEthiopianDateCompact(rec.dateEC);
        if (!recEth || !isSameEthDate(recEth, dayObj.date)) return false;

        if (!q) return true;
        const sp = specialists.find((s) => s.id === rec.specialistId);
        const spText = `${sp?.codeLabel ?? ''} ${sp?.fullName ?? ''}`.toLowerCase();
        const serviceText =
          rec.kind === 'event'
            ? `${EVENT_CATEGORY_LABELS[rec.eventCategory!]} ${TIMING_STATUS_LABELS[rec.timingStatus!]} ${
                rec.eventRegistrationType
                  ? EVENT_REGISTRATION_TYPE_LABELS[rec.eventRegistrationType]
                  : ''
              }`
            : rec.dataIntakeTask
              ? `${DATA_INTAKE_STAGE_LABELS[rec.dataIntakeTask]} ${
                  rec.eventCategory ? EVENT_CATEGORY_LABELS[rec.eventCategory] : ''
                }`
              : CERTIFICATE_TYPE_LABELS[rec.certificateType!];
        return spText.includes(q) || serviceText.toLowerCase().includes(q);
      });

      const isHoliday = Boolean(holiday);
      const isOnLeave = !isHoliday && Boolean(leave) && dayRecords.length === 0;
      const isSkippedDay = isHoliday || isOnLeave;

      const dailyPlanQty = isSkippedDay ? 0 : getDailyPlanForDate(dayObj.date);
      const achievedQty = dayRecords.reduce((s, r) => s + r.quantity, 0);

      const totalStandardMinutes = dayRecords.reduce(
        (s, r) => s + getStandardMinutesForRecord(r) * r.quantity,
        0
      );
      const totalActualMinutes = dayRecords.reduce(
        (s, r) => s + getRecordActualMinutesPerUnit(r) * r.quantity,
        0
      );
      const avgStandardMinutes = achievedQty > 0 ? totalStandardMinutes / achievedQty : 0;
      const avgActualMinutes = achievedQty > 0 ? totalActualMinutes / achievedQty : 0;

      const standardQuality = 100;
      const actualQuality =
        dayRecords.length > 0
          ? dayRecords.reduce((s, r) => s + r.qualityScore * r.quantity, 0) /
            Math.max(1, achievedQty)
          : 0;

      const startT = dayRecords[0]?.startTime ?? '2:30';
      const endT = dayRecords[0]?.endTime ?? '11:30';

      // BPR 3-axis percentages: (Qty % + Time % + Quality %) / 3
      const qtyPct =
        achievedQty > 0 && dailyPlanQty > 0
          ? Math.round((achievedQty / dailyPlanQty) * 100)
          : achievedQty > 0
            ? 100
            : 0;
      const timePct =
        achievedQty > 0 && totalActualMinutes > 0
          ? Math.round((totalStandardMinutes / totalActualMinutes) * 100)
          : 0;
      const qualityPct = achievedQty > 0 ? Math.round(actualQuality) : 0;
      const overallPct =
        achievedQty > 0
          ? Math.round(((qtyPct + timePct + qualityPct) / 3) * 10) / 10
          : 0;

      // Per-event minute comparison under የተግባሩ ንጽጽር:
      // እኩል -> በስታንዳርድ | ያነሰ -> በላይ (ከስታንዳርድ በላይ) | የበለጠ -> በታች (ከስታንዳርድ በታች)
      const isTimeAtStandard =
        achievedQty > 0 && Math.abs(totalActualMinutes - totalStandardMinutes) < 0.05;
      const isTimeAboveStandard =
        achievedQty > 0 && totalActualMinutes < totalStandardMinutes - 0.05;
      const isTimeBelowStandard =
        achievedQty > 0 && totalActualMinutes > totalStandardMinutes + 0.05;

      const isQtyAtStandard =
        achievedQty > 0 && achievedQty === dailyPlanQty;

      return {
        ...dayObj,
        holiday,
        leave,
        allOnLeaveSpecialists,
        isHoliday,
        isOnLeave,
        isSkippedDay,
        records: dayRecords,
        dailyPlanQty,
        achievedQty,
        totalStandardMinutes,
        totalActualMinutes,
        avgStandardMinutes,
        avgActualMinutes,
        standardQuality,
        actualQuality,
        startTime: startT,
        endTime: endT,
        qtyPct,
        timePct,
        qualityPct,
        overallPct,
        isAtStandard: isTimeAtStandard,
        isAbove: isTimeAboveStandard,
        isBelow: isTimeBelowStandard,
        isQtyAtStandard,
      };
    });
  }, [
    weekInfo,
    records,
    filterSpecialist,
    effectiveFilterServiceKind,
    searchQuery,
    specialists,
    monthlyEvents,
    monthlyCerts,
    dataIntakeMonthlyPlan,
    specialistLeaves,
    customHolidays,
    disabledHolidayIds,
  ]);

  const weeklyOverallSummary = useMemo(() => {
    const countedRows = weekRows.filter((row) => !row.isHoliday && !row.isOnLeave);
    const activeDaysCount = countedRows.length;
    const sum =
      Math.round(countedRows.reduce((acc, row) => acc + row.overallPct, 0) * 10) / 10;
    const avg =
      activeDaysCount > 0 ? Math.round((sum / activeDaysCount) * 10) / 10 : 0;
    return { sum, avg, activeDaysCount };
  }, [weekRows]);

  const mainTaskTitle = useMemo(() => {
    if (effectiveFilterServiceKind === 'event') {
      return 'የክብር መዝገብ ሹም ባለሙያ';
    }
    if (effectiveFilterServiceKind === 'intake') {
      return 'የመረጃ ቅበላና አቅርቦት ባለሙያ';
    }
    if (!isLeader) {
      if (canDoEvents && canDoDataIntake) {
        return 'የክብር መዝገብ ሹም እና የመረጃ ቅበላና አቅርቦት ባለሙያ';
      }
      if (isCertOnlySpecialist) {
        return 'የመረጃ ቅበላና አቅርቦት ባለሙያ';
      }
      return 'የክብር መዝገብ ሹም ባለሙያ';
    }
    if (filterSpecialist !== 'all') {
      const filteredSp = specialists.find((s) => s.id === filterSpecialist);
      const fScope = getSpecialistServiceScope(filteredSp);
      if (fScope === 'both' || fScope === 'timely_birth_both') {
        return 'የክብር መዝገብ ሹም እና የመረጃ ቅበላና አቅርቦት ባለሙያ';
      }
      if (fScope === 'certificates') {
        return 'የመረጃ ቅበላና አቅርቦት ባለሙያ';
      }
      return 'የክብር መዝገብ ሹም ባለሙያ';
    }
    const hasEvent = weekRows.some((d) =>
      d.records.some((r) => r.kind === 'event' || (r.kind === 'certificate' && !r.dataIntakeTask))
    );
    const hasIntake = weekRows.some((d) =>
      d.records.some((r) => r.kind === 'certificate' && Boolean(r.dataIntakeTask))
    );
    if (hasIntake && !hasEvent) {
      return 'የመረጃ ቅበላና አቅርቦት ባለሙያ';
    }
    if (hasIntake && hasEvent) {
      return 'የክብር መዝገብ ሹም እና የመረጃ ቅበላና አቅርቦት ባለሙያ';
    }
    return 'የክብር መዝገብ ሹም ባለሙያ';
  }, [
    effectiveFilterServiceKind,
    isLeader,
    canDoEvents,
    canDoDataIntake,
    isCertOnlySpecialist,
    filterSpecialist,
    specialists,
    weekRows,
  ]);

  const remainingTarget = Math.max(0, currentMonthlyTarget - currentMonthlyAchieved);

  const selectedSpecialistLabel =
    filterSpecialist === 'all'
      ? 'ሁሉም ባለሙያዎች'
      : (() => {
          const sp = specialists.find((s) => s.id === filterSpecialist);
          return sp?.fullName.trim() ? `${sp.codeLabel} (${sp.fullName})` : sp?.codeLabel ?? '';
        })();

  const handlePrintWeekly = () => {
    triggerSectionPrint(
      weeklyPrintRef.current,
      `ሳምንታዊ_ዕቅድ_እና_ክንውን_${weekMonthName}_${weekInfo.monday.day}_${weekInfo.friday.day}`,
      setPrintFallback
    );
  };

  return (
    <div className="space-y-6 print-full">
      {/* Top: Compact Standard Registration Form (Specialists / Executors Only) */}
      {isLeader ? (
        <section className="xl:sticky xl:top-[69px] xl:z-20 rounded-xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.06)] no-print">
          {/* Tier 1: Top Institutional Header Banner */}
          <div className="rounded-t-[11px] bg-[#0E3A53] px-5 py-4 sm:px-6 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-sky-200/90">
                <span>{officeName}</span>
                <span aria-hidden="true">·</span>
                <span>የኩነት ቡድን</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{fiscalYear} በጀት ዓመት</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-sky-100 font-semibold">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>ማንበብና ማተም ብቻ</span>
                </span>
              </div>
              <h2 className="text-base sm:text-lg lg:text-xl font-bold text-white tracking-tight text-balance">
                የቡድን መሪ ሳምንታዊ የስታንዳርድ ክትትል እይታ (ማንበብና ማተም ብቻ)
              </h2>
              <p className="text-xs text-sky-100/80 max-w-3xl">
                የዕለት ስታንዳርድ መመዝገብ የሚችለው ፈጻሚ (የክብር መዝገብ ባለሙያ ወይም የመረጃ ቅበላና አቅርቦት ባለሙያ) ብቻ ነው። የቡድን መሪ የፈጻሚዎችን ሳምንታዊ ምዝገባ በባለሙያ እያጣሩ መመልከት እና ማተም ይችላሉ።
              </p>
            </div>

          </div>

          {/* Tier 2: Integrated Week, Specialist, Service & Search Controls */}
          <div className="rounded-b-[11px] bg-slate-50/75 px-5 py-3 sm:px-6 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setWeekAnchorDate((d) => shiftEthiopianDateByDays(d, -7))}
                  className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                  aria-label="ያለፈው ሳምንት"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setWeekAnchorDate(getNearestWorkdayEthiopian(getTodayEthiopian()))}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  የዛሬ ሳምንት
                </button>
                <button
                  type="button"
                  onClick={() => setWeekAnchorDate((d) => shiftEthiopianDateByDays(d, 7))}
                  className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                  aria-label="ቀጣይ ሳምንት"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <select
                aria-label="በባለሙያ አጣራ"
                value={filterSpecialist}
                onChange={(e) =>
                  setLeaderFilterSpecialist(e.target.value as 'all' | SpecialistId)
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              >
                <option value="all">ሁሉም ባለሙያዎች</option>
                {specialists.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.codeLabel}
                    {s.fullName.trim() ? ` (${s.fullName})` : ''}
                  </option>
                ))}
              </select>

              <select
                aria-label="በአገልግሎት መደብ አጣራ"
                value={filterServiceKind}
                onChange={(e) =>
                  setFilterServiceKind(
                    e.target.value as 'all' | 'event' | 'intake'
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              >
                <option value="all">ሁሉም የአገልግሎት መደብ</option>
                <option value="event">የኩነት ምዝገባ</option>
                <option value="intake">የመረጃ ቅበላና አቅርቦት</option>
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  placeholder="በኩነት ወይም በባለሙያ ፈልግ..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
                />
              </div>
            </div>

            <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 tabular-nums shrink-0">
              <span>{weekMonthName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {weekInfo.monday.day}/{weekInfo.monday.month} – {weekInfo.friday.day}/{weekInfo.friday.month}
              </span>
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 no-print">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {editingId ? 'የተመዘገበ ስታንዳርድ ማስተካከያ' : 'አዲስ የስታንዳርድ መመዝገቢያ ቅጽ'}
              </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {canDoEvents && canDoCertServices && !canDoDataIntake
                ? 'የ5ቱ ኩነቶች ምዝገባ እና አገልግሎት (አዲስ፣ እርማት፣ ግልባጭ፣ እድሳት) እዚህ በኩነት ምዝገባ ስር መመዝገብ ይችላሉ'
                : canDoEvents && canDoDataIntake
                  ? 'ሁለቱም ስራዎች ተፈቅደውልዎታል — የኩነት ምዝገባም ሆነ የመረጃ ቅበላና አቅርቦት ስራ ክንውን እዚህ መመዝገብ ይችላሉ'
                  : isCertOnlySpecialist
                    ? 'የዕለቱን የመረጃ ቅበላና አቅርቦት ስራ ክንውን (ቅበላ ማድረግ፣ መረጃ ማጣራት፣ መረጃ ማደራጀት፣ መረጃ ተመላሽ ማድረግ) እዚህ ይመዝግቡ — ከዚህ በታች ባለው ሳምንታዊ ሰንጠረዥ ላይ በቀጥታ ይሰላል'
                    : 'የዕለቱን የኩነት ምዝገባ ክንውን እዚህ ይመዝግቡ — ከዚህ በታች ባለው ሳምንታዊ ሰንጠረዥ ላይ በቀጥታ ይሰላል'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-1.5 flex flex-wrap items-center gap-3 text-xs tabular-nums">
              {effectiveKind === 'certificate' && (
                <span className="text-sky-800 font-medium">
                  የዕለቱ ዕቅድ ({EVENT_CATEGORY_LABELS[eventCategory]} / ጠቅላላ):{' '}
                  <strong className="text-sky-950 font-mono">
                    {currentDailyIntakeTarget} / {currentDailyIntakeAllEvents}
                  </strong>
                </span>
              )}
              <span className="text-slate-600">
                የወሩ ዕቅድ: <strong className="text-slate-900 font-mono">{currentMonthlyTarget}</strong>
              </span>
              <span className="text-slate-600">
                ክንውን: <strong className="text-[#0E3A53] font-mono">{currentMonthlyAchieved}</strong>
              </span>
              <span className="text-slate-600">
                ቀሪ: <strong className="text-slate-900 font-mono">{remainingTarget}</strong>
              </span>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetFormFields}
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
            የበአል ቀን ({selectedDateHoliday.name}) — ዛሬ ስራ ስለሌለ ሲስተሙ በራሱ «የበአል ቀን» ብሎ ያልፋል፤ የሳምንት ጥቅል ስታንዳርድ ስሌት ላይም አይካተትም።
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
            {selectedDateLeave.reason || 'ፈቃድ'})። ሲስተሙ በራሱ «ፍቃድ ላይ» ብሎ ያልፋል።
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                የአገልግሎት መደብ
              </label>
              {canDoMultipleModes ? (
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  {canDoEvents && (
                    <button
                      type="button"
                      onClick={() => {
                        setKind('event');
                        if (isHealthCenter) {
                          setEventCategory('birth');
                          setTimingStatus('timely');
                        }
                        if (!editingId) {
                          setMinutesPerUnit(
                            isHealthCenter
                              ? EVENT_STANDARD_MINUTES.birth
                              : EVENT_STANDARD_MINUTES[eventCategory]
                          );
                        }
                      }}
                      className={`py-1.5 px-2 rounded-md text-xs font-semibold text-center transition-colors whitespace-nowrap ${
                        effectiveKind === 'event'
                          ? 'bg-white text-[#0E3A53] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      የኩነት ምዝገባ
                    </button>
                  )}
                  {canDoDataIntake && (
                    <button
                      type="button"
                      onClick={() => {
                        setKind('certificate');
                        if (!editingId) {
                          setMinutesPerUnit(DATA_INTAKE_STANDARD_MINUTES[dataIntakeTask]);
                        }
                      }}
                      className={`py-1.5 px-2 rounded-md text-xs font-semibold text-center transition-colors whitespace-nowrap ${
                        effectiveKind === 'certificate'
                          ? 'bg-white text-[#0E3A53] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      የመረጃ ቅበላና አቅርቦት
                    </button>
                  )}
                </div>
              ) : (
                <div className="p-1 bg-slate-100 rounded-lg">
                  <div className="w-full py-1.5 px-3 rounded-md bg-white text-[#0E3A53] shadow-sm text-xs font-semibold text-center whitespace-nowrap">
                    {isCertOnlySpecialist ? 'የመረጃ ቅበላና አቅርቦት' : 'የኩነት ምዝገባ'}
                  </div>
                </div>
              )}
            </div>

            {/* Specialist */}
            <div>
              <label
                htmlFor="reg-specialist"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                ባለሙያ / ፈጻሚ
              </label>
              <div
                id="reg-specialist"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 truncate"
              >
                {(() => {
                  const activeSp = specialists.find((s) => s.id === specialistId);
                  return activeSp?.fullName.trim()
                    ? `${activeSp.codeLabel} — ${activeSp.fullName}`
                    : activeSp?.codeLabel;
                })()}
              </div>
            </div>

            {/* Month */}
            <div>
              <label
                htmlFor="reg-month"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                ወር
              </label>
              <select
                id="reg-month"
                value={monthId}
                onChange={(e) => handleMonthChange(e.target.value as EthiopianMonthId)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              >
                {ETHIOPIAN_MONTHS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Ethiopian Calendar Picker */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                ቀን (በኢትዮጵያ ካላንደር — ከሰኞ እስከ ዓርብ)
              </label>
              <EthiopianDatePicker value={selectedEthDate} onChange={handleEthDateChange} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
            {effectiveKind === 'event' ? (
              <>
                <div className="lg:col-span-3">
                  <label
                    htmlFor="reg-event-cat"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    የኩነት ዝርዝር
                  </label>
                  <select
                    id="reg-event-cat"
                    value={eventCategory}
                    disabled={isHealthCenter}
                    onChange={(e) => {
                      const nextCat = e.target.value as EventCategory;
                      setEventCategory(nextCat);
                      if (!editingId) {
                        setMinutesPerUnit(EVENT_STANDARD_MINUTES[nextCat]);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    {(Object.keys(EVENT_CATEGORY_LABELS) as EventCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {EVENT_CATEGORY_LABELS[cat]} ({EVENT_STANDARD_MINUTES[cat]} ደቂቃ)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-3">
                  <label
                    htmlFor="reg-timing"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    የኩነቱ ሁኔታ (ጊዜ)
                  </label>
                  <select
                    id="reg-timing"
                    value={timingStatus}
                    disabled={isHealthCenter}
                    onChange={(e) => setTimingStatus(e.target.value as TimingStatus)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    {(Object.keys(TIMING_STATUS_LABELS) as TimingStatus[]).map((ts) => (
                      <option key={ts} value={ts}>
                        {TIMING_STATUS_LABELS[ts]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-3">
                  <label
                    htmlFor="reg-event-type"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    የኩነቱ አይነት
                  </label>
                  <select
                    id="reg-event-type"
                    value={eventRegistrationType}
                    onChange={(e) =>
                      setEventRegistrationType(e.target.value as EventRegistrationType)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                  >
                    {(Object.keys(EVENT_REGISTRATION_TYPE_LABELS) as EventRegistrationType[]).map(
                      (rt) => (
                        <option key={rt} value={rt}>
                          {EVENT_REGISTRATION_TYPE_LABELS[rt]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </>
            ) : (
              <>
                <div className="lg:col-span-3">
                  <label
                    htmlFor="reg-intake-task"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    የስራ አይነት
                  </label>
                  <select
                    id="reg-intake-task"
                    value={dataIntakeTask}
                    onChange={(e) => {
                      const nextStage = e.target.value as DataIntakeStage;
                      setDataIntakeTask(nextStage);
                      if (!editingId) {
                        setMinutesPerUnit(DATA_INTAKE_STANDARD_MINUTES[nextStage]);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                  >
                    {DATA_INTAKE_STAGES.map((st, idx) => (
                      <option key={st} value={st}>
                        {idx + 1}. {DATA_INTAKE_STAGE_LABELS[st]} ({DATA_INTAKE_STANDARD_MINUTES[st]} ደቂቃ)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-3">
                  <label
                    htmlFor="reg-intake-event"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    የኩነት ዓይነት
                  </label>
                  <select
                    id="reg-intake-event"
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
              </>
            )}

            {/* Quantity + Stepper */}
            <div className={effectiveKind === 'event' ? 'lg:col-span-3' : 'lg:col-span-6'}>
              <label
                htmlFor="reg-qty"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                መጠን (ብዛት)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="reg-qty"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  required
                  value={quantity}
                  onKeyDown={(e) => {
                    if (['.', ',', '-', '+', 'e', 'E'].includes(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) =>
                    setQuantity(Math.max(1, sanitizeNonNegativeInt(e.target.value)))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-mono text-slate-700 hover:bg-slate-50"
                >
                  +1
                </button>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 5)}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-mono text-slate-700 hover:bg-slate-50"
                >
                  +5
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-12 gap-3.5 items-end">
            {/* Start & End Time */}
            <div className="lg:col-span-2">
              <label
                htmlFor="reg-start"
                className="block text-xs font-medium text-slate-700 mb-1.5 whitespace-nowrap"
              >
                የጀመረበት
              </label>
              <input
                id="reg-start"
                type="text"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="reg-end"
                className="block text-xs font-medium text-slate-700 mb-1.5 whitespace-nowrap"
              >
                ያለቀበት
              </label>
              <input
                id="reg-end"
                type="text"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              />
            </div>

            {/* Time Spent per single event (minutes) & Quality */}
            <div className="lg:col-span-3">
              <label
                htmlFor="reg-time"
                className="block text-xs font-medium text-slate-700 mb-1.5 whitespace-nowrap"
              >
                {effectiveKind === 'certificate' ? 'ለ1 ተግባር (ደቂቃ)' : 'ለ1 ኩነት (ደቂቃ)'}
              </label>
              <input
                id="reg-time"
                type="number"
                min={1}
                step={1}
                required
                value={minutesPerUnit}
                onChange={(e) => setMinutesPerUnit(Math.max(1, Number(e.target.value)))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              />
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="reg-quality"
                className="block text-xs font-medium text-slate-700 mb-1.5 whitespace-nowrap"
              >
                ጥራት (%)
              </label>
              <input
                id="reg-quality"
                type="number"
                min={0}
                max={100}
                value={qualityScore}
                onChange={(e) => setQualityScore(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              />
            </div>

            <div className="col-span-2 sm:col-span-1 lg:col-span-3">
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

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="space-y-0.5">
              {isHealthCenter && !canDoDataIntake && (
                <div className="text-slate-700 font-medium">
                  ማሳሰቢያ፡ የጤና ጣቢያ የክብር መዝገብ ሹም በወረዳው ካስኬድ ዕቅድ መሠረት ወቅታዊ ልደት ብቻ ይመዘግባል።
                </div>
              )}
              {isHealthCenter && canDoDataIntake && (
                <div className="text-emerald-800 font-medium">
                  ፈቃድ ተሰጥቷል፡ የጤና ጣቢያ የክብር መዝገብ ሹም (ወቅታዊ ልደት) እና የመረጃ ቅበላና አቅርቦት ስራ (ቅበላ ማድረግ፣ መረጃ ማጣራት፣ መረጃ ማደራጀት፣ መረጃ ተመላሽ ማድረግ) ሁለቱንም መመዝገብ ይችላሉ።
                </div>
              )}
              {!isHealthCenter && canDoEvents && canDoCertServices && !canDoDataIntake && (
                <div className="text-emerald-800 font-medium">
                  የክብር መዝገብ ባለሙያ፡ የ5ቱን ኩነቶች ምዝገባ እና አገልግሎቶች (አዲስ፣ እርማት፣ ግልባጭ፣ እድሳት) በኩነት ምዝገባ ስር መመዝገብ ይችላሉ።
                </div>
              )}
              {!isHealthCenter && canDoEvents && canDoDataIntake && (
                <div className="text-emerald-800 font-medium">
                  ፈቃድ ተሰጥቷል፡ የኩነት ምዝገባ እና የመረጃ ቅበላና አቅርቦት ስራ (ቅበላ ማድረግ፣ መረጃ ማጣራት፣ መረጃ ማደራጀት፣ መረጃ ተመላሽ ማድረግ) ሁለቱንም መመዝገብ ይችላሉ።
                </div>
              )}
              {!isHealthCenter && !canDoCertServices && !canDoDataIntake && (
                <div className="text-slate-700 font-medium">
                  ማሳሰቢያ፡ የክብር መዝገብ ባለሙያ የ5ቱን ኩነቶች ምዝገባ (ልደት፣ ጋብቻ፣ ፍቺ፣ ሞት፣ ጉዲፈቻ) ይመዘግባል።
                </div>
              )}
              {isCertOnlySpecialist && (
                <div className="text-slate-700 font-medium">
                  ማሳሰቢያ፡ የመረጃ ቅበላና አቅርቦት ባለሙያ ስራዎች — 1. ቅበላ ማድረግ፣ 2. መረጃ ማጣራት፣ 3. መረጃ ማደራጀት፣ 4. መረጃ ተመላሽ ማድረግ ናቸው።
                </div>
              )}
              {effectiveKind === 'certificate' && (
                <div className="text-sky-800 font-medium">
                  የመረጃ ቅበላና አቅርቦት ዕቅድ ሁሌም የክብር መዝገብ ሹሞች በዕለቱ በመዘገቧቸው ኩነቶች ላይ ይመሠረታል (በዕለቱ የተመዘገቡ ኩነቶች፡ {currentDailyIntakeAllEvents})።
                </div>
              )}
              <div className="tabular-nums">
                የተመረጠው ስታንዳርድ፡ <strong className="text-slate-900">{currentStandardMinutes} ደቂቃ/{effectiveKind === 'certificate' ? 'አገልግሎት' : 'ኩነት'}</strong> · ጠቅላላ ({quantity} {effectiveKind === 'certificate' ? 'አገልግሎት' : 'ኩነት'})፡{' '}
                <strong className="text-slate-900 font-mono">
                  {quantity * minutesPerUnit} ደቂቃ ({formatMinutesAsClock(quantity * minutesPerUnit)})
                </strong>
              </div>
              <div className="text-[11px] text-slate-500">
                {effectiveKind === 'certificate'
                  ? 'ስታንዳርድ፡ ቅበላ ማድረግ 25 ደቂቃ · መረጃ ማጣራት 25 ደቂቃ · መረጃ ማደራጀት 25 ደቂቃ · መረጃ ተመላሽ ማድረግ 25 ደቂቃ'
                  : `ስታንዳርድ፡ ልደት ${EVENT_STANDARD_MINUTES.birth} ደቂቃ · ጋብቻ ${EVENT_STANDARD_MINUTES.marriage} ደቂቃ · ሞት ${EVENT_STANDARD_MINUTES.death} ደቂቃ · ፍቺ ${EVENT_STANDARD_MINUTES.divorce} ደቂቃ · ጉዲፈቻ ${EVENT_STANDARD_MINUTES.adoption} ደቂቃ`}
              </div>
            </div>
            <div
              className={`font-semibold shrink-0 ${
                minutesPerUnit === currentStandardMinutes
                  ? 'text-[#0E3A53]'
                  : minutesPerUnit < currentStandardMinutes
                    ? 'text-emerald-700'
                    : 'text-amber-700'
              }`}
            >
              {minutesPerUnit === currentStandardMinutes
                ? `በስታንዳርድ (${currentStandardMinutes} ደቂቃ)`
                : minutesPerUnit < currentStandardMinutes
                  ? `ከስታንዳርድ በላይ (< ${currentStandardMinutes} ደቂቃ)`
                  : `ከስታንዳርድ በታች (> ${currentStandardMinutes} ደቂቃ)`}
            </div>
          </div>
        </form>
        </section>
      )}

      {/* Bottom: Full-Width BPR Weekly Standard Ledger (exact layout from sa_08087548.png) */}
      <section
        ref={weeklyPrintRef}
        className="bg-white border border-slate-200 rounded-xl overflow-hidden print-full"
      >
        {/* Controls Bar (Specialists only — Team Leader uses top unified sticky header) */}
        {!isLeader && (
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setWeekAnchorDate((d) => shiftEthiopianDateByDays(d, -7))}
                  className="p-2 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
                  aria-label="ያለፈው ሳምንት"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setWeekAnchorDate(getNearestWorkdayEthiopian(getTodayEthiopian()))}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  የዛሬ ሳምንት
                </button>
                <button
                  type="button"
                  onClick={() => setWeekAnchorDate((d) => shiftEthiopianDateByDays(d, 7))}
                  className="p-2 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
                  aria-label="ቀጣይ ሳምንት"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                {selectedSpecialistLabel}
              </div>

              {canDoMultipleModes ? (
                <select
                  aria-label="በአገልግሎት መደብ አጣራ"
                  value={filterServiceKind}
                  onChange={(e) =>
                    setFilterServiceKind(
                      e.target.value as 'all' | 'event' | 'intake'
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  <option value="all">ሁሉም የአገልግሎት መደብ</option>
                  {canDoEvents && (
                    <option value="event">የኩነት ምዝገባ</option>
                  )}
                  {canDoDataIntake && (
                    <option value="intake">የመረጃ ቅበላና አቅርቦት</option>
                  )}
                </select>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-[#0E3A53]">
                  {isCertOnlySpecialist ? 'የመረጃ ቅበላና አቅርቦት' : 'የኩነት ምዝገባ'}
                </div>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  placeholder="በኩነት ወይም በባለሙያ ፈልግ..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handlePrintWeekly}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-medium hover:bg-[#09293b] transition-colors whitespace-nowrap self-start lg:self-auto"
            >
              <Printer className="w-4 h-4" />
              <span>ሳምንታዊ ዕቅድ / ቅጽ አትም</span>
            </button>
          </div>
        )}

        {/* Print-only Institutional Banner */}
        <div className="hidden print:flex items-center justify-between gap-4 px-4 py-3 border-b-2 border-slate-800">
          <div className="flex items-center gap-3">
            <CrrsaLogo className="w-9 h-9 shrink-0" />
            <div>
              <div className="text-sm font-bold text-slate-900">{officeName}</div>
              <div className="text-[11px] text-slate-700">
                የኩነት ቡድን · {fiscalYear} በጀት ዓመት ሳምንታዊ የBPR ስታንዳርድ ዕቅድና ክንውን
              </div>
            </div>
          </div>
          <div className="text-right text-[11px] font-medium text-slate-700">
            {selectedSpecialistLabel}
          </div>
        </div>

        {/* Official Document Header matching sa_08087548.png */}
        <div
          className={`px-5 py-4 border-b border-slate-300 bg-slate-50/40 print:py-2 ${
            isLeader
              ? 'flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3'
              : 'text-center space-y-1'
          }`}
        >
          <div className={isLeader ? 'space-y-1' : 'space-y-1'}>
            <div className="text-sm sm:text-base font-bold text-slate-900 tabular-nums print:text-xs">
              የ <span className="underline decoration-slate-400 underline-offset-4 px-1">{weekMonthName}</span> ወር ከቀን{' '}
              <span className="underline decoration-slate-400 underline-offset-4 px-1 font-mono">
                {weekInfo.monday.day}/{weekInfo.monday.month}/{weekInfo.monday.year}
              </span>{' '}
              እስከ ቀን{' '}
              <span className="underline decoration-slate-400 underline-offset-4 px-1 font-mono">
                {weekInfo.friday.day}/{weekInfo.friday.month}/{weekInfo.friday.year}
              </span>{' '}
              የ 1 ሳምንት
            </div>
            <div className="text-xs text-slate-500 print:text-[10px]">
              የተመዘገቡ ስታንዳርዶች መዝገብ · {selectedSpecialistLabel}
            </div>
          </div>
          {isLeader && (
            <button
              type="button"
              onClick={handlePrintWeekly}
              className="no-print inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center shadow-xs"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>ሳምንታዊ ዕቅድ / ቅጽ አትም</span>
            </button>
          )}
        </div>

        {/* Exact BPR Weekly Standard Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse border border-slate-900 print:text-[9px] print:leading-tight">
            <thead>
              {/* Header Row 1 */}
              <tr className="bg-[#0E3A53] text-white font-extrabold text-[12.5px] text-center border-b border-slate-950 print:bg-slate-200 print:text-slate-900">
                <th rowSpan={3} className="border border-slate-900 py-2.5 px-2.5 w-20">
                  ቀን
                </th>
                <th rowSpan={3} className="border border-slate-900 py-2.5 px-3 min-w-[160px]">
                  ዝርዝር ተግባራት
                </th>
                <th rowSpan={3} className="border border-slate-900 py-2.5 px-2 w-20">
                  የጀመረበት ሰዓት
                </th>
                <th rowSpan={3} className="border border-slate-900 py-2.5 px-2 w-20">
                  የተጠናቀቀበት ሰዓት
                </th>
                <th colSpan={2} className="border border-slate-900 py-2 px-2">
                  የአገልግሎት/ተግባራት ክንውን እና ንጽጽር
                </th>
                <th rowSpan={3} className="border border-slate-900 py-2.5 px-2.5 w-28">
                  ስታንዳርድ የወጣለት ዋናው ተግባር
                </th>
                <th colSpan={7} className="py-2 px-2 border border-slate-900">
                  የዋና እና ንዑስ አገልግሎት ንጽጽር ማጠቃለያ
                </th>
              </tr>

              {/* Header Row 2 */}
              <tr className="bg-[#164b68] text-white font-bold text-center border-b border-slate-950 print:bg-slate-100 print:text-slate-900">
                <th rowSpan={2} className="border border-slate-900 py-2 px-2 w-20">
                  ተግባሩ የወሰደው ሰዓት
                </th>
                <th rowSpan={2} className="border border-slate-900 py-2 px-2 w-28">
                  የተግባሩ ንጽጽር
                </th>
                <th colSpan={3} className="border border-slate-900 py-1.5 px-2">
                  የተግባር እቅድና ክንውን
                </th>
                <th colSpan={3} className="border border-slate-900 py-1.5 px-2">
                  ስታንዳርድ ንጽጽር
                </th>
                <th rowSpan={2} className="border border-slate-900 py-1.5 px-2 w-36">
                  የጥቅል አገልግሎት ስታንዳርድ አፈጻጸም መለኪያ
                </th>
              </tr>

              {/* Header Row 3: Individual bordered columns */}
              <tr className="bg-[#1e5c7d] text-white font-bold text-center border-b-2 border-slate-950 text-[11px] print:bg-slate-100 print:text-slate-900">
                <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap">
                  መለኪያ
                </th>
                <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap">
                  የBPR እቅድ
                </th>
                <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap">
                  ክንውን
                </th>
                <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap w-20">
                  በስታንዳርድ
                </th>
                <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap w-20">
                  በአሉታ (-)
                </th>
                <th className="border border-slate-900 py-1.5 px-2 whitespace-nowrap w-20">
                  በአዎንታ (+)
                </th>
              </tr>
            </thead>

            <tbody>
              {weekRows.map((dayRow, dayIdx) => {
                const hasData = dayRow.achievedQty > 0;
                const qtyDiff = dayRow.achievedQty - dayRow.dailyPlanQty;
                const timeDiffMin = dayRow.totalStandardMinutes - dayRow.totalActualMinutes; // + means faster than standard minutes
                const qualDiff = dayRow.actualQuality - dayRow.standardQuality; // - means lower than 100%

                return (
                  <Fragment key={dayRow.weekdayIndex}>
                    {/* Sub-row 1 of 3: መጠን */}
                    <tr className="border-t-2 border-slate-900 bg-white">
                      {/* ቀን */}
                      <td
                        rowSpan={3}
                        className={`border border-slate-900 py-3 px-2.5 text-center align-middle ${
                          dayRow.isHoliday
                            ? 'bg-rose-50/70'
                            : dayRow.isOnLeave
                              ? 'bg-amber-50/70'
                              : 'bg-slate-50'
                        }`}
                      >
                        <div className="font-bold text-slate-900 text-sm">
                          {dayRow.weekdayLabel}
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono tabular-nums mt-0.5">
                          {dayRow.compact}
                        </div>
                        {dayRow.isHoliday && (
                          <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold">
                            የበአል ቀን
                          </div>
                        )}
                        {dayRow.isOnLeave && (
                          <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                            ፍቃድ ላይ
                          </div>
                        )}
                      </td>

                      {/* ዝርዝር ተግባራት */}
                      <td
                        rowSpan={3}
                        className="border border-slate-900 py-2.5 px-3 align-middle"
                      >
                        {dayRow.records.length === 0 ? (
                          dayRow.isHoliday ? (
                            <div className="rounded-md bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-xs text-rose-900 space-y-0.5">
                              <div className="font-bold">
                                የበአል ቀን — {dayRow.holiday?.name}
                              </div>
                              <div className="text-[11px] text-rose-700">
                                ስራ የለም · ሲስተሙ በራሱ የበአል ቀን ብሎ አልፎታል
                              </div>
                            </div>
                          ) : dayRow.isOnLeave ? (
                            <div className="rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs text-amber-950 space-y-0.5">
                              <div className="font-bold">
                                ፍቃድ ላይ{dayRow.leave?.reason ? ` — ${dayRow.leave.reason}` : ''}
                              </div>
                              <div className="text-[11px] text-amber-800">
                                ባለሙያው ስራ ላይ አይደሉም · ሲስተሙ በራሱ አልፎታል
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <span className="text-slate-400">ምዝገባ የለም</span>
                              {dayRow.allOnLeaveSpecialists.length > 0 && (
                                <div className="text-[10.5px] text-amber-800 font-medium">
                                  ፍቃድ ላይ፡{' '}
                                  {dayRow.allOnLeaveSpecialists
                                    .map((s) => s.codeLabel)
                                    .join('፣ ')}
                                </div>
                              )}
                            </div>
                          )
                        ) : (
                          <div className="space-y-1.5">
                            {dayRow.records.map((rec) => {
                              const regTypeSuffix =
                                rec.kind === 'event' && rec.eventRegistrationType
                                  ? ` · ${EVENT_REGISTRATION_TYPE_LABELS[rec.eventRegistrationType]}`
                                  : '';
                              const serviceName =
                                rec.kind === 'event'
                                  ? `${EVENT_CATEGORY_LABELS[rec.eventCategory!]} (${TIMING_STATUS_LABELS[rec.timingStatus!]}${regTypeSuffix})`
                                  : rec.dataIntakeTask
                                    ? `${DATA_INTAKE_STAGE_LABELS[rec.dataIntakeTask]}${
                                        rec.eventCategory
                                          ? ` (${EVENT_CATEGORY_LABELS[rec.eventCategory]})`
                                          : ''
                                      }`
                                    : `${CERTIFICATE_TYPE_LABELS[rec.certificateType!]} ማስረጃ`;
                              const minPerEvent = getRecordActualMinutesPerUnit(rec);
                              const catStyle = rec.eventCategory
                                ? EVENT_CATEGORY_CELL_STYLES[rec.eventCategory]
                                : null;
                              return (
                                <div
                                  key={rec.id}
                                  className={`flex items-center justify-between gap-2 rounded-md px-2 py-1 border border-slate-900/25 ${
                                    catStyle ? catStyle.cellBg : 'bg-slate-100 text-slate-900'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                                    {catStyle && (
                                      <span
                                        className={`w-2 h-2 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span className="truncate">
                                      {serviceName} ·{' '}
                                      <span className="font-mono text-[#0E3A53]">
                                        {rec.quantity}
                                      </span>{' '}
                                      <span className="text-[11px] text-slate-700 font-mono">
                                        ({minPerEvent} ደ)
                                      </span>
                                    </span>
                                  </span>

                                  {!isLeader && (
                                    <span className="inline-flex items-center gap-0.5 shrink-0 no-print">
                                      {confirmDeleteId === rec.id ? (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              onDeleteRecord(rec.id);
                                              setConfirmDeleteId(null);
                                            }}
                                            className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px]"
                                          >
                                            አጥፋ
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteId(null)}
                                            className="px-1.5 py-0.5 rounded border border-slate-400 bg-white text-slate-700 text-[10px]"
                                          >
                                            ተው
                                          </button>
                                        </>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => startEdit(rec)}
                                            className="p-1 rounded text-slate-700 hover:text-[#0E3A53] hover:bg-white/80"
                                            aria-label="መዝገብ አስተካክል"
                                          >
                                            <Pencil className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteId(rec.id)}
                                            className="p-1 rounded text-slate-700 hover:text-red-700 hover:bg-white/80"
                                            aria-label="መዝገብ ሰርዝ"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </>
                                      )}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>

                      {/* የጀመረበት ሰዓት */}
                      <td
                        rowSpan={3}
                        className="border border-slate-900 py-2.5 px-2 text-center align-middle font-mono tabular-nums text-slate-900"
                      >
                        {hasData ? dayRow.startTime : '—'}
                      </td>

                      {/* የተጠናቀቀበት ሰዓት */}
                      <td
                        rowSpan={3}
                        className="border border-slate-900 py-2.5 px-2 text-center align-middle font-mono tabular-nums text-slate-900"
                      >
                        {hasData ? dayRow.endTime : '—'}
                      </td>

                      {/* ተግባሩ የወሰደው ሰዓት */}
                      <td
                        rowSpan={3}
                        className="border border-slate-900 py-2.5 px-2 text-center align-middle font-mono tabular-nums text-slate-900"
                      >
                        {hasData ? (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-[#0E3A53]">
                              {formatNum(dayRow.avgActualMinutes)} ደቂቃ
                            </div>
                            <div className="text-[10px] text-slate-600">
                              ስታንዳርድ: {formatNum(dayRow.avgStandardMinutes)} ደ
                            </div>
                            {dayRow.achievedQty > 1 && (
                              <div className="text-[10px] text-slate-500">
                                ድምር: {formatNum(dayRow.totalActualMinutes)} ደ
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="font-semibold text-slate-500">0 ደቂቃ</span>
                        )}
                      </td>

                      {/* የተግባሩ ንጽጽር (በስታንዳርድ / በላይ / በታች) */}
                      <td
                        rowSpan={3}
                        className="border border-slate-900 py-2 px-2.5 align-middle"
                      >
                        <div className="space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span>በስታንዳርድ</span>
                            <span
                              className={`w-5 h-3.5 border border-slate-700 inline-flex items-center justify-center text-[10px] ${
                                dayRow.isAtStandard ? 'bg-[#0E3A53] text-white border-[#0E3A53]' : ''
                              }`}
                            >
                              {dayRow.isAtStandard ? '✓' : ''}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span>በላይ</span>
                            <span
                              className={`w-5 h-3.5 border border-slate-700 inline-flex items-center justify-center text-[10px] ${
                                dayRow.isAbove ? 'bg-emerald-700 text-white border-emerald-700' : ''
                              }`}
                            >
                              {dayRow.isAbove ? '✓' : ''}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span>በታች</span>
                            <span
                              className={`w-5 h-3.5 border border-slate-700 inline-flex items-center justify-center text-[10px] ${
                                dayRow.isBelow ? 'bg-amber-600 text-white border-amber-600' : ''
                              }`}
                            >
                              {dayRow.isBelow ? '✓' : ''}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Vertical Spanned Main Standard Task (only on Monday sub-row 1) */}
                      {dayIdx === 0 && (
                        <td
                          rowSpan={15}
                          className="border border-slate-900 py-4 px-2 text-center align-middle bg-slate-50"
                        >
                          <div
                            className="mx-auto font-semibold text-slate-900 tracking-wide"
                            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                          >
                            {mainTaskTitle}
                          </div>
                        </td>
                      )}

                      {/* Sub-row 1: መጠን */}
                      <td className="border border-slate-900 py-1.5 px-2 font-medium text-slate-800">
                        መጠን
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-right font-mono tabular-nums text-slate-900">
                        {dayRow.isSkippedDay ? '—' : formatNum(dayRow.dailyPlanQty)}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                        {dayRow.isSkippedDay ? '—' : dayRow.achievedQty}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center font-bold text-[#0E3A53]">
                        {dayRow.isQtyAtStandard ? '✓' : ''}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center font-bold text-amber-700">
                        {hasData && qtyDiff < 0 ? '✓' : ''}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center font-bold text-emerald-700">
                        {hasData && qtyDiff > 0 ? '✓' : ''}
                      </td>

                      {/* Formula Box (spans all 3 sub-rows) */}
                      <td
                        rowSpan={3}
                        className="border border-slate-900 py-2 px-2.5 text-center align-middle font-mono tabular-nums"
                      >
                        {dayRow.isHoliday ? (
                          <div className="space-y-1 font-sans">
                            <span className="inline-block px-2 py-0.5 rounded bg-rose-100 text-rose-900 text-[11px] font-bold">
                              የበአል ቀን
                            </span>
                            <div className="text-[10px] text-slate-600">
                              በሳምንት ጥቅል አይካተትም
                            </div>
                          </div>
                        ) : dayRow.isOnLeave ? (
                          <div className="space-y-1 font-sans">
                            <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-bold">
                              ፍቃድ ላይ
                            </span>
                            <div className="text-[10px] text-slate-600">
                              በሳምንት ጥቅል አይካተትም
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="text-[11px] text-slate-800 border-b border-slate-700 pb-0.5">
                              {`${dayRow.qtyPct}% + ${dayRow.timePct}% + ${dayRow.qualityPct}%`}
                            </div>
                            <div className="text-[11px] text-slate-700 pt-0.5">3</div>
                            <div className="mt-1.5 text-xs font-bold text-[#0E3A53]">
                              = {`${dayRow.overallPct}%`}
                            </div>
                          </>
                        )}
                      </td>
                    </tr>

                    {/* Sub-row 2 of 3: ጊዜ */}
                    <tr className="bg-white">
                      <td className="border border-slate-900 py-1.5 px-2 font-medium text-slate-800">
                        ጊዜ
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {hasData ? `${formatNum(dayRow.totalStandardMinutes)} ደ` : '0 ደ'}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {hasData ? `${formatNum(dayRow.totalActualMinutes)} ደ` : '0 ደ'}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center font-bold text-[#0E3A53]">
                        {hasData && Math.abs(timeDiffMin) < 0.05 ? '✓' : ''}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center font-bold text-amber-700">
                        {hasData && timeDiffMin < -0.05 ? '✓' : ''}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center font-bold text-emerald-700">
                        {hasData && timeDiffMin > 0.05 ? '✓' : ''}
                      </td>
                    </tr>

                    {/* Sub-row 3 of 3: ጥራት */}
                    <tr className="bg-white border-b-2 border-slate-900">
                      <td className="border border-slate-900 py-1.5 px-2 font-medium text-slate-800">
                        ጥራት
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-right font-mono tabular-nums text-slate-900">
                        100%
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-right font-mono tabular-nums text-slate-900">
                        {hasData ? `${Math.round(dayRow.actualQuality)}%` : '0%'}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center font-bold text-[#0E3A53]">
                        {hasData && Math.abs(qualDiff) < 0.05 ? '✓' : ''}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center font-bold text-amber-700">
                        {hasData && qualDiff < -0.05 ? '✓' : ''}
                      </td>
                      <td className="border border-slate-900 py-1.5 px-2 text-center font-bold text-emerald-700">
                        {hasData && qualDiff > 0.05 ? '✓' : ''}
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Weekly Overall Standard Summary (Active non-holiday/non-leave workdays) */}
        <div className="border-t-2 border-slate-300 bg-slate-50 px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 print:py-2.5 print:px-4">
          <div className="space-y-1">
            <div className="text-xs sm:text-sm font-bold text-slate-900">
              የሳምንት ጥቅል ስታንዳርድ (ከሰኞ እስከ ዓርብ · {weeklyOverallSummary.activeDaysCount} የስራ ቀናት)
            </div>
            <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono tabular-nums">
              {weekRows.map((d) => (
                <span key={d.weekdayIndex}>
                  {d.weekdayLabel}:{' '}
                  {d.isHoliday ? (
                    <strong className="text-rose-700 font-sans">የበአል ቀን (አልተካተተም)</strong>
                  ) : d.isOnLeave ? (
                    <strong className="text-amber-800 font-sans">ፍቃድ ላይ (አልተካተተም)</strong>
                  ) : (
                    <strong className="text-slate-800">{formatNum(d.overallPct)}%</strong>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums text-xs sm:text-sm">
            <span className="font-semibold text-slate-800">የሳምንት ጥቅል ስታንዳርድ =</span>
            {weeklyOverallSummary.activeDaysCount > 0 ? (
              <>
                <span className="inline-flex flex-col items-center leading-tight">
                  <span className="border-b border-slate-500 px-2 pb-0.5 font-semibold text-slate-900">
                    {formatNum(weeklyOverallSummary.sum)}%
                  </span>
                  <span className="pt-0.5 text-slate-700">
                    {weeklyOverallSummary.activeDaysCount}
                  </span>
                </span>
                <span className="font-semibold text-slate-800">=</span>
                <span className="px-3.5 py-1.5 rounded-lg bg-[#0E3A53] text-white font-bold text-sm sm:text-base print:bg-slate-100 print:text-slate-900 print:border print:border-slate-800">
                  {formatNum(weeklyOverallSummary.avg)}%
                </span>
              </>
            ) : (
              <span className="px-3.5 py-1.5 rounded-lg bg-slate-200 text-slate-700 font-semibold text-xs font-sans">
                በዚህ ሳምንት የስራ ቀን የለም
              </span>
            )}
          </div>
        </div>

        <PrintSignatureFooter
          teamLeaderName={teamLeaderName}
          specialistName={
            isLeader && filterSpecialist === 'all' ? '' : selectedSpecialistLabel
          }
        />
      </section>

      <PrintFallbackModal
        payload={printFallback}
        onClose={() => setPrintFallback(null)}
      />
    </div>
  );
}
