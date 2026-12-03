import { useCallback, useEffect, useState } from 'react';
import {
  DATA_INTAKE_STAGES,
  DEFAULT_MONTHLY_CERTIFICATE_TARGETS,
  DEFAULT_MONTHLY_EVENT_TARGETS,
  DEFAULT_OFFICE_SETTINGS,
  DEFAULT_SPECIALISTS,
  ETHIOPIAN_MONTHS,
  OFFICIAL_ANNUAL_CERTIFICATE_TARGETS,
  OFFICIAL_ANNUAL_EVENT_TARGETS,
  cloneDefaultDataIntakePlan,
} from '../data/crrsaPlanData';
import {
  AnnualCertificateTargets,
  AnnualEventTargets,
  ArchivedFiscalYear,
  CertificateType,
  DataIntakeMonthlyPlan,
  DataIntakeRecord,
  DataIntakeStage,
  EthiopianMonthId,
  EventCategory,
  MidYearPlanRuleType,
  MonthlyCertificateTargets,
  MonthlyEventTargets,
  OfficeSettings,
  PublicHolidayEntry,
  RegistrationRecord,
  SpecialistId,
  SpecialistLeaveEntry,
  SpecialistProfile,
  SpecialistServiceScope,
  SpecialistTargetMap,
  StandardRowMetaOverride,
  TimingStatus,
  UserRole,
} from '../types/crrsa';
import {
  getCurrentEthiopianFiscalYear,
  getTodayEthiopian,
} from '../utils/ethiopianCalendar';
import {
  buildMonthlyPlansFromAnnual,
  deriveAnnualFromMonthly,
  distributeIntegerEqually,
  getSpecialistServiceScope,
  isSpecialistEligibleForAnyEvent,
  isSpecialistEligibleForCertServices,
  isSpecialistEligibleForEvent,
  sanitizeNonNegativeInt,
  splitWoredaCertTargetEqually,
  splitWoredaEventTargetEqually,
} from '../utils/planDistribution';

const STORAGE_KEY = 'crrsa_woreda02_standard_registry_v1';

const CURRENT_SCHEMA_VERSION = 4;

interface PersistedState {
  schemaVersion?: number;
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
  standardOverrides: Record<string, StandardRowMetaOverride>; // key: `${scope}_${taskId}`
  specialistLeaves: SpecialistLeaveEntry[];
  customHolidays: PublicHolidayEntry[];
  disabledHolidayIds: string[];
  archivedFiscalYears: Record<string, ArchivedFiscalYear>;
  dismissedReportNotifications: Record<string, string>;
}

export interface AddSpecialistInput {
  codeLabel?: string;
  fullName: string;
  title: string;
  stationNote: string;
  password?: string;
  serviceScope?: SpecialistServiceScope;
  timelyBirthOnly?: boolean;
  distributionRule?: MidYearPlanRuleType;
  effectiveStartMonthId?: EthiopianMonthId;
  customSharePercent?: number;
}

const EVENT_CATS: EventCategory[] = ['birth', 'death', 'marriage', 'divorce', 'adoption'];
const TIMINGS: TimingStatus[] = ['timely', 'late', 'overdue'];
const CERT_TYPES: CertificateType[] = ['correction', 'renewal', 'copy', 'verification'];

function sumSpecialistsForRow(
  row: SpecialistTargetMap,
  specialists: SpecialistProfile[]
): number {
  return specialists.reduce((sum, sp) => sum + sanitizeNonNegativeInt(row[sp.id] ?? 0), 0);
}

function cloneDefaultAnnualEvents(): AnnualEventTargets {
  return JSON.parse(JSON.stringify(OFFICIAL_ANNUAL_EVENT_TARGETS)) as AnnualEventTargets;
}

function cloneDefaultAnnualCerts(): AnnualCertificateTargets {
  return JSON.parse(
    JSON.stringify(OFFICIAL_ANNUAL_CERTIFICATE_TARGETS)
  ) as AnnualCertificateTargets;
}

function cloneDefaultMonthlyEvents(): MonthlyEventTargets[] {
  return JSON.parse(JSON.stringify(DEFAULT_MONTHLY_EVENT_TARGETS)) as MonthlyEventTargets[];
}

function cloneDefaultMonthlyCerts(): MonthlyCertificateTargets[] {
  return JSON.parse(
    JSON.stringify(DEFAULT_MONTHLY_CERTIFICATE_TARGETS)
  ) as MonthlyCertificateTargets[];
}

function matchesOfficialDefaultRosterAndAnnual(
  annualEvents: AnnualEventTargets,
  annualCerts: AnnualCertificateTargets,
  specialists: SpecialistProfile[]
): boolean {
  const hasCustomSpecialists =
    specialists.length !== DEFAULT_SPECIALISTS.length ||
    specialists.some((sp) => {
      const def = DEFAULT_SPECIALISTS.find((d) => d.id === sp.id);
      return !def || getSpecialistServiceScope(sp) !== def.serviceScope;
    });
  if (hasCustomSpecialists) return false;

  for (const c of EVENT_CATS) {
    for (const t of TIMINGS) {
      const a = annualEvents[c]?.[t];
      const b = OFFICIAL_ANNUAL_EVENT_TARGETS[c][t];
      if (!a) return false;
      if (
        (a.woreda ?? 0) !== b.woreda ||
        (a.b1 ?? 0) !== b.b1 ||
        (a.b2 ?? 0) !== b.b2 ||
        (a.b3 ?? 0) !== b.b3
      ) {
        return false;
      }
    }
  }

  for (const ct of CERT_TYPES) {
    const a = annualCerts[ct];
    const b = OFFICIAL_ANNUAL_CERTIFICATE_TARGETS[ct];
    if (!a) return false;
    if (
      (a.woreda ?? 0) !== b.woreda ||
      (a.b1 ?? 0) !== b.b1 ||
      (a.b2 ?? 0) !== b.b2 ||
      (a.b3 ?? 0) !== b.b3
    ) {
      return false;
    }
  }

  return true;
}

function getDefaultState(): PersistedState {
  const annualEvents = cloneDefaultAnnualEvents();
  const annualCerts = cloneDefaultAnnualCerts();
  const monthlyEvents = cloneDefaultMonthlyEvents();
  const monthlyCerts = cloneDefaultMonthlyCerts();

  const currentFy = String(Math.max(2019, getCurrentEthiopianFiscalYear(getTodayEthiopian())));

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activeRole: 'team_leader',
    activeSpecialistId: 'b1',
    officeSettings: {
      ...DEFAULT_OFFICE_SETTINGS,
      fiscalYear: currentFy,
    },
    specialists: DEFAULT_SPECIALISTS,
    records: [],
    dataIntakeRecords: [],
    dataIntakeMonthlyPlan: cloneDefaultDataIntakePlan(),
    annualEvents,
    annualCerts,
    monthlyEvents,
    monthlyCerts,
    standardOverrides: {},
    specialistLeaves: [],
    customHolidays: [],
    disabledHolidayIds: [],
    archivedFiscalYears: {},
    dismissedReportNotifications: {},
  };
}

