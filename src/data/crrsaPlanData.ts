import {
  CertificateType,
  DataIntakeMonthlyPlan,
  DataIntakeStage,
  EthiopianMonthId,
  EventCategory,
  EventRegistrationType,
  MonthlyCertificateTargets,
  MonthlyEventTargets,
  OfficeSettings,
  QuarterId,
  SpecialistId,
  SpecialistProfile,
  StandardTaskDefinition,
  TimingStatus,
} from '../types/crrsa';

export const DEFAULT_OFFICE_SETTINGS: OfficeSettings = {
  officeName: 'የልደታ ክፍለ ከተማ ወረዳ 02 የሲቪል ምዝገባ እና የነዋሪነት አገልግሎት ጽ/ቤት',
  teamName: 'የኩነት ቡድን',
  fiscalYear: '2019',
  teamLeaderName: 'ደስታ በርሄ',
  leaderPin: '',
  autoFiscalYearRollover: true,
  midYearPlanRule: {
    ruleType: 'redistribute_remaining_months',
    effectiveStartMonthId: 'hidar',
    customSharePercent: 100,
  },
};

export const DEFAULT_SPECIALISTS: SpecialistProfile[] = [
  {
    id: 'b1',
    codeLabel: 'የክብር መዝገብ ባለሙያ 1',
    fullName: 'ሰኚ በቀለ',
    title: 'የክብር መዝገብ ሹም ባለሙያ',
    stationNote: 'ወረዳ 02',
    serviceScope: 'events_certs',
    timelyBirthOnly: false,
  },
  {
    id: 'b2',
    codeLabel: 'የክብር መዝገብ ባለሙያ 2',
    fullName: 'አሚራ መሀመድ',
    title: 'የክብር መዝገብ ሹም ባለሙያ',
    stationNote: 'ወረዳ 02',
    serviceScope: 'events_certs',
    timelyBirthOnly: false,
  },
  {
    id: 'b3',
    codeLabel: 'የክብር መዝገብ ባለሙያ 3 (ጤና ጣቢያ)',
    fullName: 'ሰኚ አማኑ',
    title: 'የጤና ጣቢያ የክብር መዝገብ ሹም እና የመረጃ ቅበላና አቅርቦት ባለሙያ',
    stationNote: 'ወረዳ 02',
    serviceScope: 'timely_birth_both',
    timelyBirthOnly: true,
  },
];

export const QUARTERS: { id: QuarterId; label: string; months: EthiopianMonthId[] }[] = [
  { id: 'q1', label: '1ኛ ሩብ አመት', months: ['hamle', 'nehase', 'meskerem'] },
  { id: 'q2', label: '2ኛ ሩብ አመት', months: ['tikimt', 'hidar', 'tahsas'] },
  { id: 'q3', label: '3ኛ ሩብ አመት', months: ['tir', 'yekatit', 'megabit'] },
  { id: 'q4', label: '4ኛ ሩብ አመት', months: ['miyazya', 'ginbot', 'sene'] },
];

export const ETHIOPIAN_MONTHS: {
  id: EthiopianMonthId;
  name: string;
  quarterId: QuarterId;
  order: number;
}[] = [
  { id: 'hamle', name: 'ሐምሌ', quarterId: 'q1', order: 1 },
  { id: 'nehase', name: 'ነሐሴ', quarterId: 'q1', order: 2 },
  { id: 'meskerem', name: 'መስከረም', quarterId: 'q1', order: 3 },
  { id: 'tikimt', name: 'ጥቅምት', quarterId: 'q2', order: 4 },
  { id: 'hidar', name: 'ህዳር', quarterId: 'q2', order: 5 },
  { id: 'tahsas', name: 'ታህሳስ', quarterId: 'q2', order: 6 },
  { id: 'tir', name: 'ጥር', quarterId: 'q3', order: 7 },
  { id: 'yekatit', name: 'የካቲት', quarterId: 'q3', order: 8 },
  { id: 'megabit', name: 'መጋቢት', quarterId: 'q3', order: 9 },
  { id: 'miyazya', name: 'ሚያዝያ', quarterId: 'q4', order: 10 },
  { id: 'ginbot', name: 'ግንቦት', quarterId: 'q4', order: 11 },
  { id: 'sene', name: 'ሰኔ', quarterId: 'q4', order: 12 },
];

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  birth: 'ልደት',
  marriage: 'ጋብቻ',
  divorce: 'ፍቺ',
  death: 'ሞት',
  adoption: 'ጉዲፈቻ',
};

