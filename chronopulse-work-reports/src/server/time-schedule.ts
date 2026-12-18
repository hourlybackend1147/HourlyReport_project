export type PeriodCode = 'REPORT_1' | 'REPORT_2' | 'REPORT_3' | 'REPORT_4';

export interface ReportingPeriodDefinition {
  code: PeriodCode;
  name: string;
  workingPeriodLabel: string;
  startTime: string; // HH:mm IST (working period start)
  endTime: string; // HH:mm IST (working period end)
  openTime: string; // HH:mm IST (when submission opens in workspace)
  submissionTime: string; // HH:mm IST (strict lock deadline & auto WhatsApp dispatch)
  displayOrder: number;
}

export interface HolidayEntry {
  date: string; // YYYY-MM-DD
  label: string;
}

export interface WorkingDayConfig {
  monday: boolean;
  tuesday: boolean;
  wednesday: boolean;
  thursday: boolean;
  friday: boolean;
  saturday: boolean;
  sunday: boolean;
  holidays: HolidayEntry[];
}

export const DEFAULT_WORKING_DAYS: WorkingDayConfig = {
  monday: true,
  tuesday: true,
  wednesday: true,
  thursday: true,
  friday: true,
  saturday: false,
  sunday: false,
  holidays: [],
};

export const REPORTING_PERIODS: readonly ReportingPeriodDefinition[] = [
  {
    code: 'REPORT_1',
    name: 'Report 1',
    workingPeriodLabel: '9:30 AM – 11:30 AM',
    startTime: '09:30',
    endTime: '11:30',
    openTime: '09:30',
    submissionTime: '11:45',
    displayOrder: 1,
  },
  {
    code: 'REPORT_2',
    name: 'Report 2',
    workingPeriodLabel: '11:30 AM – 1:00 PM',
    startTime: '11:30',
    endTime: '13:00',
    openTime: '11:45',
    submissionTime: '13:30',
    displayOrder: 2,
  },
  {
    code: 'REPORT_3',
    name: 'Report 3',
    workingPeriodLabel: '2:00 PM – 4:00 PM',
    startTime: '14:00',
    endTime: '16:00',
    openTime: '14:00',
    submissionTime: '16:15',
    displayOrder: 3,
  },
  {
    code: 'REPORT_4',
    name: 'Report 4',
    workingPeriodLabel: '4:00 PM – 6:00 PM',
    startTime: '16:00',
    endTime: '18:00',
    openTime: '16:15',
    submissionTime: '18:10',
    displayOrder: 4,
  },
] as const;