function applyFiscalYearRolloverIfNeeded(state: PersistedState): PersistedState {
  if (state.officeSettings.autoFiscalYearRollover === false) {
    return state;
  }
  const realFiscalYear = getCurrentEthiopianFiscalYear(getTodayEthiopian());
  const storedFiscalYear = Number.parseInt(state.officeSettings.fiscalYear, 10);
  if (Number.isNaN(storedFiscalYear) || realFiscalYear <= storedFiscalYear) {
    return state;
  }

  const fromYearStr = state.officeSettings.fiscalYear || String(storedFiscalYear);
  const toYearStr = String(realFiscalYear);
  const nowIso = new Date().toISOString();

  const archivedEntry: ArchivedFiscalYear = {
    fiscalYear: fromYearStr,
    archivedAt: nowIso,
    recordsCount: state.records.length,
    dataIntakeRecordsCount: state.dataIntakeRecords.length,
    records: state.records,
    dataIntakeRecords: state.dataIntakeRecords,
    annualEvents: JSON.parse(JSON.stringify(state.annualEvents)) as AnnualEventTargets,
    annualCerts: JSON.parse(JSON.stringify(state.annualCerts)) as AnnualCertificateTargets,
    monthlyEvents: JSON.parse(JSON.stringify(state.monthlyEvents)) as MonthlyEventTargets[],
    monthlyCerts: JSON.parse(JSON.stringify(state.monthlyCerts)) as MonthlyCertificateTargets[],
    dataIntakeMonthlyPlan: JSON.parse(
      JSON.stringify(state.dataIntakeMonthlyPlan)
    ) as DataIntakeMonthlyPlan,
  };

  return {
    ...state,
    records: [],
    dataIntakeRecords: [],
    archivedFiscalYears: {
      ...state.archivedFiscalYears,
      [fromYearStr]: archivedEntry,
    },
    officeSettings: {
      ...state.officeSettings,
      fiscalYear: toYearStr,
      planConfirmedAt: undefined,
      lastRolloverNotice: {
        fromYear: fromYearStr,
        toYear: toYearStr,
        rolledAt: nowIso,
      },
    },
  };
}