export const EVENT_CATEGORY_CELL_STYLES: Record<
  EventCategory,
  {
    cellBg: string;
    subCellBg: string;
    rowHover: string;
    swatchBg: string;
    labelText: string;
  }
> = {
  birth: {
    cellBg: 'bg-sky-100 text-sky-950',
    subCellBg: 'bg-sky-50/75 text-slate-900',
    rowHover: 'hover:bg-sky-100/60',
    swatchBg: 'bg-sky-600',
    labelText: 'text-sky-950',
  },
  death: {
    cellBg: 'bg-rose-100 text-rose-950',
    subCellBg: 'bg-rose-50/75 text-slate-900',
    rowHover: 'hover:bg-rose-100/60',
    swatchBg: 'bg-rose-600',
    labelText: 'text-rose-950',
  },
  marriage: {
    cellBg: 'bg-emerald-100 text-emerald-950',
    subCellBg: 'bg-emerald-50/75 text-slate-900',
    rowHover: 'hover:bg-emerald-100/60',
    swatchBg: 'bg-emerald-600',
    labelText: 'text-emerald-950',
  },
  divorce: {
    cellBg: 'bg-amber-100 text-amber-950',
    subCellBg: 'bg-amber-50/75 text-slate-900',
    rowHover: 'hover:bg-amber-100/60',
    swatchBg: 'bg-amber-600',
    labelText: 'text-amber-950',
  },
  adoption: {
    cellBg: 'bg-violet-100 text-violet-950',
    subCellBg: 'bg-violet-50/75 text-slate-900',
    rowHover: 'hover:bg-violet-100/60',
    swatchBg: 'bg-violet-600',
    labelText: 'text-violet-950',
  },
};

export const TIMING_STATUS_LABELS: Record<TimingStatus, string> = {
  timely: 'በወቅቱ',
  late: 'በዘገየ',
  overdue: 'ጊዜ ገደቡ ያለፈ',
};

export const EVENT_REGISTRATION_TYPE_LABELS: Record<EventRegistrationType, string> = {
  new: 'አዲስ',
  correction: 'እርማት',
  copy: 'ግልባጭ',
  renewal: 'እድሳት',
};

export const CERTIFICATE_TYPE_LABELS: Record<CertificateType, string> = {
  correction: 'ዕርማት',
  renewal: 'እድሳት',
  copy: 'ግልባጭ',
  verification: 'ማመሳከር / ማረጋገጥ',
};

export const DATA_INTAKE_STAGES: DataIntakeStage[] = [
  'received',
  'verified',
  'organized',
  'returned',
];

export const DATA_INTAKE_STAGE_LABELS: Record<DataIntakeStage, string> = {
  received: 'ቅበላ ማድረግ',
  verified: 'መረጃ ማጣራት',
  organized: 'መረጃ ማደራጀት',
  returned: 'መረጃ ተመላሽ ማድረግ',
};

export const DATA_INTAKE_EVENT_ORDER: EventCategory[] = [
  'birth',
  'death',
  'marriage',
  'divorce',
  'adoption',
];

export const DEFAULT_MONTHLY_DATA_INTAKE_SINGLE_MONTH: Record<
  EventCategory,
  Record<DataIntakeStage, number>
> = {
  birth: { received: 75, verified: 75, organized: 75, returned: 0 },
  death: { received: 13, verified: 13, organized: 13, returned: 0 },
  marriage: { received: 12, verified: 12, organized: 12, returned: 0 },
  divorce: { received: 5, verified: 5, organized: 5, returned: 0 },
  adoption: { received: 0, verified: 0, organized: 0, returned: 0 },
};

