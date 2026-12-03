import { DEFAULT_SPECIALISTS } from '../data/crrsaPlanData';
import {
  AnnualCertificateTargets,
  AnnualEventTargets,
  CertificateType,
  EthiopianMonthId,
  EventCategory,
  MonthlyCertificateTargets,
  MonthlyEventTargets,
  SpecialistProfile,
  SpecialistServiceScope,
  SpecialistTargetMap,
  TimingStatus,
} from '../types/crrsa';

const MONTH_ORDER: EthiopianMonthId[] = [
  'hamle',
  'nehase',
  'meskerem',
  'tikimt',
  'hidar',
  'tahsas',
  'tir',
  'yekatit',
  'megabit',
  'miyazya',
  'ginbot',
  'sene',
];

const EVENT_CATEGORIES: EventCategory[] = [
  'birth',
  'death',
  'marriage',
  'divorce',
  'adoption',
];
const TIMINGS: TimingStatus[] = ['timely', 'late', 'overdue'];
const CERT_TYPES: CertificateType[] = [
  'correction',
  'renewal',
  'copy',
  'verification',
];

/**
 * Ensures any plan input is strictly a non-negative whole integer (never fractional).
 */
export function sanitizeNonNegativeInt(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || Number.isNaN(num)) return 0;
  return Math.max(0, Math.floor(num));
}

/**
 * Distributes an integer `total` across `parts` slots as equally as possible,
 * guaranteeing every slot is a whole integer (never fractional / no decimal point)
 * and the sum of all slots equals `total`.
 */
export function distributeIntegerEqually(total: number, parts: number): number[] {
  const cleanTotal = sanitizeNonNegativeInt(total);
  const cleanParts = Math.max(1, Math.floor(parts));
  const base = Math.floor(cleanTotal / cleanParts);
  const remainder = cleanTotal % cleanParts;

  const result: number[] = [];
  for (let i = 0; i < cleanParts; i++) {
    const extra =
      Math.floor(((i + 1) * remainder) / cleanParts) -
      Math.floor((i * remainder) / cleanParts);
    result.push(base + extra);
  }
  return result;
}

/**
 * Distributes a specialist's annual integer target across the 12 Ethiopian months
 * as whole integers (no decimals).
 */
export function distributeAnnualToMonths(
  annualTarget: number
): Record<EthiopianMonthId, number> {
  const shares = distributeIntegerEqually(annualTarget, MONTH_ORDER.length);
  const record = {} as Record<EthiopianMonthId, number>;
  MONTH_ORDER.forEach((mId, idx) => {
    record[mId] = shares[idx];
  });
  return record;
}

/**
 * Returns the exact integer daily plan for a specific workday index (0-based)
 * within a month, ensuring no decimals (.) ever appear in daily targets.
 */
export function distributeMonthlyToWorkday(
  monthlyTarget: number,
  workdaysInMonth: number,
  workdayIndexZeroBased: number
): number {
  const cleanMonthly = sanitizeNonNegativeInt(monthlyTarget);
  const cleanWorkdays = Math.max(1, Math.floor(workdaysInMonth));
  const safeIndex = Math.max(0, Math.min(cleanWorkdays - 1, Math.floor(workdayIndexZeroBased)));
  const shares = distributeIntegerEqually(cleanMonthly, cleanWorkdays);
  return shares[safeIndex];
}

export function getSpecialistServiceScope(
  sp?: SpecialistProfile | null
): SpecialistServiceScope {
  if (!sp) return 'events';
  if (
    sp.serviceScope === 'events' ||
    sp.serviceScope === 'events_certs' ||
    sp.serviceScope === 'timely_birth' ||
    sp.serviceScope === 'certificates' ||
    sp.serviceScope === 'both' ||
    sp.serviceScope === 'timely_birth_both'
  ) {
    return sp.serviceScope;
  }
  if (sp.timelyBirthOnly) return 'timely_birth';
  return 'events';
}

export function isTimelyBirthRestrictedScope(scope: SpecialistServiceScope): boolean {
  return scope === 'timely_birth' || scope === 'timely_birth_both';
}

export function isSpecialistEligibleForAnyEvent(sp?: SpecialistProfile | null): boolean {
  const scope = getSpecialistServiceScope(sp);
  return scope !== 'certificates';
}