function normalizePersistedState(parsed: Partial<PersistedState>): PersistedState {
  const defaults = getDefaultState();

  const rawOfficeSettings = (parsed.officeSettings ?? {}) as Partial<OfficeSettings>;
  const officeSettings: OfficeSettings = {
    ...DEFAULT_OFFICE_SETTINGS,
    ...rawOfficeSettings,
    officeName:
      rawOfficeSettings.officeName &&
      rawOfficeSettings.officeName.includes('ፅ/ቤት') &&
      rawOfficeSettings.officeName.startsWith('የልደታ ክፍለ ከተማ ወረዳ 02')
        ? DEFAULT_OFFICE_SETTINGS.officeName
        : rawOfficeSettings.officeName?.trim() || DEFAULT_OFFICE_SETTINGS.officeName,
    teamLeaderName:
      rawOfficeSettings.teamLeaderName?.trim() || DEFAULT_OFFICE_SETTINGS.teamLeaderName,
  };

  const LEGACY_CODE_LABELS: Record<string, string[]> = {
    b1: ['ባለሙያ 1'],
    b2: ['ባለሙያ 2'],
    b3: ['ባለሙያ 3 (ጤና ጣቢያ)', 'ባለሙያ 3(ጤና ጣቢያ)'],
    c1: ['የማስረጃ አገልግሎት ባለሙያ'],
  };

  const LEGACY_STATION_NOTES = new Set([
    'ወረዳ 02 ማዕከል',
    'ወረዳ 02 የማስረጃ አገልግሎት',
    'የጤና ጣቢያ ወቅታዊ ልደት ብቻ የሚመዘግብ',
  ]);

  const prevSchemaVersion = parsed.schemaVersion ?? 1;
  const isLegacySchemaV1 = prevSchemaVersion < 2;
  const isPreV3Schema = prevSchemaVersion < 3;
  const isPreV4Schema = prevSchemaVersion < 4;

  let normalizedSpecialists: SpecialistProfile[] =
    Array.isArray(parsed.specialists) && parsed.specialists.length > 0
      ? parsed.specialists.map((sp) => {
          const def = DEFAULT_SPECIALISTS.find((d) => d.id === sp.id);
          let resolvedScope = getSpecialistServiceScope(sp);
          const isHealthCenter = sp.id === 'b3' || sp.timelyBirthOnly;
          const isCivilRegistrar =
            sp.id.startsWith('b') ||
            (sp.title?.includes('የክብር መዝገብ') && !sp.id.startsWith('c'));

          if (isHealthCenter && resolvedScope === 'both') {
            resolvedScope = 'timely_birth';
          }
          if (
            isLegacySchemaV1 &&
            (sp.id === 'b1' || sp.id === 'b2') &&
            resolvedScope === 'events'
          ) {
            resolvedScope = 'both';
          }

          if (isPreV3Schema) {
            if (
              (sp.id === 'b1' || sp.id === 'b2') &&
              (resolvedScope === 'both' || resolvedScope === 'events')
            ) {
              resolvedScope = 'events_certs';
            }
            if (sp.id === 'b3' && resolvedScope === 'timely_birth') {
              resolvedScope = 'timely_birth_both';
            }
          }

          const legacy = LEGACY_CODE_LABELS[sp.id] ?? [];
          const trimmedCode = sp.codeLabel?.trim() ?? '';
          const shouldUpgradeLabel =
            def && (!trimmedCode || legacy.includes(trimmedCode));
          let upgradedCodeLabel = shouldUpgradeLabel ? def.codeLabel : sp.codeLabel;
          if (trimmedCode.startsWith('የማስረጃ አገልግሎት ባለሙያ')) {
            upgradedCodeLabel = trimmedCode.replace(
              'የማስረጃ አገልግሎት ባለሙያ',
              'የመረጃ ቅበላና አቅርቦት ባለሙያ'
            );
          }

          let upgradedFullName = sp.fullName;
          if (isPreV3Schema && def && !sp.fullName?.trim()) {
            upgradedFullName = def.fullName;
          }

          let upgradedTitle =
            isCivilRegistrar &&
            sp.title?.trim() === 'የክብር መዝገብ ሹም እና የመረጃ ቅበላና አቅርቦት ባለሙያ'
              ? def?.title ?? 'የክብር መዝገብ ሹም ባለሙያ'
              : sp.title;
          if (
            isPreV3Schema &&
            sp.id === 'b3' &&
            sp.title?.trim() === 'የጤና ጣቢያ የክብር መዝገብ ሹም ባለሙያ'
          ) {
            upgradedTitle = def?.title ?? sp.title;
          }

          const trimmedStation = sp.stationNote?.trim() ?? '';
          const upgradedStationNote =
            !trimmedStation || LEGACY_STATION_NOTES.has(trimmedStation)
              ? 'ወረዳ 02'
              : sp.stationNote;

          return {
            ...sp,
            codeLabel: upgradedCodeLabel,
            fullName: upgradedFullName,
            title: upgradedTitle,
            stationNote: upgradedStationNote,
            password:
              typeof sp.password === 'string' && sp.password.trim()
                ? sp.password.trim()
                : undefined,
            serviceScope: resolvedScope,
            timelyBirthOnly:
              resolvedScope === 'timely_birth' || resolvedScope === 'timely_birth_both',
          };
        })
      : defaults.specialists;

  let records = Array.isArray(parsed.records) ? parsed.records : [];
  let dataIntakeRecords = Array.isArray(parsed.dataIntakeRecords)
    ? parsed.dataIntakeRecords
    : [];
  let specialistLeaves = Array.isArray(parsed.specialistLeaves)
    ? parsed.specialistLeaves
    : [];

  // In Schema v3, Woreda 02 official 2019 roster has 3 specialists (b1, b2, b3) with b3 handling Health Center + Data Intake.
  // If migrating from Schema < 3 and legacy placeholder c1 has no custom name, fold any c1 records into b3 and remove c1.
  let removedLegacyC1 = false;
  if (isPreV3Schema) {
    const legacyC1 = normalizedSpecialists.find((sp) => sp.id === 'c1');
    if (legacyC1 && !legacyC1.fullName?.trim()) {
      removedLegacyC1 = true;
      normalizedSpecialists = normalizedSpecialists.filter((sp) => sp.id !== 'c1');
      if (normalizedSpecialists.some((sp) => sp.id === 'b3')) {
        records = records.map((r) =>
          r.specialistId === 'c1' ? { ...r, specialistId: 'b3' } : r
        );
        dataIntakeRecords = dataIntakeRecords.map((r) =>
          r.specialistId === 'c1' ? { ...r, specialistId: 'b3' } : r
        );
        specialistLeaves = specialistLeaves.map((l) =>
          l.specialistId === 'c1' ? { ...l, specialistId: 'b3' } : l
        );
      }
    }
  }

  let annualEvents = parsed.annualEvents;
  let annualCerts = parsed.annualCerts;
  let monthlyEvents = Array.isArray(parsed.monthlyEvents) ? parsed.monthlyEvents : null;
  let monthlyCerts = Array.isArray(parsed.monthlyCerts) ? parsed.monthlyCerts : null;

  const hadLegacyC1Certs = Boolean(
    annualCerts &&
      (annualCerts.renewal?.b1 ?? 0) === 0 &&
      (annualCerts.renewal?.b2 ?? 0) === 0 &&
      (annualCerts.renewal?.c1 ?? 0) > 0
  );

  if (
    isPreV3Schema &&
    (removedLegacyC1 || hadLegacyC1Certs || !parsed.officeSettings?.planConfirmedAt)
  ) {
    const hasCustomRoster =
      normalizedSpecialists.length !== DEFAULT_SPECIALISTS.length ||
      normalizedSpecialists.some((sp) => {
        const def = DEFAULT_SPECIALISTS.find((d) => d.id === sp.id);
        return !def || getSpecialistServiceScope(sp) !== def.serviceScope;
      });
    if (!hasCustomRoster) {
      annualEvents = cloneDefaultAnnualEvents();
      annualCerts = cloneDefaultAnnualCerts();
      monthlyEvents = cloneDefaultMonthlyEvents();
      monthlyCerts = cloneDefaultMonthlyCerts();
    } else if (hadLegacyC1Certs && annualCerts) {
      const refreshedCerts = {} as AnnualCertificateTargets;
      for (const ct of CERT_TYPES) {
        const total = sanitizeNonNegativeInt(annualCerts[ct]?.woreda ?? 0);
        refreshedCerts[ct] = splitWoredaCertTargetEqually(total, normalizedSpecialists);
      }
      annualCerts = refreshedCerts;
      if (annualEvents) {
        const built = buildMonthlyPlansFromAnnual(
          annualEvents,
          annualCerts,
          normalizedSpecialists
        );
        monthlyEvents = built.monthlyEvents;
        monthlyCerts = built.monthlyCerts;
      }
    }
  } else if (isPreV4Schema && annualEvents && annualCerts) {
    const matchesOldV3Defaults =
      annualEvents.birth?.timely?.woreda === 475 &&
      annualEvents.death?.timely?.woreda === 23 &&
      annualEvents.death?.timely?.b1 === 12 &&
      annualEvents.marriage?.overdue?.woreda === 87 &&
      annualEvents.divorce?.overdue?.woreda === 39 &&
      annualCerts.correction?.woreda === 7;
    if (matchesOldV3Defaults) {
      const hasCustomRoster =
        normalizedSpecialists.length !== DEFAULT_SPECIALISTS.length ||
        normalizedSpecialists.some((sp) => {
          const def = DEFAULT_SPECIALISTS.find((d) => d.id === sp.id);
          return !def || getSpecialistServiceScope(sp) !== def.serviceScope;
        });
      if (!hasCustomRoster) {
        annualEvents = cloneDefaultAnnualEvents();
        annualCerts = cloneDefaultAnnualCerts();
        monthlyEvents = cloneDefaultMonthlyEvents();
        monthlyCerts = cloneDefaultMonthlyCerts();
      }
    }
  }

  // Ensure certificate service targets are never left on specialists who cannot perform certificate services
  if (annualCerts) {
    let needsCertRebalance = false;
    for (const ct of CERT_TYPES) {
      const row = annualCerts[ct];
      if (!row) continue;
      for (const sp of normalizedSpecialists) {
        if (
          !isSpecialistEligibleForCertServices(sp) &&
          sanitizeNonNegativeInt(row[sp.id] ?? 0) > 0
        ) {
          needsCertRebalance = true;
          break;
        }
      }
      if (needsCertRebalance) break;
    }

    if (needsCertRebalance) {
      const rebalancedCerts = {} as AnnualCertificateTargets;
      for (const ct of CERT_TYPES) {
        const oldRow = annualCerts[ct] ?? { woreda: 0 };
        const total = sanitizeNonNegativeInt(oldRow.woreda ?? 0);
        rebalancedCerts[ct] = splitWoredaCertTargetEqually(total, normalizedSpecialists);
      }
      annualCerts = rebalancedCerts;
      if (annualEvents) {
        const built = buildMonthlyPlansFromAnnual(
          annualEvents,
          annualCerts,
          normalizedSpecialists
        );
        monthlyEvents = built.monthlyEvents;
        monthlyCerts = built.monthlyCerts;
      }
    }
  }

  if (annualEvents && annualCerts && (!monthlyEvents || !monthlyCerts)) {
    if (matchesOfficialDefaultRosterAndAnnual(annualEvents, annualCerts, normalizedSpecialists)) {
      monthlyEvents = monthlyEvents ?? cloneDefaultMonthlyEvents();
      monthlyCerts = monthlyCerts ?? cloneDefaultMonthlyCerts();
    } else {
      const built = buildMonthlyPlansFromAnnual(
        annualEvents,
        annualCerts,
        normalizedSpecialists
      );
      monthlyEvents = built.monthlyEvents;
      monthlyCerts = built.monthlyCerts;
    }
  } else if ((!annualEvents || !annualCerts) && monthlyEvents && monthlyCerts) {
    const derived = deriveAnnualFromMonthly(
      monthlyEvents,
      monthlyCerts,
      normalizedSpecialists
    );
    annualEvents = derived.annualEvents;
    annualCerts = derived.annualCerts;
  }

  const validSpecialistId =
    typeof parsed.activeSpecialistId === 'string' &&
    normalizedSpecialists.some((s) => s.id === parsed.activeSpecialistId)
      ? parsed.activeSpecialistId
      : normalizedSpecialists[0]?.id ?? defaults.activeSpecialistId;

  const baseIntakePlan = cloneDefaultDataIntakePlan();
  if (parsed.dataIntakeMonthlyPlan && typeof parsed.dataIntakeMonthlyPlan === 'object') {
    for (const m of ETHIOPIAN_MONTHS) {
      const mPlan = parsed.dataIntakeMonthlyPlan[m.id];
      if (!mPlan || typeof mPlan !== 'object') continue;
      for (const cat of EVENT_CATS) {
        const catPlan = mPlan[cat];
        if (!catPlan || typeof catPlan !== 'object') continue;
        for (const st of DATA_INTAKE_STAGES) {
          if (catPlan[st] !== undefined) {
            baseIntakePlan[m.id][cat][st] = sanitizeNonNegativeInt(catPlan[st]);
          }
        }
      }
    }
  }

  const normalizedState: PersistedState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activeRole:
      parsed.activeRole === 'specialist' || parsed.activeRole === 'team_leader'
        ? parsed.activeRole
        : defaults.activeRole,
    activeSpecialistId: validSpecialistId,
    officeSettings: {
      ...officeSettings,
      autoFiscalYearRollover: officeSettings.autoFiscalYearRollover ?? true,
    },
    specialists: normalizedSpecialists,
    records,
    dataIntakeRecords,
    dataIntakeMonthlyPlan: baseIntakePlan,
    annualEvents: annualEvents ?? defaults.annualEvents,
    annualCerts: annualCerts ?? defaults.annualCerts,
    monthlyEvents: monthlyEvents ?? defaults.monthlyEvents,
    monthlyCerts: monthlyCerts ?? defaults.monthlyCerts,
    standardOverrides: parsed.standardOverrides ?? {},
    specialistLeaves,
    customHolidays: Array.isArray(parsed.customHolidays) ? parsed.customHolidays : [],
    disabledHolidayIds: Array.isArray(parsed.disabledHolidayIds)
      ? parsed.disabledHolidayIds
      : [],
    archivedFiscalYears:
      parsed.archivedFiscalYears && typeof parsed.archivedFiscalYears === 'object'
        ? parsed.archivedFiscalYears
        : {},
    dismissedReportNotifications:
      parsed.dismissedReportNotifications &&
      typeof parsed.dismissedReportNotifications === 'object'
        ? parsed.dismissedReportNotifications
        : {},
  };

  return applyFiscalYearRolloverIfNeeded(normalizedState);
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return applyFiscalYearRolloverIfNeeded(getDefaultState());
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return normalizePersistedState(parsed);
  } catch {
    return applyFiscalYearRolloverIfNeeded(getDefaultState());
  }
}

