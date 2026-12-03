import { ChevronDown, ChevronUp, Printer } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  DATA_INTAKE_CASCADING_TASKS,
  DATA_INTAKE_SUMMARY_CASCADING_TASKS,
  ETHIOPIAN_MONTHS,
  EVENT_CATEGORY_CELL_STYLES,
  QUARTERS,
  STANDARD_CASCADING_TASKS,
  getQuarterByMonth,
  getRecordActualMinutesPerUnit,
} from '../data/crrsaPlanData';
import {
  AnnualCertificateTargets,
  AnnualEventTargets,
  DataIntakeMonthlyPlan,
  DataIntakeRecord,
  EthiopianMonthId,
  MonthlyCertificateTargets,
  MonthlyEventTargets,
  OfficeSettings,
  QuarterId,
  RegistrationRecord,
  SpecialistId,
  SpecialistProfile,
  StandardRowMetaOverride,
  StandardTaskDefinition,
  TaskExecutionStatus,
  UserRole,
} from '../types/crrsa';
import {
  getSpecialistServiceScope,
  isSpecialistEligibleForAnyEvent,
  isSpecialistEligibleForDataIntake,
} from '../utils/planDistribution';
import {
  getDynamicIntakeStagePlan,
  isNewEventRegistration,
  recordMatchesCertServiceType,
} from '../utils/planPeriodHelpers';
import { PrintFallbackPayload, triggerSectionPrint } from '../utils/printHelper';
import { CrrsaLogo } from './CrrsaLogo';
import { PrintFallbackModal } from './PrintFallbackModal';
import { PrintSignatureFooter } from './PrintSignatureFooter';

interface CascadingStandardSheetProps {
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
  standardOverrides: Record<string, StandardRowMetaOverride>;
  onUpdateStandardMeta: (
    scopeKey: string,
    taskId: string,
    patch: StandardRowMetaOverride
  ) => void;
  onUpdateSpecialistName: (id: SpecialistId, fullName: string) => void;
  initialSpecialistScope?: 'all' | SpecialistId;
}

type CascadeSheetTab =
  | 'standard'
  | 'office-cascade'
  | 'specialists-cascade'
  | 'intake-cascade';

function computeProportionalWeights(targets: number[]): number[] {
  const sum = targets.reduce((a, b) => a + b, 0);
  if (sum <= 0) return targets.map(() => 0);

  const exact = targets.map((t) => (t / sum) * 100);
  const floors = exact.map((v) => Math.floor(v));
  let remainder = 100 - floors.reduce((a, b) => a + b, 0);

  const order = exact
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < order.length && remainder > 0; i++) {
    floors[order[i].idx] += 1;
    remainder -= 1;
  }
  return floors;
}

function getSpecialistTargetForMonths(
  task: StandardTaskDefinition,
  scopeKey: string,
  months: EthiopianMonthId[],
  isAnnualExact: boolean,
  annualEvents: AnnualEventTargets,
  annualCerts: AnnualCertificateTargets,
  monthlyEvents: MonthlyEventTargets[],
  monthlyCerts: MonthlyCertificateTargets[]
): number {
  if (task.kind === 'event' && task.eventCategory && task.timingStatus) {
    if (isAnnualExact) {
      return annualEvents[task.eventCategory]?.[task.timingStatus]?.[scopeKey] ?? 0;
    }
    return months.reduce((sum, mId) => {
      const row = monthlyEvents.find((m) => m.monthId === mId);
      if (!row) return sum;
      return sum + (row[task.eventCategory!]?.[task.timingStatus!]?.[scopeKey] ?? 0);
    }, 0);
  }
  if (task.kind === 'certificate' && task.certificateType) {
    if (isAnnualExact) {
      return annualCerts[task.certificateType]?.[scopeKey] ?? 0;
    }
    return months.reduce((sum, mId) => {
      const row = monthlyCerts.find((m) => m.monthId === mId);
      if (!row) return sum;
      return sum + (row[task.certificateType!]?.[scopeKey] ?? 0);
    }, 0);
  }
  return 0;
}

function computeWeeklyTarget(annualVal: number): number {
  if (annualVal <= 0) return 0;
  return Math.max(1, Math.round(annualVal / 48));
}

function computeDailyTarget(annualVal: number): number {
  if (annualVal <= 0) return 0;
  return Math.max(1, Math.round(annualVal / 260));
}