export function parseHhMmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const suffix = hRaw >= 12 ? 'PM' : 'AM';
  const h = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h}:${String(mRaw).padStart(2, '0')} ${suffix}`;
}

export function isValidHhMm(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function buildReportingPeriodDefinitions(
  rows: Array<{
    code: string;
    name: string;
    startTime: string;
    endTime: string;
    submissionTime: string;
    displayOrder: number;
  }>
): ReportingPeriodDefinition[] {
  if (rows.length === 0) {
    return [...REPORTING_PERIODS];
  }
  const sorted = [...rows].sort((a, b) => a.displayOrder - b.displayOrder);
  return sorted.map((row, idx) => {
    const startMin = parseHhMmToMinutes(row.startTime);
    const prevSubMin = idx > 0 ? parseHhMmToMinutes(sorted[idx - 1].submissionTime) : 0;
    const openTime =
      idx === 0 || startMin >= prevSubMin ? row.startTime : sorted[idx - 1].submissionTime;

    return {
      code: row.code as PeriodCode,
      name: row.name,
      workingPeriodLabel: `${formatTime12h(row.startTime)} – ${formatTime12h(row.endTime)}`,
      startTime: row.startTime,
      endTime: row.endTime,
      openTime,
      submissionTime: row.submissionTime,
      displayOrder: row.displayOrder,
    };
  });
}

export function validateReportingPeriodsSchedule(
  periods: Array<{
    code: PeriodCode;
    startTime: string;
    endTime: string;
    submissionTime: string;
  }>
): { valid: boolean; error?: string } {
  const expectedCodes: PeriodCode[] = ['REPORT_1', 'REPORT_2', 'REPORT_3', 'REPORT_4'];
  const byCode = new Map(periods.map((p) => [p.code, p]));
  if (periods.length !== 4 || expectedCodes.some((code) => !byCode.has(code))) {
    return { valid: false, error: 'All four reporting periods (Report 1 to Report 4) are required.' };
  }

  const ordered = expectedCodes.map((code, idx) => ({
    ...byCode.get(code)!,
    label: `Report ${idx + 1}`,
  }));

  for (let i = 0; i < ordered.length; i++) {
    const p = ordered[i];
    if (!isValidHhMm(p.startTime) || !isValidHhMm(p.endTime) || !isValidHhMm(p.submissionTime)) {
      return { valid: false, error: `${p.label}: Please provide valid 24-hour HH:mm times.` };
    }
    const startMin = parseHhMmToMinutes(p.startTime);
    const endMin = parseHhMmToMinutes(p.endTime);
    const subMin = parseHhMmToMinutes(p.submissionTime);

    if (startMin >= endMin) {
      return {
        valid: false,
        error: `${p.label}: Working end time must be after working start time.`,
      };
    }
    if (endMin > subMin) {
      return {
        valid: false,
        error: `${p.label}: Submit deadline must be at or after working end time.`,
      };
    }

    if (i > 0) {
      const prev = ordered[i - 1];
      const prevEndMin = parseHhMmToMinutes(prev.endTime);
      const prevSubMin = parseHhMmToMinutes(prev.submissionTime);
      if (startMin < prevEndMin) {
        return {
          valid: false,
          error: `${p.label}: Working start time cannot overlap ${prev.label} working end time.`,
        };
      }
      if (subMin <= prevSubMin) {
        return {
          valid: false,
          error: `${p.label}: Submit deadline must be after ${prev.label} submit deadline.`,
        };
      }
    }
  }

  return { valid: true };
}

export interface IstDateTimeParts {
  dateStr: string; // YYYY-MM-DD
  timeStr: string; // HH:mm:ss
  hhmm: string; // HH:mm
  minutesOfDay: number;
  dayOfWeek: number; // 0 = Sun, 1 = Mon, ... 6 = Sat
  displayDate: string;
}

export function getIstDateTimeParts(now: Date = new Date()): IstDateTimeParts {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const year = map['year'];
  const month = map['month'];
  const day = map['day'];
  const hourNum = Number(map['hour'] === '24' ? '0' : map['hour']);
  const minuteNum = Number(map['minute']);
  const secondNum = Number(map['second']);
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  const dateStr = `${year}-${month}-${day}`;
  const hhmm = `${String(hourNum).padStart(2, '0')}:${String(minuteNum).padStart(2, '0')}`;
  const timeStr = `${hhmm}:${String(secondNum).padStart(2, '0')}`;

  const displayFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return {
    dateStr,
    timeStr,
    hhmm,
    minutesOfDay: hourNum * 60 + minuteNum,
    dayOfWeek: weekdayMap[map['weekday']] ?? 0,
    displayDate: displayFormatter.format(now),
  };
}

export function checkWorkingDay(
  dateStr: string,
  dayOfWeek: number,
  config: WorkingDayConfig = DEFAULT_WORKING_DAYS
): { isWorkingDay: boolean; reason?: string } {
  const holiday = config.holidays.find((h) => h.date === dateStr);
  if (holiday) {
    return { isWorkingDay: false, reason: `Holiday: ${holiday.label}` };
  }

  const dayFlags: Record<number, boolean> = {
    0: config.sunday,
    1: config.monday,
    2: config.tuesday,
    3: config.wednesday,
    4: config.thursday,
    5: config.friday,
    6: config.saturday,
  };

  if (!dayFlags[dayOfWeek]) {
    return { isWorkingDay: false, reason: 'Configured non-working day' };
  }

  return { isWorkingDay: true };
}

export type PeriodPhase = 'UPCOMING' | 'OPEN' | 'LOCKED';

export interface PeriodScheduleSnapshot extends ReportingPeriodDefinition {
  phase: PeriodPhase;
  deadlineLabel: string;
  secondsRemaining: number | null;
}

export interface ScheduleState {
  istDate: string;
  istTime: string;
  istDisplayDate: string;
  timezone: 'Asia/Kolkata';
  isWorkingDay: boolean;
  nonWorkingReason: string | null;
  activePeriod: PeriodScheduleSnapshot | null;
  nextPeriod: PeriodScheduleSnapshot | null;
  nextSubmissionTime: string | null;
  periods: PeriodScheduleSnapshot[];
}

export function getScheduleState(
  now: Date = new Date(),
  config: WorkingDayConfig = DEFAULT_WORKING_DAYS,
  customPeriods: readonly ReportingPeriodDefinition[] = REPORTING_PERIODS
): ScheduleState {
  const ist = getIstDateTimeParts(now);
  const workingCheck = checkWorkingDay(ist.dateStr, ist.dayOfWeek, config);

  const secondPart = Number(ist.timeStr.split(':')[2] ?? '0');
  const currentTotalSeconds = ist.minutesOfDay * 60 + secondPart;

  const periods: PeriodScheduleSnapshot[] = customPeriods.map((p) => {
    const openMin = parseHhMmToMinutes(p.openTime);
    const subMin = parseHhMmToMinutes(p.submissionTime);

    let phase: PeriodPhase = 'LOCKED';
    let secondsRemaining: number | null = null;

    if (!workingCheck.isWorkingDay) {
      phase = 'LOCKED';
    } else if (ist.minutesOfDay < openMin) {
      phase = 'UPCOMING';
    } else if (ist.minutesOfDay >= openMin && ist.minutesOfDay < subMin) {
      phase = 'OPEN';
      secondsRemaining = Math.max(0, subMin * 60 - currentTotalSeconds);
    } else {
      phase = 'LOCKED';
    }

    return {
      ...p,
      phase,
      deadlineLabel: formatTime12h(p.submissionTime),
      secondsRemaining,
    };
  });

  const activePeriod = periods.find((p) => p.phase === 'OPEN') ?? null;
  const nextPeriod =
    periods.find((p) => p.phase === 'UPCOMING') ?? null;

  const nextSubmissionTime = activePeriod
    ? activePeriod.deadlineLabel
    : nextPeriod
      ? nextPeriod.deadlineLabel
      : null;

  return {
    istDate: ist.dateStr,
    istTime: ist.timeStr,
    istDisplayDate: ist.displayDate,
    timezone: 'Asia/Kolkata',
    isWorkingDay: workingCheck.isWorkingDay,
    nonWorkingReason: workingCheck.reason ?? null,
    activePeriod,
    nextPeriod,
    nextSubmissionTime,
    periods,
  };
}

export function validatePeriodSubmissionWindow(
  periodCode: PeriodCode,
  now: Date = new Date(),
  config: WorkingDayConfig = DEFAULT_WORKING_DAYS,
  customPeriods: readonly ReportingPeriodDefinition[] = REPORTING_PERIODS
): { allowed: boolean; reason?: string; istDate: string } {
  const state = getScheduleState(now, config, customPeriods);
  if (!state.isWorkingDay) {
    return {
      allowed: false,
      reason: `Submissions are closed today (${state.nonWorkingReason ?? 'Non-working day'}).`,
      istDate: state.istDate,
    };
  }

  const target = state.periods.find((p) => p.code === periodCode);
  if (!target) {
    return {
      allowed: false,
      reason: 'Invalid reporting period.',
      istDate: state.istDate,
    };
  }

  if (target.phase === 'UPCOMING') {
    return {
      allowed: false,
      reason: `${target.name} has not opened yet. Opens at ${formatTime12h(target.openTime)}.`,
      istDate: state.istDate,
    };
  }

  if (target.phase === 'LOCKED') {
    return {
      allowed: false,
      reason: `${target.name} deadline (${target.deadlineLabel}) has passed and the period is permanently locked.`,
      istDate: state.istDate,
    };
  }

  return { allowed: true, istDate: state.istDate };
}

export function getDuePeriodsForDate(
  now: Date = new Date(),
  customPeriods: readonly ReportingPeriodDefinition[] = REPORTING_PERIODS
): ReportingPeriodDefinition[] {
  const ist = getIstDateTimeParts(now);
  return customPeriods.filter(
    (p) => ist.minutesOfDay >= parseHhMmToMinutes(p.submissionTime)
  );
}
