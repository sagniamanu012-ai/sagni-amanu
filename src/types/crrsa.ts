export type SpecialistId = string;

export type EventCategory = 'birth' | 'death' | 'marriage' | 'divorce' | 'adoption';

export type TimingStatus = 'timely' | 'late' | 'overdue';

export type EventRegistrationType = 'new' | 'correction' | 'copy' | 'renewal';

export type CertificateType = 'correction' | 'renewal' | 'copy' | 'verification';

export type EthiopianMonthId =
  | 'hamle'
  | 'nehase'
  | 'meskerem'
  | 'tikimt'
  | 'hidar'
  | 'tahsas'
  | 'tir'
  | 'yekatit'
  | 'megabit'
  | 'miyazya'
  | 'ginbot'
  | 'sene';

export type QuarterId = 'q1' | 'q2' | 'q3' | 'q4';

export type TaskExecutionStatus = 'ተካፋይ' | 'ዋና ፈጻሚ' | 'ተጠናቋል' | 'በሂደት ላይ';

export type UserRole = 'team_leader' | 'specialist';

export type ActiveTab =
  | 'overview'
  | 'annual-plan'
  | 'plan-execution'
  | 'register'
  | 'cascading'
  | 'report'
  | 'info-portal'
  | 'settings';

export type SpecialistTargetMap = {
  woreda: number;
} & Record<string, number>;

export type SpecialistTargetTriplet = SpecialistTargetMap;

export type AnnualEventTargets = Record<
  EventCategory,
  Record<TimingStatus, SpecialistTargetMap>
>;

export type AnnualCertificateTargets = Record<CertificateType, SpecialistTargetMap>;

export type SpecialistServiceScope =
  | 'events'
  | 'events_certs'
  | 'timely_birth'
  | 'certificates'
  | 'both'
  | 'timely_birth_both';

export type MidYearPlanRuleType =
  | 'redistribute_remaining_months'
  | 'redistribute_all_equally'
  | 'add_custom_target'
  | 'manual_zero';

export interface MidYearPlanRule {
  ruleType: MidYearPlanRuleType;
  effectiveStartMonthId: EthiopianMonthId;
  customSharePercent?: number;
}

export interface SpecialistProfile {
  id: SpecialistId;
  codeLabel: string; // e.g., የክብር መዝገብ ባለሙያ 1 / የመረጃ ቅበላና አቅርቦት ባለሙያ
  fullName: string; // የፈጻሚ ስም
  title: string; // የክብር መዝገብ ሹም ባለሙያ / የመረጃ ቅበላና አቅርቦት ባለሙያ
  stationNote: string; // ወረዳ 02
  password?: string; // የባለሙያ የመግቢያ ፓስወርድ (አማራጭ)
  serviceScope?: SpecialistServiceScope;
  timelyBirthOnly?: boolean;
  addedMidYearMonthId?: EthiopianMonthId;
  addedMidYearRule?: MidYearPlanRuleType;
}

export interface MonthlyEventTargets {
  monthId: EthiopianMonthId;
  birth: Record<TimingStatus, SpecialistTargetMap>;
  death: Record<TimingStatus, SpecialistTargetMap>;
  marriage: Record<TimingStatus, SpecialistTargetMap>;
  divorce: Record<TimingStatus, SpecialistTargetMap>;
  adoption: Record<TimingStatus, SpecialistTargetMap>;
}

export interface MonthlyCertificateTargets {
  monthId: EthiopianMonthId;
  correction: SpecialistTargetMap;
  renewal: SpecialistTargetMap;
  copy: SpecialistTargetMap;
  verification: SpecialistTargetMap;
}