export function isSpecialistEligibleForEvent(
  sp: SpecialistProfile,
  cat: EventCategory,
  timing: TimingStatus
): boolean {
  const scope = getSpecialistServiceScope(sp);
  if (scope === 'certificates') return false;
  if (isTimelyBirthRestrictedScope(scope)) return cat === 'birth' && timing === 'timely';
  return true;
}

/**
 * Civil registration certificate services (ዕርማት፣ እድሳት፣ ግልባጭ):
 * Handled by Civil Registrars (b1 & b2) in the 2019 Woreda 02 cascade plan.
 */
export function isSpecialistEligibleForCertServices(sp?: SpecialistProfile | null): boolean {
  if (!sp) return false;
  const scope = getSpecialistServiceScope(sp);
  return scope === 'events_certs' || scope === 'both';
}

/**
 * Data Intake & Supply (የመረጃ ቅበላና አቅርቦት — ቅበላ፣ ማጣራት፣ ማደራጀት፣ ተመላሽ + ወርሃዊ ክብር መዝገብ):
 * Handled by Data Intake / Health Center specialist (b3 ሰኚ አማኑ) in the 2019 cascade plan.
 */
export function isSpecialistEligibleForDataIntake(sp?: SpecialistProfile | null): boolean {
  if (!sp) return false;
  const scope = getSpecialistServiceScope(sp);
  return scope === 'certificates' || scope === 'both' || scope === 'timely_birth_both';
}

/**
 * Backward-compatible alias for Data Intake eligibility checks across existing components.
 */
export function isSpecialistEligibleForCert(sp?: SpecialistProfile | null): boolean {
  return isSpecialistEligibleForDataIntake(sp);
}

/**
 * Splits a Woreda-level annual integer equally across eligible specialists
 * (all specialists for timely birth; non-timelyBirthOnly specialists for all other events).
 */
export function splitWoredaEventTargetEqually(
  cat: EventCategory,
  timing: TimingStatus,
  woredaTotal: number,
  specialists: SpecialistProfile[] = DEFAULT_SPECIALISTS
): SpecialistTargetMap {
  const cleanTotal = sanitizeNonNegativeInt(woredaTotal);
  const eligible = specialists.filter((sp) => isSpecialistEligibleForEvent(sp, cat, timing));
  const result: SpecialistTargetMap = { woreda: cleanTotal };

  if (eligible.length === 0) {
    for (const sp of specialists) {
      result[sp.id] = 0;
    }
    return result;
  }

  const shares = distributeIntegerEqually(cleanTotal, eligible.length);
  const shareById = new Map<string, number>();
  eligible.forEach((sp, idx) => {
    shareById.set(sp.id, shares[idx]);
  });

  for (const sp of specialists) {
    result[sp.id] = shareById.get(sp.id) ?? 0;
  }
  return result;
}

/**
 * Splits a Woreda-level annual certificate service integer equally across eligible specialists (b1 & b2).
 */
export function splitWoredaCertTargetEqually(
  woredaTotal: number,
  specialists: SpecialistProfile[] = DEFAULT_SPECIALISTS
): SpecialistTargetMap {
  const cleanTotal = sanitizeNonNegativeInt(woredaTotal);
  const eligible = specialists.filter(isSpecialistEligibleForCertServices);
  const result: SpecialistTargetMap = { woreda: cleanTotal };

  if (eligible.length === 0) {
    for (const sp of specialists) {
      result[sp.id] = 0;
    }
    return result;
  }

  const shares = distributeIntegerEqually(cleanTotal, eligible.length);
  const shareById = new Map<string, number>();
  eligible.forEach((sp, idx) => {
    shareById.set(sp.id, shares[idx]);
  });

  for (const sp of specialists) {
    result[sp.id] = shareById.get(sp.id) ?? 0;
  }
  return result;
}

/**
 * Generates the complete 12-month integer plan matrices from the Team Leader's
 * annual specialist assignments. Every monthly cell is an integer and sums cleanly
 * back to the annual plan.
 */