export function cloneDefaultDataIntakePlan(): DataIntakeMonthlyPlan {
  const plan = {} as DataIntakeMonthlyPlan;
  for (const m of ETHIOPIAN_MONTHS) {
    plan[m.id] = {
      birth: { ...DEFAULT_MONTHLY_DATA_INTAKE_SINGLE_MONTH.birth },
      death: { ...DEFAULT_MONTHLY_DATA_INTAKE_SINGLE_MONTH.death },
      marriage: { ...DEFAULT_MONTHLY_DATA_INTAKE_SINGLE_MONTH.marriage },
      divorce: { ...DEFAULT_MONTHLY_DATA_INTAKE_SINGLE_MONTH.divorce },
      adoption: { ...DEFAULT_MONTHLY_DATA_INTAKE_SINGLE_MONTH.adoption },
    };
  }
  return plan;
}

// Standard completion time in minutes per single event registration
export const EVENT_STANDARD_MINUTES: Record<EventCategory, number> = {
  birth: 35,
  marriage: 51,
  death: 34,
  divorce: 41,
  adoption: 31,
};

export const CERTIFICATE_STANDARD_MINUTES: Record<CertificateType, number> = {
  correction: 25,
  renewal: 25,
  copy: 25,
  verification: 25,
};

export const DATA_INTAKE_STANDARD_MINUTES: Record<DataIntakeStage, number> = {
  received: 25,
  verified: 25,
  organized: 25,
  returned: 25,
};

export function getStandardMinutesForRecord(rec: {
  kind: 'event' | 'certificate';
  eventCategory?: EventCategory;
  certificateType?: CertificateType;
  dataIntakeTask?: DataIntakeStage;
}): number {
  if (rec.kind === 'event' && rec.eventCategory) {
    return EVENT_STANDARD_MINUTES[rec.eventCategory];
  }
  if (rec.kind === 'certificate' && rec.dataIntakeTask) {
    return DATA_INTAKE_STANDARD_MINUTES[rec.dataIntakeTask];
  }
  if (rec.kind === 'certificate' && rec.certificateType) {
    return CERTIFICATE_STANDARD_MINUTES[rec.certificateType];
  }
  return 25;
}

export function getRecordActualMinutesPerUnit(rec: {
  minutesPerUnit?: number;
  timeSpentHours: number;
  quantity: number;
}): number {
  if (typeof rec.minutesPerUnit === 'number' && Number.isFinite(rec.minutesPerUnit)) {
    return rec.minutesPerUnit;
  }
  const qty = Math.max(1, rec.quantity);
  return Math.round(((rec.timeSpentHours * 60) / qty) * 10) / 10;
}

export const ZERO_TRIPLET = { woreda: 0, b1: 0, b2: 0, b3: 0 };

// Exact monthly cascaded event targets from Pages 8-12 of the Woreda 02 2019 E.C. Cascading Plan PDF
const PDF_MONTHLY_EVENT_SERIES: Record<
  'birth' | 'marriage' | 'death' | 'divorce',
  Record<TimingStatus, { b1: number[]; b2: number[]; b3: number[] }>
> = {
  birth: {
    timely: {
      b3: [14, 14, 14, 13, 13, 13, 13, 13, 13, 13, 13, 13],
      b2: [14, 14, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13],
      b1: [14, 14, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13],
    },
    late: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1],
      b1: [2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1],
    },
    overdue: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 27, 27],
      b1: [28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 27, 27],
    },
  },
  marriage: {
    timely: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1],
      b1: [2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1],
    },
    late: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
      b1: [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
    },
    overdue: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3],
      b1: [4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3],
    },
  },
  death: {
    timely: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1],
      b1: [2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1],
    },
    late: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      b1: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    },
    overdue: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3],
      b1: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3],
    },
  },
  divorce: {
    timely: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],
      b1: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    late: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b1: [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    overdue: {
      b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      b2: [2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1],
      b1: [2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1],
    },
  },
};

function tripletAt(
  series: { b1: number[]; b2: number[]; b3: number[] },
  idx: number
): { woreda: number; b1: number; b2: number; b3: number } {
  const b1 = series.b1[idx] ?? 0;
  const b2 = series.b2[idx] ?? 0;
  const b3 = series.b3[idx] ?? 0;
  return { woreda: b1 + b2 + b3, b1, b2, b3 };
}

