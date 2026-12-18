import { and, eq, lte, lt, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  employeeReports,
  whatsappSubmissionLogs,
} from '../db/schema.ts';
import {
  getReportingPeriods,
  getReportsForDateAndPeriod,
  getSystemSettings,
  listActiveEmployees,
} from '../db/queries.ts';
import {
  checkWorkingDay,
  getDuePeriodsForDate,
  getIstDateTimeParts,
  type PeriodCode,
} from './time-schedule.ts';
import {
  dispatchWhatsAppGroupMessage,
  formatConsolidatedWhatsAppMessage,
} from './whatsapp.ts';

let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let isTickRunning = false;

export async function processPeriodConsolidationAndDispatch(params: {
  reportDate: string;
  periodCode: PeriodCode;
  isManualRetry?: boolean;
}): Promise<{ status: string; logId?: number; errorMessage?: string | null }> {
  const periods = await getReportingPeriods();
  const period = periods.find((p) => p.code === params.periodCode);
  if (!period) {
    throw new Error(`Unknown period code: ${params.periodCode}`);
  }

  const settings = await getSystemSettings();
  const activeEmployees = await listActiveEmployees();

  // Check if log already exists and was already SENT or SKIPPED
  const existingLogs = await db
    .select()
    .from(whatsappSubmissionLogs)
    .where(
      and(
        eq(whatsappSubmissionLogs.reportDate, params.reportDate),
        eq(whatsappSubmissionLogs.periodCode, params.periodCode)
      )
    )
    .limit(1);

  const existingLog = existingLogs[0];
  if (existingLog) {
    if (existingLog.status === 'SENT' || existingLog.status === 'SKIPPED_NON_WORKING_DAY') {
      return { status: existingLog.status, logId: existingLog.id };
    }
    if (existingLog.status === 'PROCESSING') {
      return { status: 'PROCESSING', logId: existingLog.id };
    }
  }

  // 1. Lock all submitted reports & mark missing active employees as MISSED + clear workspace
  const now = new Date();
  const existingReports = await getReportsForDateAndPeriod(params.reportDate, params.periodCode);
  const reportedEmployeeIds = new Set(existingReports.map((r) => r.employeeId));

  for (const emp of activeEmployees) {
    if (!reportedEmployeeIds.has(emp.id)) {
      await db
        .insert(employeeReports)
        .values({
          employeeId: emp.id,
          periodCode: params.periodCode,
          reportDate: params.reportDate,
          workDescription: '',
          status: 'MISSED',
          lockedAt: now,
          clearedFromWorkspace: true,
        })
        .onConflictDoNothing();
    }
  }

  // Lock and clear all reports in this period while preserving permanent history
  await db
    .update(employeeReports)
    .set({
      lockedAt: sql`COALESCE(${employeeReports.lockedAt}, ${now})`,
      clearedFromWorkspace: true,
      updatedAt: now,
    })
    .where(
      and(
        eq(employeeReports.reportDate, params.reportDate),
        eq(employeeReports.periodCode, params.periodCode)
      )
    );

  // 2. Reload consolidated snapshot after marking MISSED
  const consolidatedRows = await getReportsForDateAndPeriod(params.reportDate, params.periodCode);
  const submittedCount = consolidatedRows.filter((r) => r.status === 'SUBMITTED').length;
  const missedCount = consolidatedRows.filter((r) => r.status === 'MISSED').length;

  const messagePayload = formatConsolidatedWhatsAppMessage({
    period,
    reportDate: params.reportDate,
    rows: consolidatedRows.map((r) => ({
      employeeName: r.employeeName,
      status: r.status === 'SUBMITTED' ? 'SUBMITTED' : 'MISSED',
      workDescription: r.workDescription,
    })),
  });

  const groupIdentifier =
    settings.whatsappGroupName && settings.whatsappGroupId
      ? `${settings.whatsappGroupName} (${settings.whatsappGroupId})`
      : settings.whatsappGroupId || 'Not Configured';

  // 3. Upsert log row idempotently and mark PROCESSING
  let logId: number;
  let currentAttemptCount = 0;

  if (!existingLog) {
    const [inserted] = await db
      .insert(whatsappSubmissionLogs)
      .values({
        reportDate: params.reportDate,
        periodCode: params.periodCode,
        groupIdentifier,
        messagePayload,
        totalActiveEmployees: activeEmployees.length,
        submittedCount,
        missedCount,
        status: 'PROCESSING',
        attemptCount: 0,
        maxAttempts: 3,
      })
      .onConflictDoNothing()
      .returning();

    if (!inserted) {
      return { status: 'CONCURRENT_SKIP' };
    }
    logId = inserted.id;
  } else {
    const [claimed] = await db
      .update(whatsappSubmissionLogs)
      .set({
        groupIdentifier,
        messagePayload,
        totalActiveEmployees: activeEmployees.length,
        submittedCount,
        missedCount,
        status: 'PROCESSING',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(whatsappSubmissionLogs.id, existingLog.id),
          sql`${whatsappSubmissionLogs.status} IN ('PENDING', 'FAILED')`
        )
      )
      .returning();

    if (!claimed) {
      return { status: existingLog.status, logId: existingLog.id };
    }
    logId = claimed.id;
    currentAttemptCount = claimed.attemptCount;
  }

  // 4. Attempt real WhatsApp integration dispatch (never fake SENT)
  const delivery = await dispatchWhatsAppGroupMessage({
    providerMode: settings.whatsappProviderMode,
    groupId: settings.whatsappGroupId,
    groupName: settings.whatsappGroupName,
    messagePayload,
    reportDate: params.reportDate,
    periodCode: params.periodCode,
  });

  const nextAttempt = currentAttemptCount + 1;

  if (delivery.success) {
    await db
      .update(whatsappSubmissionLogs)
      .set({
        status: 'SENT',
        attemptCount: nextAttempt,
        providerMessageId: delivery.providerMessageId ?? null,
        errorMessage: null,
        nextRetryAt: null,
        sentAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(whatsappSubmissionLogs.id, logId));
    return { status: 'SENT', logId };
  }

  const maxAttempts = existingLog?.maxAttempts ?? 3;
  const backoffMinutes = Math.pow(2, nextAttempt); // 2m, 4m, 8m
  const nextRetryAt =
    nextAttempt < maxAttempts
      ? new Date(Date.now() + backoffMinutes * 60 * 1000)
      : null;

  await db
    .update(whatsappSubmissionLogs)
    .set({
      status: 'FAILED',
      attemptCount: nextAttempt,
      errorMessage: delivery.errorMessage ?? 'Delivery failed',
      nextRetryAt,
      updatedAt: new Date(),
    })
    .where(eq(whatsappSubmissionLogs.id, logId));

  return {
    status: 'FAILED',
    logId,
    errorMessage: delivery.errorMessage ?? 'Delivery failed',
  };
}

export async function runSchedulerTick(now: Date = new Date()): Promise<void> {
  if (isTickRunning) return;
  isTickRunning = true;

  try {
    const ist = getIstDateTimeParts(now);
    const settings = await getSystemSettings();
    const periods = await getReportingPeriods();
    const workingCheck = checkWorkingDay(ist.dateStr, ist.dayOfWeek, settings.workingDayConfig);
    const duePeriods = getDuePeriodsForDate(now, periods);

    if (!workingCheck.isWorkingDay) {
      // Mark due periods for non-working day idempotently so no reports/alerts run
      for (const period of duePeriods) {
        await db
          .insert(whatsappSubmissionLogs)
          .values({
            reportDate: ist.dateStr,
            periodCode: period.code,
            groupIdentifier: settings.whatsappGroupId || 'N/A',
            messagePayload: `Skipped (${workingCheck.reason ?? 'Non-working day'})`,
            totalActiveEmployees: 0,
            submittedCount: 0,
            missedCount: 0,
            status: 'SKIPPED_NON_WORKING_DAY',
            attemptCount: 0,
            maxAttempts: 3,
          })
          .onConflictDoNothing();
      }
      return;
    }

    // Process due periods for today (also handles restart catch-up!)
    for (const period of duePeriods) {
      const existing = await db
        .select()
        .from(whatsappSubmissionLogs)
        .where(
          and(
            eq(whatsappSubmissionLogs.reportDate, ist.dateStr),
            eq(whatsappSubmissionLogs.periodCode, period.code)
          )
        )
        .limit(1);

      if (existing.length === 0) {
        await processPeriodConsolidationAndDispatch({
          reportDate: ist.dateStr,
          periodCode: period.code,
        });
      }
    }

    // Retry eligible FAILED deliveries whose backoff timer expired
    const dueRetries = await db
      .select()
      .from(whatsappSubmissionLogs)
      .where(
        and(
          eq(whatsappSubmissionLogs.status, 'FAILED'),
          lt(whatsappSubmissionLogs.attemptCount, whatsappSubmissionLogs.maxAttempts),
          lte(whatsappSubmissionLogs.nextRetryAt, now)
        )
      )
      .limit(5);

    for (const retryLog of dueRetries) {
      await processPeriodConsolidationAndDispatch({
        reportDate: retryLog.reportDate,
        periodCode: retryLog.periodCode as PeriodCode,
      });
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('Connection terminated unexpectedly')) {
      console.warn('[Scheduler] Transient DB disconnect during tick; will retry on next interval.');
    } else {
      console.error('[Scheduler] Tick failed:', error);
    }
  } finally {
    isTickRunning = false;
  }
}

export function startIstScheduler(): void {
  if (schedulerTimer) return;
  // Run initial catch-up check shortly after server startup
  setTimeout(() => {
    void runSchedulerTick();
  }, 2000);
  // Check every 15 seconds for exact deadline transitions and retries
  schedulerTimer = setInterval(() => {
    void runSchedulerTick();
  }, 15000);
}

export function stopIstScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
