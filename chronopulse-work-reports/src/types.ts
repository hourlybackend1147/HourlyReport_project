export type UserRole = 'ADMIN' | 'EMPLOYEE';
export type PeriodCode = 'REPORT_1' | 'REPORT_2' | 'REPORT_3' | 'REPORT_4';

export interface AuthUser {
  accountId: number;
  email: string;
  displayName: string;
  role: UserRole;
  employeeId: number | null;
}

export interface PeriodSnapshot {
  code: PeriodCode;
  name: string;
  workingPeriodLabel: string;
  startTime: string;
  endTime: string;
  openTime: string;
  submissionTime: string;
  displayOrder: number;
  phase: 'UPCOMING' | 'OPEN' | 'LOCKED';
  deadlineLabel: string;
  secondsRemaining: number | null;
}

export interface ReportingPeriodConfig {
  code: PeriodCode;
  name: string;
  workingPeriodLabel: string;
  startTime: string;
  endTime: string;
  openTime: string;
  submissionTime: string;
  displayOrder: number;
}

export interface ScheduleState {
  istDate: string;
  istTime: string;
  istDisplayDate: string;
  timezone: 'Asia/Kolkata';
  isWorkingDay: boolean;
  nonWorkingReason: string | null;
  activePeriod: PeriodSnapshot | null;
  nextPeriod: PeriodSnapshot | null;
  nextSubmissionTime: string | null;
  periods: PeriodSnapshot[];
}

export interface EmployeeRecord {
  id: number;
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeReportRecord {
  id: number;
  employeeId: number;
  employeeName?: string;
  employeeEmail?: string;
  periodCode: PeriodCode;
  reportDate: string;
  workDescription: string;
  status: 'SUBMITTED' | 'MISSED';
  submittedAt: string | null;
  lockedAt: string | null;
  clearedFromWorkspace: boolean;
  createdAt: string;
}

export interface WhatsAppLogRecord {
  id: number;
  reportDate: string;
  periodCode: PeriodCode;
  groupIdentifier: string;
  messagePayload: string;
  totalActiveEmployees: number;
  submittedCount: number;
  missedCount: number;
  status: 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED' | 'SKIPPED_NON_WORKING_DAY';
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  providerMessageId: string | null;
  errorMessage: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface HolidayEntry {
  date: string;
  label: string;
}

export interface SystemSettingsRecord {
  id: number;
  monday: boolean;
  tuesday: boolean;
  wednesday: boolean;
  thursday: boolean;
  friday: boolean;
  saturday: boolean;
  sunday: boolean;
  holidays: HolidayEntry[];
  whatsappGroupId: string;
  whatsappGroupName: string;
  whatsappProviderMode: 'META_GROUPS_API' | 'WEBHOOK_BRIDGE';
  updatedAt: string;
}

export const PERIOD_LABELS: Record<PeriodCode, string> = {
  REPORT_1: 'Report 1 (9:30 AM – 11:30 AM)',
  REPORT_2: 'Report 2 (11:30 AM – 1:00 PM)',
  REPORT_3: 'Report 3 (2:00 PM – 4:00 PM)',
  REPORT_4: 'Report 4 (4:00 PM – 6:00 PM)',
};