export const DEFAULT_MONTHLY_EVENT_TARGETS: MonthlyEventTargets[] = ETHIOPIAN_MONTHS.map(
  (m, idx) => ({
    monthId: m.id,
    birth: {
      timely: tripletAt(PDF_MONTHLY_EVENT_SERIES.birth.timely, idx),
      late: tripletAt(PDF_MONTHLY_EVENT_SERIES.birth.late, idx),
      overdue: tripletAt(PDF_MONTHLY_EVENT_SERIES.birth.overdue, idx),
    },
    death: {
      timely: tripletAt(PDF_MONTHLY_EVENT_SERIES.death.timely, idx),
      late: tripletAt(PDF_MONTHLY_EVENT_SERIES.death.late, idx),
      overdue: tripletAt(PDF_MONTHLY_EVENT_SERIES.death.overdue, idx),
    },
    marriage: {
      timely: tripletAt(PDF_MONTHLY_EVENT_SERIES.marriage.timely, idx),
      late: tripletAt(PDF_MONTHLY_EVENT_SERIES.marriage.late, idx),
      overdue: tripletAt(PDF_MONTHLY_EVENT_SERIES.marriage.overdue, idx),
    },
    divorce: {
      timely: tripletAt(PDF_MONTHLY_EVENT_SERIES.divorce.timely, idx),
      late: tripletAt(PDF_MONTHLY_EVENT_SERIES.divorce.late, idx),
      overdue: tripletAt(PDF_MONTHLY_EVENT_SERIES.divorce.overdue, idx),
    },
    adoption: {
      timely: { ...ZERO_TRIPLET },
      late: { ...ZERO_TRIPLET },
      overdue: { ...ZERO_TRIPLET },
    },
  })
);

// Official Annual Event Targets from Pages 5-12 of the Cascading Plan PDF (Total Events = 1,513)
export const OFFICIAL_ANNUAL_EVENT_TARGETS: Record<
  EventCategory,
  Record<TimingStatus, { woreda: number; b1: number; b2: number; b3: number }>
> = {
  birth: {
    timely: { woreda: 475, b1: 158, b2: 158, b3: 159 },
    late: { woreda: 36, b1: 18, b2: 18, b3: 0 },
    overdue: { woreda: 668, b1: 334, b2: 334, b3: 0 },
  },
  marriage: {
    timely: { woreda: 32, b1: 16, b2: 16, b3: 0 },
    late: { woreda: 11, b1: 5, b2: 6, b3: 0 },
    overdue: { woreda: 87, b1: 43, b2: 44, b3: 0 },
  },
  death: {
    timely: { woreda: 32, b1: 16, b2: 16, b3: 0 },
    late: { woreda: 25, b1: 12, b2: 13, b3: 0 },
    overdue: { woreda: 94, b1: 47, b2: 47, b3: 0 },
  },
  divorce: {
    timely: { woreda: 8, b1: 4, b2: 4, b3: 0 },
    late: { woreda: 6, b1: 3, b2: 3, b3: 0 },
    overdue: { woreda: 39, b1: 19, b2: 20, b3: 0 },
  },
  adoption: {
    timely: { ...ZERO_TRIPLET },
    late: { ...ZERO_TRIPLET },
    overdue: { ...ZERO_TRIPLET },
  },
};

export const OFFICIAL_ANNUAL_CERTIFICATE_TARGETS: Record<
  CertificateType,
  { woreda: number; b1: number; b2: number; b3: number }
> = {
  correction: { woreda: 7, b1: 3, b2: 4, b3: 0 },
  renewal: { woreda: 31, b1: 15, b2: 16, b3: 0 },
  copy: { woreda: 30, b1: 15, b2: 15, b3: 0 },
  verification: { woreda: 0, b1: 0, b2: 0, b3: 0 },
};

const PDF_MONTHLY_CERT_SERIES: Record<
  'correction' | 'renewal' | 'copy',
  { b1: number[]; b2: number[]; b3: number[] }