export function CascadingStandardSheet({
  activeRole,
  activeSpecialistId,
  officeSettings,
  specialists,
  records,
  dataIntakeRecords,
  annualEvents,
  annualCerts,
  monthlyEvents,
  monthlyCerts,
  standardOverrides,
  onUpdateStandardMeta,
  onUpdateSpecialistName,
  initialSpecialistScope,
}: CascadingStandardSheetProps) {
  const isLeader = activeRole === 'team_leader';
  const cascadingSpecialists = specialists;

  const [sheetTab, setSheetTab] = useState<CascadeSheetTab>('standard');
  const [leaderSpecialistScope, setLeaderSpecialistScope] = useState<'all' | SpecialistId>(
    initialSpecialistScope &&
      cascadingSpecialists.some((s) => s.id === initialSpecialistScope)
      ? initialSpecialistScope
      : 'all'
  );

  useEffect(() => {
    if (
      isLeader &&
      initialSpecialistScope &&
      cascadingSpecialists.some((s) => s.id === initialSpecialistScope)
    ) {
      setLeaderSpecialistScope(initialSpecialistScope);
    }
  }, [isLeader, initialSpecialistScope, cascadingSpecialists]);

  useEffect(() => {
    if (
      isLeader &&
      leaderSpecialistScope !== 'all' &&
      !cascadingSpecialists.some((s) => s.id === leaderSpecialistScope)
    ) {
      setLeaderSpecialistScope('all');
    }
  }, [isLeader, leaderSpecialistScope, cascadingSpecialists]);

  const specialistScope: 'all' | SpecialistId = isLeader
    ? leaderSpecialistScope
    : activeSpecialistId;

  const [periodScope, setPeriodScope] = useState<'annual' | QuarterId | EthiopianMonthId>(
    'annual'
  );
  const [showIntakeDetailBreakdown, setShowIntakeDetailBreakdown] = useState(false);
  const tableSectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [printFallback, setPrintFallback] = useState<PrintFallbackPayload | null>(null);

  const selectedSpecialist =
    specialistScope === 'all'
      ? null
      : specialists.find((s) => s.id === specialistScope) ?? null;

  const selectedScope = selectedSpecialist
    ? getSpecialistServiceScope(selectedSpecialist)
    : null;

  const isTimelyBirthSpecialist =
    selectedScope === 'timely_birth' || selectedScope === 'timely_birth_both';

  // PDF Pages 8-12 order specialists as: ባለሙያ 3, ባለሙያ 2, ባለሙያ 1 (+ any custom added specialists)
  const orderedPdfSpecialists = useMemo(() => {
    const preferredOrder = ['b3', 'b2', 'b1'];
    return [...specialists].sort((a, b) => {
      const ia = preferredOrder.indexOf(a.id);
      const ib = preferredOrder.indexOf(b.id);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.id.localeCompare(b.id);
    });
  }, [specialists]);

  const visibleTasks = useMemo<StandardTaskDefinition[]>(() => {
    if (specialistScope === 'all') {
      return [
        ...STANDARD_CASCADING_TASKS,
        ...DATA_INTAKE_SUMMARY_CASCADING_TASKS,
        ...DATA_INTAKE_CASCADING_TASKS,
      ];
    }
    if (selectedScope === 'certificates') {
      return [...DATA_INTAKE_SUMMARY_CASCADING_TASKS, ...DATA_INTAKE_CASCADING_TASKS];
    }
    if (selectedScope === 'timely_birth') {
      return STANDARD_CASCADING_TASKS.filter(
        (t) =>
          t.kind === 'event' && t.eventCategory === 'birth' && t.timingStatus === 'timely'
      ).map((t) => ({
        ...t,
        objectiveNumber: 1,
        objectiveLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
        mainTaskLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
        subTaskLabel: '1.1 በጤና ጣቢያ የሚወለዱ ህጻናትን ልደት በወቅቱ መመዝገብ',
        weight: 100,
        specialistWeight: 100,
        goalWeight: 100,
        defaultStatus: 'ዋና ፈጻሚ',
      }));
    }
    if (selectedScope === 'timely_birth_both') {
      return [
        ...STANDARD_CASCADING_TASKS.filter(
          (t) =>
            t.kind === 'event' && t.eventCategory === 'birth' && t.timingStatus === 'timely'
        ).map((t) => ({
          ...t,
          objectiveNumber: 1,
          objectiveLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
          mainTaskLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
          subTaskLabel: '1.1 በጤና ጣቢያ የሚወለዱ ህጻናትን ልደት በወቅቱ መመዝገብ',
          weight: 100,
          specialistWeight: 100,
          goalWeight: 100,
          defaultStatus: 'ዋና ፈጻሚ' as const,
        })),
        ...DATA_INTAKE_SUMMARY_CASCADING_TASKS,
        ...DATA_INTAKE_CASCADING_TASKS,
      ];
    }
    if (selectedScope === 'both') {
      return [
        ...STANDARD_CASCADING_TASKS,
        ...DATA_INTAKE_SUMMARY_CASCADING_TASKS,
        ...DATA_INTAKE_CASCADING_TASKS,
      ];
    }
    if (selectedScope === 'events') {
      return STANDARD_CASCADING_TASKS.filter((t) => t.kind === 'event');
    }
    // 'events_certs' (b1, b2)
    return STANDARD_CASCADING_TASKS;
  }, [specialistScope, selectedScope]);

  const targetMonths = useMemo<EthiopianMonthId[]>(() => {
    if (periodScope === 'annual') {
      return ETHIOPIAN_MONTHS.map((m) => m.id);
    }
    const quarter = QUARTERS.find((q) => q.id === periodScope);
    return quarter ? quarter.months : [periodScope as EthiopianMonthId];
  }, [periodScope]);

  const getTaskTarget = (
    task: StandardTaskDefinition,
    months: EthiopianMonthId[],
    isAnnualExact: boolean
  ): number => {
    const scopeKey = specialistScope === 'all' ? 'woreda' : specialistScope;

    if (task.kind === 'event' && task.eventCategory && task.timingStatus) {
      return getSpecialistTargetForMonths(
        task,
        scopeKey,
        months,
        isAnnualExact,
        annualEvents,
        annualCerts,
        monthlyEvents,
        monthlyCerts
      );
    }

    if (task.kind === 'certificate' && task.certificateType) {
      return getSpecialistTargetForMonths(
        task,
        scopeKey,
        months,
        isAnnualExact,
        annualEvents,
        annualCerts,
        monthlyEvents,
        monthlyCerts
      );
    }

    if (task.id.startsWith('di-sum-') && task.dataIntakeStage) {
      return getDynamicIntakeStagePlan(
        records,
        undefined,
        task.dataIntakeStage,
        isAnnualExact ? () => true : (r) => months.includes(r.monthId)
      );
    }

    if (task.dataIntakeStage && task.eventCategory) {
      return getDynamicIntakeStagePlan(
        records,
        task.eventCategory,
        task.dataIntakeStage,
        isAnnualExact ? () => true : (r) => months.includes(r.monthId)
      );
    }

    return 0;
  };

  const rowsWithStats = useMemo(() => {
    const allMonthIds = ETHIOPIAN_MONTHS.map((m) => m.id);

    const matchesPeriod = (monthId: EthiopianMonthId) => {
      if (periodScope === 'annual') return true;
      const isQuarter = QUARTERS.some((q) => q.id === periodScope);
      if (isQuarter) {
        return getQuarterByMonth(monthId) === periodScope;
      }
      return monthId === periodScope;
    };

    const matchingPeriodRecords = records.filter(
      (r) =>
        (specialistScope === 'all' || r.specialistId === specialistScope) &&
        matchesPeriod(r.monthId)
    );

    const matchingPeriodIntakeRecords = dataIntakeRecords.filter(
      (r) =>
        (specialistScope === 'all' || r.specialistId === specialistScope) &&
        matchesPeriod(r.monthId)
    );

    return visibleTasks.map((task) => {
      const target = getTaskTarget(task, targetMonths, periodScope === 'annual');
      const annualTarget = getTaskTarget(task, allMonthIds, true);

      if (task.kind === 'event') {
        const taskRecords = matchingPeriodRecords.filter(
          (r) =>
            isNewEventRegistration(r) &&
            r.eventCategory === task.eventCategory &&
            r.timingStatus === task.timingStatus
        );
        const achieved = taskRecords.reduce((s, r) => s + r.quantity, 0);
        const avgMinutes =
          achieved > 0
            ? Math.round(
                (taskRecords.reduce(
                  (s, r) => s + getRecordActualMinutesPerUnit(r) * r.quantity,
                  0
                ) /
                  achieved) *
                  10
              ) / 10
            : task.standardMinutes;
        const avgQuality =
          achieved > 0
            ? Math.round(
                (taskRecords.reduce((s, r) => s + r.qualityScore * r.quantity, 0) /
                  achieved) *
                  10
              ) / 10
            : task.standardQuality;
        const pct =
          target > 0 ? Math.round((achieved / target) * 1000) / 10 : achieved > 0 ? 100 : 0;

        const metaKey = `${specialistScope}_${task.id}`;
        const override = standardOverrides[metaKey];
        const status: TaskExecutionStatus =
          override?.status ??
          (achieved >= target && target > 0 ? 'ተጠናቋል' : task.defaultStatus);
        const remarks =
          override?.remarks ??
          taskRecords
            .map((r) => r.remarks)
            .filter(Boolean)
            .slice(0, 2)
            .join(' · ');

        return {
          task,
          target,
          annualTarget,
          achieved,
          avgMinutes,
          avgQuality,
          pct,
          status,
          remarks,
        };
      }

      // Civil Certificate Services (ዕርማት፣ እድሳት፣ ግልባጭ)
      if (task.kind === 'certificate' && task.certificateType) {
        const certType = task.certificateType;
        const taskRecords = matchingPeriodRecords.filter((r) =>
          recordMatchesCertServiceType(r, certType)
        );
        const achieved = taskRecords.reduce((s, r) => s + r.quantity, 0);
        const avgMinutes =
          achieved > 0
            ? Math.round(
                (taskRecords.reduce(
                  (s, r) => s + getRecordActualMinutesPerUnit(r) * r.quantity,
                  0
                ) /
                  achieved) *
                  10
              ) / 10
            : task.standardMinutes;
        const avgQuality =
          achieved > 0
            ? Math.round(
                (taskRecords.reduce((s, r) => s + r.qualityScore * r.quantity, 0) /
                  achieved) *
                  10
              ) / 10
            : task.standardQuality;
        const pct =
          target > 0 ? Math.round((achieved / target) * 1000) / 10 : achieved > 0 ? 100 : 0;

        const metaKey = `${specialistScope}_${task.id}`;
        const override = standardOverrides[metaKey];
        const status: TaskExecutionStatus =
          override?.status ??
          (achieved >= target && target > 0 ? 'ተጠናቋል' : task.defaultStatus);
        const remarks =
          override?.remarks ??
          taskRecords
            .map((r) => r.remarks)
            .filter(Boolean)
            .slice(0, 2)
            .join(' · ');

        return {
          task,
          target,
          annualTarget,
          achieved,
          avgMinutes,
          avgQuality,
          pct,
          status,
          remarks,
        };
      }

      // Data Intake & Supply task (either Goal 2 summary by stage OR detailed by eventCategory + stage)
      const intakeMatchRecords = records.filter(
        (r) =>
          matchesPeriod(r.monthId) &&
          r.kind === 'certificate' &&
          r.dataIntakeTask === task.dataIntakeStage &&
          (!task.eventCategory || r.eventCategory === task.eventCategory)
      );
      const intakePanelRows = (
        specialistScope === 'all' ? dataIntakeRecords.filter((r) => matchesPeriod(r.monthId)) : matchingPeriodIntakeRecords
      ).filter(
        (r) =>
          r.stage === task.dataIntakeStage &&
          (!task.eventCategory || r.eventCategory === task.eventCategory)
      );

      const standardQty = intakeMatchRecords.reduce((s, r) => s + r.quantity, 0);
      const panelQty = intakePanelRows.reduce(
        (s, r) => s + r.maleCount + r.femaleCount,
        0
      );
      const achieved = standardQty + panelQty;

      const avgMinutes =
        standardQty > 0
          ? Math.round(
              (intakeMatchRecords.reduce(
                (s, r) => s + getRecordActualMinutesPerUnit(r) * r.quantity,
                0
              ) /
                standardQty) *
                10
            ) / 10
          : task.standardMinutes;
      const avgQuality =
        standardQty > 0
          ? Math.round(
              (intakeMatchRecords.reduce((s, r) => s + r.qualityScore * r.quantity, 0) /
                standardQty) *
                10
            ) / 10
          : task.standardQuality;
      const pct =
        target > 0 ? Math.round((achieved / target) * 1000) / 10 : achieved > 0 ? 100 : 0;

      const metaKey = `${specialistScope}_${task.id}`;
      const override = standardOverrides[metaKey];
      const status: TaskExecutionStatus =
        override?.status ??
        (achieved >= target && target > 0 ? 'ተጠናቋል' : task.defaultStatus);
      const remarks =
        override?.remarks ??
        [
          ...intakeMatchRecords.map((r) => r.remarks),
          ...intakePanelRows.map((r) => r.returnReason || r.remarks || ''),
        ]
          .filter(Boolean)
          .slice(0, 2)
          .join(' · ');

      return {
        task,
        target,
        annualTarget,
        achieved,
        avgMinutes,
        avgQuality,
        pct,
        status,
        remarks,
      };
    });
  }, [
    visibleTasks,
    records,
    dataIntakeRecords,
    specialistScope,
    periodScope,
    targetMonths,
    annualEvents,
    annualCerts,
    monthlyEvents,
    monthlyCerts,
    standardOverrides,
  ]);

  // Civil rows = Events + Civil Certificate Services (Adoption rows shown only if non-zero)
  const civilRows = useMemo(() => {
    const rawCivil = rowsWithStats.filter(
      (r) => r.task.kind === 'event' || Boolean(r.task.certificateType)
    );
    const hasActiveAdoption = rawCivil.some(
      (r) =>
        r.task.eventCategory === 'adoption' &&
        (r.target > 0 || r.annualTarget > 0 || r.achieved > 0)
    );
    return rawCivil.filter(
      (r) => r.task.eventCategory !== 'adoption' || hasActiveAdoption
    );
  }, [rowsWithStats]);

  const intakeSummaryRows = useMemo(
    () => rowsWithStats.filter((r) => r.task.id.startsWith('di-sum-')),
    [rowsWithStats]
  );

  const intakeDetailRows = useMemo(
    () =>
      rowsWithStats.filter(
        (r) => Boolean(r.task.dataIntakeStage) && !r.task.id.startsWith('di-sum-')
      ),
    [rowsWithStats]
  );

  // Build Goal -> Objective -> Subtask hierarchy for Civil rows (PDF Goal 1, Objectives 1..4)
  const weightedCivilRows = useMemo(() => {
    const isAllWoreda = specialistScope === 'all';
    const baseWeights = civilRows.map((r) =>
      isAllWoreda
        ? r.task.woredaWeight ?? r.task.weight
        : r.task.specialistWeight ?? r.task.weight
    );
    const expectedSum = isAllWoreda ? 90 : 100;
    const totalBaseWeight = baseWeights.reduce((s, w) => s + w, 0);
    const hasZeroTargetWithStaticWeight = civilRows.some(
      (r, idx) => baseWeights[idx] > 0 && r.annualTarget === 0
    );
    const hasNonZeroTargetWithZeroWeight = civilRows.some(
      (r, idx) => baseWeights[idx] === 0 && r.annualTarget > 0
    );

    const useExactStaticWeights =
      totalBaseWeight === expectedSum &&
      !hasZeroTargetWithStaticWeight &&
      !hasNonZeroTargetWithZeroWeight;

    let resolvedWeights = baseWeights;
    if (!useExactStaticWeights) {
      const normalized100 = computeProportionalWeights(
        civilRows.map((r) => r.annualTarget)
      );
      if (isAllWoreda && intakeSummaryRows.length > 0) {
        // Reserve 10% for Goal 2 (Data Intake) so Woreda totals 100%
        const scaled90 = computeProportionalWeights(
          civilRows.map((r) => r.annualTarget * 9)
        );
        // Scale to 90%
        const sumTarget = civilRows.reduce((s, r) => s + r.annualTarget, 0);
        if (sumTarget > 0) {
          const exact90 = civilRows.map((r) => (r.annualTarget / sumTarget) * 90);
          const fl = exact90.map((v) => Math.floor(v));
          let rem = 90 - fl.reduce((a, b) => a + b, 0);
          const ord = exact90
            .map((v, i) => ({ i, f: v - fl[i] }))
            .sort((a, b) => b.f - a.f);
          for (let i = 0; i < ord.length && rem > 0; i++) {
            fl[ord[i].i] += 1;
            rem -= 1;
          }
          resolvedWeights = fl;
        } else {
          resolvedWeights = scaled90.map(() => 0);
        }
      } else {
        resolvedWeights = normalized100;
      }
    }

    const objCounter = new Map<number, number>();
    return civilRows.map((r, idx) => {
      const objNum = r.task.objectiveNumber ?? 1;
      const subIdx = (objCounter.get(objNum) ?? 0) + 1;
      objCounter.set(objNum, subIdx);
      return {
        ...r,
        dynamicWeight: resolvedWeights[idx] ?? 0,
        displayId: `${objNum}.${subIdx}`,
        isDataIntakeRow: false,
      };
    });
  }, [civilRows, specialistScope, intakeSummaryRows.length]);

  const weightedIntakeSummaryRows = useMemo(() => {
    const isAllWoreda = specialistScope === 'all';
    const isStandaloneGoal2 = civilRows.length === 0 || !isAllWoreda;
    return intakeSummaryRows.map((r, idx) => ({
      ...r,
      dynamicWeight: isAllWoreda
        ? r.task.woredaWeight ?? r.task.weight
        : r.task.specialistWeight ?? r.task.weight,
      displayId: isStandaloneGoal2 ? `1.${idx + 1}` : `2.${idx + 1}`,
      isDataIntakeRow: true,
    }));
  }, [intakeSummaryRows, specialistScope, civilRows.length]);

  const intakeDetailGroupedGoals = useMemo(() => {
    const map = new Map<number, typeof intakeDetailRows>();
    for (const row of intakeDetailRows) {
      const g = row.task.goalNumber;
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(row);
    }
    return Array.from(map.entries()).map(([origGoalNum, goalRows], idx) => {
      const displayGoalNum = idx + 1;
      const weights = computeProportionalWeights(goalRows.map((r) => r.annualTarget));
      const weightedRows = goalRows.map((r, rIdx) => ({
        ...r,
        dynamicWeight: weights[rIdx],
        displayId: `${displayGoalNum}.${rIdx + 1}`,
      }));
      return {
        origGoalNum,
        displayGoalNum,
        rows: weightedRows,
      };
    });
  }, [intakeDetailRows]);

  const periodLabel = useMemo(() => {
    if (periodScope === 'annual') return `ዓመታዊ (${officeSettings.fiscalYear} ዓ/ም)`;
    const q = QUARTERS.find((item) => item.id === periodScope);
    if (q) return q.label;
    const m = ETHIOPIAN_MONTHS.find((item) => item.id === periodScope);
    return m ? `${m.name} ወር` : periodScope;
  }, [periodScope, officeSettings.fiscalYear]);

  // KPI Bar summarizes core assigned civil volume
  const kpiBaseRows = civilRows.length > 0 ? civilRows : intakeDetailRows;
  const annualAssignedTotal = kpiBaseRows.reduce((s, r) => s + r.annualTarget, 0);
  const totalTargetAll = kpiBaseRows.reduce((s, r) => s + r.target, 0);
  const totalAchievedAll = kpiBaseRows.reduce((s, r) => s + r.achieved, 0);
  const overallPct =
    totalTargetAll > 0
      ? Math.round((totalAchievedAll / totalTargetAll) * 1000) / 10
      : totalAchievedAll > 0
        ? 100
        : 0;

  const canDoEventsInSelection =
    specialistScope === 'all' || isSpecialistEligibleForAnyEvent(selectedSpecialist);
  const canDoIntakeInSelection =
    specialistScope === 'all' || isSpecialistEligibleForDataIntake(selectedSpecialist);

  const civilRoleHeaderLabel = useMemo(() => {
    if (!selectedSpecialist) {
      return canDoEventsInSelection && canDoIntakeInSelection
        ? 'የክብር መዝገብ ሹም እና የመረጃ ቅበላና አቅርቦት ባለሙያዎች (የወረዳ 02 ቡድን)'
        : 'የወረዳ 02 ባለሙያዎች ቡድን';
    }
    if (selectedScope === 'events_certs') {
      return `የክብር መዝገብ ሹም ባለሙያ (${selectedSpecialist.codeLabel} - ሁሉንም ኩነቶች እና ማስረጃዎች የሚመዘግብ)`;
    }
    if (isTimelyBirthSpecialist) {
      return `የክብር መዝገብ ሹም ባለሙያ (${selectedSpecialist.codeLabel} - ወቅታዊ ልደት እና የመረጃ ቅበላና አቅርቦት)`;
    }
    return `${selectedSpecialist.title} (${selectedSpecialist.codeLabel})`;
  }, [
    selectedSpecialist,
    selectedScope,
    isTimelyBirthSpecialist,
    canDoEventsInSelection,
    canDoIntakeInSelection,
  ]);

  type RenderableRow = (typeof weightedCivilRows)[number];

  interface ObjectiveGroup {
    objectiveNumber: number;
    objectiveLabel: string;
    rows: RenderableRow[];
  }

  interface GoalGroup {
    goalNumber: number;
    goalLabel: string;
    objectives: ObjectiveGroup[];
    allRows: RenderableRow[];
  }

  function groupRowsByGoalAndObjective(rows: RenderableRow[]): GoalGroup[] {
    const goalMap = new Map<number, { goalLabel: string; rows: RenderableRow[] }>();
    for (const row of rows) {
      const g = row.task.goalNumber;
      if (!goalMap.has(g)) {
        goalMap.set(g, { goalLabel: row.task.goalLabel, rows: [] });
      }
      goalMap.get(g)!.rows.push(row);
    }

    return Array.from(goalMap.entries()).map(([goalNumber, { goalLabel, rows: gRows }]) => {
      const objMap = new Map<number, { objectiveLabel: string; rows: RenderableRow[] }>();
      for (const r of gRows) {
        const objNum = r.task.objectiveNumber ?? 1;
        const objLabel = r.task.objectiveLabel ?? r.task.mainTaskLabel;
        if (!objMap.has(objNum)) {
          objMap.set(objNum, { objectiveLabel: objLabel, rows: [] });
        }
        objMap.get(objNum)!.rows.push(r);
      }
      const objectives: ObjectiveGroup[] = Array.from(objMap.entries()).map(
        ([objectiveNumber, { objectiveLabel, rows: oRows }]) => ({
          objectiveNumber,
          objectiveLabel,
          rows: oRows,
        })
      );
      return {
        goalNumber,
        goalLabel,
        objectives,
        allRows: gRows,
      };
    });
  }

  const standardSections = useMemo(() => {
    if (specialistScope === 'all') {
      const combined = [...weightedCivilRows, ...weightedIntakeSummaryRows];
      return [
        {
          key: 'woreda-all',
          title: `የልደታ ክፍለ ከተማ ወረዳ 02 የሲቪል ምዝገባ እና የነዋሪነት አገልግሎት ጽ/ቤት ካስኬዲንግ ቅጽ (${periodLabel})`,
          subtitle:
            'ግብ 1፡ የሲቪል ምዝገባ እና ማስረጃ አገልግሎት (90%) · ግብ 2፡ የወሳኝ ኩነት መረጃዎች ቅበላ፣ ማጣራት እና ማደራጀት (10%)',
          goals: groupRowsByGoalAndObjective(combined),
          rows: combined,
          hasCivil: weightedCivilRows.length > 0,
          hasIntake: weightedIntakeSummaryRows.length > 0,
          isPureIntake: false,
          totalWeightDisplay: combined.reduce((s, r) => s + r.dynamicWeight, 0),
        },
      ].filter((sec) => sec.rows.length > 0);
    }

    const sections: {
      key: string;
      title: string;
      subtitle: string;
      goals: GoalGroup[];
      rows: RenderableRow[];
      hasCivil: boolean;
      hasIntake: boolean;
      isPureIntake: boolean;
      totalWeightDisplay: number;
    }[] = [];

    if (weightedCivilRows.length > 0) {
      sections.push({
        key: 'civil',
        title: isTimelyBirthSpecialist
          ? `1. ${selectedSpecialist?.codeLabel ?? 'ባለሙያ 3'} — ግብ 1 (ወቅታዊ ልደት ምዝገባ)`
          : `1. ${selectedSpecialist?.codeLabel ?? 'የክብር መዝገብ ሹም ባለሙያ'} — ግብ 1 (የሲቪል ምዝገባ እና ማስረጃ አገልግሎት)`,
        subtitle: isTimelyBirthSpecialist
          ? 'በጤና ጣቢያ የሚወለዱ ህጻናትን ልደት በወቅቱ (በ90 ቀን ውስጥ) መመዝገብ (100%)'
          : 'ወቅታዊ፣ በዘገየ፣ ጊዜ ገደቡ ባለፈ የኩነት ምዝገባ እና የእርማት/እድሳት/ግልባጭ አገልግሎት (100%)',
        goals: groupRowsByGoalAndObjective(weightedCivilRows),
        rows: weightedCivilRows,
        hasCivil: true,
        hasIntake: false,
        isPureIntake: false,
        totalWeightDisplay: weightedCivilRows.reduce((s, r) => s + r.dynamicWeight, 0),
      });
    }

    if (weightedIntakeSummaryRows.length > 0) {
      sections.push({
        key: 'intake-summary',
        title:
          weightedCivilRows.length > 0
            ? '2. የመረጃ ቅበላና አቅርቦት ባለሙያ ካስኬዲንግ ቅጽ (ግብ 2)'
            : '1. የመረጃ ቅበላና አቅርቦት ባለሙያ ካስኬዲንግ ቅጽ (ግብ 2)',
        subtitle:
          'ለወሳኝ ኩነቶች ምዝገባ የመጡ መረጃዎችን ቅበላ ማድረግ (40%)፣ ማጣራት (30%) እና ማደራጀት (30%)',
        goals: groupRowsByGoalAndObjective(weightedIntakeSummaryRows),
        rows: weightedIntakeSummaryRows,
        hasCivil: false,
        hasIntake: true,
        isPureIntake: true,
        totalWeightDisplay: weightedIntakeSummaryRows.reduce((s, r) => s + r.dynamicWeight, 0),
      });
    }

    return sections;
  }, [
    specialistScope,
    weightedCivilRows,
    weightedIntakeSummaryRows,
    periodLabel,
    isTimelyBirthSpecialist,
    selectedSpecialist,
  ]);

  // =========================================================================
  // OFFICE & SPECIALISTS CASCADING DATA COMPUTATION (PDF Pages 5-13)
  // =========================================================================
  const officeCascadeTasks = useMemo(() => {
    const allMonths = ETHIOPIAN_MONTHS.map((m) => m.id);
    const activeCivilTasks = STANDARD_CASCADING_TASKS.filter((t) => {
      if (t.eventCategory !== 'adoption') return true;
      const ann = getSpecialistTargetForMonths(
        t,
        'woreda',
        allMonths,
        true,
        annualEvents,
        annualCerts,
        monthlyEvents,
        monthlyCerts
      );
      return ann > 0;
    });
    return [...activeCivilTasks, ...DATA_INTAKE_SUMMARY_CASCADING_TASKS];
  }, [annualEvents, annualCerts, monthlyEvents, monthlyCerts]);

  const officeCascadeRows = useMemo(() => {
    const allMonths = ETHIOPIAN_MONTHS.map((m) => m.id);
    const civilOnly = officeCascadeTasks.filter((t) => !t.id.startsWith('di-sum-'));
    const staticCivilSum = civilOnly.reduce(
      (s, t) => s + (t.woredaWeight ?? t.weight),
      0
    );
    const civilAnnualTargets = civilOnly.map((t) =>
      getSpecialistTargetForMonths(
        t,
        'woreda',
        allMonths,
        true,
        annualEvents,
        annualCerts,
        monthlyEvents,
        monthlyCerts
      )
    );
    const useStaticWoredaWeights =
      staticCivilSum === 90 &&
      !civilOnly.some((t, i) => (t.woredaWeight ?? 0) > 0 && civilAnnualTargets[i] === 0) &&
      !civilOnly.some((t, i) => (t.woredaWeight ?? 0) === 0 && civilAnnualTargets[i] > 0);

    let civilWeights = civilOnly.map((t) => t.woredaWeight ?? t.weight);
    if (!useStaticWoredaWeights) {
      const sumT = civilAnnualTargets.reduce((a, b) => a + b, 0);
      if (sumT > 0) {
        const exact = civilAnnualTargets.map((v) => (v / sumT) * 90);
        const fl = exact.map((v) => Math.floor(v));
        let rem = 90 - fl.reduce((a, b) => a + b, 0);
        const ord = exact
          .map((v, i) => ({ i, f: v - fl[i] }))
          .sort((a, b) => b.f - a.f);
        for (let i = 0; i < ord.length && rem > 0; i++) {
          fl[ord[i].i] += 1;
          rem -= 1;
        }
        civilWeights = fl;
      } else {
        civilWeights = civilOnly.map(() => 0);
      }
    }

    let civilIdx = 0;
    let intakeIdx = 0;
    return officeCascadeTasks.map((task) => {
      const isIntake = task.id.startsWith('di-sum-');
      const w = isIntake
        ? task.woredaWeight ?? task.weight
        : civilWeights[civilIdx++] ?? 0;
      if (isIntake) intakeIdx += 1;

      const annual = isIntake
        ? 0
        : getSpecialistTargetForMonths(
            task,
            'woreda',
            allMonths,
            true,
            annualEvents,
            annualCerts,
            monthlyEvents,
            monthlyCerts
          );

      const quarterVals: Record<QuarterId, number> = {
        q1: 0,
        q2: 0,
        q3: 0,
        q4: 0,
      };
      const monthVals: Record<EthiopianMonthId, number> = {} as Record<
        EthiopianMonthId,
        number
      >;

      for (const m of ETHIOPIAN_MONTHS) {
        const mv = isIntake
          ? 0
          : getSpecialistTargetForMonths(
              task,
              'woreda',
              [m.id],
              false,
              annualEvents,
              annualCerts,
              monthlyEvents,
              monthlyCerts
            );
        monthVals[m.id] = mv;
        quarterVals[m.quarterId] += mv;
      }

      return {
        task,
        isIntake,
        displayId: isIntake ? `2.${intakeIdx}` : task.id,
        woredaWeight: w,
        annual,
        quarterVals,
        monthVals,
      };
    });
  }, [officeCascadeTasks, annualEvents, annualCerts, monthlyEvents, monthlyCerts]);

  const officeCascadeTotals = useMemo(() => {
    const civil = officeCascadeRows.filter((r) => !r.isIntake);
    const weight = officeCascadeRows.reduce((s, r) => s + r.woredaWeight, 0);
    const annual = civil.reduce((s, r) => s + r.annual, 0);
    const q: Record<QuarterId, number> = { q1: 0, q2: 0, q3: 0, q4: 0 };
    const m: Record<EthiopianMonthId, number> = {} as Record<EthiopianMonthId, number>;
    for (const qItem of QUARTERS) {
      q[qItem.id] = civil.reduce((s, r) => s + r.quarterVals[qItem.id], 0);
    }
    for (const mItem of ETHIOPIAN_MONTHS) {
      m[mItem.id] = civil.reduce((s, r) => s + r.monthVals[mItem.id], 0);
    }
    return { weight, annual, q, m };
  }, [officeCascadeRows]);

  // Goal 1 Tasks across all specialists (PDF Pages 8-12)
  const specialistCascadeData = useMemo(() => {
    const allMonths = ETHIOPIAN_MONTHS.map((m) => m.id);
    const goal1Tasks = STANDARD_CASCADING_TASKS.filter((t) => {
      if (t.eventCategory !== 'adoption') return true;
      return (
        getSpecialistTargetForMonths(
          t,
          'woreda',
          allMonths,
          true,
          annualEvents,
          annualCerts,
          monthlyEvents,
          monthlyCerts
        ) > 0
      );
    });

    const weightsBySpecialist: Record<string, number[]> = {};
    for (const sp of orderedPdfSpecialists) {
      const targets = goal1Tasks.map((t) =>
        getSpecialistTargetForMonths(
          t,
          sp.id,
          allMonths,
          true,
          annualEvents,
          annualCerts,
          monthlyEvents,
          monthlyCerts
        )
      );
      const spScope = getSpecialistServiceScope(sp);
      const isTimelyOnlySp =
        spScope === 'timely_birth' || spScope === 'timely_birth_both';
      if (isTimelyOnlySp && targets[0] > 0 && targets.slice(1).every((v) => v === 0)) {
        weightsBySpecialist[sp.id] = targets.map((_, idx) => (idx === 0 ? 100 : 0));
      } else {
        const staticWeights = goal1Tasks.map((t) => t.specialistWeight ?? t.weight);
        const matchesStatic =
          staticWeights.reduce((a, b) => a + b, 0) === 100 &&
          !goal1Tasks.some((t, idx) => staticWeights[idx] > 0 && targets[idx] === 0) &&
          !goal1Tasks.some((t, idx) => staticWeights[idx] === 0 && targets[idx] > 0);
        weightsBySpecialist[sp.id] = matchesStatic
          ? staticWeights
          : computeProportionalWeights(targets);
      }
    }

    const rows = goal1Tasks.map((task, idx) => {
      const bySp: Record<
        string,
        {
          weight: number;
          annual: number;
          weekly: number;
          daily: number;
          q: Record<QuarterId, number>;
          m: Record<EthiopianMonthId, number>;
        }
      > = {};

      for (const sp of orderedPdfSpecialists) {
        const annual = getSpecialistTargetForMonths(
          task,
          sp.id,
          allMonths,
          true,
          annualEvents,
          annualCerts,
          monthlyEvents,
          monthlyCerts
        );
        const q: Record<QuarterId, number> = { q1: 0, q2: 0, q3: 0, q4: 0 };
        const m: Record<EthiopianMonthId, number> = {} as Record<EthiopianMonthId, number>;
        for (const mItem of ETHIOPIAN_MONTHS) {
          const mv = getSpecialistTargetForMonths(
            task,
            sp.id,
            [mItem.id],
            false,
            annualEvents,
            annualCerts,
            monthlyEvents,
            monthlyCerts
          );
          m[mItem.id] = mv;
          q[mItem.quarterId] += mv;
        }
        bySp[sp.id] = {
          weight: weightsBySpecialist[sp.id]?.[idx] ?? 0,
          annual,
          weekly: computeWeeklyTarget(annual),
          daily: computeDailyTarget(annual),
          q,
          m,
        };
      }

      const woredaAnnual = getSpecialistTargetForMonths(
        task,
        'woreda',
        allMonths,
        true,
        annualEvents,
        annualCerts,
        monthlyEvents,
        monthlyCerts
      );

      return {
        task,
        woredaAnnual,
        bySp,
      };
    });

    const totalsBySp: Record<
      string,
      {
        weight: number;
        annual: number;
        weekly: number;
        daily: number;
        q: Record<QuarterId, number>;
      }
    > = {};

    for (const sp of orderedPdfSpecialists) {
      totalsBySp[sp.id] = {
        weight: rows.reduce((s, r) => s + (r.bySp[sp.id]?.weight ?? 0), 0),
        annual: rows.reduce((s, r) => s + (r.bySp[sp.id]?.annual ?? 0), 0),
        weekly: rows.reduce((s, r) => s + (r.bySp[sp.id]?.weekly ?? 0), 0),
        daily: rows.reduce((s, r) => s + (r.bySp[sp.id]?.daily ?? 0), 0),
        q: {
          q1: rows.reduce((s, r) => s + (r.bySp[sp.id]?.q.q1 ?? 0), 0),
          q2: rows.reduce((s, r) => s + (r.bySp[sp.id]?.q.q2 ?? 0), 0),
          q3: rows.reduce((s, r) => s + (r.bySp[sp.id]?.q.q3 ?? 0), 0),
          q4: rows.reduce((s, r) => s + (r.bySp[sp.id]?.q.q4 ?? 0), 0),
        },
      };
    }

    const monthlyCombinedTotals: Record<EthiopianMonthId, number> = {} as Record<
      EthiopianMonthId,
      number
    >;
    for (const mItem of ETHIOPIAN_MONTHS) {
      monthlyCombinedTotals[mItem.id] = rows.reduce(
        (s, r) =>
          s +
          orderedPdfSpecialists.reduce(
            (spSum, sp) => spSum + (r.bySp[sp.id]?.m[mItem.id] ?? 0),
            0
          ),
        0
      );
    }

    const grandAnnualTotal = rows.reduce((s, r) => s + r.woredaAnnual, 0);

    return { rows, totalsBySp, monthlyCombinedTotals, grandAnnualTotal };
  }, [
    orderedPdfSpecialists,
    annualEvents,
    annualCerts,
    monthlyEvents,
    monthlyCerts,
  ]);

  // Objective groups for Office & Specialist Cascading Tables
  const officeGoalGroups = useMemo(() => {
    const gMap = new Map<number, typeof officeCascadeRows>();
    for (const r of officeCascadeRows) {
      if (!gMap.has(r.task.goalNumber)) gMap.set(r.task.goalNumber, []);
      gMap.get(r.task.goalNumber)!.push(r);
    }
    return Array.from(gMap.entries()).map(([goalNumber, gRows]) => {
      const objMap = new Map<number, typeof officeCascadeRows>();
      for (const r of gRows) {
        const objNum = r.task.objectiveNumber ?? 1;
        if (!objMap.has(objNum)) objMap.set(objNum, []);
        objMap.get(objNum)!.push(r);
      }
      const objectives = Array.from(objMap.entries()).map(([objNum, oRows]) => ({
        objectiveNumber: objNum,
        objectiveLabel: oRows[0].task.objectiveLabel ?? oRows[0].task.mainTaskLabel,
        rows: oRows,
      }));
      return {
        goalNumber,
        goalLabel: gRows[0].task.goalLabel,
        objectives,
        allRows: gRows,
      };
    });
  }, [officeCascadeRows]);

  const specialistObjectiveGroups = useMemo(() => {
    const objMap = new Map<number, typeof specialistCascadeData.rows>();
    for (const r of specialistCascadeData.rows) {
      const objNum = r.task.objectiveNumber ?? 1;
      if (!objMap.has(objNum)) objMap.set(objNum, []);
      objMap.get(objNum)!.push(r);
    }
    return Array.from(objMap.entries()).map(([objNum, oRows]) => ({
      objectiveNumber: objNum,
      objectiveLabel: oRows[0].task.objectiveLabel ?? oRows[0].task.mainTaskLabel,
      rows: oRows,
    }));
  }, [specialistCascadeData]);

  const intakeSpecialistSummaryRows = useMemo(
    () =>
      DATA_INTAKE_SUMMARY_CASCADING_TASKS.map((t, idx) => ({
        task: t,
        displayId: `1.${idx + 1}`,
        weight: t.specialistWeight ?? t.weight,
      })),
    []
  );

  const shortSpecialistTitle = (sp: SpecialistProfile) => {
    const m = /ባለሙያ\s*(\d+)/.exec(sp.codeLabel);
    if (m) return `ባለሙያ ${m[1]}`;
    return sp.codeLabel;
  };

  return (
    <div className="space-y-5 print-full">
      {/* Top Institutional Sticky Header & Controls */}
      <section className="xl:sticky xl:top-[69px] xl:z-20 rounded-xl border border-slate-200 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.06)] no-print">
        {/* Tier 1: Top Institutional Header Banner */}
        <div className="rounded-t-[11px] bg-[#0E3A53] px-5 py-4 sm:px-6 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="p-1 bg-white rounded-lg shrink-0 shadow-xs">
              <CrrsaLogo className="w-10 h-10" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-sky-200/90">
                <span>CRRSA የሲቪል ምዝገባ እና የነዋሪነት አገልግሎት ኤጀንሲ</span>
                <span aria-hidden="true">·</span>
                <span>{officeSettings.teamName}</span>
                <span aria-hidden="true">·</span>
                <span>{periodLabel}</span>
              </div>
              <h2 className="text-base sm:text-lg lg:text-xl font-bold text-white tracking-tight text-balance">
                {officeSettings.officeName} የ{officeSettings.fiscalYear} ዓ/ም የፈጻሚዎች ካስኬዲንግ ቅጽ
              </h2>
            </div>
          </div>
        </div>

        {/* Tier 2: View Switcher + Filter Controls */}
        <div className="rounded-b-[11px] bg-slate-50/75 px-5 py-3 sm:px-6 space-y-3">
          {/* Sub-view Switcher matching the PDF's cascading table sets */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2.5">
            {(
              [
                { id: 'standard', label: 'ስታንዳርድ አፈጻጸም ቅጽ' },
                { id: 'office-cascade', label: 'የጽ/ቤቱ ካስኬዲንግ ዕቅድ (ዓመታዊ/ሩብ/ወር)' },
                { id: 'specialists-cascade', label: 'የባለሙያዎች ካስኬዲንግ (ዓመታዊ–ዕለታዊ)' },
                { id: 'intake-cascade', label: 'የመረጃ ቅበላ ባለሙያ (ግብ 2)' },
              ] as { id: CascadeSheetTab; label: string }[]
            ).map((tab) => {
              const active = sheetTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSheetTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0E3A53] text-white shadow-xs'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {sheetTab === 'standard' && (
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="sheet-specialist"
                    className="text-xs font-medium text-slate-600 whitespace-nowrap"
                  >
                    የፈጻሚ ምርጫ፡
                  </label>
                  {isLeader ? (
                    <select
                      id="sheet-specialist"
                      value={specialistScope}
                      onChange={(e) =>
                        setLeaderSpecialistScope(e.target.value as 'all' | SpecialistId)
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                    >
                      <option value="all">አጠቃላይ ወረዳ 02 (ሁሉም ባለሙያዎች)</option>
                      {cascadingSpecialists.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.codeLabel}
                          {s.fullName.trim() ? ` — ${s.fullName}` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div
                      id="sheet-specialist"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      {selectedSpecialist?.codeLabel}
                      {selectedSpecialist?.fullName.trim()
                        ? ` — ${selectedSpecialist.fullName}`
                        : ''}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="sheet-period"
                    className="text-xs font-medium text-slate-600 whitespace-nowrap"
                  >
                    የጊዜ ወሰን፡
                  </label>
                  <select
                    id="sheet-period"
                    value={periodScope}
                    onChange={(e) =>
                      setPeriodScope(
                        e.target.value as 'annual' | QuarterId | EthiopianMonthId
                      )
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                  >
                    <option value="annual">
                      ዓመታዊ ዕቅድ ({officeSettings.fiscalYear} ዓ/ም)
                    </option>
                    <optgroup label="ሩብ አመታት">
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
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-600 shrink-0">
                <span>
                  <span className="font-sans text-slate-500">ዓመታዊ ዕቅድ: </span>
                  <strong className="text-slate-900">
                    {annualAssignedTotal.toLocaleString()}
                  </strong>
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>
                  <span className="font-sans text-slate-500">ኢላማ ({periodLabel}): </span>
                  <strong className="text-[#0E3A53]">
                    {totalTargetAll.toLocaleString()}
                  </strong>
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>
                  <span className="font-sans text-slate-500">ክንውን: </span>
                  <strong className="text-emerald-700">
                    {totalAchievedAll.toLocaleString()} ({overallPct}%)
                  </strong>
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =================================================================== */}
      {/* TAB 1: STANDARD CASCADING PERFORMANCE SHEET (Goal/Objective PDF Layout) */}
      {/* =================================================================== */}
      {sheetTab === 'standard' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-full">
          {/* Official CRRSA Document Header */}
          <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
            <div className="hidden print:flex items-center justify-between gap-4 pb-3 border-b border-slate-300">
              <div className="flex items-center gap-3.5">
                <CrrsaLogo className="w-11 h-11 shrink-0" />
                <div>
                  <h2 className="text-base font-extrabold text-[#0E3A53]">
                    {officeSettings.officeName} የ{officeSettings.fiscalYear} ዓ/ም የፈጻሚዎች ካስኬዲንግ ቅጽ
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    CRRSA የሲቪል ምዝገባ እና የነዋሪነት አገልግሎት ኤጀንሲ · {officeSettings.teamName} · {periodLabel}
                  </p>
                </div>
              </div>

              <div className="text-right font-mono tabular-nums text-xs space-y-0.5">
                <div className="text-slate-600">
                  የተሰጠ ዓመታዊ ዕቅድ:{' '}
                  <strong className="text-slate-900">
                    {annualAssignedTotal.toLocaleString()}
                  </strong>
                </div>
                <div className="text-slate-700">
                  ኢላማ ({periodLabel}):{' '}
                  <strong className="text-[#0E3A53]">
                    {totalTargetAll.toLocaleString()}
                  </strong>
                </div>
                <div className="text-sm font-bold text-[#0E3A53]">
                  ክንውን: {totalAchievedAll.toLocaleString()} ({overallPct}%)
                </div>
              </div>
            </div>

            {/* Role & Performer Name Bar */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700 whitespace-nowrap">
                  የስራ መደብ መጠሪያ፡-
                </span>
                <span className="text-slate-900">{civilRoleHeaderLabel}</span>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="inline-performer-name"
                  className="font-semibold text-slate-700 whitespace-nowrap"
                >
                  የፈጻሚው ስም፡-
                </label>
                {selectedSpecialist ? (
                  isLeader ? (
                    <input
                      id="inline-performer-name"
                      type="text"
                      placeholder="የባለሙያውን ሙሉ ስም እዚህ ያስገቡ..."
                      value={selectedSpecialist.fullName}
                      onChange={(e) =>
                        onUpdateSpecialistName(selectedSpecialist.id, e.target.value)
                      }
                      className="flex-1 border-b border-slate-300 bg-transparent px-2 py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
                    />
                  ) : (
                    <span className="text-slate-900 font-medium">
                      {selectedSpecialist.fullName.trim()
                        ? selectedSpecialist.fullName
                        : selectedSpecialist.codeLabel}
                    </span>
                  )
                ) : (
                  <span className="text-slate-600">
                    {cascadingSpecialists
                      .map((s) =>
                        s.fullName.trim() ? `${s.codeLabel}: ${s.fullName}` : s.codeLabel
                      )
                      .join(' · ')}
                  </span>
                )}
              </div>
            </div>

            {/* Assigned Annual Plan Alignment Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                <div className="text-slate-500">የተሰጠ ዓመታዊ ዕቅድ</div>
                <div className="font-mono tabular-nums font-bold text-slate-900 text-sm mt-0.5">
                  {annualAssignedTotal.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                <div className="text-slate-500">የካስኬዲንግ ኢላማ ({periodLabel})</div>
                <div className="font-mono tabular-nums font-bold text-[#0E3A53] text-sm mt-0.5">
                  {totalTargetAll.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                <div className="text-slate-500">የተመዘገበ ክንውን</div>
                <div className="font-mono tabular-nums font-bold text-emerald-700 text-sm mt-0.5">
                  {totalAchievedAll.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                <div className="text-slate-500">ቀሪ / አፈጻጸም</div>
                <div className="font-mono tabular-nums font-bold text-slate-800 text-sm mt-0.5">
                  {Math.max(0, totalTargetAll - totalAchievedAll).toLocaleString()} (
                  {overallPct}%)
                </div>
              </div>
            </div>
          </div>

          {/* Standard Cascading Tables */}
          <div className="space-y-6 p-4 sm:p-5 bg-slate-50/40 print:p-0 print:bg-white">
            {standardSections.map((sectionItem) => {
              const civilOnlyRows = sectionItem.rows.filter((r) => !r.isDataIntakeRow);
              const secTarget = (sectionItem.isPureIntake
                ? sectionItem.rows
                : civilOnlyRows
              ).reduce((s, r) => s + r.target, 0);
              const secAchieved = (sectionItem.isPureIntake
                ? sectionItem.rows
                : civilOnlyRows
              ).reduce((s, r) => s + r.achieved, 0);
              const secPct =
                secTarget > 0
                  ? Math.round((secAchieved / secTarget) * 1000) / 10
                  : secAchieved > 0
                    ? 100
                    : 0;

              return (
                <div
                  key={sectionItem.key}
                  ref={(el) => {
                    tableSectionRefs.current[sectionItem.key] = el;
                  }}
                  className="crrsa-individual-card bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs"
                >
                  {/* Individual Table Print-Only Official Header */}
                  <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-800 bg-white">
                    <div className="flex items-center gap-3.5">
                      <CrrsaLogo className="w-11 h-11 shrink-0" />
                      <div>
                        <h2 className="text-base font-extrabold text-[#0E3A53]">
                          {officeSettings.officeName} የ{officeSettings.fiscalYear} ዓ/ም የፈጻሚዎች ካስኬዲንግ ቅጽ
                        </h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {officeSettings.teamName} · {periodLabel} · {civilRoleHeaderLabel}
                        </p>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums text-xs space-y-0.5">
                      <div className="text-slate-700 font-bold">{sectionItem.title}</div>
                      {!sectionItem.isPureIntake && (
                        <div className="text-[#0E3A53] font-bold">
                          ኢላማ: {secTarget.toLocaleString()} · ክንውን:{' '}
                          {secAchieved.toLocaleString()} ({secPct}%)
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#0E3A53]">
                        {sectionItem.title}
                      </h3>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {sectionItem.subtitle}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                      {!sectionItem.isPureIntake ? (
                        <>
                          <span className="text-slate-700">
                            ኢላማ:{' '}
                            <strong className="text-slate-900">
                              {secTarget.toLocaleString()}
                            </strong>
                          </span>
                          <span className="text-[#0E3A53]">
                            ክንውን: <strong>{secAchieved.toLocaleString()}</strong>
                          </span>
                          <span className="text-slate-800 font-bold">({secPct}%)</span>
                        </>
                      ) : (
                        <span className="text-[#0E3A53] font-sans font-semibold">
                          መረጃ ቅበላ (40%) · ማጣራት (30%) · ማደራጀት (30%)
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          triggerSectionPrint(
                            tableSectionRefs.current[sectionItem.key],
                            `CRRSA_ወረዳ02_ካስኪዲንግ_${sectionItem.key}_${specialistScope}_${periodScope}`,
                            setPrintFallback
                          )
                        }
                        className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white font-sans text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs"
                      >
                        <Printer className="w-3.5 h-3.5 shrink-0" />
                        <span>ሰንጠረዡን አትም / Print</span>
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse border border-slate-900">
                      <thead>
                        <tr className="bg-[#0E3A53] text-white border-b border-slate-950 text-[12px] font-extrabold tracking-wide print:bg-slate-200 print:text-slate-900">
                          <th
                            rowSpan={2}
                            className="py-2.5 px-2.5 border border-slate-900 min-w-[155px]"
                          >
                            ግብ
                          </th>
                          <th
                            rowSpan={2}
                            className="py-2.5 px-2.5 border border-slate-900 min-w-[175px]"
                          >
                            ዓላማ
                          </th>
                          <th
                            rowSpan={2}
                            className="py-2.5 px-2.5 border border-slate-900 min-w-[185px]"
                          >
                            ንዑስ ተግባር
                          </th>
                          <th
                            rowSpan={2}
                            className="py-2.5 px-2.5 border border-slate-900 text-right w-16"
                          >
                            ክብደት (%)
                          </th>
                          <th
                            rowSpan={2}
                            className="py-2.5 px-2.5 border border-slate-900 text-right w-24"
                          >
                            እቅድ (መጠን)
                          </th>
                          <th
                            colSpan={5}
                            className="py-2 px-2.5 border border-slate-900 text-center bg-[#164b68] print:bg-slate-100"
                          >
                            ከስታንዳርድ አንጻር የተግባራት አፈጻጸም
                          </th>
                          <th
                            rowSpan={2}
                            className="py-2.5 px-2.5 border border-slate-900 min-w-[125px]"
                          >
                            ምርመራ
                          </th>
                        </tr>
                        <tr className="bg-[#1e5c7d] text-white border-b-2 border-slate-950 text-[11px] font-bold print:bg-slate-100 print:text-slate-900">
                          <th className="py-2 px-2.5 border border-slate-900 text-right">
                            መጠን (ክንውን)
                          </th>
                          <th className="py-2 px-2.5 border border-slate-900 text-right">
                            አፈጻጸም
                          </th>
                          <th className="py-2 px-2.5 border border-slate-900 text-right">
                            ጊዜ
                          </th>
                          <th className="py-2 px-2.5 border border-slate-900 text-right">
                            ጥራት
                          </th>
                          <th className="py-2 px-2.5 border border-slate-900">
                            የተግባሩ ሁኔታ
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-900">
                        {sectionItem.goals.map((goal) => {
                          const totalGoalRowSpan = goal.allRows.length;
                          let renderedGoalCell = false;

                          return (
                            <Fragment key={`${sectionItem.key}-g-${goal.goalNumber}`}>
                              {goal.objectives.map((obj) => {
                                const objRowSpan = obj.rows.length;
                                return obj.rows.map((row, rIdx) => {
                                  const isFirstGoalRow = !renderedGoalCell;
                                  if (isFirstGoalRow) renderedGoalCell = true;
                                  const isFirstObjRow = rIdx === 0;
                                  const rowCatStyle = row.task.eventCategory
                                    ? EVENT_CATEGORY_CELL_STYLES[row.task.eventCategory]
                                    : null;
                                  const timeDisplay =
                                    row.task.standardTimeLabel ??
                                    `${row.task.standardTimeHours} ሰዓት`;

                                  return (
                                    <tr
                                      key={row.task.id}
                                      className={`${
                                        row.isDataIntakeRow
                                          ? 'bg-slate-50/70 hover:bg-slate-100/70'
                                          : rowCatStyle
                                            ? `${rowCatStyle.subCellBg} ${rowCatStyle.rowHover}`
                                            : 'hover:bg-slate-50/80'
                                      } transition-colors`}
                                    >
                                      {isFirstGoalRow && (
                                        <td
                                          rowSpan={totalGoalRowSpan}
                                          className="py-2.5 px-3 border border-slate-900 bg-slate-50 font-bold text-slate-900 align-middle"
                                        >
                                          <div className="text-[#0E3A53]">
                                            ግብ {goal.goalNumber}.
                                          </div>
                                          <div className="mt-0.5 text-[11px] font-semibold leading-snug text-slate-800">
                                            {goal.goalLabel}
                                          </div>
                                        </td>
                                      )}

                                      {isFirstObjRow && (
                                        <td
                                          rowSpan={objRowSpan}
                                          className="py-2.5 px-3 border border-slate-900 bg-white font-semibold text-slate-900 align-middle"
                                        >
                                          <div className="text-[11px] font-bold text-[#0E3A53]">
                                            ዓላማ {obj.objectiveNumber}.
                                          </div>
                                          <div className="mt-0.5 text-[11px] leading-snug text-slate-800">
                                            {obj.objectiveLabel}
                                          </div>
                                        </td>
                                      )}

                                      <td
                                        className={`py-2 px-2.5 border border-slate-900 font-medium text-slate-900 ${
                                          rowCatStyle ? rowCatStyle.cellBg : ''
                                        }`}
                                      >
                                        <span className="inline-flex items-center gap-1.5">
                                          {rowCatStyle && (
                                            <span
                                              className={`w-2 h-2 rounded-xs shrink-0 ${rowCatStyle.swatchBg}`}
                                              aria-hidden="true"
                                            />
                                          )}
                                          <span>
                                            {row.isDataIntakeRow
                                              ? `${row.displayId} ${row.task.subTaskLabel}`
                                              : row.task.subTaskLabel}
                                          </span>
                                        </span>
                                      </td>

                                      <td className="py-2 px-2.5 border border-slate-900 text-right font-mono tabular-nums font-semibold text-slate-800">
                                        {row.dynamicWeight}%
                                      </td>

                                      <td className="py-2 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-slate-900">
                                        {row.isDataIntakeRow ? (
                                          <div>
                                            <div className="font-bold text-[#0E3A53]">
                                              100%
                                            </div>
                                            {row.target > 0 && (
                                              <div className="text-[10px] text-slate-500">
                                                ({row.target.toLocaleString()} መረጃ)
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          row.target.toLocaleString()
                                        )}
                                      </td>

                                      <td className="py-2 px-2.5 border border-slate-900 text-right font-mono tabular-nums font-semibold text-[#0E3A53]">
                                        {row.achieved.toLocaleString()}
                                      </td>

                                      <td className="py-2 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-slate-800">
                                        {row.target === 0 && row.achieved === 0
                                          ? '—'
                                          : `${row.pct}%`}
                                      </td>

                                      <td className="py-2 px-2.5 border border-slate-900 text-right text-slate-800 whitespace-nowrap">
                                        <div>{timeDisplay}</div>
                                        {row.achieved > 0 && (
                                          <div className="text-[10px] font-mono text-slate-500">
                                            ({row.avgMinutes} ደቂቃ/አገ.)
                                          </div>
                                        )}
                                      </td>

                                      <td className="py-2 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                                        {row.avgQuality}%
                                      </td>

                                      <td className="py-1.5 px-2 border border-slate-900">
                                        {isLeader ? (
                                          <select
                                            aria-label={`${row.task.subTaskLabel} ሁኔታ`}
                                            value={row.status}
                                            onChange={(e) =>
                                              onUpdateStandardMeta(
                                                specialistScope,
                                                row.task.id,
                                                {
                                                  status: e.target
                                                    .value as TaskExecutionStatus,
                                                }
                                              )
                                            }
                                            className="w-full rounded border border-transparent hover:border-slate-400 focus:border-[#0E3A53] bg-transparent px-1 py-1 text-xs text-slate-900 focus:outline-none"
                                          >
                                            <option value="ተካፋይ">ተካፋይ</option>
                                            <option value="ዋና ፈጻሚ">ዋና ፈጻሚ</option>
                                            <option value="ተጠናቋል">ተጠናቋል</option>
                                            <option value="በሂደት ላይ">በሂደት ላይ</option>
                                          </select>
                                        ) : (
                                          <span className="px-1 py-1 text-xs text-slate-800">
                                            {row.status}
                                          </span>
                                        )}
                                      </td>

                                      <td className="py-1.5 px-2 border border-slate-900">
                                        <input
                                          type="text"
                                          aria-label={`${row.task.subTaskLabel} ምርመራ`}
                                          placeholder="ምርመራ..."
                                          value={row.remarks}
                                          onChange={(e) =>
                                            onUpdateStandardMeta(
                                              specialistScope,
                                              row.task.id,
                                              {
                                                remarks: e.target.value,
                                              }
                                            )
                                          }
                                          className="w-full rounded border border-transparent hover:border-slate-400 focus:border-[#0E3A53] bg-transparent px-1 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                                        />
                                      </td>
                                    </tr>
                                  );
                                });
                              })}
                            </Fragment>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-200/75 border-t-2 border-slate-900 font-bold text-slate-900">
                          <td colSpan={3} className="py-3 px-4 border border-slate-900">
                            ጠቅላላ ድምር ({periodLabel})
                          </td>
                          <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                            {sectionItem.totalWeightDisplay}%
                          </td>
                          <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                            {sectionItem.isPureIntake
                              ? '100%'
                              : sectionItem.hasIntake
                                ? `${secTarget.toLocaleString()} (+100% መረጃ)`
                                : secTarget.toLocaleString()}
                          </td>
                          <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                            {secAchieved.toLocaleString()}
                          </td>
                          <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums">
                            {secTarget === 0 && secAchieved === 0 ? '—' : `${secPct}%`}
                          </td>
                          <td className="py-3 px-2.5 border border-slate-900 text-right whitespace-nowrap">
                            8 ሰዓት
                          </td>
                          <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums">
                            100%
                          </td>
                          <td className="py-3 px-2.5 border border-slate-900 text-center">
                            —
                          </td>
                          <td className="py-3 px-2.5 border border-slate-900 text-xs font-medium text-slate-800">
                            ቀሪ: {Math.max(0, secTarget - secAchieved).toLocaleString()}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Optional drilldown by 5 events for Data Intake & Supply */}
                  {sectionItem.hasIntake && intakeDetailGroupedGoals.length > 0 && (
                    <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 no-print">
                      <button
                        type="button"
                        onClick={() => setShowIntakeDetailBreakdown((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E3A53] hover:underline"
                      >
                        {showIntakeDetailBreakdown ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {showIntakeDetailBreakdown
                            ? 'በ5ቱ ኩነቶች የተዘረዘረ የመረጃ ቅበላ ሰንጠረዥን ደብቅ'
                            : 'በ5ቱ ኩነቶች የተዘረዘረ የመረጃ ቅበላ ሰንጠረዥ አሳይ'}
                        </span>
                      </button>

                      {showIntakeDetailBreakdown && (
                        <div className="mt-3 overflow-x-auto bg-white border border-slate-300 rounded-lg">
                          <table className="w-full text-xs text-left border-collapse border border-slate-800">
                            <thead>
                              <tr className="bg-slate-200 text-slate-900 font-bold">
                                <th className="py-2 px-2.5 border border-slate-800">
                                  ተ.ቁ
                                </th>
                                <th className="py-2 px-2.5 border border-slate-800">
                                  ዝርዝር የመረጃ ቅበላ ተግባር
                                </th>
                                <th className="py-2 px-2.5 border border-slate-800 text-right">
                                  ኢላማ
                                </th>
                                <th className="py-2 px-2.5 border border-slate-800 text-right">
                                  ክንውን
                                </th>
                                <th className="py-2 px-2.5 border border-slate-800 text-right">
                                  አፈጻጸም
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {intakeDetailGroupedGoals.flatMap((g) =>
                                g.rows.map((r) => (
                                  <tr key={r.task.id} className="hover:bg-slate-50">
                                    <td className="py-1.5 px-2.5 border border-slate-800 font-mono">
                                      {r.displayId}
                                    </td>
                                    <td className="py-1.5 px-2.5 border border-slate-800">
                                      {r.task.subTaskLabel}
                                    </td>
                                    <td className="py-1.5 px-2.5 border border-slate-800 text-right font-mono tabular-nums">
                                      {r.target.toLocaleString()}
                                    </td>
                                    <td className="py-1.5 px-2.5 border border-slate-800 text-right font-mono tabular-nums font-semibold text-[#0E3A53]">
                                      {r.achieved.toLocaleString()}
                                    </td>
                                    <td className="py-1.5 px-2.5 border border-slate-800 text-right font-mono tabular-nums">
                                      {r.target === 0 && r.achieved === 0
                                        ? '—'
                                        : `${r.pct}%`}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  <PrintSignatureFooter
                    leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
                    middleTitle="የፈጻሚው ስም እና ፊርማ"
                    teamLeaderName={officeSettings.teamLeaderName}
                    specialistName={
                      selectedSpecialist
                        ? selectedSpecialist.fullName.trim()
                          ? `${selectedSpecialist.fullName} (${selectedSpecialist.codeLabel})`
                          : selectedSpecialist.codeLabel
                        : ''
                    }
                    className="hidden crrsa-card-print-only-grid"
                  />
                </div>
              );
            })}
          </div>

          <PrintSignatureFooter
            leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
            middleTitle="የፈጻሚው ስም እና ፊርማ"
            teamLeaderName={officeSettings.teamLeaderName}
            specialistName={
              selectedSpecialist
                ? selectedSpecialist.fullName.trim()
                  ? `${selectedSpecialist.fullName} (${selectedSpecialist.codeLabel})`
                  : selectedSpecialist.codeLabel
                : ''
            }
          />
        </section>
      )}

      {/* =================================================================== */}
      {/* TAB 2: OFFICE CASCADING PLAN TABLES (PDF Pages 5, 6, 7)             */}
      {/* =================================================================== */}
      {sheetTab === 'office-cascade' && (
        <div className="space-y-6">
          {/* Card 1: Office Annual + Quarterly Cascading Plan (PDF Pages 5 & 6) */}
          <div
            ref={(el) => {
              tableSectionRefs.current['office-annual-quarter'] = el;
            }}
            className="crrsa-individual-card bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs"
          >
            <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-800 bg-white">
              <div className="flex items-center gap-3.5">
                <CrrsaLogo className="w-11 h-11 shrink-0" />
                <div>
                  <h2 className="text-base font-extrabold text-[#0E3A53]">
                    {officeSettings.officeName} የ{officeSettings.fiscalYear} ዓ/ም ዓመታዊ እና የሩብ ዓመት ካስኬዲንግ ዕቅድ
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {officeSettings.teamName} · ግብ 1 እና ግብ 2 ጠቅላላ ዕቅድ
                  </p>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums text-xs font-bold text-[#0E3A53]">
                ጠቅላላ ዕቅድ: {officeCascadeTotals.annual.toLocaleString()} (+100% መረጃ)
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#0E3A53]">
                  1. የጽ/ቤቱ ዓመታዊ እና የሩብ ዓመት ካስኬዲንግ ዕቅድ (ግብ 1 እና ግብ 2)
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  የ{officeSettings.fiscalYear} ዓ/ም ወረዳ 02 የኩነት ቡድን ዓመታዊ እና የ4ቱም ሩብ አመታት ካስኬድ ዕቅድ
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerSectionPrint(
                    tableSectionRefs.current['office-annual-quarter'],
                    `CRRSA_ወረዳ02_የጽቤቱ_ዓመታዊ_ሩብ_ካስኪዲንግ_${officeSettings.fiscalYear}`,
                    setPrintFallback
                  )
                }
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white font-sans text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs self-start sm:self-auto"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>ሰንጠረዡን አትም / Print</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse border border-slate-900">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 text-[12px] font-extrabold print:bg-slate-200 print:text-slate-900">
                    <th className="py-2.5 px-2.5 border border-slate-900 text-center w-12">
                      ተ.ቁ
                    </th>
                    <th className="py-2.5 px-3 border border-slate-900 min-w-[165px]">
                      ግብ
                    </th>
                    <th className="py-2.5 px-3 border border-slate-900 min-w-[180px]">
                      ዓላማ
                    </th>
                    <th className="py-2.5 px-3 border border-slate-900 min-w-[185px]">
                      ንዑስ ተግባር
                    </th>
                    <th className="py-2.5 px-2.5 border border-slate-900 text-right w-20">
                      ክብደት (%)
                    </th>
                    <th className="py-2.5 px-2.5 border border-slate-900 text-center w-16">
                      መነሻ
                    </th>
                    <th className="py-2.5 px-2.5 border border-slate-900 text-right w-24">
                      ዓመታዊ ዕቅድ
                    </th>
                    {QUARTERS.map((q) => (
                      <th
                        key={q.id}
                        className="py-2.5 px-2.5 border border-slate-900 text-right whitespace-nowrap"
                      >
                        {q.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {officeGoalGroups.map((goal) => {
                    const goalRowSpan = goal.allRows.length;
                    let renderedGoal = false;

                    return (
                      <Fragment key={`off-g-${goal.goalNumber}`}>
                        {goal.objectives.map((obj) => {
                          const objSpan = obj.rows.length;
                          return obj.rows.map((r, rIdx) => {
                            const isFirstGoal = !renderedGoal;
                            if (isFirstGoal) renderedGoal = true;
                            const isFirstObj = rIdx === 0;
                            const catStyle = r.task.eventCategory
                              ? EVENT_CATEGORY_CELL_STYLES[r.task.eventCategory]
                              : null;

                            return (
                              <tr
                                key={`off-${r.task.id}`}
                                className={
                                  r.isIntake
                                    ? 'bg-slate-50/75'
                                    : catStyle
                                      ? `${catStyle.subCellBg} ${catStyle.rowHover}`
                                      : ''
                                }
                              >
                                {isFirstGoal && (
                                  <td
                                    rowSpan={goalRowSpan}
                                    className="py-2.5 px-2.5 border border-slate-900 text-center font-mono font-bold text-slate-900 bg-slate-50 align-middle"
                                  >
                                    {goal.goalNumber}
                                  </td>
                                )}
                                {isFirstGoal && (
                                  <td
                                    rowSpan={goalRowSpan}
                                    className="py-2.5 px-3 border border-slate-900 bg-slate-50 font-bold text-slate-900 align-middle"
                                  >
                                    <div className="text-[#0E3A53]">
                                      ግብ {goal.goalNumber}.
                                    </div>
                                    <div className="mt-0.5 text-[11px] font-semibold leading-snug">
                                      {goal.goalLabel}
                                    </div>
                                  </td>
                                )}
                                {isFirstObj && (
                                  <td
                                    rowSpan={objSpan}
                                    className="py-2.5 px-3 border border-slate-900 bg-white font-semibold text-slate-900 align-middle"
                                  >
                                    <div className="text-[11px] font-bold text-[#0E3A53]">
                                      ዓላማ {obj.objectiveNumber}.
                                    </div>
                                    <div className="mt-0.5 text-[11px] leading-snug">
                                      {obj.objectiveLabel}
                                    </div>
                                  </td>
                                )}
                                <td
                                  className={`py-2 px-3 border border-slate-900 font-medium text-slate-900 ${
                                    catStyle ? catStyle.cellBg : ''
                                  }`}
                                >
                                  {r.isIntake
                                    ? `${r.displayId} ${r.task.subTaskLabel}`
                                    : r.task.subTaskLabel}
                                </td>
                                <td className="py-2 px-2.5 border border-slate-900 text-right font-mono tabular-nums font-semibold">
                                  {r.woredaWeight}%
                                </td>
                                <td className="py-2 px-2.5 border border-slate-900 text-center text-slate-500">
                                  -
                                </td>
                                <td className="py-2 px-2.5 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                                  {r.isIntake ? '100%' : r.annual.toLocaleString()}
                                </td>
                                {QUARTERS.map((q) => (
                                  <td
                                    key={q.id}
                                    className="py-2 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-slate-800"
                                  >
                                    {r.isIntake
                                      ? '100%'
                                      : r.quarterVals[q.id].toLocaleString()}
                                  </td>
                                ))}
                              </tr>
                            );
                          });
                        })}
                      </Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200/80 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td colSpan={4} className="py-3 px-4 border border-slate-900">
                      ጠቅላላ ድምር
                    </td>
                    <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                      {officeCascadeTotals.weight}%
                    </td>
                    <td className="py-3 px-2.5 border border-slate-900 text-center text-slate-600">
                      -
                    </td>
                    <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                      {officeCascadeTotals.annual.toLocaleString()} (+100% መረጃ)
                    </td>
                    {QUARTERS.map((q) => (
                      <td
                        key={q.id}
                        className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]"
                      >
                        {officeCascadeTotals.q[q.id].toLocaleString()}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>

            <PrintSignatureFooter
              leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
              middleTitle="የቡድን መሪ ስም እና ፊርማ"
              teamLeaderName={officeSettings.teamLeaderName}
              className="hidden crrsa-card-print-only-grid"
            />
          </div>

          {/* Card 2: Office Quarterly & 12-Month Breakdown (PDF Page 7) */}
          <div
            ref={(el) => {
              tableSectionRefs.current['office-12months'] = el;
            }}
            className="crrsa-individual-card bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs"
          >
            <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-800 bg-white">
              <div className="flex items-center gap-3.5">
                <CrrsaLogo className="w-11 h-11 shrink-0" />
                <div>
                  <h2 className="text-base font-extrabold text-[#0E3A53]">
                    {officeSettings.officeName} የ{officeSettings.fiscalYear} ዓ/ም የሩብ ዓመት እና የ12ቱም ወራት ዝርዝር ዕቅድ
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">{officeSettings.teamName}</p>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums text-xs font-bold text-[#0E3A53]">
                ጠቅላላ: {officeCascadeTotals.annual.toLocaleString()}
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#0E3A53]">
                  2. የጽ/ቤቱ የሩብ ዓመት እና የ12ቱም ወራት ዝርዝር ዕቅድ
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  ከሐምሌ እስከ ሰኔ በየወሩ እና በየሩብ አመቱ የተከፋፈለ የወረዳ 02 ዝርዝር ዕቅድ
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerSectionPrint(
                    tableSectionRefs.current['office-12months'],
                    `CRRSA_ወረዳ02_የጽቤቱ_12ወራት_ካስኪዲንግ_${officeSettings.fiscalYear}`,
                    setPrintFallback
                  )
                }
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white font-sans text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs self-start sm:self-auto"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>ሰንጠረዡን አትም / Print</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-left border-collapse border border-slate-900">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 font-extrabold print:bg-slate-200 print:text-slate-900">
                    <th className="py-2 px-2.5 border border-slate-900 min-w-[110px]">
                      ግብ / ዓላማ
                    </th>
                    <th className="py-2 px-2.5 border border-slate-900 min-w-[175px]">
                      ንዑስ ተግባር
                    </th>
                    {QUARTERS.map((q) => (
                      <Fragment key={q.id}>
                        <th className="py-2 px-2 border border-slate-900 text-right bg-[#164b68] whitespace-nowrap print:bg-slate-200">
                          {q.label}
                        </th>
                        {q.months.map((mId) => {
                          const mName =
                            ETHIOPIAN_MONTHS.find((item) => item.id === mId)?.name ?? mId;
                          return (
                            <th
                              key={mId}
                              className="py-2 px-1.5 border border-slate-900 text-right whitespace-nowrap"
                            >
                              {mName}
                            </th>
                          );
                        })}
                      </Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {officeGoalGroups.flatMap((goal) =>
                    goal.objectives.flatMap((obj) =>
                      obj.rows.map((r, rIdx) => {
                        const catStyle = r.task.eventCategory
                          ? EVENT_CATEGORY_CELL_STYLES[r.task.eventCategory]
                          : null;
                        return (
                          <tr
                            key={`off-12m-${r.task.id}`}
                            className={
                              r.isIntake
                                ? 'bg-slate-50/75'
                                : catStyle
                                  ? `${catStyle.subCellBg} ${catStyle.rowHover}`
                                  : ''
                            }
                          >
                            {rIdx === 0 && (
                              <td
                                rowSpan={obj.rows.length}
                                className="py-2 px-2.5 border border-slate-900 bg-slate-50 font-bold text-[#0E3A53] align-middle whitespace-nowrap"
                              >
                                ግብ {goal.goalNumber} / ዓላማ {obj.objectiveNumber}
                              </td>
                            )}
                            <td
                              className={`py-1.5 px-2.5 border border-slate-900 font-medium text-slate-900 ${
                                catStyle ? catStyle.cellBg : ''
                              }`}
                            >
                              {r.isIntake
                                ? `${r.displayId} ${r.task.subTaskLabel}`
                                : r.task.subTaskLabel}
                            </td>
                            {QUARTERS.map((q) => (
                              <Fragment key={q.id}>
                                <td className="py-1.5 px-2 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53] bg-slate-100/70">
                                  {r.isIntake
                                    ? '100%'
                                    : r.quarterVals[q.id].toLocaleString()}
                                </td>
                                {q.months.map((mId) => (
                                  <td
                                    key={mId}
                                    className="py-1.5 px-1.5 border border-slate-900 text-right font-mono tabular-nums text-slate-800"
                                  >
                                    {r.isIntake
                                      ? '100%'
                                      : r.monthVals[mId].toLocaleString()}
                                  </td>
                                ))}
                              </Fragment>
                            ))}
                          </tr>
                        );
                      })
                    )
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200/80 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td colSpan={2} className="py-2.5 px-3 border border-slate-900">
                      ጠቅላላ ድምር
                    </td>
                    {QUARTERS.map((q) => (
                      <Fragment key={q.id}>
                        <td className="py-2.5 px-2 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53] bg-slate-200">
                          {officeCascadeTotals.q[q.id].toLocaleString()}
                        </td>
                        {q.months.map((mId) => (
                          <td
                            key={mId}
                            className="py-2.5 px-1.5 border border-slate-900 text-right font-mono tabular-nums text-slate-900"
                          >
                            {officeCascadeTotals.m[mId].toLocaleString()}
                          </td>
                        ))}
                      </Fragment>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>

            <PrintSignatureFooter
              leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
              middleTitle="የቡድን መሪ ስም እና ፊርማ"
              teamLeaderName={officeSettings.teamLeaderName}
              className="hidden crrsa-card-print-only-grid"
            />
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: SPECIALISTS CASCADING TABLES (PDF Pages 8, 9, 10, 11, 12)    */}
      {/* =================================================================== */}
      {sheetTab === 'specialists-cascade' && (
        <div className="space-y-6">
          {/* Card 1: Specialists Annual Plan & Weights Goal 1 (PDF Page 8) */}
          <div
            ref={(el) => {
              tableSectionRefs.current['sp-annual'] = el;
            }}
            className="crrsa-individual-card bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs"
          >
            <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-800 bg-white">
              <div className="flex items-center gap-3.5">
                <CrrsaLogo className="w-11 h-11 shrink-0" />
                <div>
                  <h2 className="text-base font-extrabold text-[#0E3A53]">
                    {officeSettings.officeName} የባለሙያዎች ዓመታዊ ዕቅድ — ግብ 1 ({officeSettings.fiscalYear} ዓ/ም)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">{officeSettings.teamName}</p>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums text-xs font-bold text-[#0E3A53]">
                ጠቅላላ ድምር: {specialistCascadeData.grandAnnualTotal.toLocaleString()}
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#0E3A53]">
                  1. የባለሙያዎች ዓመታዊ ዕቅድ እና ክብደት — ግብ 1
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  የእያንዳንዱ ባለሙያ የክብደት (%) እና ዓመታዊ ዕቅድ ድልድል
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerSectionPrint(
                    tableSectionRefs.current['sp-annual'],
                    `CRRSA_ወረዳ02_የባለሙያዎች_ዓመታዊ_ካስኪዲንግ_${officeSettings.fiscalYear}`,
                    setPrintFallback
                  )
                }
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white font-sans text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs self-start sm:self-auto"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>ሰንጠረዡን አትም / Print</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse border border-slate-900">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b border-slate-950 font-extrabold print:bg-slate-200 print:text-slate-900">
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 min-w-[150px]">
                      ግብ 1 / ዓላማ
                    </th>
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 min-w-[180px]">
                      ንዑስ ተግባር
                    </th>
                    {orderedPdfSpecialists.map((sp) => (
                      <th
                        key={sp.id}
                        colSpan={2}
                        className="py-2 px-2.5 border border-slate-900 text-center"
                      >
                        <div>{shortSpecialistTitle(sp)}</div>
                        {sp.fullName.trim() && (
                          <div className="text-[10px] font-normal text-sky-200 print:text-slate-600">
                            {sp.fullName}
                          </div>
                        )}
                      </th>
                    ))}
                    <th rowSpan={2} className="py-2.5 px-3 border border-slate-900 text-right w-24">
                      ጠቅላላ ድምር
                    </th>
                  </tr>
                  <tr className="bg-[#1e5c7d] text-white border-b-2 border-slate-950 text-[11px] font-bold print:bg-slate-100 print:text-slate-900">
                    {orderedPdfSpecialists.map((sp) => (
                      <Fragment key={`${sp.id}-sub`}>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">
                          ክብደት
                        </th>
                        <th className="py-1.5 px-2.5 border border-slate-900 text-right">
                          ዕቅድ
                        </th>
                      </Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {specialistObjectiveGroups.map((obj) =>
                    obj.rows.map((r, rIdx) => {
                      const catStyle = r.task.eventCategory
                        ? EVENT_CATEGORY_CELL_STYLES[r.task.eventCategory]
                        : null;
                      return (
                        <tr
                          key={`sp-ann-${r.task.id}`}
                          className={
                            catStyle
                              ? `${catStyle.subCellBg} ${catStyle.rowHover}`
                              : 'hover:bg-slate-50'
                          }
                        >
                          {rIdx === 0 && (
                            <td
                              rowSpan={obj.rows.length}
                              className="py-2.5 px-3 border border-slate-900 bg-slate-50 font-semibold text-slate-900 align-middle"
                            >
                              <div className="text-[11px] font-bold text-[#0E3A53]">
                                ዓላማ {obj.objectiveNumber}.
                              </div>
                              <div className="text-[11px] leading-snug mt-0.5">
                                {obj.objectiveLabel}
                              </div>
                            </td>
                          )}
                          <td
                            className={`py-2 px-3 border border-slate-900 font-medium text-slate-900 ${
                              catStyle ? catStyle.cellBg : ''
                            }`}
                          >
                            {r.task.subTaskLabel}
                          </td>
                          {orderedPdfSpecialists.map((sp) => {
                            const d = r.bySp[sp.id];
                            return (
                              <Fragment key={`${r.task.id}-${sp.id}`}>
                                <td className="py-2 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                                  {d.weight}%
                                </td>
                                <td className="py-2 px-2.5 border border-slate-900 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {d.annual.toLocaleString()}
                                </td>
                              </Fragment>
                            );
                          })}
                          <td className="py-2 px-3 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                            {r.woredaAnnual.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200/80 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td colSpan={2} className="py-3 px-4 border border-slate-900">
                      ጠቅላላ ድምር
                    </td>
                    {orderedPdfSpecialists.map((sp) => {
                      const t = specialistCascadeData.totalsBySp[sp.id];
                      return (
                        <Fragment key={`tot-${sp.id}`}>
                          <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                            {t.weight}%
                          </td>
                          <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                            {t.annual.toLocaleString()}
                          </td>
                        </Fragment>
                      );
                    })}
                    <td className="py-3 px-3 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                      {specialistCascadeData.grandAnnualTotal.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <PrintSignatureFooter
              leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
              middleTitle="የቡድን መሪ ስም እና ፊርማ"
              teamLeaderName={officeSettings.teamLeaderName}
              className="hidden crrsa-card-print-only-grid"
            />
          </div>

          {/* Card 2: Specialists Quarterly Plan Goal 1 (PDF Page 9) */}
          <div
            ref={(el) => {
              tableSectionRefs.current['sp-quarterly'] = el;
            }}
            className="crrsa-individual-card bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs"
          >
            <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-800 bg-white">
              <div className="flex items-center gap-3.5">
                <CrrsaLogo className="w-11 h-11 shrink-0" />
                <div>
                  <h2 className="text-base font-extrabold text-[#0E3A53]">
                    {officeSettings.officeName} የባለሙያዎች የሩብ ዓመት ዕቅድ — ግብ 1 ({officeSettings.fiscalYear} ዓ/ም)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">{officeSettings.teamName}</p>
                </div>
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#0E3A53]">
                  2. የባለሙያዎች የሩብ ዓመት ዕቅድ — ግብ 1
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  የ1ኛ፣ 2ኛ፣ 3ኛ እና 4ኛ ሩብ አመታት ክፍፍል በእያንዳንዱ ባለሙያ
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerSectionPrint(
                    tableSectionRefs.current['sp-quarterly'],
                    `CRRSA_ወረዳ02_የባለሙያዎች_ሩብዓመት_ካስኪዲንግ_${officeSettings.fiscalYear}`,
                    setPrintFallback
                  )
                }
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white font-sans text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs self-start sm:self-auto"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>ሰንጠረዡን አትም / Print</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-left border-collapse border border-slate-900">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b border-slate-950 font-extrabold print:bg-slate-200 print:text-slate-900">
                    <th rowSpan={2} className="py-2 px-2.5 border border-slate-900 min-w-[125px]">
                      ግብ 1 / ዓላማ
                    </th>
                    <th rowSpan={2} className="py-2 px-2.5 border border-slate-900 min-w-[165px]">
                      ንዑስ ተግባር
                    </th>
                    {orderedPdfSpecialists.map((sp) => (
                      <th
                        key={sp.id}
                        colSpan={4}
                        className="py-2 px-2 border border-slate-900 text-center"
                      >
                        {shortSpecialistTitle(sp)}
                        {sp.fullName.trim() ? ` (${sp.fullName})` : ''}
                      </th>
                    ))}
                  </tr>
                  <tr className="bg-[#1e5c7d] text-white border-b-2 border-slate-950 font-bold print:bg-slate-100 print:text-slate-900">
                    {orderedPdfSpecialists.map((sp) =>
                      QUARTERS.map((q, idx) => (
                        <th
                          key={`${sp.id}-${q.id}`}
                          className="py-1.5 px-2 border border-slate-900 text-right whitespace-nowrap"
                        >
                          {idx + 1}ኛ ሩብ
                        </th>
                      ))
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {specialistObjectiveGroups.map((obj) =>
                    obj.rows.map((r, rIdx) => {
                      const catStyle = r.task.eventCategory
                        ? EVENT_CATEGORY_CELL_STYLES[r.task.eventCategory]
                        : null;
                      return (
                        <tr
                          key={`sp-q-${r.task.id}`}
                          className={
                            catStyle
                              ? `${catStyle.subCellBg} ${catStyle.rowHover}`
                              : 'hover:bg-slate-50'
                          }
                        >
                          {rIdx === 0 && (
                            <td
                              rowSpan={obj.rows.length}
                              className="py-2 px-2.5 border border-slate-900 bg-slate-50 font-semibold text-slate-900 align-middle"
                            >
                              <div className="font-bold text-[#0E3A53]">
                                ዓላማ {obj.objectiveNumber}.
                              </div>
                              <div className="mt-0.5 leading-snug">{obj.objectiveLabel}</div>
                            </td>
                          )}
                          <td
                            className={`py-1.5 px-2.5 border border-slate-900 font-medium text-slate-900 ${
                              catStyle ? catStyle.cellBg : ''
                            }`}
                          >
                            {r.task.subTaskLabel}
                          </td>
                          {orderedPdfSpecialists.map((sp) =>
                            QUARTERS.map((q) => (
                              <td
                                key={`${r.task.id}-${sp.id}-${q.id}`}
                                className="py-1.5 px-2 border border-slate-900 text-right font-mono tabular-nums text-slate-800"
                              >
                                {r.bySp[sp.id].q[q.id].toLocaleString()}
                              </td>
                            ))
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200/80 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td colSpan={2} className="py-2.5 px-3 border border-slate-900">
                      ጠቅላላ ድምር
                    </td>
                    {orderedPdfSpecialists.map((sp) =>
                      QUARTERS.map((q) => (
                        <td
                          key={`sp-q-tot-${sp.id}-${q.id}`}
                          className="py-2.5 px-2 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]"
                        >
                          {specialistCascadeData.totalsBySp[sp.id].q[q.id].toLocaleString()}
                        </td>
                      ))
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>

            <PrintSignatureFooter
              leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
              middleTitle="የቡድን መሪ ስም እና ፊርማ"
              teamLeaderName={officeSettings.teamLeaderName}
              className="hidden crrsa-card-print-only-grid"
            />
          </div>

          {/* Card 3: Specialists 12-Month Detailed Plan (PDF Page 10) */}
          <div
            ref={(el) => {
              tableSectionRefs.current['sp-12months'] = el;
            }}
            className="crrsa-individual-card bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs"
          >
            <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-800 bg-white">
              <div className="flex items-center gap-3.5">
                <CrrsaLogo className="w-11 h-11 shrink-0" />
                <div>
                  <h2 className="text-base font-extrabold text-[#0E3A53]">
                    {officeSettings.officeName} የባለሙያዎች የ12ቱም ወራት ዝርዝር ዕቅድ — ግብ 1 ({officeSettings.fiscalYear} ዓ/ም)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">{officeSettings.teamName}</p>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums text-xs font-bold text-[#0E3A53]">
                ድምር: {specialistCascadeData.grandAnnualTotal.toLocaleString()}
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#0E3A53]">
                  3. የባለሙያዎች የ12ቱም ወራት ዝርዝር ዕቅድ — ግብ 1
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  በእያንዳንዱ ንዑስ ተግባር ስር የባለሙያዎች ወርሃዊ ዝርዝር ዕቅድ (ሐምሌ – ሰኔ)
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerSectionPrint(
                    tableSectionRefs.current['sp-12months'],
                    `CRRSA_ወረዳ02_የባለሙያዎች_12ወራት_ካስኪዲንግ_${officeSettings.fiscalYear}`,
                    setPrintFallback
                  )
                }
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white font-sans text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs self-start sm:self-auto"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>ሰንጠረዡን አትም / Print</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-left border-collapse border border-slate-900">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 font-extrabold print:bg-slate-200 print:text-slate-900">
                    <th className="py-2 px-2.5 border border-slate-900 min-w-[115px]">
                      ግብ 1 / ዓላማ
                    </th>
                    <th className="py-2 px-2.5 border border-slate-900 min-w-[140px]">
                      ንዑስ ተግባር
                    </th>
                    <th className="py-2 px-2.5 border border-slate-900 min-w-[95px]">
                      ባለሙያ
                    </th>
                    {ETHIOPIAN_MONTHS.map((m) => (
                      <th
                        key={m.id}
                        className="py-2 px-1.5 border border-slate-900 text-right whitespace-nowrap"
                      >
                        {m.name}
                      </th>
                    ))}
                    <th className="py-2 px-2.5 border border-slate-900 text-right">ድምር</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {specialistObjectiveGroups.map((obj) => {
                    const objActiveEntries = obj.rows.map((r) => {
                      const activeSps = orderedPdfSpecialists.filter(
                        (sp) => r.bySp[sp.id].annual > 0
                      );
                      return {
                        row: r,
                        sps: activeSps.length > 0 ? activeSps : orderedPdfSpecialists.slice(0, 1),
                      };
                    });
                    const objTotalSpan = objActiveEntries.reduce(
                      (s, item) => s + item.sps.length,
                      0
                    );
                    let renderedObj = false;

                    return objActiveEntries.map(({ row: r, sps }) => {
                      const catStyle = r.task.eventCategory
                        ? EVENT_CATEGORY_CELL_STYLES[r.task.eventCategory]
                        : null;
                      return sps.map((sp, spIdx) => {
                        const isFirstObj = !renderedObj;
                        if (isFirstObj) renderedObj = true;
                        const isFirstTaskRow = spIdx === 0;
                        const d = r.bySp[sp.id];

                        return (
                          <tr
                            key={`sp-12m-${r.task.id}-${sp.id}`}
                            className={
                              catStyle
                                ? `${catStyle.subCellBg} ${catStyle.rowHover}`
                                : 'hover:bg-slate-50'
                            }
                          >
                            {isFirstObj && (
                              <td
                                rowSpan={objTotalSpan}
                                className="py-2 px-2.5 border border-slate-900 bg-slate-50 font-semibold text-slate-900 align-middle"
                              >
                                <div className="font-bold text-[#0E3A53]">
                                  ዓላማ {obj.objectiveNumber}.
                                </div>
                                <div className="mt-0.5 leading-snug">
                                  {obj.objectiveLabel}
                                </div>
                              </td>
                            )}
                            {isFirstTaskRow && (
                              <td
                                rowSpan={sps.length}
                                className={`py-2 px-2.5 border border-slate-900 font-semibold text-slate-900 align-middle ${
                                  catStyle ? catStyle.cellBg : ''
                                }`}
                              >
                                {r.task.subTaskLabel}
                              </td>
                            )}
                            <td className="py-1.5 px-2.5 border border-slate-900 font-medium text-slate-800 whitespace-nowrap">
                              {shortSpecialistTitle(sp)}
                            </td>
                            {ETHIOPIAN_MONTHS.map((m) => (
                              <td
                                key={m.id}
                                className="py-1.5 px-1.5 border border-slate-900 text-right font-mono tabular-nums text-slate-800"
                              >
                                {d.m[m.id].toLocaleString()}
                              </td>
                            ))}
                            <td className="py-1.5 px-2.5 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                              {d.annual.toLocaleString()}
                            </td>
                          </tr>
                        );
                      });
                    });
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200/80 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td colSpan={2} className="py-2.5 px-3 border border-slate-900">
                      ጠቅላላ የወራት ድምር
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-900 text-center">
                      ሁሉም
                    </td>
                    {ETHIOPIAN_MONTHS.map((m) => (
                      <td
                        key={m.id}
                        className="py-2.5 px-1.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]"
                      >
                        {specialistCascadeData.monthlyCombinedTotals[m.id].toLocaleString()}
                      </td>
                    ))}
                    <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                      {specialistCascadeData.grandAnnualTotal.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <PrintSignatureFooter
              leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
              middleTitle="የቡድን መሪ ስም እና ፊርማ"
              teamLeaderName={officeSettings.teamLeaderName}
              className="hidden crrsa-card-print-only-grid"
            />
          </div>

          {/* Card 4 & 5: Specialists Weekly & Daily Plans Side-by-Side or Stacked (PDF Pages 11 & 12) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Card 4: Weekly Plan (PDF Page 11) */}
            <div
              ref={(el) => {
                tableSectionRefs.current['sp-weekly'] = el;
              }}
              className="crrsa-individual-card bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs"
            >
              <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-800 bg-white">
                <div className="flex items-center gap-3.5">
                  <CrrsaLogo className="w-11 h-11 shrink-0" />
                  <div>
                    <h2 className="text-base font-extrabold text-[#0E3A53]">
                      {officeSettings.officeName} የባለሙያዎች ሳምንታዊ ዕቅድ ({officeSettings.fiscalYear} ዓ/ም)
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">{officeSettings.teamName}</p>
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0E3A53]">
                    4. የባለሙያዎች ሳምንታዊ ዕቅድ
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    ዓመታዊ እና ሳምንታዊ ኢላማ በእያንዳንዱ ባለሙያ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    triggerSectionPrint(
                      tableSectionRefs.current['sp-weekly'],
                      `CRRSA_ወረዳ02_የባለሙያዎች_ሳምንታዊ_ዕቅድ_${officeSettings.fiscalYear}`,
                      setPrintFallback
                    )
                  }
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white font-sans text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>አትም / Print</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[11px] text-left border-collapse border border-slate-900">
                  <thead>
                    <tr className="bg-[#0E3A53] text-white border-b border-slate-950 font-extrabold print:bg-slate-200 print:text-slate-900">
                      <th rowSpan={2} className="py-2 px-2.5 border border-slate-900">
                        ዓላማ
                      </th>
                      <th rowSpan={2} className="py-2 px-2.5 border border-slate-900">
                        ንዑስ ተግባር
                      </th>
                      {orderedPdfSpecialists.map((sp) => (
                        <th
                          key={sp.id}
                          colSpan={2}
                          className="py-1.5 px-2 border border-slate-900 text-center"
                        >
                          {shortSpecialistTitle(sp)}
                        </th>
                      ))}
                    </tr>
                    <tr className="bg-[#1e5c7d] text-white border-b-2 border-slate-950 font-bold print:bg-slate-100 print:text-slate-900">
                      {orderedPdfSpecialists.map((sp) => (
                        <Fragment key={`wk-h-${sp.id}`}>
                          <th className="py-1.5 px-2 border border-slate-900 text-right">
                            ዓመታዊ
                          </th>
                          <th className="py-1.5 px-2 border border-slate-900 text-right">
                            ሳምንታዊ
                          </th>
                        </Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900">
                    {specialistObjectiveGroups.map((obj) =>
                      obj.rows.map((r, rIdx) => {
                        const catStyle = r.task.eventCategory
                          ? EVENT_CATEGORY_CELL_STYLES[r.task.eventCategory]
                          : null;
                        return (
                          <tr
                            key={`wk-${r.task.id}`}
                            className={
                              catStyle
                                ? `${catStyle.subCellBg} ${catStyle.rowHover}`
                                : 'hover:bg-slate-50'
                            }
                          >
                            {rIdx === 0 && (
                              <td
                                rowSpan={obj.rows.length}
                                className="py-2 px-2 border border-slate-900 bg-slate-50 font-semibold text-slate-900 align-middle"
                              >
                                <span className="font-bold text-[#0E3A53]">
                                  ዓላማ {obj.objectiveNumber}
                                </span>
                              </td>
                            )}
                            <td
                              className={`py-1.5 px-2 border border-slate-900 font-medium text-slate-900 ${
                                catStyle ? catStyle.cellBg : ''
                              }`}
                            >
                              {r.task.subTaskLabel}
                            </td>
                            {orderedPdfSpecialists.map((sp) => (
                              <Fragment key={`wk-${r.task.id}-${sp.id}`}>
                                <td className="py-1.5 px-2 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                                  {r.bySp[sp.id].annual.toLocaleString()}
                                </td>
                                <td className="py-1.5 px-2 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                                  {r.bySp[sp.id].weekly.toLocaleString()}
                                </td>
                              </Fragment>
                            ))}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200/80 border-t-2 border-slate-900 font-bold text-slate-900">
                      <td colSpan={2} className="py-2.5 px-3 border border-slate-900">
                        ጠቅላላ ድምር
                      </td>
                      {orderedPdfSpecialists.map((sp) => {
                        const t = specialistCascadeData.totalsBySp[sp.id];
                        return (
                          <Fragment key={`wk-tot-${sp.id}`}>
                            <td className="py-2.5 px-2 border border-slate-900 text-right font-mono tabular-nums">
                              {t.annual.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                              {t.weekly.toLocaleString()}
                            </td>
                          </Fragment>
                        );
                      })}
                    </tr>
                  </tfoot>
                </table>
              </div>

              <PrintSignatureFooter
                leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
                middleTitle="የቡድን መሪ ስም እና ፊርማ"
                teamLeaderName={officeSettings.teamLeaderName}
                className="hidden crrsa-card-print-only-grid"
              />
            </div>

            {/* Card 5: Daily Plan (PDF Page 12) */}
            <div
              ref={(el) => {
                tableSectionRefs.current['sp-daily'] = el;
              }}
              className="crrsa-individual-card bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs"
            >
              <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-800 bg-white">
                <div className="flex items-center gap-3.5">
                  <CrrsaLogo className="w-11 h-11 shrink-0" />
                  <div>
                    <h2 className="text-base font-extrabold text-[#0E3A53]">
                      {officeSettings.officeName} የባለሙያዎች ዕለታዊ ዕቅድ ({officeSettings.fiscalYear} ዓ/ም)
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">{officeSettings.teamName}</p>
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0E3A53]">
                    5. የባለሙያዎች ዕለታዊ ዕቅድ
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    ዓመታዊ እና ዕለታዊ ኢላማ በእያንዳንዱ ባለሙያ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    triggerSectionPrint(
                      tableSectionRefs.current['sp-daily'],
                      `CRRSA_ወረዳ02_የባለሙያዎች_ዕለታዊ_ዕቅድ_${officeSettings.fiscalYear}`,
                      setPrintFallback
                    )
                  }
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white font-sans text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>አትም / Print</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[11px] text-left border-collapse border border-slate-900">
                  <thead>
                    <tr className="bg-[#0E3A53] text-white border-b border-slate-950 font-extrabold print:bg-slate-200 print:text-slate-900">
                      <th rowSpan={2} className="py-2 px-2.5 border border-slate-900">
                        ዓላማ
                      </th>
                      <th rowSpan={2} className="py-2 px-2.5 border border-slate-900">
                        ንዑስ ተግባር
                      </th>
                      {orderedPdfSpecialists.map((sp) => (
                        <th
                          key={sp.id}
                          colSpan={2}
                          className="py-1.5 px-2 border border-slate-900 text-center"
                        >
                          {shortSpecialistTitle(sp)}
                        </th>
                      ))}
                    </tr>
                    <tr className="bg-[#1e5c7d] text-white border-b-2 border-slate-950 font-bold print:bg-slate-100 print:text-slate-900">
                      {orderedPdfSpecialists.map((sp) => (
                        <Fragment key={`dy-h-${sp.id}`}>
                          <th className="py-1.5 px-2 border border-slate-900 text-right">
                            ዓመታዊ
                          </th>
                          <th className="py-1.5 px-2 border border-slate-900 text-right">
                            ዕለታዊ
                          </th>
                        </Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900">
                    {specialistObjectiveGroups.map((obj) =>
                      obj.rows.map((r, rIdx) => {
                        const catStyle = r.task.eventCategory
                          ? EVENT_CATEGORY_CELL_STYLES[r.task.eventCategory]
                          : null;
                        return (
                          <tr
                            key={`dy-${r.task.id}`}
                            className={
                              catStyle
                                ? `${catStyle.subCellBg} ${catStyle.rowHover}`
                                : 'hover:bg-slate-50'
                            }
                          >
                            {rIdx === 0 && (
                              <td
                                rowSpan={obj.rows.length}
                                className="py-2 px-2 border border-slate-900 bg-slate-50 font-semibold text-slate-900 align-middle"
                              >
                                <span className="font-bold text-[#0E3A53]">
                                  ዓላማ {obj.objectiveNumber}
                                </span>
                              </td>
                            )}
                            <td
                              className={`py-1.5 px-2 border border-slate-900 font-medium text-slate-900 ${
                                catStyle ? catStyle.cellBg : ''
                              }`}
                            >
                              {r.task.subTaskLabel}
                            </td>
                            {orderedPdfSpecialists.map((sp) => (
                              <Fragment key={`dy-${r.task.id}-${sp.id}`}>
                                <td className="py-1.5 px-2 border border-slate-900 text-right font-mono tabular-nums text-slate-700">
                                  {r.bySp[sp.id].annual.toLocaleString()}
                                </td>
                                <td className="py-1.5 px-2 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                                  {r.bySp[sp.id].daily.toLocaleString()}
                                </td>
                              </Fragment>
                            ))}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200/80 border-t-2 border-slate-900 font-bold text-slate-900">
                      <td colSpan={2} className="py-2.5 px-3 border border-slate-900">
                        ጠቅላላ ድምር
                      </td>
                      {orderedPdfSpecialists.map((sp) => {
                        const t = specialistCascadeData.totalsBySp[sp.id];
                        return (
                          <Fragment key={`dy-tot-${sp.id}`}>
                            <td className="py-2.5 px-2 border border-slate-900 text-right font-mono tabular-nums">
                              {t.annual.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-2 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                              {t.daily.toLocaleString()}
                            </td>
                          </Fragment>
                        );
                      })}
                    </tr>
                  </tfoot>
                </table>
              </div>

              <PrintSignatureFooter
                leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
                middleTitle="የቡድን መሪ ስም እና ፊርማ"
                teamLeaderName={officeSettings.teamLeaderName}
                className="hidden crrsa-card-print-only-grid"
              />
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: DATA INTAKE SPECIALIST CASCADING (PDF Page 13 — Goal 2)       */}
      {/* =================================================================== */}
      {sheetTab === 'intake-cascade' && (
        <div className="space-y-6">
          {/* Card 1: Table 15 — Annual, Quarterly, Weekly & Daily Plan (Page 13) */}
          <div
            ref={(el) => {
              tableSectionRefs.current['intake-summary-period'] = el;
            }}
            className="crrsa-individual-card bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs"
          >
            <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-800 bg-white">
              <div className="flex items-center gap-3.5">
                <CrrsaLogo className="w-11 h-11 shrink-0" />
                <div>
                  <h2 className="text-base font-extrabold text-[#0E3A53]">
                    {officeSettings.officeName} የመረጃ ቅበላና አቅርቦት ባለሙያ ዓመታዊ እና የሩብ ዓመት ዕቅድ (ግብ 2)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {officeSettings.teamName} · {officeSettings.fiscalYear} ዓ/ም
                  </p>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums text-xs font-bold text-[#0E3A53]">
                100%
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#0E3A53]">
                  1. የመረጃ ቅበላና አቅርቦት ባለሙያ ዓመታዊ፣ የሩብ ዓመት፣ ሳምንታዊ እና ዕለታዊ ዕቅድ (ግብ 2)
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  የወሳኝ ኩነት መረጃዎችን ቅበላ ጥራት እና አደረጃጀት ማሳደግ (40% · 30% · 30% = 100%)
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerSectionPrint(
                    tableSectionRefs.current['intake-summary-period'],
                    `CRRSA_ወረዳ02_የመረጃ_ቅበላ_ባለሙያ_ካስኪዲንግ_${officeSettings.fiscalYear}`,
                    setPrintFallback
                  )
                }
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white font-sans text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs self-start sm:self-auto"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>ሰንጠረዡን አትም / Print</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse border border-slate-900">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 font-extrabold print:bg-slate-200 print:text-slate-900">
                    <th className="py-2.5 px-3 border border-slate-900 min-w-[210px]">
                      ግብ 2 / ንዑስ ተግባር
                    </th>
                    <th className="py-2.5 px-2.5 border border-slate-900 text-right">
                      ክብደት (%)
                    </th>
                    <th className="py-2.5 px-2.5 border border-slate-900 text-right">
                      መነሻ
                    </th>
                    <th className="py-2.5 px-2.5 border border-slate-900 text-right">
                      ዓመታዊ ዕቅድ
                    </th>
                    {QUARTERS.map((q, idx) => (
                      <th
                        key={q.id}
                        className="py-2.5 px-2.5 border border-slate-900 text-right whitespace-nowrap"
                      >
                        {idx + 1}ኛ ሩብ
                      </th>
                    ))}
                    <th className="py-2.5 px-2.5 border border-slate-900 text-right">
                      ሳምንታዊ
                    </th>
                    <th className="py-2.5 px-2.5 border border-slate-900 text-right">
                      ዕለታዊ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {intakeSpecialistSummaryRows.map((item) => (
                    <tr key={item.task.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 border border-slate-900 font-semibold text-slate-900">
                        {item.displayId} {item.task.subTaskLabel}
                      </td>
                      <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                        {item.weight}%
                      </td>
                      <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono tabular-nums">
                        100%
                      </td>
                      <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono tabular-nums font-semibold">
                        100%
                      </td>
                      {QUARTERS.map((q) => (
                        <td
                          key={q.id}
                          className="py-2.5 px-2.5 border border-slate-900 text-right font-mono tabular-nums"
                        >
                          100%
                        </td>
                      ))}
                      <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono tabular-nums">
                        100%
                      </td>
                      <td className="py-2.5 px-2.5 border border-slate-900 text-right font-mono tabular-nums">
                        100%
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200/80 border-t-2 border-slate-900 font-bold text-slate-900">
                    <td className="py-3 px-3 border border-slate-900">ጠቅላላ ድምር</td>
                    <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                      100%
                    </td>
                    <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums">
                      100%
                    </td>
                    <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums text-[#0E3A53]">
                      100%
                    </td>
                    {QUARTERS.map((q) => (
                      <td
                        key={q.id}
                        className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums"
                      >
                        100%
                      </td>
                    ))}
                    <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums">
                      100%
                    </td>
                    <td className="py-3 px-2.5 border border-slate-900 text-right font-mono tabular-nums">
                      100%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <PrintSignatureFooter
              leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
              middleTitle="የባለሙያው ስም እና ፊርማ"
              teamLeaderName={officeSettings.teamLeaderName}
              specialistName={
                specialists.find((s) => s.id === 'b3')?.fullName ?? ''
              }
              className="hidden crrsa-card-print-only-grid"
            />
          </div>

          {/* Card 2: Table 16 — 12-Month Detailed Plan (Page 13) */}
          <div
            ref={(el) => {
              tableSectionRefs.current['intake-summary-12months'] = el;
            }}
            className="crrsa-individual-card bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs"
          >
            <div className="hidden crrsa-card-print-only-flex items-center justify-between gap-4 px-5 py-4 border-b-2 border-slate-800 bg-white">
              <div className="flex items-center gap-3.5">
                <CrrsaLogo className="w-11 h-11 shrink-0" />
                <div>
                  <h2 className="text-base font-extrabold text-[#0E3A53]">
                    {officeSettings.officeName} የመረጃ ቅበላና አቅርቦት ባለሙያ የ12ቱም ወራት ዝርዝር ዕቅድ (ግብ 2)
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {officeSettings.teamName} · {officeSettings.fiscalYear} ዓ/ም
                  </p>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums text-xs font-bold text-[#0E3A53]">
                100%
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-100/90 border-b-2 border-slate-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-[#0E3A53]">
                  2. የመረጃ ቅበላና አቅርቦት ባለሙያ የ12ቱም ወራት ዝርዝር ዕቅድ (ግብ 2)
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  ከሐምሌ እስከ ሰኔ በየወሩ የተከፋፈለ የመረጃ ቅበላ፣ ማጣራት እና ማደራጀት ዕቅድ
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerSectionPrint(
                    tableSectionRefs.current['intake-summary-12months'],
                    `CRRSA_ወረዳ02_የመረጃ_ቅበላ_12ወራት_${officeSettings.fiscalYear}`,
                    setPrintFallback
                  )
                }
                className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white font-sans text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs self-start sm:self-auto"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>ሰንጠረዡን አትም / Print</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[11px] text-left border-collapse border border-slate-900">
                <thead>
                  <tr className="bg-[#0E3A53] text-white border-b-2 border-slate-950 font-extrabold print:bg-slate-200 print:text-slate-900">
                    <th className="py-2.5 px-3 border border-slate-900 min-w-[195px]">
                      ግብ 2 / ንዑስ ተግባር
                    </th>
                    {ETHIOPIAN_MONTHS.map((m) => (
                      <th
                        key={m.id}
                        className="py-2.5 px-2 border border-slate-900 text-right whitespace-nowrap"
                      >
                        {m.name}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 border border-slate-900 text-right">
                      ዓመታዊ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900">
                  {intakeSpecialistSummaryRows.map((item) => (
                    <tr key={`in12-${item.task.id}`} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 border border-slate-900 font-semibold text-slate-900">
                        {item.displayId} {item.task.subTaskLabel}
                      </td>
                      {ETHIOPIAN_MONTHS.map((m) => (
                        <td
                          key={m.id}
                          className="py-2.5 px-2 border border-slate-900 text-right font-mono tabular-nums text-slate-800"
                        >
                          100%
                        </td>
                      ))}
                      <td className="py-2.5 px-3 border border-slate-900 text-right font-mono tabular-nums font-bold text-[#0E3A53]">
                        100%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <PrintSignatureFooter
              leftTitle="ያጸደቀው ኃላፊ ስም እና ፊርማ"
              middleTitle="የባለሙያው ስም እና ፊርማ"
              teamLeaderName={officeSettings.teamLeaderName}
              specialistName={
                specialists.find((s) => s.id === 'b3')?.fullName ?? ''
              }
              className="hidden crrsa-card-print-only-grid"
            />
          </div>
        </div>
      )}

      <PrintFallbackModal
        payload={printFallback}
        onClose={() => setPrintFallback(null)}
      />
    </div>
  );
}