export function useCrrsaStore() {
  const [state, setState] = useState<PersistedState>(() => loadState());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted environments
    }
  }, [state]);

  // Automatic fiscal year rollover check on window focus & hourly interval
  useEffect(() => {
    const checkRollover = () => {
      setState((prev) => applyFiscalYearRolloverIfNeeded(prev));
    };
    window.addEventListener('focus', checkRollover);
    const timer = window.setInterval(checkRollover, 60 * 60 * 1000);
    return () => {
      window.removeEventListener('focus', checkRollover);
      window.clearInterval(timer);
    };
  }, []);

  const setActiveSession = useCallback(
    (role: UserRole, specialistId?: SpecialistId) => {
      setState((prev) => ({
        ...prev,
        activeRole: role,
        activeSpecialistId: specialistId ?? prev.activeSpecialistId,
      }));
    },
    []
  );

  const addRecord = useCallback(
    (input: Omit<RegistrationRecord, 'id' | 'createdAt'>) => {
      const newRecord: RegistrationRecord = {
        ...input,
        quantity: Math.max(1, sanitizeNonNegativeInt(input.quantity)),
        id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        records: [newRecord, ...prev.records],
      }));
      return newRecord;
    },
    []
  );

  const updateRecord = useCallback(
    (id: string, patch: Partial<Omit<RegistrationRecord, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        records: prev.records.map((r) =>
          r.id === id
            ? {
                ...r,
                ...patch,
                quantity:
                  patch.quantity !== undefined
                    ? Math.max(1, sanitizeNonNegativeInt(patch.quantity))
                    : r.quantity,
              }
            : r
        ),
      }));
    },
    []
  );

  const deleteRecord = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      records: prev.records.filter((r) => r.id !== id),
    }));
  }, []);

  const addSpecialist = useCallback((input: AddSpecialistInput): SpecialistProfile => {
    let created: SpecialistProfile | null = null;
    setState((prev) => {
      const scope: SpecialistServiceScope =
        input.serviceScope ?? (input.timelyBirthOnly ? 'timely_birth' : 'events');
      const isCertOnly = scope === 'certificates';
      const isTimelyOnly = scope === 'timely_birth' || scope === 'timely_birth_both';
      const isTimelyBoth = scope === 'timely_birth_both';
      const isBoth = scope === 'both';

      const prefix = isCertOnly ? 'c' : 'b';
      const existingNums = prev.specialists
        .map((s) => {
          const m = new RegExp(`^${prefix}(\\d+)$`).exec(s.id);
          return m ? Number(m[1]) : 0;
        })
        .filter((n) => Number.isFinite(n));
      const samePrefixCount = prev.specialists.filter((s) =>
        isCertOnly ? getSpecialistServiceScope(s) === 'certificates' : isSpecialistEligibleForAnyEvent(s)
      ).length;
      const nextNum = Math.max(samePrefixCount, ...existingNums, 0) + 1;
      const newId = `${prefix}${nextNum}`;

      const defaultCode = isCertOnly
        ? nextNum === 1
          ? 'የመረጃ ቅበላና አቅርቦት ባለሙያ'
          : `የመረጃ ቅበላና አቅርቦት ባለሙያ ${nextNum}`
        : `የክብር መዝገብ ባለሙያ ${nextNum}${isTimelyOnly ? ' (ጤና ጣቢያ)' : ''}`;

      const ruleType: MidYearPlanRuleType =
        input.distributionRule ??
        prev.officeSettings.midYearPlanRule?.ruleType ??
        'redistribute_remaining_months';
      const effectiveStartMonthId: EthiopianMonthId =
        input.effectiveStartMonthId ??
        prev.officeSettings.midYearPlanRule?.effectiveStartMonthId ??
        'hidar';
      const customSharePercent = Math.max(
        0,
        sanitizeNonNegativeInt(
          input.customSharePercent ??
            prev.officeSettings.midYearPlanRule?.customSharePercent ??
            100
        )
      );

      const cleanPassword = input.password?.trim() || undefined;
      const profile: SpecialistProfile = {
        id: newId,
        codeLabel: input.codeLabel?.trim() || defaultCode,
        fullName: input.fullName.trim(),
        title:
          input.title.trim() ||
          (isCertOnly
            ? 'የመረጃ ቅበላና አቅርቦት ባለሙያ'
            : isTimelyBoth
              ? 'የጤና ጣቢያ የክብር መዝገብ እና የመረጃ ቅበላ ባለሙያ'
              : isTimelyOnly
                ? 'የጤና ጣቢያ የክብር መዝገብ ሹም ባለሙያ'
                : isBoth
                  ? 'የክብር መዝገብ ሹም እና የመረጃ ቅበላና አቅርቦት ባለሙያ'
                  : 'የክብር መዝገብ ሹም ባለሙያ'),
        stationNote: input.stationNote.trim() || 'ወረዳ 02',
        ...(cleanPassword ? { password: cleanPassword } : {}),
        serviceScope: scope,
        timelyBirthOnly: isTimelyOnly,
        addedMidYearMonthId: effectiveStartMonthId,
        addedMidYearRule: ruleType,
      };
      created = profile;

      const nextSpecialists = [...prev.specialists, profile];
      const startMonthIdx = Math.max(
        0,
        ETHIOPIAN_MONTHS.findIndex((m) => m.id === effectiveStartMonthId)
      );

      if (ruleType === 'redistribute_all_equally') {
        const nextAnnualEvents = {} as AnnualEventTargets;
        for (const c of EVENT_CATS) {
          nextAnnualEvents[c] = {} as Record<TimingStatus, SpecialistTargetMap>;
          for (const t of TIMINGS) {
            nextAnnualEvents[c][t] = splitWoredaEventTargetEqually(
              c,
              t,
              prev.annualEvents[c][t].woreda,
              nextSpecialists
            );
          }
        }
        const nextAnnualCerts = {} as AnnualCertificateTargets;
        for (const ct of CERT_TYPES) {
          nextAnnualCerts[ct] = splitWoredaCertTargetEqually(
            prev.annualCerts[ct].woreda,
            nextSpecialists
          );
        }
        const { monthlyEvents, monthlyCerts } = buildMonthlyPlansFromAnnual(
          nextAnnualEvents,
          nextAnnualCerts,
          nextSpecialists
        );
        return {
          ...prev,
          specialists: nextSpecialists,
          annualEvents: nextAnnualEvents,
          annualCerts: nextAnnualCerts,
          monthlyEvents,
          monthlyCerts,
          officeSettings: {
            ...prev.officeSettings,
            midYearPlanRule: {
              ruleType,
              effectiveStartMonthId,
              customSharePercent,
            },
          },
        };
      }

      if (
        ruleType === 'redistribute_remaining_months' ||
        ruleType === 'add_custom_target'
      ) {
        const nextMonthlyEvents: MonthlyEventTargets[] = prev.monthlyEvents.map((mRow) => {
          const mIdx = ETHIOPIAN_MONTHS.findIndex((m) => m.id === mRow.monthId);
          const isEffective = mIdx >= startMonthIdx;
          const updatedMonth = { monthId: mRow.monthId } as MonthlyEventTargets;

          for (const c of EVENT_CATS) {
            updatedMonth[c] = {} as Record<TimingStatus, SpecialistTargetMap>;
            for (const t of TIMINGS) {
              const prevCell = mRow[c][t];
              const eligiblePrev = prev.specialists.filter((sp) =>
                isSpecialistEligibleForEvent(sp, c, t)
              );
              const eligibleWithNew = nextSpecialists.filter((sp) =>
                isSpecialistEligibleForEvent(sp, c, t)
              );
              const newSpEligible = isSpecialistEligibleForEvent(profile, c, t);

              if (!isEffective || !newSpEligible) {
                const cell: SpecialistTargetMap = { ...prevCell, [newId]: 0 };
                cell.woreda = sumSpecialistsForRow(cell, nextSpecialists);
                updatedMonth[c][t] = cell;
              } else if (ruleType === 'redistribute_remaining_months') {
                const monthTotal = sumSpecialistsForRow(prevCell, prev.specialists);
                const shares = distributeIntegerEqually(
                  monthTotal,
                  eligibleWithNew.length
                );
                const cell: SpecialistTargetMap = { woreda: monthTotal };
                for (const sp of nextSpecialists) {
                  cell[sp.id] = 0;
                }
                eligibleWithNew.forEach((sp, idx) => {
                  cell[sp.id] = shares[idx];
                });
                cell.woreda = sumSpecialistsForRow(cell, nextSpecialists);
                updatedMonth[c][t] = cell;
              } else {
                // add_custom_target: keep existing specialists intact, add share for new specialist
                const existingSum = eligiblePrev.reduce(
                  (sum, sp) => sum + sanitizeNonNegativeInt(prevCell[sp.id] ?? 0),
                  0
                );
                const avgShare =
                  eligiblePrev.length > 0 ? existingSum / eligiblePrev.length : 0;
                const newVal = Math.max(
                  0,
                  Math.round((avgShare * customSharePercent) / 100)
                );
                const cell: SpecialistTargetMap = { ...prevCell, [newId]: newVal };
                cell.woreda = sumSpecialistsForRow(cell, nextSpecialists);
                updatedMonth[c][t] = cell;
              }
            }
          }
          return updatedMonth;
        });

        const nextMonthlyCerts: MonthlyCertificateTargets[] = prev.monthlyCerts.map(
          (mRow) => {
            const mIdx = ETHIOPIAN_MONTHS.findIndex((m) => m.id === mRow.monthId);
            const isEffective = mIdx >= startMonthIdx;
            const updatedMonth = { monthId: mRow.monthId } as MonthlyCertificateTargets;

            for (const ct of CERT_TYPES) {
              const prevCell = mRow[ct];
              const eligiblePrev = prev.specialists.filter(isSpecialistEligibleForCertServices);
              const eligibleWithNew = nextSpecialists.filter(isSpecialistEligibleForCertServices);
              const newSpEligible = isSpecialistEligibleForCertServices(profile);

              if (!isEffective || !newSpEligible) {
                const cell: SpecialistTargetMap = { ...prevCell, [newId]: 0 };
                cell.woreda = sumSpecialistsForRow(cell, nextSpecialists);
                updatedMonth[ct] = cell;
              } else if (ruleType === 'redistribute_remaining_months') {
                const monthTotal = sumSpecialistsForRow(prevCell, prev.specialists);
                const shares = distributeIntegerEqually(
                  monthTotal,
                  eligibleWithNew.length
                );
                const cell: SpecialistTargetMap = { woreda: monthTotal };
                for (const sp of nextSpecialists) {
                  cell[sp.id] = 0;
                }
                eligibleWithNew.forEach((sp, idx) => {
                  cell[sp.id] = shares[idx];
                });
                cell.woreda = sumSpecialistsForRow(cell, nextSpecialists);
                updatedMonth[ct] = cell;
              } else {
                const existingSum = eligiblePrev.reduce(
                  (sum, sp) => sum + sanitizeNonNegativeInt(prevCell[sp.id] ?? 0),
                  0
                );
                const avgShare =
                  eligiblePrev.length > 0 ? existingSum / eligiblePrev.length : 0;
                const newVal = Math.max(
                  0,
                  Math.round((avgShare * customSharePercent) / 100)
                );
                const cell: SpecialistTargetMap = { ...prevCell, [newId]: newVal };
                cell.woreda = sumSpecialistsForRow(cell, nextSpecialists);
                updatedMonth[ct] = cell;
              }
            }
            return updatedMonth;
          }
        );

        const { annualEvents: derivedEvents, annualCerts: derivedCerts } =
          deriveAnnualFromMonthly(nextMonthlyEvents, nextMonthlyCerts, nextSpecialists);

        return {
          ...prev,
          specialists: nextSpecialists,
          annualEvents: derivedEvents,
          annualCerts: derivedCerts,
          monthlyEvents: nextMonthlyEvents,
          monthlyCerts: nextMonthlyCerts,
          officeSettings: {
            ...prev.officeSettings,
            midYearPlanRule: {
              ruleType,
              effectiveStartMonthId,
              customSharePercent,
            },
          },
        };
      }

      // Default / 'manual_zero': keep existing specialists unchanged, set newId to 0
      const nextAnnualEvents = {} as AnnualEventTargets;
      for (const c of EVENT_CATS) {
        nextAnnualEvents[c] = {} as Record<TimingStatus, SpecialistTargetMap>;
        for (const t of TIMINGS) {
          nextAnnualEvents[c][t] = {
            ...prev.annualEvents[c][t],
            [newId]: 0,
          };
        }
      }

      const nextAnnualCerts = {} as AnnualCertificateTargets;
      for (const ct of CERT_TYPES) {
        nextAnnualCerts[ct] = {
          ...prev.annualCerts[ct],
          [newId]: 0,
        };
      }

      const { monthlyEvents, monthlyCerts } = buildMonthlyPlansFromAnnual(
        nextAnnualEvents,
        nextAnnualCerts,
        nextSpecialists
      );

      return {
        ...prev,
        specialists: nextSpecialists,
        annualEvents: nextAnnualEvents,
        annualCerts: nextAnnualCerts,
        monthlyEvents,
        monthlyCerts,
        officeSettings: {
          ...prev.officeSettings,
          midYearPlanRule: {
            ruleType,
            effectiveStartMonthId,
            customSharePercent,
          },
        },
      };
    });

    return (
      created ?? {
        id: `sp_${Date.now()}`,
        codeLabel: input.codeLabel?.trim() || 'አዲስ ባለሙያ',
        fullName: input.fullName.trim(),
        title: input.title.trim() || 'የክብር መዝገብ ሹም ባለሙያ',
        stationNote: input.stationNote.trim() || 'ወረዳ 02',
        serviceScope: input.serviceScope ?? 'events',
        timelyBirthOnly: Boolean(input.timelyBirthOnly),
      }
    );
  }, []);

  const updateSpecialist = useCallback(
    (id: SpecialistId, patch: Partial<SpecialistProfile>) => {
      setState((prev) => {
        const nextSpecialists = prev.specialists.map((s) => {
          if (s.id !== id) return s;
          const merged: SpecialistProfile = { ...s, ...patch };
          const currentScope = getSpecialistServiceScope(s);
          const resolvedScope: SpecialistServiceScope =
            patch.serviceScope !== undefined
              ? patch.serviceScope
              : patch.timelyBirthOnly !== undefined
                ? patch.timelyBirthOnly
                  ? currentScope === 'timely_birth_both'
                    ? 'timely_birth_both'
                    : 'timely_birth'
                  : currentScope === 'certificates'
                    ? 'certificates'
                    : currentScope === 'both' || currentScope === 'timely_birth_both'
                      ? 'both'
                      : currentScope === 'events_certs'
                        ? 'events_certs'
                        : 'events'
                : currentScope;
          const cleanMergedPassword =
            patch.password !== undefined
              ? patch.password.trim() || undefined
              : merged.password?.trim() || undefined;
          return {
            ...merged,
            password: cleanMergedPassword,
            serviceScope: resolvedScope,
            timelyBirthOnly:
              resolvedScope === 'timely_birth' || resolvedScope === 'timely_birth_both',
          };
        });

        if (patch.serviceScope === undefined && patch.timelyBirthOnly === undefined) {
          return {
            ...prev,
            specialists: nextSpecialists,
          };
        }

        // Recompute monthly & woreda totals if service scope / eligibility changed
        const nextAnnualEvents = {} as AnnualEventTargets;
        const updatedSp = nextSpecialists.find((s) => s.id === id);
        for (const c of EVENT_CATS) {
          nextAnnualEvents[c] = {} as Record<TimingStatus, SpecialistTargetMap>;
          for (const t of TIMINGS) {
            const row = { ...prev.annualEvents[c][t] };
            if (updatedSp && !isSpecialistEligibleForEvent(updatedSp, c, t)) {
              row[id] = 0;
            }
            row.woreda = sumSpecialistsForRow(row, nextSpecialists);
            nextAnnualEvents[c][t] = row;
          }
        }

        const nextAnnualCerts = {} as AnnualCertificateTargets;
        for (const ct of CERT_TYPES) {
          const row = { ...prev.annualCerts[ct] };
          if (updatedSp && !isSpecialistEligibleForCertServices(updatedSp)) {
            row[id] = 0;
          }
          row.woreda = sumSpecialistsForRow(row, nextSpecialists);
          nextAnnualCerts[ct] = row;
        }

        const { monthlyEvents, monthlyCerts } = buildMonthlyPlansFromAnnual(
          nextAnnualEvents,
          nextAnnualCerts,
          nextSpecialists
        );

        return {
          ...prev,
          specialists: nextSpecialists,
          annualEvents: nextAnnualEvents,
          annualCerts: nextAnnualCerts,
          monthlyEvents,
          monthlyCerts,
        };
      });
    },
    []
  );

  const removeSpecialist = useCallback((id: SpecialistId) => {
    setState((prev) => {
      if (prev.specialists.length <= 1) return prev;
      const nextSpecialists = prev.specialists.filter((s) => s.id !== id);

      const nextAnnualEvents = {} as AnnualEventTargets;
      for (const c of EVENT_CATS) {
        nextAnnualEvents[c] = {} as Record<TimingStatus, SpecialistTargetMap>;
        for (const t of TIMINGS) {
          const row: SpecialistTargetMap = { ...prev.annualEvents[c][t] };
          delete row[id];
          row.woreda = sumSpecialistsForRow(row, nextSpecialists);
          nextAnnualEvents[c][t] = row;
        }
      }

      const nextAnnualCerts = {} as AnnualCertificateTargets;
      for (const ct of CERT_TYPES) {
        const row: SpecialistTargetMap = { ...prev.annualCerts[ct] };
        delete row[id];
        row.woreda = sumSpecialistsForRow(row, nextSpecialists);
        nextAnnualCerts[ct] = row;
      }

      const { monthlyEvents, monthlyCerts } = buildMonthlyPlansFromAnnual(
        nextAnnualEvents,
        nextAnnualCerts,
        nextSpecialists
      );

      return {
        ...prev,
        specialists: nextSpecialists,
        activeSpecialistId:
          prev.activeSpecialistId === id
            ? nextSpecialists[0].id
            : prev.activeSpecialistId,
        annualEvents: nextAnnualEvents,
        annualCerts: nextAnnualCerts,
        monthlyEvents,
        monthlyCerts,
      };
    });
  }, []);

  const updateOfficeSettings = useCallback((patch: Partial<OfficeSettings>) => {
    setState((prev) => ({
      ...prev,
      officeSettings: { ...prev.officeSettings, ...patch },
    }));
  }, []);

  const updateStandardRowMeta = useCallback(
    (scopeKey: string, taskId: string, patch: StandardRowMetaOverride) => {
      const key = `${scopeKey}_${taskId}`;
      setState((prev) => ({
        ...prev,
        standardOverrides: {
          ...prev.standardOverrides,
          [key]: { ...prev.standardOverrides[key], ...patch },
        },
      }));
    },
    []
  );

  const setAnnualEventSpecialistTarget = useCallback(
    (
      eventCategory: EventCategory,
      timingStatus: TimingStatus,
      specialistKey: SpecialistId,
      value: number
    ) => {
      const cleanVal = sanitizeNonNegativeInt(value);
      setState((prev) => {
        const sp = prev.specialists.find((s) => s.id === specialistKey);
        const currentTriplet = prev.annualEvents[eventCategory][timingStatus];
        const allowed = sp
          ? isSpecialistEligibleForEvent(sp, eventCategory, timingStatus)
          : false;
        const nextTriplet: SpecialistTargetMap = {
          ...currentTriplet,
          [specialistKey]: allowed ? cleanVal : 0,
        };
        nextTriplet.woreda = sumSpecialistsForRow(nextTriplet, prev.specialists);

        const nextAnnualEvents: AnnualEventTargets = {
          ...prev.annualEvents,
          [eventCategory]: {
            ...prev.annualEvents[eventCategory],
            [timingStatus]: nextTriplet,
          },
        };
        const { monthlyEvents, monthlyCerts } = buildMonthlyPlansFromAnnual(
          nextAnnualEvents,
          prev.annualCerts,
          prev.specialists
        );
        return {
          ...prev,
          annualEvents: nextAnnualEvents,
          monthlyEvents,
          monthlyCerts,
        };
      });
    },
    []
  );

  const setAnnualEventWoredaAndDistribute = useCallback(
    (eventCategory: EventCategory, timingStatus: TimingStatus, woredaTotal: number) => {
      setState((prev) => {
        const nextTriplet = splitWoredaEventTargetEqually(
          eventCategory,
          timingStatus,
          woredaTotal,
          prev.specialists
        );
        const nextAnnualEvents: AnnualEventTargets = {
          ...prev.annualEvents,
          [eventCategory]: {
            ...prev.annualEvents[eventCategory],
            [timingStatus]: nextTriplet,
          },
        };
        const { monthlyEvents, monthlyCerts } = buildMonthlyPlansFromAnnual(
          nextAnnualEvents,
          prev.annualCerts,
          prev.specialists
        );
        return {
          ...prev,
          annualEvents: nextAnnualEvents,
          monthlyEvents,
          monthlyCerts,
        };
      });
    },
    []
  );

  const setAnnualCertSpecialistTarget = useCallback(
    (certType: CertificateType, specialistKey: SpecialistId, value: number) => {
      const cleanVal = sanitizeNonNegativeInt(value);
      setState((prev) => {
        const sp = prev.specialists.find((s) => s.id === specialistKey);
        const allowed = sp ? isSpecialistEligibleForCertServices(sp) : false;
        const nextRow: SpecialistTargetMap = {
          ...prev.annualCerts[certType],
          [specialistKey]: allowed ? cleanVal : 0,
        };
        nextRow.woreda = sumSpecialistsForRow(nextRow, prev.specialists);

        const nextAnnualCerts: AnnualCertificateTargets = {
          ...prev.annualCerts,
          [certType]: nextRow,
        };
        const { monthlyEvents, monthlyCerts } = buildMonthlyPlansFromAnnual(
          prev.annualEvents,
          nextAnnualCerts,
          prev.specialists
        );
        return {
          ...prev,
          annualCerts: nextAnnualCerts,
          monthlyEvents,
          monthlyCerts,
        };
      });
    },
    []
  );

  const setAnnualCertWoredaAndDistribute = useCallback(
    (certType: CertificateType, woredaTotal: number) => {
      setState((prev) => {
        const nextRow = splitWoredaCertTargetEqually(woredaTotal, prev.specialists);
        const nextAnnualCerts: AnnualCertificateTargets = {
          ...prev.annualCerts,
          [certType]: nextRow,
        };
        const { monthlyEvents, monthlyCerts } = buildMonthlyPlansFromAnnual(
          prev.annualEvents,
          nextAnnualCerts,
          prev.specialists
        );
        return {
          ...prev,
          annualCerts: nextAnnualCerts,
          monthlyEvents,
          monthlyCerts,
        };
      });
    },
    []
  );

  const redistributeAllAnnualEqually = useCallback(() => {
    setState((prev) => {
      const nextAnnualEvents = {} as AnnualEventTargets;
      for (const c of EVENT_CATS) {
        nextAnnualEvents[c] = {} as Record<TimingStatus, SpecialistTargetMap>;
        for (const t of TIMINGS) {
          const total = prev.annualEvents[c][t].woreda;
          nextAnnualEvents[c][t] = splitWoredaEventTargetEqually(
            c,
            t,
            total,
            prev.specialists
          );
        }
      }

      const nextAnnualCerts = {} as AnnualCertificateTargets;
      for (const ct of CERT_TYPES) {
        nextAnnualCerts[ct] = splitWoredaCertTargetEqually(
          prev.annualCerts[ct].woreda,
          prev.specialists
        );
      }

      const { monthlyEvents, monthlyCerts } = buildMonthlyPlansFromAnnual(
        nextAnnualEvents,
        nextAnnualCerts,
        prev.specialists
      );
      return {
        ...prev,
        annualEvents: nextAnnualEvents,
        annualCerts: nextAnnualCerts,
        monthlyEvents,
        monthlyCerts,
      };
    });
  }, []);

  const confirmAnnualPlan = useCallback(
    (
      nextAnnualEvents: AnnualEventTargets,
      nextAnnualCerts: AnnualCertificateTargets,
      nextDataIntakePlan?: DataIntakeMonthlyPlan
    ) => {
      setState((prev) => {
        const useOfficialMonthly = matchesOfficialDefaultRosterAndAnnual(
          nextAnnualEvents,
          nextAnnualCerts,
          prev.specialists
        );
        const { monthlyEvents, monthlyCerts } = useOfficialMonthly
          ? {
              monthlyEvents: cloneDefaultMonthlyEvents(),
              monthlyCerts: cloneDefaultMonthlyCerts(),
            }
          : buildMonthlyPlansFromAnnual(
              nextAnnualEvents,
              nextAnnualCerts,
              prev.specialists
            );
        return {
          ...prev,
          annualEvents: nextAnnualEvents,
          annualCerts: nextAnnualCerts,
          monthlyEvents,
          monthlyCerts,
          dataIntakeMonthlyPlan: nextDataIntakePlan ?? prev.dataIntakeMonthlyPlan,
          officeSettings: {
            ...prev.officeSettings,
            planConfirmedAt: new Date().toISOString(),
          },
        };
      });
    },
    []
  );

  const resetPlansToOfficialDefaults = useCallback(() => {
    setState((prev) => {
      const baseEvents = cloneDefaultAnnualEvents();
      const baseCerts = cloneDefaultAnnualCerts();
      const hasCustomSpecialists =
        prev.specialists.length !== DEFAULT_SPECIALISTS.length ||
        prev.specialists.some((sp) => {
          const def = DEFAULT_SPECIALISTS.find((d) => d.id === sp.id);
          return !def || getSpecialistServiceScope(sp) !== def.serviceScope;
        });

      let annualEvents = baseEvents;
      let annualCerts = baseCerts;

      if (hasCustomSpecialists) {
        annualEvents = {} as AnnualEventTargets;
        for (const c of EVENT_CATS) {
          annualEvents[c] = {} as Record<TimingStatus, SpecialistTargetMap>;
          for (const t of TIMINGS) {
            annualEvents[c][t] = splitWoredaEventTargetEqually(
              c,
              t,
              baseEvents[c][t].woreda,
              prev.specialists
            );
          }
        }
        annualCerts = {} as AnnualCertificateTargets;
        for (const ct of CERT_TYPES) {
          annualCerts[ct] = splitWoredaCertTargetEqually(
            baseCerts[ct].woreda,
            prev.specialists
          );
        }
      }

      const { monthlyEvents, monthlyCerts } = !hasCustomSpecialists
        ? {
            monthlyEvents: cloneDefaultMonthlyEvents(),
            monthlyCerts: cloneDefaultMonthlyCerts(),
          }
        : buildMonthlyPlansFromAnnual(
            annualEvents,
            annualCerts,
            prev.specialists
          );
      return {
        ...prev,
        annualEvents,
        annualCerts,
        monthlyEvents,
        monthlyCerts,
        dataIntakeMonthlyPlan: cloneDefaultDataIntakePlan(),
        officeSettings: {
          ...prev.officeSettings,
          planConfirmedAt: undefined,
        },
      };
    });
  }, []);

  const updateMonthlyEventTarget = useCallback(
    (
      monthId: MonthlyEventTargets['monthId'],
      eventCategory: keyof Omit<MonthlyEventTargets, 'monthId'>,
      timingStatus: 'timely' | 'late' | 'overdue',
      specialistKey: SpecialistId,
      value: number
    ) => {
      const cleanVal = sanitizeNonNegativeInt(value);
      setState((prev) => {
        const sp = prev.specialists.find((s) => s.id === specialistKey);
        const allowed = sp
          ? isSpecialistEligibleForEvent(sp, eventCategory, timingStatus)
          : false;
        const nextMonthlyEvents = prev.monthlyEvents.map((m) => {
          if (m.monthId !== monthId) return m;
          const updatedTiming: SpecialistTargetMap = {
            ...m[eventCategory][timingStatus],
            [specialistKey]: allowed ? cleanVal : 0,
          };
          updatedTiming.woreda = sumSpecialistsForRow(updatedTiming, prev.specialists);
          return {
            ...m,
            [eventCategory]: {
              ...m[eventCategory],
              [timingStatus]: updatedTiming,
            },
          };
        });
        const { annualEvents } = deriveAnnualFromMonthly(
          nextMonthlyEvents,
          prev.monthlyCerts,
          prev.specialists
        );
        return {
          ...prev,
          annualEvents,
          monthlyEvents: nextMonthlyEvents,
        };
      });
    },
    []
  );

  const updateMonthlyCertTarget = useCallback(
    (
      monthId: MonthlyCertificateTargets['monthId'],
      certType: keyof Omit<MonthlyCertificateTargets, 'monthId'>,
      specialistKey: SpecialistId,
      value: number
    ) => {
      const cleanVal = sanitizeNonNegativeInt(value);
      setState((prev) => {
        const sp = prev.specialists.find((s) => s.id === specialistKey);
        const allowed = sp ? isSpecialistEligibleForCertServices(sp) : false;
        const nextMonthlyCerts = prev.monthlyCerts.map((m) => {
          if (m.monthId !== monthId) return m;
          const updatedCert: SpecialistTargetMap = {
            ...m[certType],
            [specialistKey]: allowed ? cleanVal : 0,
          };
          updatedCert.woreda = sumSpecialistsForRow(updatedCert, prev.specialists);
          return {
            ...m,
            [certType]: updatedCert,
          };
        });
        const { annualCerts } = deriveAnnualFromMonthly(
          prev.monthlyEvents,
          nextMonthlyCerts,
          prev.specialists
        );
        return {
          ...prev,
          annualCerts,
          monthlyCerts: nextMonthlyCerts,
        };
      });
    },
    []
  );

  const addDataIntakeRecord = useCallback(
    (input: Omit<DataIntakeRecord, 'id' | 'createdAt'>) => {
      const newRecord: DataIntakeRecord = {
        ...input,
        maleCount: sanitizeNonNegativeInt(input.maleCount),
        femaleCount: sanitizeNonNegativeInt(input.femaleCount),
        id: `di_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        dataIntakeRecords: [newRecord, ...prev.dataIntakeRecords],
      }));
      return newRecord;
    },
    []
  );

  const updateDataIntakeRecord = useCallback(
    (id: string, patch: Partial<Omit<DataIntakeRecord, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        dataIntakeRecords: prev.dataIntakeRecords.map((r) =>
          r.id === id
            ? {
                ...r,
                ...patch,
                maleCount:
                  patch.maleCount !== undefined
                    ? sanitizeNonNegativeInt(patch.maleCount)
                    : r.maleCount,
                femaleCount:
                  patch.femaleCount !== undefined
                    ? sanitizeNonNegativeInt(patch.femaleCount)
                    : r.femaleCount,
              }
            : r
        ),
      }));
    },
    []
  );

  const deleteDataIntakeRecord = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      dataIntakeRecords: prev.dataIntakeRecords.filter((r) => r.id !== id),
    }));
  }, []);

  const updateDataIntakeMonthlyPlanCell = useCallback(
    (
      monthId: EthiopianMonthId,
      eventCategory: EventCategory,
      stage: DataIntakeStage,
      value: number
    ) => {
      const cleanVal = sanitizeNonNegativeInt(value);
      setState((prev) => ({
        ...prev,
        dataIntakeMonthlyPlan: {
          ...prev.dataIntakeMonthlyPlan,
          [monthId]: {
            ...prev.dataIntakeMonthlyPlan[monthId],
            [eventCategory]: {
              ...prev.dataIntakeMonthlyPlan[monthId][eventCategory],
              [stage]: cleanVal,
            },
          },
        },
      }));
    },
    []
  );

  const resetDataIntakePlanToDefault = useCallback(() => {
    setState((prev) => ({
      ...prev,
      dataIntakeMonthlyPlan: cloneDefaultDataIntakePlan(),
    }));
  }, []);

  const addSpecialistLeave = useCallback(
    (input: Omit<SpecialistLeaveEntry, 'id' | 'createdAt'>) => {
      const entry: SpecialistLeaveEntry = {
        ...input,
        id: `lv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        specialistLeaves: [entry, ...prev.specialistLeaves],
      }));
      return entry;
    },
    []
  );

  const removeSpecialistLeave = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      specialistLeaves: prev.specialistLeaves.filter((l) => l.id !== id),
    }));
  }, []);

  const addCustomHoliday = useCallback(
    (input: Omit<PublicHolidayEntry, 'id' | 'isCustom'>) => {
      const entry: PublicHolidayEntry = {
        ...input,
        id: `hol_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        isCustom: true,
      };
      setState((prev) => ({
        ...prev,
        customHolidays: [...prev.customHolidays, entry],
      }));
      return entry;
    },
    []
  );

  const removeCustomHoliday = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      customHolidays: prev.customHolidays.filter((h) => h.id !== id),
    }));
  }, []);

  const toggleHolidayEnabled = useCallback((holidayId: string) => {
    setState((prev) => {
      const exists = prev.disabledHolidayIds.includes(holidayId);
      return {
        ...prev,
        disabledHolidayIds: exists
          ? prev.disabledHolidayIds.filter((id) => id !== holidayId)
          : [...prev.disabledHolidayIds, holidayId],
      };
    });
  }, []);

  const dismissMonthlyReportNotification = useCallback((notificationKey: string) => {
    setState((prev) => ({
      ...prev,
      dismissedReportNotifications: {
        ...prev.dismissedReportNotifications,
        [notificationKey]: new Date().toISOString(),
      },
    }));
  }, []);

  const dismissRolloverNotice = useCallback(() => {
    setState((prev) => ({
      ...prev,
      officeSettings: {
        ...prev.officeSettings,
        lastRolloverNotice: undefined,
      },
    }));
  }, []);

  const importStateJson = useCallback((jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<PersistedState>;
      if (!parsed || typeof parsed !== 'object') return false;
      setState(normalizePersistedState(parsed));
      return true;
    } catch {
      return false;
    }
  }, []);

  const resetAllData = useCallback(() => {
    const fresh = getDefaultState();
    setState(fresh);
  }, []);

  return {
    ...state,
    setActiveSession,
    addRecord,
    updateRecord,
    deleteRecord,
    addDataIntakeRecord,
    updateDataIntakeRecord,
    deleteDataIntakeRecord,
    updateDataIntakeMonthlyPlanCell,
    resetDataIntakePlanToDefault,
    addSpecialist,
    updateSpecialist,
    removeSpecialist,
    updateOfficeSettings,
    updateStandardRowMeta,
    setAnnualEventSpecialistTarget,
    setAnnualEventWoredaAndDistribute,
    setAnnualCertSpecialistTarget,
    setAnnualCertWoredaAndDistribute,
    redistributeAllAnnualEqually,
    confirmAnnualPlan,
    resetPlansToOfficialDefaults,
    updateMonthlyEventTarget,
    updateMonthlyCertTarget,
    addSpecialistLeave,
    removeSpecialistLeave,
    addCustomHoliday,
    removeCustomHoliday,
    toggleHolidayEnabled,
    dismissMonthlyReportNotification,
    dismissRolloverNotice,
    importStateJson,
    resetAllData,
  };
}
