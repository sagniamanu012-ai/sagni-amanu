import {
  BarChart3,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Check,
  Lock,
  Pencil,
  Printer,
  RotateCcw,
  Scale,
  X,
} from 'lucide-react';
import { Fragment, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AnnualPlanExecutionSection } from './AnnualPlanExecutionSection';
import { CrrsaLogo } from './CrrsaLogo';
import { MonthlyPlanMatrix } from './MonthlyPlanMatrix';
import { PrintFallbackModal } from './PrintFallbackModal';
import { PrintSignatureFooter } from './PrintSignatureFooter';
import {
  CERTIFICATE_TYPE_LABELS,
  DATA_INTAKE_EVENT_ORDER,
  DATA_INTAKE_STAGES,
  DATA_INTAKE_STAGE_LABELS,
  ETHIOPIAN_MONTHS,
  EVENT_CATEGORY_CELL_STYLES,
  EVENT_CATEGORY_LABELS,
  OFFICIAL_ANNUAL_CERTIFICATE_TARGETS,
  OFFICIAL_ANNUAL_EVENT_TARGETS,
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
  RegistrationRecord,
  SpecialistId,
  SpecialistProfile,
  SpecialistTargetMap,
  TimingStatus,
  UserRole,
} from '../types/crrsa';
import {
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
  sanitizeNonNegativeInt,
  splitWoredaCertTargetEqually,
  splitWoredaEventTargetEqually,
} from '../utils/planDistribution';
import {
  getDynamicIntakeStagePlan,
  getRegisteredEventsCount,
  recordMatchesEthiopianDate,
} from '../utils/planPeriodHelpers';
import { PrintFallbackPayload, triggerSectionPrint } from '../utils/printHelper';

interface AnnualPlanViewProps {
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
  monthlyCerts: MonthlyCertificateTargets[];
  onConfirmAnnualPlan: (
    nextEvents: AnnualEventTargets,
    nextCerts: AnnualCertificateTargets,
    nextDataIntakePlan?: DataIntakeMonthlyPlan
  ) => void;
  onResetToDefaults: () => void;
  onUpdateMonthlyEventTarget?: (
    monthId: EthiopianMonthId,
    eventCategory: keyof Omit<MonthlyEventTargets, 'monthId'>,
    timingStatus: TimingStatus,
    specialistKey: SpecialistId,
    value: number
  ) => void;
  onUpdateMonthlyCertTarget?: (
    monthId: EthiopianMonthId,
    certType: keyof Omit<MonthlyCertificateTargets, 'monthId'>,
    specialistKey: SpecialistId,
    value: number
  ) => void;
  onUpdateDataIntakeMonthlyPlanCell?: (
    monthId: EthiopianMonthId,
    eventCategory: EventCategory,
    stage: DataIntakeStage,
    value: number
  ) => void;
}

const EVENT_CATS: EventCategory[] = ['birth', 'death', 'marriage', 'divorce', 'adoption'];
const TIMINGS: TimingStatus[] = ['timely', 'late', 'overdue'];
const CERT_TYPES: CertificateType[] = ['correction', 'renewal', 'copy', 'verification'];

function blockDecimalKeys(e: KeyboardEvent<HTMLInputElement>) {
  if (['.', ',', '-', '+', 'e', 'E'].includes(e.key)) {
    e.preventDefault();
  }
}

interface IntegerInputProps {
  value: number;
  onChange: (val: number) => void;
  ariaLabel: string;
  emphasis?: boolean;
}

function IntegerInput({ value, onChange, ariaLabel, emphasis = false }: IntegerInputProps) {
  return (
    <input
      type="number"
      inputMode="numeric"
      pattern="[0-9]*"
      min={0}
      step={1}
      aria-label={ariaLabel}
      value={value}
      onKeyDown={blockDecimalKeys}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/[^\d]/g, '');
        onChange(sanitizeNonNegativeInt(cleaned === '' ? 0 : Number(cleaned)));
      }}
      className={`w-20 text-right rounded-lg border px-2.5 py-1.5 text-xs font-mono tabular-nums focus:outline-none focus:border-[#0E3A53] ${
        emphasis
          ? 'border-[#0E3A53]/40 bg-[#0E3A53]/[0.03] font-semibold text-[#0E3A53]'
          : 'border-slate-300 bg-white text-slate-900'
      }`}
    />
  );
}