export function buildMonthlyPlansFromAnnual(
  annualEvents: AnnualEventTargets,
  annualCerts: AnnualCertificateTargets,
  specialists: SpecialistProfile[] = DEFAULT_SPECIALISTS
): {
  monthlyEvents: MonthlyEventTargets[];
  monthlyCerts: MonthlyCertificateTargets[];
} {
  const eventSplits = {} as Record<
    EventCategory,
    Record<TimingStatus, Record<string, number[]>>
  >;

  for (const cat of EVENT_CATEGORIES) {
    eventSplits[cat] = {} as Record<TimingStatus, Record<string, number[]>>;
    for (const timing of TIMINGS) {
      const triplet = annualEvents[cat][timing];
      const bySp: Record<string, number[]> = {};
      for (const sp of specialists) {
        if (isSpecialistEligibleForEvent(sp, cat, timing)) {
          bySp[sp.id] = distributeIntegerEqually(
            sanitizeNonNegativeInt(triplet[sp.id] ?? 0),
            MONTH_ORDER.length
          );
        } else {
          bySp[sp.id] = new Array(MONTH_ORDER.length).fill(0);
        }
      }
      eventSplits[cat][timing] = bySp;
    }
  }

  const monthlyEvents: MonthlyEventTargets[] = MONTH_ORDER.map((monthId, idx) => {
    const row = { monthId } as MonthlyEventTargets;
    for (const cat of EVENT_CATEGORIES) {
      row[cat] = {} as Record<TimingStatus, SpecialistTargetMap>;
      for (const timing of TIMINGS) {
        const cell: SpecialistTargetMap = { woreda: 0 };
        let sum = 0;
        for (const sp of specialists) {
          const val = eventSplits[cat][timing][sp.id]?.[idx] ?? 0;
          cell[sp.id] = val;
          sum += val;
        }
        cell.woreda = sum;
        row[cat][timing] = cell;
      }
    }
    return row;
  });

  const certSplits = {} as Record<CertificateType, Record<string, number[]>>;
  for (const ct of CERT_TYPES) {
    const row = annualCerts[ct];
    const bySp: Record<string, number[]> = {};
    for (const sp of specialists) {
      if (isSpecialistEligibleForCertServices(sp)) {
        bySp[sp.id] = distributeIntegerEqually(
          sanitizeNonNegativeInt(row[sp.id] ?? 0),
          MONTH_ORDER.length
        );
      } else {
        bySp[sp.id] = new Array(MONTH_ORDER.length).fill(0);
      }
    }
    certSplits[ct] = bySp;
  }

  const monthlyCerts: MonthlyCertificateTargets[] = MONTH_ORDER.map((monthId, idx) => {
    const row = { monthId } as MonthlyCertificateTargets;
    for (const ct of CERT_TYPES) {
      const cell: SpecialistTargetMap = { woreda: 0 };
      let sum = 0;
      for (const sp of specialists) {
        const val = certSplits[ct][sp.id]?.[idx] ?? 0;
        cell[sp.id] = val;
        sum += val;
      }
      cell.woreda = sum;
      row[ct] = cell;
    }
    return row;
  });

  return { monthlyEvents, monthlyCerts };
}

/**
 * Derives exact annual totals by summing the 12 monthly integer rows.
 */
export function deriveAnnualFromMonthly(
  monthlyEvents: MonthlyEventTargets[],
  monthlyCerts: MonthlyCertificateTargets[],
  specialists: SpecialistProfile[] = DEFAULT_SPECIALISTS
): {
  annualEvents: AnnualEventTargets;
  annualCerts: AnnualCertificateTargets;
} {
  const annualEvents = {} as AnnualEventTargets;
  for (const cat of EVENT_CATEGORIES) {
    annualEvents[cat] = {} as Record<TimingStatus, SpecialistTargetMap>;
    for (const timing of TIMINGS) {
      const cell: SpecialistTargetMap = { woreda: 0 };
      let woredaSum = 0;
      for (const sp of specialists) {
        let spSum = 0;
        for (const m of monthlyEvents) {
          spSum += sanitizeNonNegativeInt(m[cat][timing][sp.id] ?? 0);
        }
        cell[sp.id] = spSum;
        woredaSum += spSum;
      }
      cell.woreda = woredaSum;
      annualEvents[cat][timing] = cell;
    }
  }

  const annualCerts = {} as AnnualCertificateTargets;
  for (const ct of CERT_TYPES) {
    const cell: SpecialistTargetMap = { woreda: 0 };
    let woredaSum = 0;
    for (const sp of specialists) {
      let spSum = 0;
      for (const m of monthlyCerts) {
        spSum += sanitizeNonNegativeInt(m[ct][sp.id] ?? 0);
      }
      cell[sp.id] = spSum;
      woredaSum += spSum;
    }
    cell.woreda = woredaSum;
    annualCerts[ct] = cell;
  }

  return { annualEvents, annualCerts };
}