> = {
  correction: {
    b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    b2: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],
    b1: [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  renewal: {
    b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    b2: [2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1],
    b1: [2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  },
  copy: {
    b3: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    b2: [2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    b1: [2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  },
};

// Page 10 Monthly Certificate Services Targets (2019 E.C.)
export const DEFAULT_MONTHLY_CERTIFICATE_TARGETS: MonthlyCertificateTargets[] =
  ETHIOPIAN_MONTHS.map((m, idx) => ({
    monthId: m.id,
    correction: tripletAt(PDF_MONTHLY_CERT_SERIES.correction, idx),
    renewal: tripletAt(PDF_MONTHLY_CERT_SERIES.renewal, idx),
    copy: tripletAt(PDF_MONTHLY_CERT_SERIES.copy, idx),
    verification: { ...ZERO_TRIPLET },
  }));

// Pages 5-12 Standard Cascading Sheet Task Rows (Goal 1: Civil Registration & Certificate Services organized by Objective 1..4)
export const STANDARD_CASCADING_TASKS: StandardTaskDefinition[] = [
  // ዓላማ 1: ወሳኝ ኩነቶችን በወቅቱ መመዝገብ
  {
    id: '1.1',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 1,
    objectiveLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
    subTaskLabel: '1.1 ልደትን በወቅቱ መመዝገብ',
    kind: 'event',
    eventCategory: 'birth',
    timingStatus: 'timely',
    weight: 18,
    woredaWeight: 20,
    specialistWeight: 18,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '35 ደቂቃ',
    standardMinutes: 35,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '1.2',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 1,
    objectiveLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
    subTaskLabel: '1.2 ጋብቻን በወቅቱ መመዝገብ',
    kind: 'event',
    eventCategory: 'marriage',
    timingStatus: 'timely',
    weight: 5,
    woredaWeight: 4,
    specialistWeight: 5,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '51 ደቂቃ',
    standardMinutes: 51,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '1.3',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 1,
    objectiveLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
    subTaskLabel: '1.3 ሞትን በወቅቱ መመዝገብ',
    kind: 'event',
    eventCategory: 'death',
    timingStatus: 'timely',
    weight: 5,
    woredaWeight: 4,
    specialistWeight: 5,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '34 ደቂቃ',
    standardMinutes: 34,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '1.4',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 1,
    objectiveLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
    subTaskLabel: '1.4 ፍቺን በወቅቱ መመዝገብ',
    kind: 'event',
    eventCategory: 'divorce',
    timingStatus: 'timely',
    weight: 3,
    woredaWeight: 3,
    specialistWeight: 3,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '41 ደቂቃ',
    standardMinutes: 41,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '1.5',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 1,
    objectiveLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን በወቅቱ መመዝገብ',
    subTaskLabel: '1.5 ጉዲፈቻን በወቅቱ መመዝገብ',
    kind: 'event',
    eventCategory: 'adoption',
    timingStatus: 'timely',
    weight: 0,
    woredaWeight: 0,
    specialistWeight: 0,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '31 ደቂቃ',
    standardMinutes: 31,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },

  // ዓላማ 2: ወሳኝ ኩነቶችን በዘገየ መመዝገብ
  {
    id: '2.1',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 2,
    objectiveLabel: 'ወሳኝ ኩነቶችን በዘገየ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን በዘገየ መመዝገብ',
    subTaskLabel: '2.1 ልደትን በዘገየ መመዝገብ',
    kind: 'event',
    eventCategory: 'birth',
    timingStatus: 'late',
    weight: 7,
    woredaWeight: 5,
    specialistWeight: 7,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '35 ደቂቃ',
    standardMinutes: 35,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '2.2',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 2,
    objectiveLabel: 'ወሳኝ ኩነቶችን በዘገየ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን በዘገየ መመዝገብ',
    subTaskLabel: '2.2 ጋብቻን በዘገየ መመዝገብ',
    kind: 'event',
    eventCategory: 'marriage',
    timingStatus: 'late',
    weight: 3,
    woredaWeight: 3,
    specialistWeight: 3,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '51 ደቂቃ',
    standardMinutes: 51,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '2.3',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 2,
    objectiveLabel: 'ወሳኝ ኩነቶችን በዘገየ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን በዘገየ መመዝገብ',
    subTaskLabel: '2.3 ሞትን በዘገየ መመዝገብ',
    kind: 'event',
    eventCategory: 'death',
    timingStatus: 'late',
    weight: 5,
    woredaWeight: 4,
    specialistWeight: 5,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '34 ደቂቃ',
    standardMinutes: 34,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '2.4',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 2,
    objectiveLabel: 'ወሳኝ ኩነቶችን በዘገየ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን በዘገየ መመዝገብ',
    subTaskLabel: '2.4 ፍቺን በዘገየ መመዝገብ',
    kind: 'event',
    eventCategory: 'divorce',
    timingStatus: 'late',
    weight: 3,
    woredaWeight: 2,
    specialistWeight: 3,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '41 ደቂቃ',
    standardMinutes: 41,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '2.5',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 2,
    objectiveLabel: 'ወሳኝ ኩነቶችን በዘገየ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን በዘገየ መመዝገብ',
    subTaskLabel: '2.5 ጉዲፈቻን በዘገየ መመዝገብ',
    kind: 'event',
    eventCategory: 'adoption',
    timingStatus: 'late',
    weight: 0,
    woredaWeight: 0,
    specialistWeight: 0,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '31 ደቂቃ',
    standardMinutes: 31,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },

  // ዓላማ 3: ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ
  {
    id: '3.1',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 3,
    objectiveLabel: 'ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ',
    subTaskLabel: '3.1 የጊዜ ገደቡ ባለፈ ልደት',
    kind: 'event',
    eventCategory: 'birth',
    timingStatus: 'overdue',
    weight: 19,
    woredaWeight: 17,
    specialistWeight: 19,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '35 ደቂቃ',
    standardMinutes: 35,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '3.2',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 3,
    objectiveLabel: 'ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ',
    subTaskLabel: '3.2 የጊዜ ገደቡ ባለፈ ጋብቻ',
    kind: 'event',
    eventCategory: 'marriage',
    timingStatus: 'overdue',
    weight: 5,
    woredaWeight: 4,
    specialistWeight: 5,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '51 ደቂቃ',
    standardMinutes: 51,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '3.3',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 3,
    objectiveLabel: 'ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ',
    subTaskLabel: '3.3 የጊዜ ገደቡ ባለፈ ሞት',
    kind: 'event',
    eventCategory: 'death',
    timingStatus: 'overdue',
    weight: 5,
    woredaWeight: 4,
    specialistWeight: 5,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '34 ደቂቃ',
    standardMinutes: 34,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '3.4',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 3,
    objectiveLabel: 'ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ',
    subTaskLabel: '3.4 የጊዜ ገደቡ ባለፈ ፍቺ',
    kind: 'event',
    eventCategory: 'divorce',
    timingStatus: 'overdue',
    weight: 2,
    woredaWeight: 2,
    specialistWeight: 2,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '41 ደቂቃ',
    standardMinutes: 41,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '3.5',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 3,
    objectiveLabel: 'ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ',
    mainTaskLabel: 'ወሳኝ ኩነቶችን ጊዜ ገደቡ ባለፈ መመዝገብ',
    subTaskLabel: '3.5 የጊዜ ገደቡ ባለፈ ጉዲፈቻ',
    kind: 'event',
    eventCategory: 'adoption',
    timingStatus: 'overdue',
    weight: 0,
    woredaWeight: 0,
    specialistWeight: 0,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '31 ደቂቃ',
    standardMinutes: 31,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },

  // ዓላማ 4: ለ5ቱም ወሳኝ ኩነቶች የእርማት፣ እድሳት እና ግልባጭ አገልግሎት መስጠት
  {
    id: '4.1',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 4,
    objectiveLabel: 'ለ5ቱም ወሳኝ ኩነቶች የእርማት፣ እድሳት እና ግልባጭ አገልግሎት መስጠት',
    mainTaskLabel: 'ለ5ቱም ወሳኝ ኩነቶች የእርማት፣ እድሳት እና ግልባጭ አገልግሎት መስጠት',
    subTaskLabel: '4.1 የእርማት አገልግሎት',
    kind: 'certificate',
    certificateType: 'correction',
    weight: 5,
    woredaWeight: 4,
    specialistWeight: 5,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '25 ደቂቃ',
    standardMinutes: 25,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '4.2',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 4,
    objectiveLabel: 'ለ5ቱም ወሳኝ ኩነቶች የእርማት፣ እድሳት እና ግልባጭ አገልግሎት መስጠት',
    mainTaskLabel: 'ለ5ቱም ወሳኝ ኩነቶች የእርማት፣ እድሳት እና ግልባጭ አገልግሎት መስጠት',
    subTaskLabel: '4.2 የእድሳት አገልግሎት',
    kind: 'certificate',
    certificateType: 'renewal',
    weight: 8,
    woredaWeight: 7,
    specialistWeight: 8,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '25 ደቂቃ',
    standardMinutes: 25,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
  {
    id: '4.3',
    goalNumber: 1,
    goalLabel: 'የሲቪል ምዝገባ እና ማስረጃ አገልግሎት አሰጣጥን ማሳደግ',
    objectiveNumber: 4,
    objectiveLabel: 'ለ5ቱም ወሳኝ ኩነቶች የእርማት፣ እድሳት እና ግልባጭ አገልግሎት መስጠት',
    mainTaskLabel: 'ለ5ቱም ወሳኝ ኩነቶች የእርማት፣ እድሳት እና ግልባጭ አገልግሎት መስጠት',
    subTaskLabel: '4.3 የግልባጭ አገልግሎት',
    kind: 'certificate',
    certificateType: 'copy',
    weight: 7,
    woredaWeight: 7,
    specialistWeight: 7,
    goalWeight: 90,
    standardTimeHours: 8,
    standardTimeLabel: '25 ደቂቃ',
    standardMinutes: 25,
    standardQuality: 100,
    defaultStatus: 'ተካፋይ',
  },
];

// Page 5 & Page 13 Official Data Intake & Supply Specialist Cascading Rows (Goal 2)
export const DATA_INTAKE_SUMMARY_CASCADING_TASKS: StandardTaskDefinition[] = [
  {
    id: 'di-sum-1.1',
    goalNumber: 2,
    goalLabel: 'የወሳኝ ኩነት መረጃዎችን ቅበላ ጥራት እና አደረጃጀት ማሳደግ',
    objectiveNumber: 1,
    objectiveLabel: 'ለወሳኝ ኩነቶች ምዝገባ የመጡ መረጃዎችን ቅበላ ማድረግና ማደራጀት',
    mainTaskLabel: 'ለወሳኝ ኩነቶች ምዝገባ የመጡ መረጃዎችን ቅበላ ማድረግና ማደራጀት',
    subTaskLabel: 'መረጃ ቅበላ ማድረግ',
    kind: 'certificate',
    dataIntakeStage: 'received',
    weight: 40,
    woredaWeight: 4,
    specialistWeight: 40,
    goalWeight: 100,
    standardTimeHours: 8,
    standardTimeLabel: '8 ሰዓት',
    planQuantityLabel: '100%',
    standardMinutes: 25,
    standardQuality: 100,
    defaultStatus: 'ዋና ፈጻሚ',
  },
  {
    id: 'di-sum-1.2',
    goalNumber: 2,
    goalLabel: 'የወሳኝ ኩነት መረጃዎችን ቅበላ ጥራት እና አደረጃጀት ማሳደግ',
    objectiveNumber: 1,
    objectiveLabel: 'ለወሳኝ ኩነቶች ምዝገባ የመጡ መረጃዎችን ቅበላ ማድረግና ማደራጀት',
    mainTaskLabel: 'ለወሳኝ ኩነቶች ምዝገባ የመጡ መረጃዎችን ቅበላ ማድረግና ማደራጀት',
    subTaskLabel: 'መረጃ ማጣራት',
    kind: 'certificate',
    dataIntakeStage: 'verified',
    weight: 30,
    woredaWeight: 3,
    specialistWeight: 30,
    goalWeight: 100,
    standardTimeHours: 8,
    standardTimeLabel: '8 ሰዓት',
    planQuantityLabel: '100%',
    standardMinutes: 25,
    standardQuality: 100,
    defaultStatus: 'ዋና ፈጻሚ',
  },
  {
    id: 'di-sum-1.3',
    goalNumber: 2,
    goalLabel: 'የወሳኝ ኩነት መረጃዎችን ቅበላ ጥራት እና አደረጃጀት ማሳደግ',
    objectiveNumber: 1,
    objectiveLabel: 'ለወሳኝ ኩነቶች ምዝገባ የመጡ መረጃዎችን ቅበላ ማድረግና ማደራጀት',
    mainTaskLabel: 'ለወሳኝ ኩነቶች ምዝገባ የመጡ መረጃዎችን ቅበላ ማድረግና ማደራጀት',
    subTaskLabel: 'መረጃ ማደራጀት',
    kind: 'certificate',
    dataIntakeStage: 'organized',
    weight: 30,
    woredaWeight: 3,
    specialistWeight: 30,
    goalWeight: 100,
    standardTimeHours: 8,
    standardTimeLabel: '8 ሰዓት',
    planQuantityLabel: '100%',
    standardMinutes: 25,
    standardQuality: 100,
    defaultStatus: 'ዋና ፈጻሚ',
  },
];

export const DATA_INTAKE_CASCADING_TASKS: StandardTaskDefinition[] = DATA_INTAKE_EVENT_ORDER.flatMap(
  (cat, catIdx) => {
    const goalNumber = 7 + catIdx;
    const catLabel = EVENT_CATEGORY_LABELS[cat];
    return DATA_INTAKE_STAGES.map((stage, stageIdx) => ({
      id: `di-${goalNumber}.${stageIdx + 1}`,
      goalNumber,
      goalLabel: 'የመረጃ ቅበላና አቅርቦት አገልግሎትን ማሳደግ',
      mainTaskLabel: `የ${catLabel} መረጃ ቅበላና አቅርቦት`,
      subTaskLabel: `ተግባር ${goalNumber}.${stageIdx + 1} ${catLabel} — ${DATA_INTAKE_STAGE_LABELS[stage]}`,
      kind: 'certificate' as const,
      eventCategory: cat,
      dataIntakeStage: stage,
      weight: stage === 'returned' ? 0 : stageIdx === 2 ? 34 : 33,
      standardTimeHours: 8,
      standardTimeLabel: '8 ሰዓት',
      standardMinutes: DATA_INTAKE_STANDARD_MINUTES[stage],
      standardQuality: 100,
      defaultStatus: 'ዋና ፈጻሚ' as const,
    }));
  }
);

export function getQuarterByMonth(monthId: EthiopianMonthId): QuarterId {
  return ETHIOPIAN_MONTHS.find((m) => m.id === monthId)?.quarterId ?? 'q1';
}

export function getMonthLabel(monthId: EthiopianMonthId): string {
  return ETHIOPIAN_MONTHS.find((m) => m.id === monthId)?.name ?? monthId;
}

export function getTargetForScope(
  monthlyEvents: MonthlyEventTargets[],
  monthlyCerts: MonthlyCertificateTargets[],
  task: StandardTaskDefinition,
  specialistScope: 'all' | SpecialistId,
  periodScope: 'annual' | QuarterId | EthiopianMonthId
): number {
  const scopeKey = specialistScope === 'all' ? 'woreda' : specialistScope;

  const targetMonths: EthiopianMonthId[] =
    periodScope === 'annual'
      ? ETHIOPIAN_MONTHS.map((m) => m.id)
      : (() => {
          const quarter = QUARTERS.find((q) => q.id === periodScope);
          return quarter ? quarter.months : [periodScope as EthiopianMonthId];
        })();

  if (task.kind === 'event' && task.eventCategory && task.timingStatus) {
    return targetMonths.reduce((sum, mId) => {
      const row = monthlyEvents.find((m) => m.monthId === mId);
      if (!row) return sum;
      return sum + (row[task.eventCategory!][task.timingStatus!][scopeKey] ?? 0);
    }, 0);
  }

  if (task.kind === 'certificate' && task.certificateType) {
    return targetMonths.reduce((sum, mId) => {
      const row = monthlyCerts.find((m) => m.monthId === mId);
      if (!row) return sum;
      return sum + (row[task.certificateType!][scopeKey] ?? 0);
    }, 0);
  }

  return 0;
}