export interface StandardTaskDefinition {
  id: string; // e.g., '1.1'
  goalNumber: number;
  goalLabel: string;
  objectiveNumber?: number;
  objectiveLabel?: string;
  mainTaskLabel: string;
  subTaskLabel: string;
  kind: 'event' | 'certificate';
  eventCategory?: EventCategory;
  timingStatus?: TimingStatus;
  certificateType?: CertificateType;
  dataIntakeStage?: DataIntakeStage;
  weight: number; // ክብደት (%)
  woredaWeight?: number; // የወረዳ 02 አጠቃላይ ሰንጠረዥ ክብደት (%)
  specialistWeight?: number; // የክብር መዝገብ ባለሙያዎች ሰንጠረዥ ክብደት (%)
  goalWeight?: number; // የግቡ አጠቃላይ ክብደት (%)
  standardTimeHours: number; // 8 ሰዓት
  standardTimeLabel?: string; // e.g. '8 ሰዓት' or 'በየወሩ'
  planQuantityLabel?: string; // e.g. 'እለታዊ ምዝገባዎች' or '12 ወራት / 12 ሪፖርቶች'
  standardMinutes: number; // ልደት = 35፣ ጋብቻ = 51፣ ሞት = 34፣ ፍቺ = 41፣ ጉዲፈቻ = 31 ደቂቃ
  standardQuality: number; // 100
  defaultStatus: TaskExecutionStatus;
}

export interface StandardRowMetaOverride {
  status?: TaskExecutionStatus;
  remarks?: string;
}

export interface RegistrationRecord {
  id: string;
  createdAt: string;
  dateEC: string; // e.g., ህዳር 15፣ 2019
  ethDate?: { year: number; month: number; day: number };
  monthId: EthiopianMonthId;
  specialistId: SpecialistId;
  kind: 'event' | 'certificate';
  eventCategory?: EventCategory;
  timingStatus?: TimingStatus;
  eventRegistrationType?: EventRegistrationType;
  certificateType?: CertificateType;
  dataIntakeTask?: DataIntakeStage;
  quantity: number;
  startTime?: string;
  endTime?: string;
  minutesPerUnit?: number; // የአንዱ ኩነት ምዝገባ የወሰደው ደቂቃ
  timeSpentHours: number;
  qualityScore: number;
  taskStatus: TaskExecutionStatus;
  referenceCode: string; // Optional registry book/applicant reference
  remarks: string;
}

export interface OfficeSettings {
  officeName: string;
  teamName: string;
  fiscalYear: string;
  teamLeaderName: string;
  leaderPin?: string;
  planConfirmedAt?: string;
  midYearPlanRule?: MidYearPlanRule;
  autoFiscalYearRollover?: boolean;
  lastRolloverNotice?: {
    fromYear: string;
    toYear: string;
    rolledAt: string;
  };
}

export interface EthiopianDateValue {
  year: number;
  month: number;
  day: number;
}

export interface SpecialistLeaveEntry {
  id: string;
  specialistId: SpecialistId;
  startDate: EthiopianDateValue;
  endDate: EthiopianDateValue;
  reason: string;
  createdAt: string;
}

export interface PublicHolidayEntry {
  id: string;
  name: string;
  date: EthiopianDateValue;
  isCustom?: boolean;
}

export interface ArchivedFiscalYear {
  fiscalYear: string;
  archivedAt: string;
  recordsCount: number;
  dataIntakeRecordsCount: number;
  records: RegistrationRecord[];
  dataIntakeRecords: DataIntakeRecord[];
  annualEvents: AnnualEventTargets;
  annualCerts: AnnualCertificateTargets;
  monthlyEvents: MonthlyEventTargets[];
  monthlyCerts: MonthlyCertificateTargets[];
  dataIntakeMonthlyPlan: DataIntakeMonthlyPlan;
}

export type DataIntakeStage = 'received' | 'verified' | 'organized' | 'returned';

export type DataIntakeMonthlyPlan = Record<
  EthiopianMonthId,
  Record<EventCategory, Record<DataIntakeStage, number>>
>;

export interface DataIntakeRecord {
  id: string;
  createdAt: string;
  dateEC: string;
  ethDate?: { year: number; month: number; day: number };
  monthId: EthiopianMonthId;
  specialistId: SpecialistId;
  eventCategory: EventCategory;
  stage: DataIntakeStage;
  maleCount: number; // ወ
  femaleCount: number; // ሴ
  returnReason: string; // ተመላሽ የተደረገባቸው ምክንያት
  remarks?: string;
}

export type InfoFileType = 'pdf' | 'word' | 'image' | 'excel';

export type InfoCategory = 'announcement' | 'guideline' | 'report' | 'form' | 'other';

export interface InfoDocumentItem {
  id: string;
  title: string;
  description: string;
  category: InfoCategory;
  fileType: InfoFileType;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedByRole: UserRole;
  uploadedByLabel: string;
  uploadedBySpecialistId?: SpecialistId;
  createdAt: string;
  dateEC: string;
}