export function AnnualPlanView({
  activeRole,
  activeSpecialistId,
  officeSettings,
  specialists,
  records,
  dataIntakeRecords,
  dataIntakeMonthlyPlan,
  annualEvents,
  annualCerts,
  monthlyEvents,
  monthlyCerts,
  onConfirmAnnualPlan,
  onResetToDefaults,
  onUpdateMonthlyEventTarget,
  onUpdateMonthlyCertTarget,
  onUpdateDataIntakeMonthlyPlanCell,
}: AnnualPlanViewProps) {
  const [assignMode, setAssignMode] = useState<'equal-woreda' | 'per-specialist'>(
    'equal-woreda'
  );
  const [showExecutionTables, setShowExecutionTables] = useState(false);
  const [selectedExecPeriod, setSelectedExecPeriod] = useState<
    'all' | 'annual' | 'quarter' | 'month' | 'week' | 'daily'
  >('all');
  const [execPeriodSeq, setExecPeriodSeq] = useState(0);
  const [execDropdownOpen, setExecDropdownOpen] = useState(false);
  const execDropdownRef = useRef<HTMLDivElement | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!execDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        execDropdownRef.current &&
        !execDropdownRef.current.contains(e.target as Node)
      ) {
        setExecDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [execDropdownOpen]);

  const [isEditingPlan, setIsEditingPlan] = useState<boolean>(
    !officeSettings.planConfirmedAt
  );
  const [draftEvents, setDraftEvents] = useState<AnnualEventTargets>(() =>
    JSON.parse(JSON.stringify(annualEvents))
  );
  const [draftCerts, setDraftCerts] = useState<AnnualCertificateTargets>(() =>
    JSON.parse(JSON.stringify(annualCerts))
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);

  const specialistAssignedCardRef = useRef<HTMLElement | null>(null);
  const eventsTableCardRef = useRef<HTMLElement | null>(null);
  const certsTableCardRef = useRef<HTMLElement | null>(null);
  const intakeTableCardRef = useRef<HTMLElement | null>(null);
  const [printFallback, setPrintFallback] = useState<PrintFallbackPayload | null>(null);

  useEffect(() => {
    setDraftEvents(JSON.parse(JSON.stringify(annualEvents)));
    setDraftCerts(JSON.parse(JSON.stringify(annualCerts)));
    setHasUnsavedChanges(false);
  }, [annualEvents, annualCerts]);

  const dynamicDataIntakeMonthlyPlan = useMemo<DataIntakeMonthlyPlan>(() => {
    const plan = {} as DataIntakeMonthlyPlan;
    for (const m of ETHIOPIAN_MONTHS) {
      plan[m.id] = {} as DataIntakeMonthlyPlan[EthiopianMonthId];
      for (const cat of DATA_INTAKE_EVENT_ORDER) {
        plan[m.id][cat] = {
          received: getDynamicIntakeStagePlan(records, cat, 'received', (r) => r.monthId === m.id),
          verified: getDynamicIntakeStagePlan(records, cat, 'verified', (r) => r.monthId === m.id),
          organized: getDynamicIntakeStagePlan(records, cat, 'organized', (r) => r.monthId === m.id),
          returned: 0,
        };
      }
    }
    return plan;
  }, [records]);

  const dynamicIntakeBaseAnnualTotal = useMemo(
    () => getRegisteredEventsCount(records, () => true),
    [records]
  );

  const effectiveEvents =
    activeRole === 'team_leader' && isEditingPlan ? draftEvents : annualEvents;
  const effectiveCerts =
    activeRole === 'team_leader' && isEditingPlan ? draftCerts : annualCerts;
  const effectiveDataIntakePlan = dynamicDataIntakeMonthlyPlan;

  const eventSpecialists = useMemo(
    () => specialists.filter(isSpecialistEligibleForAnyEvent),
    [specialists]
  );

  const certServiceSpecialists = useMemo(
    () => specialists.filter(isSpecialistEligibleForCertServices),
    [specialists]
  );

  const dataIntakeSpecialists = useMemo(
    () => specialists.filter(isSpecialistEligibleForDataIntake),
    [specialists]
  );

  const previewMonthly = useMemo(() => {
    if (activeRole === 'team_leader' && isEditingPlan) {
      return buildMonthlyPlansFromAnnual(draftEvents, draftCerts, specialists);
    }
    return { monthlyEvents, monthlyCerts };
  }, [
    activeRole,
    isEditingPlan,
    draftEvents,
    draftCerts,
    specialists,
    monthlyEvents,
    monthlyCerts,
  ]);

  const todayEth = useMemo(() => getNearestWorkdayEthiopian(getTodayEthiopian()), []);
  const currentMonthId = useMemo(
    () => getMonthIdFromCalendarMonth(todayEth.month),
    [todayEth]
  );
  const currentMonthLabel =
    ETHIOPIAN_MONTHS.find((m) => m.id === currentMonthId)?.name ?? '';

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  const handlePrintSpecialistAssigned = () => {
    triggerSectionPrint(
      specialistAssignedCardRef.current,
      `የ${officeSettings.fiscalYear}_ዓም_የተሰጡኝ_ተግባራት_ዝርዝር`,
      setPrintFallback
    );
  };

  const handlePrintEventsTable = () => {
    triggerSectionPrint(
      eventsTableCardRef.current,
      `የ${officeSettings.fiscalYear}_ዓም_1_የኩነት_ምዝገባ_ዓመታዊ_ዕቅድ`,
      setPrintFallback
    );
  };

  const handlePrintCertsTable = () => {
    triggerSectionPrint(
      certsTableCardRef.current,
      `የ${officeSettings.fiscalYear}_ዓም_2_የሲቪል_ምዝገባ_ማስረጃዎች_ዓመታዊ_ዕቅድ`,
      setPrintFallback
    );
  };

  const handlePrintIntakeTable = () => {
    triggerSectionPrint(
      intakeTableCardRef.current,
      `የ${officeSettings.fiscalYear}_ዓም_3_የመረጃ_ቅበላና_አቅርቦት_ዓመታዊ_ዕቅድ`,
      setPrintFallback
    );
  };

  // Draft editing helpers for Team Leader (System Admin)
  const updateDraftEventWoredaEqually = (
    cat: EventCategory,
    timing: TimingStatus,
    woredaTotal: number
  ) => {
    const nextTriplet = splitWoredaEventTargetEqually(
      cat,
      timing,
      woredaTotal,
      specialists
    );
    setDraftEvents((prev) => ({
      ...prev,
      [cat]: {
        ...prev[cat],
        [timing]: nextTriplet,
      },
    }));
    setHasUnsavedChanges(true);
  };

  const updateDraftEventSpecialist = (
    cat: EventCategory,
    timing: TimingStatus,
    specialistKey: SpecialistId,
    value: number
  ) => {
    const cleanVal = sanitizeNonNegativeInt(value);
    const sp = specialists.find((s) => s.id === specialistKey);
    const allowed = sp ? isSpecialistEligibleForEvent(sp, cat, timing) : false;

    setDraftEvents((prev) => {
      const curr = prev[cat][timing];
      const nextTriplet: SpecialistTargetMap = {
        ...curr,
        [specialistKey]: allowed ? cleanVal : 0,
      };
      nextTriplet.woreda = specialists.reduce(
        (sum, item) => sum + sanitizeNonNegativeInt(nextTriplet[item.id] ?? 0),
        0
      );
      return {
        ...prev,
        [cat]: {
          ...prev[cat],
          [timing]: nextTriplet,
        },
      };
    });
    setHasUnsavedChanges(true);
  };

  const updateDraftCertWoredaEqually = (ct: CertificateType, woredaTotal: number) => {
    const nextRow = splitWoredaCertTargetEqually(woredaTotal, specialists);
    setDraftCerts((prev) => ({
      ...prev,
      [ct]: nextRow,
    }));
    setHasUnsavedChanges(true);
  };

  const updateDraftCertSpecialist = (
    ct: CertificateType,
    specialistKey: SpecialistId,
    value: number
  ) => {
    const cleanVal = sanitizeNonNegativeInt(value);
    const sp = specialists.find((s) => s.id === specialistKey);
    const allowed = sp ? isSpecialistEligibleForCertServices(sp) : false;

    setDraftCerts((prev) => {
      const curr = prev[ct] ?? { woreda: 0 };
      const nextRow: SpecialistTargetMap = {
        ...curr,
        [specialistKey]: allowed ? cleanVal : 0,
      };
      nextRow.woreda = specialists.reduce(
        (sum, item) => sum + sanitizeNonNegativeInt(nextRow[item.id] ?? 0),
        0
      );
      return {
        ...prev,
        [ct]: nextRow,
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleRedistributeDraftEqually = () => {
    setDraftEvents((prev) => {
      const next = {} as AnnualEventTargets;
      for (const c of EVENT_CATS) {
        next[c] = {} as Record<TimingStatus, SpecialistTargetMap>;
        for (const t of TIMINGS) {
          next[c][t] = splitWoredaEventTargetEqually(
            c,
            t,
            prev[c][t].woreda,
            specialists
          );
        }
      }
      return next;
    });
    setDraftCerts((prev) => {
      const next = {} as AnnualCertificateTargets;
      for (const ct of CERT_TYPES) {
        next[ct] = splitWoredaCertTargetEqually(prev[ct].woreda, specialists);
      }
      return next;
    });
    setIsEditingPlan(true);
    setHasUnsavedChanges(true);
    showToast('ሁሉም ዓመታዊ ዕቅዶች እኩል ተከፋፍለዋል — ለማጽደቅ «ዕቅዱን አረጋግጥ» የሚለውን ይጫኑ።');
  };

  const handleLoadDefaultsIntoDraft = () => {
    const hasCustom =
      specialists.length !== 3 ||
      specialists.some((sp) => !['b1', 'b2', 'b3'].includes(sp.id)) ||
      specialists.some((sp) => {
        const scope = getSpecialistServiceScope(sp);
        if (sp.id === 'b3') return scope !== 'timely_birth_both';
        return scope !== 'events_certs';
      });
    let nextEvents = JSON.parse(
      JSON.stringify(OFFICIAL_ANNUAL_EVENT_TARGETS)
    ) as AnnualEventTargets;
    let nextCerts = JSON.parse(
      JSON.stringify(OFFICIAL_ANNUAL_CERTIFICATE_TARGETS)
    ) as AnnualCertificateTargets;

    if (hasCustom) {
      for (const c of EVENT_CATS) {
        for (const t of TIMINGS) {
          nextEvents[c][t] = splitWoredaEventTargetEqually(
            c,
            t,
            nextEvents[c][t].woreda,
            specialists
          );
        }
      }
      for (const ct of CERT_TYPES) {
        nextCerts[ct] = splitWoredaCertTargetEqually(nextCerts[ct].woreda, specialists);
      }
    }

    setDraftEvents(nextEvents);
    setDraftCerts(nextCerts);
    onResetToDefaults();
    setIsEditingPlan(true);
    setHasUnsavedChanges(false);
    showToast('ወደ 2019 ዓ.ም መነሻ የወረዳ 02 ዓመታዊ ዕቅድ ተመልሷል።');
  };

  const handleConfirmPlan = () => {
    onConfirmAnnualPlan(draftEvents, draftCerts);
    setIsEditingPlan(false);
    setHasUnsavedChanges(false);
    showToast('ዓመታዊ ዕቅዱ ተረጋግጦ ለፈጻሚዎች በ12 ወራት እኩል ተከፋፍሎ ተላልፏል።');
  };

  const handleCancelEdit = () => {
    setDraftEvents(JSON.parse(JSON.stringify(annualEvents)));
    setDraftCerts(JSON.parse(JSON.stringify(annualCerts)));
    setHasUnsavedChanges(false);
    setIsEditingPlan(false);
  };

  const dataIntakeAnnualTotal = useMemo(() => {
    let sum = 0;
    for (const m of ETHIOPIAN_MONTHS) {
      for (const cat of DATA_INTAKE_EVENT_ORDER) {
        for (const st of DATA_INTAKE_STAGES) {
          sum += sanitizeNonNegativeInt(effectiveDataIntakePlan[m.id]?.[cat]?.[st] ?? 0);
        }
      }
    }
    return sum;
  }, [effectiveDataIntakePlan]);

  // Totals per specialist & woreda (strict integers)
  const totals = useMemo(() => {
    let woredaEv = 0;
    for (const c of EVENT_CATS) {
      for (const t of TIMINGS) {
        woredaEv += sanitizeNonNegativeInt(effectiveEvents[c][t].woreda ?? 0);
      }
    }
    let woredaCertServices = 0;
    for (const ct of CERT_TYPES) {
      woredaCertServices += sanitizeNonNegativeInt(effectiveCerts[ct]?.woreda ?? 0);
    }
    const woredaIntake = dataIntakeAnnualTotal;

    const bySpecialist: Record<
      string,
      {
        events: number;
        certServices: number;
        intake: number;
        civilTotal: number;
        total: number;
      }
    > = {};
    for (const sp of specialists) {
      let ev = 0;
      for (const c of EVENT_CATS) {
        for (const t of TIMINGS) {
          if (isSpecialistEligibleForEvent(sp, c, t)) {
            ev += sanitizeNonNegativeInt(effectiveEvents[c][t][sp.id] ?? 0);
          }
        }
      }
      let certSvc = 0;
      if (isSpecialistEligibleForCertServices(sp)) {
        for (const ct of CERT_TYPES) {
          certSvc += sanitizeNonNegativeInt(effectiveCerts[ct]?.[sp.id] ?? 0);
        }
      }
      const intake = isSpecialistEligibleForDataIntake(sp) ? dataIntakeAnnualTotal : 0;
      bySpecialist[sp.id] = {
        events: ev,
        certServices: certSvc,
        intake,
        civilTotal: ev + certSvc,
        total: ev + certSvc + intake,
      };
    }

    return {
      woreda: {
        events: woredaEv,
        certServices: woredaCertServices,
        intake: woredaIntake,
        civilTotal: woredaEv + woredaCertServices,
        total: woredaEv + woredaCertServices + woredaIntake,
      },
      bySpecialist,
    };
  }, [effectiveEvents, effectiveCerts, dataIntakeAnnualTotal, specialists]);

  const activeSpecialist = specialists.find((s) => s.id === activeSpecialistId);

  const toggleExpand = (key: string) => {
    setExpandedKey((prev) => (prev === key ? null : key));
  };

  // =========================================================================
  // SPECIALIST (EXECUTOR) READ-ONLY VIEW
  // =========================================================================
  if (activeRole === 'specialist') {
    const spKey = activeSpecialistId;
    const spScope = getSpecialistServiceScope(activeSpecialist);
    const canDoEvents = isSpecialistEligibleForAnyEvent(activeSpecialist);
    const canDoCertServices = isSpecialistEligibleForCertServices(activeSpecialist);
    const canDoDataIntake = isSpecialistEligibleForDataIntake(activeSpecialist);
    const isTimelyOnly =
      spScope === 'timely_birth' || spScope === 'timely_birth_both';
    const spTotals = totals.bySpecialist[spKey] ?? {
      events: 0,
      certServices: 0,
      intake: 0,
      civilTotal: 0,
      total: 0,
    };
    const spTotalAnnual = spTotals.total;

    const spCurrentMonthTotal = (() => {
      const mEv = monthlyEvents.find((m) => m.monthId === currentMonthId);
      let sum = 0;
      if (mEv && canDoEvents) {
        for (const c of EVENT_CATS) {
          for (const t of TIMINGS) {
            if (!isTimelyOnly || (c === 'birth' && t === 'timely')) {
              sum += mEv[c][t][spKey] ?? 0;
            }
          }
        }
      }
      const mCert = monthlyCerts.find((m) => m.monthId === currentMonthId);
      if (mCert && canDoCertServices) {
        for (const ct of CERT_TYPES) {
          sum += mCert[ct]?.[spKey] ?? 0;
        }
      }
      if (canDoDataIntake) {
        for (const cat of DATA_INTAKE_EVENT_ORDER) {
          for (const st of DATA_INTAKE_STAGES) {
            sum += dynamicDataIntakeMonthlyPlan[currentMonthId]?.[cat]?.[st] ?? 0;
          }
        }
      }
      return sum;
    })();

    const { index: wdIndex, totalWorkdays } = getWorkdayIndexInMonth(todayEth);
    const spCurrentMonthNonIntake = (() => {
      const mEv = monthlyEvents.find((m) => m.monthId === currentMonthId);
      let sum = 0;
      if (mEv && canDoEvents) {
        for (const c of EVENT_CATS) {
          for (const t of TIMINGS) {
            if (!isTimelyOnly || (c === 'birth' && t === 'timely')) {
              sum += mEv[c][t][spKey] ?? 0;
            }
          }
        }
      }
      const mCert = monthlyCerts.find((m) => m.monthId === currentMonthId);
      if (mCert && canDoCertServices) {
        for (const ct of CERT_TYPES) {
          sum += mCert[ct]?.[spKey] ?? 0;
        }
      }
      return sum;
    })();
    const spTodayDailyIntakeBase = canDoDataIntake
      ? getRegisteredEventsCount(records, (r) => recordMatchesEthiopianDate(r, todayEth))
      : 0;
    const spTodayDailyPlan =
      distributeMonthlyToWorkday(spCurrentMonthNonIntake, totalWorkdays, wdIndex) +
      spTodayDailyIntakeBase;

    const spStandardAchieved = records
      .filter((r) => r.specialistId === spKey)
      .reduce((s, r) => s + r.quantity, 0);
    const spIntakeAchieved = canDoDataIntake
      ? dataIntakeRecords
          .filter((r) => r.specialistId === spKey)
          .reduce((s, r) => s + r.maleCount + r.femaleCount, 0)
      : 0;
    const spAchievedTotal = spStandardAchieved + spIntakeAchieved;

    const visibleEventRows = !canDoEvents
      ? []
      : EVENT_CATS.flatMap((cat) =>
          TIMINGS.filter((timing) => {
            if (isTimelyOnly) {
              return cat === 'birth' && timing === 'timely';
            }
            return true;
          }).map((timing) => ({ cat, timing }))
        );

    const visibleCertRows = canDoCertServices
      ? CERT_TYPES.filter(
          (ct) => ct !== 'verification' || (annualCerts[ct]?.[spKey] ?? 0) > 0
        )
      : [];

    const visibleDataIntakeRows = canDoDataIntake
      ? DATA_INTAKE_EVENT_ORDER.flatMap((cat) =>
          DATA_INTAKE_STAGES.map((st) => ({ cat, st }))
        )
      : [];

    return (
      <div className="space-y-6">
      <div className="space-y-6 print-full">
        {/* Print-only Official Document Header */}
        <section className="hidden print:flex items-center justify-between gap-4 border-b-2 border-slate-800 pb-4">
          <div className="flex items-center gap-3.5">
            <CrrsaLogo className="w-11 h-11 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {officeSettings.officeName}
              </h2>
              <p className="text-xs text-slate-700 mt-0.5">
                {officeSettings.teamName} · የ{officeSettings.fiscalYear} ዓ/ም የኩነት ምዝገባ ዓመታዊ ዕቅድ (
                {activeSpecialist?.fullName.trim()
                  ? `${activeSpecialist.codeLabel} — ${activeSpecialist.fullName}`
                  : activeSpecialist?.codeLabel}
                )
              </p>
            </div>
          </div>
          <div className="text-right font-mono tabular-nums text-xs">
            <div className="text-slate-600">ዓመታዊ ጠቅላላ ዕቅድ</div>
            <div className="text-base font-bold text-[#0E3A53]">
              {spTotalAnnual.toLocaleString()}
            </div>
          </div>
        </section>

        {/* Read-only notice */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#0E3A53] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>
                በኩነት ቡድን መሪ የተሰጠ ዓመታዊ ዕቅድ ·{' '}
                {activeSpecialist?.fullName.trim()
                  ? `${activeSpecialist.codeLabel} (${activeSpecialist.fullName})`
                  : activeSpecialist?.codeLabel}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 text-balance">
              የ{officeSettings.fiscalYear} ዓ/ም የተሰጠኝ ዓመታዊ እና ወርሃዊ ዕቅድ
            </h2>
            <p className="text-xs text-slate-500">
              የኩነት ቡድን መሪ የሰጡት ዓመታዊ ዕቅድ በሲስተሙ ለ12ቱ ወራት እና ለስራ ቀናት እኩል በሙሉ ቁጥር (ያለ ነጥብ) ተከፋፍሏል።
            </p>
          </div>
        </section>

        {/* 4-column Integer Summary */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 print:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">የተሰጠኝ ዓመታዊ ዕቅድ</div>
            <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {spTotalAnnual.toLocaleString()}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
              {canDoEvents && canDoCertServices && !canDoDataIntake
                ? `ኩነቶች ${spTotals.events.toLocaleString()} · ማስረጃዎች ${spTotals.certServices.toLocaleString()}`
                : canDoEvents && canDoDataIntake
                  ? `ወቅታዊ ልደት ${spTotals.events.toLocaleString()} · መረጃ ቅበላ ${spTotals.intake.toLocaleString()}`
                  : canDoDataIntake
                    ? `የመረጃ ቅበላና አቅርቦት ${spTotals.intake.toLocaleString()}`
                    : canDoCertServices
                      ? `የኩነት ${spTotals.certServices.toLocaleString()}`
                      : isTimelyOnly
                        ? `ወቅታዊ ልደት ${spTotals.events.toLocaleString()}`
                        : `ኩነቶች ${spTotals.events.toLocaleString()}`}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">
              የ{currentMonthLabel} ወር ዕቅድ
            </div>
            <div className="mt-2 text-2xl font-bold text-[#0E3A53] font-mono tabular-nums">
              {spCurrentMonthTotal.toLocaleString()}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">ከ12 ወራት እኩል ክፍፍል</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">የዛሬ የስራ ቀን ዕቅድ</div>
            <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {spTodayDailyPlan}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
              ሙሉ ቁጥር ({totalWorkdays} የስራ ቀናት)
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">እስካሁን ክንውን / ቀሪ</div>
            <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-2xl font-bold text-emerald-700">
                {spAchievedTotal.toLocaleString()}
              </span>
              <span className="text-xs text-slate-400">/</span>
              <span className="text-base font-semibold text-slate-700">
                ቀሪ {Math.max(0, spTotalAnnual - spAchievedTotal).toLocaleString()}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-slate-500">
              ከተሰጠው ዓመታዊ ዕቅድ አንጻር
            </div>
          </div>
        </section>

        {/* Detailed Assigned Plan Table */}
        <section
          ref={specialistAssignedCardRef}
          className="crrsa-individual-card bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.05)] print-full"
        >
          <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-900 bg-white">
            <div className="flex items-center gap-3">
              <CrrsaLogo className="w-10 h-10 shrink-0" />
              <div>
                <div className="text-sm font-bold text-slate-900">{officeSettings.officeName}</div>
                <div className="text-xs text-slate-700 mt-0.5">
                  {officeSettings.teamName} · የ{officeSettings.fiscalYear} ዓ/ም የተሰጡኝ ተግባራት ዝርዝር (
                  {activeSpecialist?.fullName.trim()
                    ? `${activeSpecialist.codeLabel} — ${activeSpecialist.fullName}`
                    : activeSpecialist?.codeLabel}
                  )
                </div>
              </div>
            </div>
            <div className="text-right font-mono tabular-nums text-xs">
              <div className="text-slate-600">ዓመታዊ ጠቅላላ ዕቅድ</div>
              <div className="text-base font-bold text-[#0E3A53]">
                {spTotalAnnual.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="px-5 py-4 bg-slate-50/90 border-b-2 border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
                የተሰጡኝ ተግባራት ዝርዝር (ዓመታዊ፣ ሩብ ዓመት እና ወርሃዊ)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 no-print">
                የ12 ወራት ክፍፍሉን ለማየት በእያንዳንዱ መስመር ላይ ያለውን ቀስት ይጫኑ
              </p>
            </div>
            <button
              type="button"
              onClick={handlePrintSpecialistAssigned}
              className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5 text-[#0E3A53]" />
              <span>ሰንጠረዡን አትም / Print</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse border border-slate-900">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                  <th className="py-3 px-4 w-8 border border-slate-900 no-print" />
                  <th className="py-3 px-4 border border-slate-900">የአገልግሎት / የኩነት አይነት</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">ዓመታዊ ዕቅድ</th>
                  {QUARTERS.map((q) => (
                    <th
                      key={q.id}
                      className="py-3 px-3 border border-slate-900 text-right whitespace-nowrap"
                    >
                      {q.label}
                    </th>
                  ))}
                  <th className="py-3 px-4 border border-slate-900 text-right whitespace-nowrap">
                    የ{currentMonthLabel} ዕቅድ
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {visibleEventRows.map(({ cat, timing }) => {
                  const rowKey = `ev-${cat}-${timing}`;
                  const annualVal = annualEvents[cat][timing][spKey] ?? 0;
                  const isExpanded = expandedKey === rowKey;
                  const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                  const currentMonthVal =
                    monthlyEvents.find((m) => m.monthId === currentMonthId)?.[cat][timing][
                      spKey
                    ] ?? 0;

                  return (
                    <Fragment key={rowKey}>
                      <tr
                        onClick={() => toggleExpand(rowKey)}
                        className={`${catStyle.subCellBg} ${catStyle.rowHover} cursor-pointer transition-colors`}
                      >
                        <td className="py-2.5 px-3 border border-slate-900 text-slate-600 no-print">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>
                        <td className={`py-2.5 px-4 border border-slate-900 font-semibold ${catStyle.cellBg}`}>
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                              aria-hidden="true"
                            />
                            <span>
                              {EVENT_CATEGORY_LABELS[cat]} — {TIMING_STATUS_LABELS[timing]}
                            </span>
                          </span>
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                          {annualVal}
                        </td>
                        {QUARTERS.map((q) => {
                          const qSum = q.months.reduce((s, mId) => {
                            const mRow = monthlyEvents.find((m) => m.monthId === mId);
                            return s + (mRow ? mRow[cat][timing][spKey] ?? 0 : 0);
                          }, 0);
                          return (
                            <td
                              key={q.id}
                              className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800"
                            >
                              {qSum}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-900 font-semibold">
                          {currentMonthVal}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50/90">
                          <td colSpan={8} className="p-3 sm:px-6 border border-slate-900">
                            <div className="text-[11px] font-medium text-slate-700 mb-2">
                              የ12 ወራት እኩል ክፍፍል (ሙሉ ቁጥር · ድምር = {annualVal})
                            </div>
                            <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                              {ETHIOPIAN_MONTHS.map((m) => {
                                const mVal =
                                  monthlyEvents.find((row) => row.monthId === m.id)?.[cat][
                                    timing
                                  ][spKey] ?? 0;
                                return (
                                  <div
                                    key={m.id}
                                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-center"
                                  >
                                    <div className="text-[11px] text-slate-600">{m.name}</div>
                                    <div className="text-xs font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                                      {mVal}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}

                {visibleCertRows.map((ct) => {
                  const rowKey = `cert-${ct}`;
                  const annualVal = annualCerts[ct]?.[spKey] ?? 0;
                  const isExpanded = expandedKey === rowKey;
                  const currentMonthVal =
                    monthlyCerts.find((m) => m.monthId === currentMonthId)?.[ct]?.[spKey] ?? 0;

                  return (
                    <Fragment key={rowKey}>
                      <tr
                        onClick={() => toggleExpand(rowKey)}
                        className="bg-amber-50/50 hover:bg-amber-100/50 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3 border border-slate-900 text-slate-600 no-print">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 font-semibold bg-amber-100/70 text-amber-950">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0 bg-amber-600"
                              aria-hidden="true"
                            />
                            <span>የሲቪል ማስረጃ — {CERTIFICATE_TYPE_LABELS[ct]}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                          {annualVal}
                        </td>
                        {QUARTERS.map((q) => {
                          const qSum = q.months.reduce((s, mId) => {
                            const mRow = monthlyCerts.find((m) => m.monthId === mId);
                            return s + (mRow ? mRow[ct]?.[spKey] ?? 0 : 0);
                          }, 0);
                          return (
                            <td
                              key={q.id}
                              className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800"
                            >
                              {qSum}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-900 font-semibold">
                          {currentMonthVal}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50/90">
                          <td colSpan={8} className="p-3 sm:px-6 border border-slate-900">
                            <div className="text-[11px] font-medium text-slate-700 mb-2">
                              የ12 ወራት ክፍፍል ({CERTIFICATE_TYPE_LABELS[ct]} · ድምር = {annualVal})
                            </div>
                            <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                              {ETHIOPIAN_MONTHS.map((m) => {
                                const mVal =
                                  monthlyCerts.find((row) => row.monthId === m.id)?.[ct]?.[
                                    spKey
                                  ] ?? 0;
                                return (
                                  <div
                                    key={m.id}
                                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-center"
                                  >
                                    <div className="text-[11px] text-slate-600">{m.name}</div>
                                    <div className="text-xs font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                                      {mVal}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}

                {visibleDataIntakeRows.map(({ cat, st }) => {
                  const rowKey = `di-${cat}-${st}`;
                  const annualVal = ETHIOPIAN_MONTHS.reduce(
                    (s, m) => s + (dynamicDataIntakeMonthlyPlan[m.id]?.[cat]?.[st] ?? 0),
                    0
                  );
                  const isExpanded = expandedKey === rowKey;
                  const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                  const currentMonthVal =
                    dynamicDataIntakeMonthlyPlan[currentMonthId]?.[cat]?.[st] ?? 0;

                  return (
                    <Fragment key={rowKey}>
                      <tr
                        onClick={() => toggleExpand(rowKey)}
                        className={`${catStyle.subCellBg} ${catStyle.rowHover} cursor-pointer transition-colors`}
                      >
                        <td className="py-2.5 px-3 border border-slate-900 text-slate-600 no-print">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>
                        <td className={`py-2.5 px-4 border border-slate-900 font-semibold ${catStyle.cellBg}`}>
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                              aria-hidden="true"
                            />
                            <span>
                              {EVENT_CATEGORY_LABELS[cat]} — {DATA_INTAKE_STAGE_LABELS[st]}
                            </span>
                          </span>
                        </td>
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                          {annualVal.toLocaleString()}
                        </td>
                        {QUARTERS.map((q) => {
                          const qSum = q.months.reduce(
                            (s, mId) =>
                              s + (dynamicDataIntakeMonthlyPlan[mId]?.[cat]?.[st] ?? 0),
                            0
                          );
                          return (
                            <td
                              key={q.id}
                              className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums text-slate-800"
                            >
                              {qSum.toLocaleString()}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-4 border border-slate-900 text-right font-mono tabular-nums text-slate-900 font-semibold">
                          {currentMonthVal.toLocaleString()}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50/90">
                          <td colSpan={8} className="p-3 sm:px-6 border border-slate-900">
                            <div className="text-[11px] font-medium text-slate-700 mb-2">
                              የ12 ወራት በክብር መዝገብ ሹም ምዝገባ መሰረት የተሰላ ክፍፍል (ድምር = {annualVal.toLocaleString()})
                            </div>
                            <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                              {ETHIOPIAN_MONTHS.map((m) => {
                                const mVal =
                                  dynamicDataIntakeMonthlyPlan[m.id]?.[cat]?.[st] ?? 0;
                                return (
                                  <div
                                    key={m.id}
                                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-center"
                                  >
                                    <div className="text-[11px] text-slate-600">{m.name}</div>
                                    <div className="text-xs font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                                      {mVal}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                  <td className="py-3 px-3 border border-slate-900 no-print" />
                  <td className="py-3 px-4 border border-slate-900">ጠቅላላ ድምር</td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                    {spTotalAnnual.toLocaleString()}
                  </td>
                  {QUARTERS.map((q) => {
                    const qTotal = q.months.reduce((sum, mId) => {
                      const mEv = monthlyEvents.find((m) => m.monthId === mId);
                      let mSum = 0;
                      if (mEv && canDoEvents) {
                        for (const { cat, timing } of visibleEventRows) {
                          mSum += mEv[cat][timing][spKey] ?? 0;
                        }
                      }
                      const mCert = monthlyCerts.find((m) => m.monthId === mId);
                      if (mCert && canDoCertServices) {
                        for (const ct of visibleCertRows) {
                          mSum += mCert[ct]?.[spKey] ?? 0;
                        }
                      }
                      if (canDoDataIntake) {
                        for (const { cat, st } of visibleDataIntakeRows) {
                          mSum += dynamicDataIntakeMonthlyPlan[mId]?.[cat]?.[st] ?? 0;
                        }
                      }
                      return sum + mSum;
                    }, 0);
                    return (
                      <td
                        key={q.id}
                        className="py-3 px-3 border border-slate-900 text-right font-mono tabular-nums"
                      >
                        {qTotal.toLocaleString()}
                      </td>
                    );
                  })}
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums">
                    {spCurrentMonthTotal.toLocaleString()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <PrintSignatureFooter
            teamLeaderName={officeSettings.teamLeaderName}
            specialistName={
              activeSpecialist?.fullName.trim()
                ? `${activeSpecialist.codeLabel} (${activeSpecialist.fullName})`
                : activeSpecialist?.codeLabel ?? ''
            }
          />
        </section>
      </div>

        {/* Standalone Weekly, Monthly & Quarterly Plan Tables right below Assigned Tasks */}
        <div
          id="specialist-monthly-plan-section"
          className="space-y-4 pt-2 border-t-2 border-slate-200"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-1">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53] flex items-center gap-2">
                <CalendarRange className="w-5 h-5 shrink-0" />
                <span>ሳምንታዊ፣ ወርሃዊና የሩብ ዓመት ዕቅድ ሰንጠረዦች</span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                ከተሰጠዎት ዓመታዊ ዕቅድ በሳምንት፣ በወር እና በሩብ ዓመት የተከፋፈሉ ዝርዝር የዕቅድ ሰንጠረዦች።
              </p>
            </div>
          </div>

          <MonthlyPlanMatrix
            activeRole={activeRole}
            activeSpecialistId={activeSpecialistId}
            officeSettings={officeSettings}
            specialists={specialists}
            records={records}
            dataIntakeRecords={dataIntakeRecords}
            dataIntakeMonthlyPlan={dataIntakeMonthlyPlan}
            monthlyEvents={monthlyEvents}
            monthlyCerts={monthlyCerts}
            hideExecutionTable
          />
        </div>

        {/* Toggle Button Below: Annual Plan & Execution Together */}
        <AnnualPlanExecutionSection
          activeRole={activeRole}
          activeSpecialistId={activeSpecialistId}
          fiscalYear={officeSettings.fiscalYear}
          officeSettings={officeSettings}
          specialists={specialists}
          records={records}
          dataIntakeRecords={dataIntakeRecords}
          dataIntakeMonthlyPlan={dataIntakeMonthlyPlan}
          annualEvents={annualEvents}
          annualCerts={annualCerts}
          monthlyEvents={monthlyEvents}
          monthlyCerts={monthlyCerts}
        />

        <PrintFallbackModal
          payload={printFallback}
          onClose={() => setPrintFallback(null)}
        />
      </div>
    );
  }

  // =========================================================================
  // TEAM LEADER (SYSTEM ADMIN) ANNUAL PLAN ASSIGNMENT VIEW
  // =========================================================================
  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <section className="xl:sticky xl:top-[69px] xl:z-20 rounded-xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.06)] no-print">
        {/* Tier 1: Top Institutional Header Banner */}
        <div className="rounded-t-[11px] bg-[#0E3A53] px-5 py-4 sm:px-6 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-sky-200/90">
              <span>{officeSettings.officeName}</span>
              <span aria-hidden="true">·</span>
              <span>
                የኩነት ቡድን መሪ (Admin)
                {officeSettings.teamLeaderName.trim()
                  ? ` (${officeSettings.teamLeaderName})`
                  : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {officeSettings.fiscalYear} በጀት ዓመት ({specialists.length} ፈጻሚዎች)
              </span>
              {officeSettings.planConfirmedAt && !isEditingPlan && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>ዕቅዱ ተረጋግጧል</span>
                  </span>
                </>
              )}
              {isEditingPlan && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    <span>በማስተካከል ላይ</span>
                  </span>
                </>
              )}
            </div>
            <h2 className="text-base sm:text-lg lg:text-xl font-bold text-white tracking-tight text-balance">
              ለፈጻሚዎች ዓመታዊ ዕቅድ መስጫ እና እኩል ማከፋፈያ
            </h2>
            <p className="text-xs text-sky-100/80 max-w-3xl">
              የኩነት ቡድን መሪ ለባለሙያዎች ዓመታዊ ዕቅድ ሲሰጥ ወይም ሲያስተካክል «ዕቅዱን አረጋግጥ» የሚለውን ሲጫኑ ለባለሙያዎች፣ ለ12ቱ ወራት እና ለስራ ቀናት እኩል በሙሉ ቁጥር ተከፋፍሎ ይጸድቃል።
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
            {isEditingPlan ? (
              <>
                {officeSettings.planConfirmedAt && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/25 bg-white/10 text-white text-xs font-medium hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span>ሰርዝ</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleConfirmPlan}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0 shadow-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>ዕቅዱን አረጋግጥ</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditingPlan(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/25 bg-white/10 text-white text-xs font-semibold hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>ዕቅዱን አስተካክል</span>
              </button>
            )}

          </div>
        </div>

        {/* Tier 2: Assignment Mode Switcher & Draft Actions */}
        <div className="rounded-b-[11px] bg-slate-50/75 px-5 py-3 sm:px-6 space-y-2.5">
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
            {isEditingPlan ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/75 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => setAssignMode('equal-woreda')}
                    className={`px-3 py-1.5 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 ${
                      assignMode === 'equal-woreda'
                        ? 'bg-white text-[#0E3A53] font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 font-medium'
                    }`}
                  >
                    በወረዳ ጠቅላላ እኩል አከፋፍል
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignMode('per-specialist')}
                    className={`px-3 py-1.5 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 ${
                      assignMode === 'per-specialist'
                        ? 'bg-white text-[#0E3A53] font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 font-medium'
                    }`}
                  >
                    በእያንዳንዱ ባለሙያ ዓመታዊ ስጥ
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleRedistributeDraftEqually}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Scale className="w-3.5 h-3.5 text-[#0E3A53] shrink-0" />
                  <span>ሁሉንም እኩል አከፋፍል</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadDefaultsIntoDraft}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>ወደ 2019 መነሻ መልስ</span>
                </button>
              </div>
            ) : (
              <div className="text-xs text-slate-600">
                ዕቅዱ ተረጋግጦ ለፈጻሚዎች ተሰጥቷል። ለመቀየር «ዕቅዱን አስተካክል» የሚለውን ይጫኑ።
              </div>
            )}

            {isEditingPlan && (
              <div className="text-xs text-slate-500">
                {assignMode === 'equal-woreda'
                  ? 'የወረዳ ዓመታዊ ዕቅድ ሲያስገቡ በየዘርፉ ለተመደቡት ባለሙያዎች እና ለ12 ወራት እኩል በሙሉ ቁጥር ይከፋፈላል'
                  : 'ለእያንዳንዱ ባለሙያ በተመደበበት ዘርፍ ዓመታዊ ዕቅድ ሲሰጡ ለ12 ወራት እኩል በሙሉ ቁጥር ይከፋፈላል'}
              </div>
            )}
          </div>

          {hasUnsavedChanges && isEditingPlan && (
            <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span>ያልተረጋገጠ የዕቅድ ለውጥ አለ — ለፈጻሚዎች እንዲደርስ «ዕቅዱን አረጋግጥ» የሚለውን ይጫኑ።</span>
              <button
                type="button"
                onClick={handleConfirmPlan}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap self-start sm:self-auto"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>ዕቅዱን አረጋግጥ</span>
              </button>
            </div>
          )}

          {feedbackMsg && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium"
            >
              {feedbackMsg}
            </div>
          )}
        </div>
      </section>

      {/* Standalone Dropdown Button for ዕለታዊ፣ ሳምንታዊ፣ ወርሃዊ፣ የሩብ ዓመት እና ዓመታዊ ዕቅድ እና ክንውን */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3 sm:p-4 no-print">
          <div ref={execDropdownRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={execDropdownOpen}
              onClick={() => setExecDropdownOpen((v) => !v)}
              className={`inline-flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors text-left border ${
                showExecutionTables
                  ? 'bg-[#0E3A53] text-white border-[#0E3A53] shadow-xs'
                  : 'bg-[#0E3A53]/5 text-[#0E3A53] border-[#0E3A53]/30 hover:bg-[#0E3A53]/10'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>
                  ዕለታዊ፣ ሳምንታዊ፣ ወርሃዊ፣ የሩብ ዓመት እና ዓመታዊ ዕቅድ እና ክንውን (በተለያየ ሰንጠረዥ)
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                  execDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {execDropdownOpen && (
              <div
                role="menu"
                className="absolute left-0 mt-2 w-full sm:w-80 rounded-xl border border-slate-200 bg-white shadow-xl z-40 overflow-hidden py-1.5"
              >
                <div className="px-3.5 py-2 border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                  በተለያየ ሰንጠረዥ ለማየት የጊዜ ሰሌዳ ይምረጡ
                </div>
                {(
                  [
                    { id: 'all', label: 'ሁሉም (ዕለታዊ እስከ ዓመታዊ በተለያየ ሰንጠረዥ)' },
                    { id: 'daily', label: 'ዕለታዊ ዕቅድ እና ክንውን ሰንጠረዥ' },
                    { id: 'week', label: 'ሳምንታዊ ዕቅድ እና ክንውን ሰንጠረዥ' },
                    { id: 'month', label: 'ወርሃዊ ዕቅድ እና ክንውን ሰንጠረዥ' },
                    { id: 'quarter', label: 'የሩብ ዓመት ዕቅድ እና ክንውን ሰንጠረዥ' },
                    { id: 'annual', label: 'ዓመታዊ ዕቅድ እና ክንውን ሰንጠረዥ' },
                  ] as const
                ).map((opt) => {
                  const isSelected =
                    showExecutionTables && selectedExecPeriod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSelectedExecPeriod(opt.id);
                        setExecPeriodSeq((n) => n + 1);
                        setShowExecutionTables(true);
                        setExecDropdownOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-[#0E3A53]/8 text-[#0E3A53] font-bold'
                          : 'text-slate-700 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#0E3A53] shrink-0" />}
                    </button>
                  );
                })}
                {showExecutionTables && (
                  <div className="mt-1 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowExecutionTables(false);
                        setExecDropdownOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2"
                    >
                      <X className="w-3.5 h-3.5 shrink-0" />
                      <span>ሰንጠረዦቹን ዝጋ / ደብቅ</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {showExecutionTables && (
            <button
              type="button"
              onClick={() => {
                setShowExecutionTables(false);
                setExecDropdownOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>ዝጋ</span>
            </button>
          )}
        </div>

        {showExecutionTables && (
          <AnnualPlanExecutionSection
            activeRole={activeRole}
            activeSpecialistId={activeSpecialistId}
            fiscalYear={officeSettings.fiscalYear}
            officeSettings={officeSettings}
            specialists={specialists}
            records={records}
            dataIntakeRecords={dataIntakeRecords}
            dataIntakeMonthlyPlan={dataIntakeMonthlyPlan}
            annualEvents={annualEvents}
            annualCerts={annualCerts}
            monthlyEvents={monthlyEvents}
            alwaysOpen
            externalPeriod={selectedExecPeriod}
            externalPeriodSeq={execPeriodSeq}
            includeDataIntake={true}
          />
        )}
      </div>

    <div className="space-y-6 print-full">
      {/* Print-only Official Document Header */}
      <section className="hidden print:flex items-center justify-between gap-4 border-b-2 border-slate-800 pb-4">
        <div className="flex items-center gap-3.5">
          <CrrsaLogo className="w-11 h-11 shrink-0" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {officeSettings.officeName}
            </h2>
            <p className="text-xs text-slate-700 mt-0.5">
              {officeSettings.teamName} · የ{officeSettings.fiscalYear} ዓ/ም የኩነት ምዝገባ ዓመታዊ ዕቅድ
              {officeSettings.teamLeaderName.trim()
                ? ` · ቡድን መሪ: ${officeSettings.teamLeaderName}`
                : ''}
            </p>
          </div>
        </div>
        <div className="text-right font-mono tabular-nums text-xs">
          <div className="text-slate-600">ጠቅላላ የወረዳ ዓመታዊ ዕቅድ</div>
          <div className="text-base font-bold text-[#0E3A53]">
            {totals.woreda.civilTotal.toLocaleString()}
          </div>
        </div>
      </section>

      {/* Dynamic Annual KPI Totals (All Integers) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">ጠቅላላ የወረዳ ዓመታዊ ዕቅድ</div>
          <div className="mt-2 text-2xl font-bold text-[#0E3A53] font-mono tabular-nums">
            {totals.woreda.civilTotal.toLocaleString()}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            ኩነቶች {totals.woreda.events.toLocaleString()} · ማስረጃዎች{' '}
            {totals.woreda.certServices.toLocaleString()} · መረጃ ቅበላ{' '}
            {totals.woreda.intake.toLocaleString()}
          </div>
        </div>

        {specialists.map((sp) => {
          const spScope = getSpecialistServiceScope(sp);
          const spTot = totals.bySpecialist[sp.id] ?? {
            events: 0,
            certServices: 0,
            intake: 0,
            civilTotal: 0,
            total: 0,
          };
          const displayNum =
            spTot.civilTotal > 0 ? spTot.civilTotal : spTot.intake;
          return (
            <div key={sp.id} className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500 truncate">
                {sp.codeLabel}
                {sp.fullName.trim() ? ` · ${sp.fullName}` : ''}
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {displayNum.toLocaleString()}
              </div>
              <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {spScope === 'events_certs'
                  ? `ኩነቶች ${spTot.events.toLocaleString()} · ማስረጃዎች ${spTot.certServices.toLocaleString()}`
                  : spScope === 'both'
                    ? `ኩነት ${spTot.events.toLocaleString()} · ማስረጃ ${spTot.certServices.toLocaleString()} · መረጃ ቅበላ ${spTot.intake.toLocaleString()}`
                    : spScope === 'timely_birth_both'
                      ? `ወቅታዊ ልደት ${spTot.events.toLocaleString()} + መረጃ ቅበላ (${spTot.intake.toLocaleString()})`
                      : spScope === 'certificates'
                        ? `የመረጃ ቅበላና አቅርቦት ብቻ (${spTot.intake.toLocaleString()})`
                        : spScope === 'timely_birth'
                          ? `ወቅታዊ ልደት ብቻ (${spTot.events.toLocaleString()})`
                          : `የኩነት ምዝገባ ብቻ (${spTot.events.toLocaleString()})`}
              </div>
            </div>
          );
        })}
      </section>

      {/* Events Annual Assignment Table */}
      <section
        ref={eventsTableCardRef}
        className="crrsa-individual-card bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.05)] print-full"
      >
        <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-900 bg-white">
          <div className="flex items-center gap-3">
            <CrrsaLogo className="w-10 h-10 shrink-0" />
            <div>
              <div className="text-sm font-bold text-slate-900">{officeSettings.officeName}</div>
              <div className="text-xs text-slate-700 mt-0.5">
                {officeSettings.teamName} · የ{officeSettings.fiscalYear} ዓ/ም 1. የኩነት ምዝገባ ዓመታዊ ዕቅድ
                {officeSettings.teamLeaderName.trim()
                  ? ` · ቡድን መሪ: ${officeSettings.teamLeaderName}`
                  : ''}
              </div>
            </div>
          </div>
          <div className="text-right font-mono tabular-nums text-xs">
            <div className="text-slate-600">የኩነት ምዝገባ ጠቅላላ ዕቅድ</div>
            <div className="text-base font-bold text-[#0E3A53]">
              {totals.woreda.events.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="px-5 py-4 bg-slate-50/90 border-b-2 border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
              1. የኩነት ምዝገባ ዓመታዊ ዕቅድ
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 no-print">
              በማንኛውም መስመር ላይ በመጫን የ12ቱ ወራት እኩል ሙሉ-ቁጥር ክፍፍልን ማየት ይችላሉ
            </p>
          </div>
          <button
            type="button"
            onClick={handlePrintEventsTable}
            className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 text-[#0E3A53]" />
            <span>ሰንጠረዡን አትም / Print</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse border border-slate-900">
            <thead>
              <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                <th className="py-3 px-3 w-8 border border-slate-900 no-print" />
                <th className="py-3 px-4 border border-slate-900">የኩነት ዝርዝር</th>
                <th className="py-3 px-4 border border-slate-900">የኩነቱ አይነት</th>
                <th className="py-3 px-4 border border-slate-900 text-right">
                  የወረዳ ዓመታዊ ዕቅድ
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
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900">
              {EVENT_CATS.map((cat) => {
                const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                return TIMINGS.map((timing, tIdx) => {
                  const triplet = effectiveEvents[cat][timing];
                  const rowKey = `tl-ev-${cat}-${timing}`;
                  const isExpanded = expandedKey === rowKey;

                  return (
                    <Fragment key={rowKey}>
                      <tr
                        className={`${catStyle.subCellBg} ${catStyle.rowHover} transition-colors ${
                          tIdx === TIMINGS.length - 1 ? 'border-b-2 border-slate-900' : ''
                        }`}
                      >
                        <td className="py-2 px-3 border border-slate-900 text-center no-print">
                          <button
                            type="button"
                            onClick={() => toggleExpand(rowKey)}
                            aria-label={`${EVENT_CATEGORY_LABELS[cat]} ${TIMING_STATUS_LABELS[timing]} የ12 ወር ክፍፍል`}
                            className="p-1 rounded text-slate-600 hover:text-[#0E3A53] hover:bg-white/70"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        {tIdx === 0 && (
                          <td
                            rowSpan={TIMINGS.length}
                            className={`py-3 px-4 border border-slate-900 font-bold align-top whitespace-nowrap ${catStyle.cellBg}`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                                aria-hidden="true"
                              />
                              <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                            </div>
                            <div className="text-[11px] font-medium text-slate-700 font-mono tabular-nums mt-0.5 pl-4">
                              ድምር:{' '}
                              {effectiveEvents[cat].timely.woreda +
                                effectiveEvents[cat].late.woreda +
                                effectiveEvents[cat].overdue.woreda}
                            </div>
                          </td>
                        )}
                        <td className="py-2.5 px-4 border border-slate-900 text-slate-900 whitespace-nowrap">
                          {TIMING_STATUS_LABELS[timing]}
                        </td>
                        <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums">
                          {isEditingPlan && assignMode === 'equal-woreda' ? (
                            <>
                              <span className="print:hidden">
                                <IntegerInput
                                  emphasis
                                  ariaLabel={`${EVENT_CATEGORY_LABELS[cat]} ${TIMING_STATUS_LABELS[timing]} የወረዳ ዓመታዊ ዕቅድ`}
                                  value={triplet.woreda}
                                  onChange={(val) =>
                                    updateDraftEventWoredaEqually(cat, timing, val)
                                  }
                                />
                              </span>
                              <span className="hidden print:inline font-bold text-[#0E3A53]">
                                {triplet.woreda.toLocaleString()}
                              </span>
                            </>
                          ) : (
                            <span className="font-bold text-[#0E3A53]">
                              {triplet.woreda.toLocaleString()}
                            </span>
                          )}
                        </td>
                        {eventSpecialists.map((sp) => {
                          const eligible = isSpecialistEligibleForEvent(sp, cat, timing);
                          const val = triplet[sp.id] ?? 0;
                          return (
                            <td
                              key={sp.id}
                              className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums"
                            >
                              {!eligible ? (
                                <span className="text-slate-400">—</span>
                              ) : isEditingPlan && assignMode === 'per-specialist' ? (
                                <>
                                  <span className="print:hidden">
                                    <IntegerInput
                                      ariaLabel={`${EVENT_CATEGORY_LABELS[cat]} ${TIMING_STATUS_LABELS[timing]} ${sp.codeLabel}`}
                                      value={val}
                                      onChange={(nextVal) =>
                                        updateDraftEventSpecialist(
                                          cat,
                                          timing,
                                          sp.id,
                                          nextVal
                                        )
                                      }
                                    />
                                  </span>
                                  <span className="hidden print:inline font-semibold text-slate-900">
                                    {val.toLocaleString()}
                                  </span>
                                </>
                              ) : (
                                <span className="font-semibold text-slate-900">{val}</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/90">
                          <td
                            colSpan={4 + eventSpecialists.length}
                            className="p-3 sm:px-6 border border-slate-900"
                          >
                            <div className="text-[11px] font-medium text-slate-700 mb-2">
                              የ12 ወራት እኩል ሙሉ-ቁጥር ክፍፍል ({EVENT_CATEGORY_LABELS[cat]} —{' '}
                              {TIMING_STATUS_LABELS[timing]})
                            </div>
                            <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                              {ETHIOPIAN_MONTHS.map((m) => {
                                const mRow = previewMonthly.monthlyEvents.find(
                                  (item) => item.monthId === m.id
                                )?.[cat][timing];
                                const splitStr = eventSpecialists
                                  .filter((sp) =>
                                    isSpecialistEligibleForEvent(sp, cat, timing)
                                  )
                                  .map((sp) => mRow?.[sp.id] ?? 0)
                                  .join('/');
                                return (
                                  <div
                                    key={m.id}
                                    className="bg-white border border-slate-300 rounded-lg p-2 text-center space-y-1"
                                  >
                                    <div className="text-[11px] font-semibold text-slate-700">
                                      {m.name}
                                    </div>
                                    <div className="text-xs font-bold font-mono tabular-nums text-[#0E3A53]">
                                      {mRow?.woreda ?? 0}
                                    </div>
                                    <div className="text-[10px] font-mono tabular-nums text-slate-500">
                                      {splitStr}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                });
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                <td className="py-3 px-3 border border-slate-900 no-print" />
                <td colSpan={2} className="py-3 px-4 border border-slate-900">
                  የኩነት ምዝገባ ዓመታዊ ዕቅድ ጠቅላላ ድምር
                </td>
                <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                  {totals.woreda.events.toLocaleString()}
                </td>
                {eventSpecialists.map((sp) => (
                  <td
                    key={sp.id}
                    className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums"
                  >
                    {(totals.bySpecialist[sp.id]?.events ?? 0).toLocaleString()}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>

        <PrintSignatureFooter
          className="hidden crrsa-card-print-only-grid"
          teamLeaderName={officeSettings.teamLeaderName}
          specialistName=""
        />
      </section>

      {/* Section 2: Civil Certificate Services Annual Plan (ዕርማት፣ እድሳት፣ ግልባጭ) */}
      <section
        ref={certsTableCardRef}
        className="crrsa-individual-card bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.05)] print-full"
      >
        <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-900 bg-white">
          <div className="flex items-center gap-3">
            <CrrsaLogo className="w-10 h-10 shrink-0" />
            <div>
              <div className="text-sm font-bold text-slate-900">{officeSettings.officeName}</div>
              <div className="text-xs text-slate-700 mt-0.5">
                {officeSettings.teamName} · የ{officeSettings.fiscalYear} ዓ/ም 2. የሲቪል ምዝገባ ማስረጃዎች አገልግሎት ዓመታዊ ዕቅድ
                {officeSettings.teamLeaderName.trim()
                  ? ` · ቡድን መሪ: ${officeSettings.teamLeaderName}`
                  : ''}
              </div>
            </div>
          </div>
          <div className="text-right font-mono tabular-nums text-xs">
            <div className="text-slate-600">የማስረጃ አገልግሎት ድምር</div>
            <div className="text-base font-bold text-[#0E3A53]">
              {totals.woreda.certServices.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="px-5 py-4 bg-slate-50/90 border-b-2 border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
              2. የሲቪል ምዝገባ ማስረጃዎች (ዕርማት፣ እድሳት እና ግልባጭ) ዓመታዊ ዕቅድ
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 no-print">
              በባለሙያ 1 እና በባለሙያ 2 እኩል የሚከፋፈሉ የሲቪል ምዝገባ ማስረጃ አገልግሎቶች
            </p>
          </div>
          <button
            type="button"
            onClick={handlePrintCertsTable}
            className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 text-[#0E3A53]" />
            <span>ሰንጠረዡን አትም / Print</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse border border-slate-900">
            <thead>
              <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                <th className="py-3 px-3 w-8 border border-slate-900 no-print" />
                <th className="py-3 px-4 border border-slate-900">የአገልግሎት አይነት</th>
                <th className="py-3 px-4 border border-slate-900 text-right">
                  የወረዳ ዓመታዊ ዕቅድ
                </th>
                {certServiceSpecialists.map((sp) => (
                  <th key={sp.id} className="py-3 px-4 border border-slate-900 text-right">
                    {sp.fullName.trim() ? `${sp.codeLabel} (${sp.fullName})` : sp.codeLabel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900">
              {CERT_TYPES.filter(
                (ct) => ct !== 'verification' || isEditingPlan || (effectiveCerts[ct]?.woreda ?? 0) > 0
              ).map((ct) => {
                const row = effectiveCerts[ct] ?? { woreda: 0 };
                const rowKey = `tl-cert-${ct}`;
                const isExpanded = expandedKey === rowKey;
                return (
                  <Fragment key={rowKey}>
                    <tr className="bg-amber-50/40 hover:bg-amber-100/40 transition-colors">
                      <td className="py-2 px-3 border border-slate-900 text-center no-print">
                        <button
                          type="button"
                          onClick={() => toggleExpand(rowKey)}
                          aria-label={`${CERTIFICATE_TYPE_LABELS[ct]} የ12 ወር ክፍፍል`}
                          className="p-1 rounded text-slate-600 hover:text-[#0E3A53] hover:bg-white/70"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 border border-slate-900 font-bold text-slate-900">
                        {CERTIFICATE_TYPE_LABELS[ct]}
                      </td>
                      <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums">
                        {isEditingPlan && assignMode === 'equal-woreda' ? (
                          <>
                            <span className="print:hidden">
                              <IntegerInput
                                emphasis
                                ariaLabel={`${CERTIFICATE_TYPE_LABELS[ct]} የወረዳ ዓመታዊ ዕቅድ`}
                                value={row.woreda ?? 0}
                                onChange={(val) => updateDraftCertWoredaEqually(ct, val)}
                              />
                            </span>
                            <span className="hidden print:inline font-bold text-[#0E3A53]">
                              {(row.woreda ?? 0).toLocaleString()}
                            </span>
                          </>
                        ) : (
                          <span className="font-bold text-[#0E3A53]">
                            {(row.woreda ?? 0).toLocaleString()}
                          </span>
                        )}
                      </td>
                      {certServiceSpecialists.map((sp) => {
                        const val = row[sp.id] ?? 0;
                        return (
                          <td
                            key={sp.id}
                            className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums"
                          >
                            {isEditingPlan && assignMode === 'per-specialist' ? (
                              <>
                                <span className="print:hidden">
                                  <IntegerInput
                                    ariaLabel={`${CERTIFICATE_TYPE_LABELS[ct]} ${sp.codeLabel}`}
                                    value={val}
                                    onChange={(nextVal) =>
                                      updateDraftCertSpecialist(ct, sp.id, nextVal)
                                    }
                                  />
                                </span>
                                <span className="hidden print:inline font-semibold text-slate-900">
                                  {val.toLocaleString()}
                                </span>
                              </>
                            ) : (
                              <span className="font-semibold text-slate-900">{val}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/90">
                        <td
                          colSpan={3 + certServiceSpecialists.length}
                          className="p-3 sm:px-6 border border-slate-900"
                        >
                          <div className="text-[11px] font-medium text-slate-700 mb-2">
                            የ12 ወራት ክፍፍል ({CERTIFICATE_TYPE_LABELS[ct]})
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                            {ETHIOPIAN_MONTHS.map((m) => {
                              const mRow = previewMonthly.monthlyCerts.find(
                                (item) => item.monthId === m.id
                              )?.[ct];
                              const splitStr = certServiceSpecialists
                                .map((sp) => mRow?.[sp.id] ?? 0)
                                .join('/');
                              return (
                                <div
                                  key={m.id}
                                  className="bg-white border border-slate-300 rounded-lg p-2 text-center space-y-1"
                                >
                                  <div className="text-[11px] font-semibold text-slate-700">
                                    {m.name}
                                  </div>
                                  <div className="text-xs font-bold font-mono tabular-nums text-[#0E3A53]">
                                    {mRow?.woreda ?? 0}
                                  </div>
                                  <div className="text-[10px] font-mono tabular-nums text-slate-500">
                                    {splitStr}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                <td className="py-3 px-3 border border-slate-900 no-print" />
                <td className="py-3 px-4 border border-slate-900">ጠቅላላ ድምር</td>
                <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                  {totals.woreda.certServices.toLocaleString()}
                </td>
                {certServiceSpecialists.map((sp) => (
                  <td
                    key={sp.id}
                    className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums"
                  >
                    {(totals.bySpecialist[sp.id]?.certServices ?? 0).toLocaleString()}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>

        <PrintSignatureFooter
          className="hidden crrsa-card-print-only-grid"
          teamLeaderName={officeSettings.teamLeaderName}
          specialistName=""
        />
      </section>

      {/* Section 3: Data Intake & Supply Annual Assignment Table */}
      <section
        ref={intakeTableCardRef}
        className="crrsa-individual-card bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_2px_6px_rgba(15,23,42,0.05)] print-full"
      >
          <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-900 bg-white">
            <div className="flex items-center gap-3">
              <CrrsaLogo className="w-10 h-10 shrink-0" />
              <div>
                <div className="text-sm font-bold text-slate-900">{officeSettings.officeName}</div>
                <div className="text-xs text-slate-700 mt-0.5">
                  {officeSettings.teamName} · የ{officeSettings.fiscalYear} ዓ/ም 3. የመረጃ ቅበላና አቅርቦት ባለሙያ ዓመታዊ ዕቅድ
                  {officeSettings.teamLeaderName.trim()
                    ? ` · ቡድን መሪ: ${officeSettings.teamLeaderName}`
                    : ''}
                </div>
              </div>
            </div>
            <div className="text-right font-mono tabular-nums text-xs">
              <div className="text-slate-600">የመረጃ ቅበላና አቅርቦት ድምር</div>
              <div className="text-base font-bold text-[#0E3A53]">
                {totals.woreda.intake.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="px-5 py-4 bg-slate-50/90 border-b-2 border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0E3A53]">
                3. የመረጃ ቅበላና አቅርቦት ባለሙያ ዓመታዊ ዕቅድ
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 no-print">
                የክብር መዝገብ ሹሞች በመዘገቧቸው ኩነቶች ላይ በቀጥታ የሚደገፍ አውቶማቲክ ዕቅድ · መነሻ ኩነቶች፡{' '}
                <strong className="font-mono text-[#0E3A53]">
                  {dynamicIntakeBaseAnnualTotal.toLocaleString()}
                </strong>{' '}
                (3 ደረጃ ድምር፡{' '}
                <strong className="font-mono text-[#0E3A53]">
                  {totals.woreda.intake.toLocaleString()}
                </strong>
                )
              </p>
            </div>
            <button
              type="button"
              onClick={handlePrintIntakeTable}
              className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-[#0E3A53]" />
              <span>ሰንጠረዡን አትም / Print</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse border border-slate-900">
              <thead>
                <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12.5px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                  <th className="py-3 px-3 w-8 border border-slate-900 no-print" />
                  <th className="py-3 px-4 border border-slate-900">የኩነት ዓይነት</th>
                  <th className="py-3 px-4 border border-slate-900">የስራ ደረጃ (ተግባር)</th>
                  <th className="py-3 px-4 border border-slate-900 text-right">
                    ዓመታዊ ዕቅድ
                  </th>
                  {dataIntakeSpecialists.map((sp) => (
                    <th
                      key={sp.id}
                      className="py-3 px-4 border border-slate-900 text-right"
                    >
                      {sp.fullName.trim()
                        ? `${sp.codeLabel} (${sp.fullName})`
                        : sp.codeLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900">
                {DATA_INTAKE_EVENT_ORDER.map((cat) => {
                  const catStyle = EVENT_CATEGORY_CELL_STYLES[cat];
                  const catAnnualTotal = DATA_INTAKE_STAGES.reduce(
                    (sum, st) =>
                      sum +
                      ETHIOPIAN_MONTHS.reduce(
                        (s, m) => s + (effectiveDataIntakePlan[m.id]?.[cat]?.[st] ?? 0),
                        0
                      ),
                    0
                  );
                  return DATA_INTAKE_STAGES.map((st, sIdx) => {
                    const annualVal = ETHIOPIAN_MONTHS.reduce(
                      (s, m) => s + (effectiveDataIntakePlan[m.id]?.[cat]?.[st] ?? 0),
                      0
                    );
                    const rowKey = `tl-di-${cat}-${st}`;
                    const isExpanded = expandedKey === rowKey;

                    return (
                      <Fragment key={rowKey}>
                        <tr
                          className={`${catStyle.subCellBg} ${catStyle.rowHover} transition-colors ${
                            sIdx === DATA_INTAKE_STAGES.length - 1
                              ? 'border-b-2 border-slate-900'
                              : ''
                          }`}
                        >
                          <td className="py-2 px-3 border border-slate-900 text-center no-print">
                            <button
                              type="button"
                              onClick={() => toggleExpand(rowKey)}
                              aria-label={`${EVENT_CATEGORY_LABELS[cat]} ${DATA_INTAKE_STAGE_LABELS[st]} የ12 ወር ክፍፍል`}
                              className="p-1 rounded text-slate-600 hover:text-[#0E3A53] hover:bg-white/70"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          {sIdx === 0 && (
                            <td
                              rowSpan={DATA_INTAKE_STAGES.length}
                              className={`py-3 px-4 border border-slate-900 font-bold align-top whitespace-nowrap ${catStyle.cellBg}`}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={`w-2.5 h-2.5 rounded-xs shrink-0 ${catStyle.swatchBg}`}
                                  aria-hidden="true"
                                />
                                <span>{EVENT_CATEGORY_LABELS[cat]}</span>
                              </div>
                              <div className="text-[11px] font-medium text-slate-700 font-mono tabular-nums mt-0.5 pl-4">
                                ድምር: {catAnnualTotal.toLocaleString()}
                              </div>
                            </td>
                          )}
                          <td className="py-2.5 px-4 border border-slate-900 font-medium text-slate-900 whitespace-nowrap">
                            {DATA_INTAKE_STAGE_LABELS[st]}
                          </td>
                          <td className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums">
                            <span className="font-bold text-[#0E3A53]">
                              {annualVal.toLocaleString()}
                            </span>
                          </td>
                          {dataIntakeSpecialists.map((sp) => (
                            <td
                              key={sp.id}
                              className="py-2 px-4 border border-slate-900 text-right font-mono tabular-nums"
                            >
                              <span className="font-semibold text-slate-900">
                                {annualVal.toLocaleString()}
                              </span>
                            </td>
                          ))}
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-50/90">
                            <td
                              colSpan={4 + dataIntakeSpecialists.length}
                              className="p-3 sm:px-6 border border-slate-900"
                            >
                              <div className="text-[11px] font-medium text-slate-700 mb-2">
                                የ12 ወራት እኩል ሙሉ-ቁጥር ክፍፍል ({EVENT_CATEGORY_LABELS[cat]} —{' '}
                                {DATA_INTAKE_STAGE_LABELS[st]})
                              </div>
                              <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                                {ETHIOPIAN_MONTHS.map((m) => {
                                  const mVal =
                                    effectiveDataIntakePlan[m.id]?.[cat]?.[st] ?? 0;
                                  return (
                                    <div
                                      key={m.id}
                                      className="bg-white border border-slate-300 rounded-lg p-2 text-center space-y-1"
                                    >
                                      <div className="text-[11px] font-semibold text-slate-700">
                                        {m.name}
                                      </div>
                                      <div className="text-xs font-bold font-mono tabular-nums text-[#0E3A53]">
                                        {mVal}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  });
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200/70 border-t-2 border-slate-900 font-bold text-slate-900">
                  <td className="py-3 px-3 border border-slate-900 no-print" />
                  <td colSpan={2} className="py-3 px-4 border border-slate-900">
                    የመረጃ ቅበላና አቅርቦት ዓመታዊ ዕቅድ ድምር
                  </td>
                  <td className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                    {totals.woreda.intake.toLocaleString()}
                  </td>
                  {dataIntakeSpecialists.map((sp) => (
                    <td
                      key={sp.id}
                      className="py-3 px-4 border border-slate-900 text-right font-mono tabular-nums"
                    >
                      {(totals.bySpecialist[sp.id]?.intake ?? 0).toLocaleString()}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>

          <PrintSignatureFooter
            className="hidden crrsa-card-print-only-grid"
            teamLeaderName={officeSettings.teamLeaderName}
            specialistName=""
          />
        </section>

      {/* Bottom Confirm / Edit Action Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div className="text-xs text-slate-600">
          {isEditingPlan
            ? 'የፈጻሚዎችን ዓመታዊ ዕቅድ አስተካክለው ሲጨርሱ ለ12 ወራት እኩል እንዲከፋፈል «ዕቅዱን አረጋግጥ» የሚለውን ይጫኑ።'
            : 'ይህ ዓመታዊ ዕቅድ በቡድን መሪ ተረጋግጧል። እንደገና ማስተካከል ከፈለጉ «ዕቅዱን አስተካክል» የሚለውን ይጫኑ።'}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isEditingPlan ? (
            <>
              {officeSettings.planConfirmedAt && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <X className="w-4 h-4" />
                  <span>ለውጡን ሰርዝ</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleConfirmPlan}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors whitespace-nowrap shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>ዕቅዱን አረጋግጥ</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingPlan(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#0E3A53] bg-white text-[#0E3A53] text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Pencil className="w-4 h-4" />
              <span>ዕቅዱን አስተካክል</span>
            </button>
          )}
        </div>
      </section>

      {/* Bottom Signature Footer for Team Leader & Specialist */}
      <section className="hidden print:block bg-white border border-slate-200 rounded-xl overflow-hidden">
        <PrintSignatureFooter
          teamLeaderName={officeSettings.teamLeaderName}
          specialistName=""
        />
      </section>
    </div>

      <PrintFallbackModal
        payload={printFallback}
        onClose={() => setPrintFallback(null)}
      />
    </div>
  );
}
