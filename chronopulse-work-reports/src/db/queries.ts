import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  employeeReports,
  employees,
  reportingPeriods,
  userAccounts,
  whatsappSubmissionLogs,
  workingDaySettings,
} from './schema.ts';
import {
  buildReportingPeriodDefinitions,
  DEFAULT_WORKING_DAYS,
  getIstDateTimeParts,
  parseHhMmToMinutes,
  REPORTING_PERIODS,
  type HolidayEntry,
  type PeriodCode,
  type ReportingPeriodDefinition,
  type WorkingDayConfig,
} from '../server/time-schedule.ts';

function sanitizeDbError(context: string, error: unknown): Error {
  console.error(`[DB Error] ${context}:`, error);
  return new Error('Database operation failed. Please try again.', { cause: error });
}

let referenceDataSeeded = false;
let referenceSeedPromise: Promise<void> | null = null;

export async function ensureReferenceDataSeeded(): Promise<void> {
  if (referenceDataSeeded) {
    return;
  }
  if (referenceSeedPromise) {
    return referenceSeedPromise;
  }

  referenceSeedPromise = (async () => {
    try {
      for (const p of REPORTING_PERIODS) {
        await db
          .insert(reportingPeriods)
          .values({
            code: p.code,
            name: p.name,
            startTime: p.startTime,
            endTime: p.endTime,
            submissionTime: p.submissionTime,
            displayOrder: p.displayOrder,
          })
          .onConflictDoNothing({
            target: reportingPeriods.code,
          });
      }

      const existingSettings = await db.select().from(workingDaySettings).limit(1);
      if (existingSettings.length === 0) {
        await db.insert(workingDaySettings).values({
          monday: DEFAULT_WORKING_DAYS.monday,
          tuesday: DEFAULT_WORKING_DAYS.tuesday,
          wednesday: DEFAULT_WORKING_DAYS.wednesday,
          thursday: DEFAULT_WORKING_DAYS.thursday,
          friday: DEFAULT_WORKING_DAYS.friday,
          saturday: DEFAULT_WORKING_DAYS.saturday,
          sunday: DEFAULT_WORKING_DAYS.sunday,
          holidaysJson: JSON.stringify(DEFAULT_WORKING_DAYS.holidays),
          whatsappGroupId: process.env['WHATSAPP_GROUP_ID'] ?? '',
          whatsappGroupName: '',
          whatsappProviderMode: process.env['WHATSAPP_PROVIDER_MODE'] ?? 'META_GROUPS_API',
        });
      }
      referenceDataSeeded = true;
    } catch (error) {
      referenceSeedPromise = null;
      throw sanitizeDbError('ensureReferenceDataSeeded', error);
    }
  })();

  return referenceSeedPromise;
}

export async function getSystemSettings() {
  try {
    await ensureReferenceDataSeeded();
    const rows = await db.select().from(workingDaySettings).orderBy(asc(workingDaySettings.id)).limit(1);
    const row = rows[0];
    let holidays: HolidayEntry[] = [];
    try {
      const parsed = JSON.parse(row.holidaysJson);
      if (Array.isArray(parsed)) {
        holidays = parsed;
      }
    } catch {
      holidays = [];
    }

    const workingDayConfig: WorkingDayConfig = {
      monday: row.monday,
      tuesday: row.tuesday,
      wednesday: row.wednesday,
      thursday: row.thursday,
      friday: row.friday,
      saturday: row.saturday,
      sunday: row.sunday,
      holidays,
    };

    return {
      id: row.id,
      ...workingDayConfig,
      whatsappGroupId: row.whatsappGroupId || process.env['WHATSAPP_GROUP_ID'] || '',
      whatsappGroupName: row.whatsappGroupName,
      whatsappProviderMode: row.whatsappProviderMode as 'META_GROUPS_API' | 'WEBHOOK_BRIDGE',
      defaultEmployeePasswordHash: row.defaultEmployeePasswordHash,
      updatedAt: row.updatedAt,
      workingDayConfig,
    };
  } catch (error) {
    throw sanitizeDbError('getSystemSettings', error);
  }
}

export async function updateSystemSettings(input: {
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
}) {
  try {
    const current = await getSystemSettings();
    const [updated] = await db
      .update(workingDaySettings)
      .set({
        monday: input.monday,
        tuesday: input.tuesday,
        wednesday: input.wednesday,
        thursday: input.thursday,
        friday: input.friday,
        saturday: input.saturday,
        sunday: input.sunday,
        holidaysJson: JSON.stringify(input.holidays),
        whatsappGroupId: input.whatsappGroupId.trim(),
        whatsappGroupName: input.whatsappGroupName.trim(),
        whatsappProviderMode: input.whatsappProviderMode,
        updatedAt: new Date(),
      })
      .where(eq(workingDaySettings.id, current.id))
      .returning();
    return updated;
  } catch (error) {
    throw sanitizeDbError('updateSystemSettings', error);
  }
}

export async function updateDefaultEmployeePasswordHash(passwordHash: string) {
  try {
    const current = await getSystemSettings();
    await db
      .update(workingDaySettings)
      .set({
        defaultEmployeePasswordHash: passwordHash,
        updatedAt: new Date(),
      })
      .where(eq(workingDaySettings.id, current.id));
  } catch (error) {
    throw sanitizeDbError('updateDefaultEmployeePasswordHash', error);
  }
}

export async function getReportingPeriods(): Promise<ReportingPeriodDefinition[]> {
  try {
    await ensureReferenceDataSeeded();
    const rows = await db
      .select()
      .from(reportingPeriods)
      .orderBy(asc(reportingPeriods.displayOrder));
    return buildReportingPeriodDefinitions(rows);
  } catch (error) {
    throw sanitizeDbError('getReportingPeriods', error);
  }
}

export async function updateReportingPeriods(
  updates: Array<{
    code: PeriodCode;
    startTime: string;
    endTime: string;
    submissionTime: string;
  }>
): Promise<ReportingPeriodDefinition[]> {
  try {
    await ensureReferenceDataSeeded();
    const ist = getIstDateTimeParts(new Date());

    for (const item of updates) {
      await db
        .update(reportingPeriods)
        .set({
          startTime: item.startTime,
          endTime: item.endTime,
          submissionTime: item.submissionTime,
        })
        .where(eq(reportingPeriods.code, item.code));

      // If admin rescheduled this period's deadline into the future today,
      // clear any unsent dispatch log so the new schedule triggers cleanly at the new deadline.
      if (parseHhMmToMinutes(item.submissionTime) > ist.minutesOfDay) {
        await db
          .delete(whatsappSubmissionLogs)
          .where(
            and(
              eq(whatsappSubmissionLogs.reportDate, ist.dateStr),
              eq(whatsappSubmissionLogs.periodCode, item.code),
              sql`${whatsappSubmissionLogs.status} != 'SENT'`
            )
          );

        // Remove synthetic MISSED rows for this newly reopened period
        await db
          .delete(employeeReports)
          .where(
            and(
              eq(employeeReports.reportDate, ist.dateStr),
              eq(employeeReports.periodCode, item.code),
              eq(employeeReports.status, 'MISSED')
            )
          );

        // Re-open today's submitted reports for this rescheduled period so employees can edit within time
        await db
          .update(employeeReports)
          .set({
            lockedAt: null,
            clearedFromWorkspace: false,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(employeeReports.reportDate, ist.dateStr),
              eq(employeeReports.periodCode, item.code),
              eq(employeeReports.status, 'SUBMITTED')
            )
          );
      }
    }
    return await getReportingPeriods();
  } catch (error) {
    throw sanitizeDbError('updateReportingPeriods', error);
  }
}

export async function hasAnyAdminAccount(): Promise<boolean> {
  try {
    const rows = await db
      .select({ id: userAccounts.id })
      .from(userAccounts)
      .where(eq(userAccounts.role, 'ADMIN'))
      .limit(1);
    return rows.length > 0;
  } catch (error) {
    throw sanitizeDbError('hasAnyAdminAccount', error);
  }
}

export async function hasAdminWithPassword(): Promise<boolean> {
  try {
    const rows = await db
      .select({ id: userAccounts.id, passwordHash: userAccounts.passwordHash })
      .from(userAccounts)
      .where(eq(userAccounts.role, 'ADMIN'));
    return rows.some((r) => Boolean(r.passwordHash));
  } catch (error) {
    throw sanitizeDbError('hasAdminWithPassword', error);
  }
}

export async function findUserAccountByEmail(email: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(userAccounts)
      .where(eq(userAccounts.email, normalized))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('findUserAccountByEmail', error);
  }
}

export async function findUserAccountById(id: number) {
  try {
    const rows = await db
      .select()
      .from(userAccounts)
      .where(eq(userAccounts.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('findUserAccountById', error);
  }
}

export async function findEmployeeById(id: number) {
  try {
    const rows = await db
      .select()
      .from(employees)
      .where(eq(employees.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('findEmployeeById', error);
  }
}

export async function findEmployeeByEmail(email: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(employees)
      .where(eq(employees.email, normalized))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('findEmployeeByEmail', error);
  }
}

export async function upsertAdminUser(uid: string | null, email: string, displayName: string, passwordHash?: string | null) {
  try {
    const normalized = email.trim().toLowerCase();
    const existing = await findUserAccountByEmail(normalized);
    if (existing) {
      const [updated] = await db
        .update(userAccounts)
        .set({
          uid: uid ?? existing.uid,
          displayName: displayName || existing.displayName,
          role: 'ADMIN',
          isActive: true,
          passwordHash: passwordHash !== undefined ? passwordHash : existing.passwordHash,
          updatedAt: new Date(),
        })
        .where(eq(userAccounts.id, existing.id))
        .returning();
      return updated;
    }

    const [created] = await db
      .insert(userAccounts)
      .values({
        uid,
        email: normalized,
        displayName: displayName || normalized.split('@')[0],
        role: 'ADMIN',
        isActive: true,
        passwordHash: passwordHash ?? null,
      })
      .returning();
    return created;
  } catch (error) {
    throw sanitizeDbError('upsertAdminUser', error);
  }
}

export async function linkFirebaseUserToEmployeeAccount(uid: string, email: string, displayName: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const emp = await findEmployeeByEmail(normalized);
    if (!emp) {
      return null;
    }

    const existingAccount = await findUserAccountByEmail(normalized);
    if (existingAccount) {
      const [updated] = await db
        .update(userAccounts)
        .set({
          uid,
          displayName: emp.name || displayName,
          employeeId: emp.id,
          isActive: emp.isActive,
          updatedAt: new Date(),
        })
        .where(eq(userAccounts.id, existingAccount.id))
        .returning();
      return { account: updated, employee: emp };
    }

    const [created] = await db
      .insert(userAccounts)
      .values({
        uid,
        email: normalized,
        displayName: emp.name || displayName,
        role: 'EMPLOYEE',
        employeeId: emp.id,
        isActive: emp.isActive,
      })
      .returning();
    return { account: created, employee: emp };
  } catch (error) {
    throw sanitizeDbError('linkFirebaseUserToEmployeeAccount', error);
  }
}

export async function setEmployeePasswordFirstTime(email: string, passwordHash: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const emp = await findEmployeeByEmail(normalized);
    if (!emp || !emp.isActive) {
      return { ok: false as const, reason: 'Employee account not found or deactivated.' };
    }

    const existing = await findUserAccountByEmail(normalized);
    if (!existing) {
      const [created] = await db
        .insert(userAccounts)
        .values({
          email: normalized,
          displayName: emp.name,
          role: 'EMPLOYEE',
          employeeId: emp.id,
          passwordHash,
          isActive: true,
        })
        .returning();
      return { ok: true as const, account: created, employee: emp };
    }

    if (existing.passwordHash) {
      return { ok: false as const, reason: 'Password is already configured for this account. Please sign in.' };
    }

    const [updated] = await db
      .update(userAccounts)
      .set({
        passwordHash,
        employeeId: emp.id,
        displayName: emp.name,
        isActive: emp.isActive,
        updatedAt: new Date(),
      })
      .where(and(eq(userAccounts.id, existing.id), sql`${userAccounts.passwordHash} IS NULL`))
      .returning();

    if (!updated) {
      return { ok: false as const, reason: 'Password is already configured for this account.' };
    }

    return { ok: true as const, account: updated, employee: emp };
  } catch (error) {
    throw sanitizeDbError('setEmployeePasswordFirstTime', error);
  }
}

// Employee Management (ONLY Employee Name and Employee Email ID)
export async function listEmployees() {
  try {
    return await db
      .select({
        id: employees.id,
        name: employees.name,
        email: employees.email,
        isActive: employees.isActive,
        createdAt: employees.createdAt,
        updatedAt: employees.updatedAt,
      })
      .from(employees)
      .orderBy(asc(employees.name));
  } catch (error) {
    throw sanitizeDbError('listEmployees', error);
  }
}

export async function listActiveEmployees() {
  try {
    return await db
      .select()
      .from(employees)
      .where(eq(employees.isActive, true))
      .orderBy(asc(employees.name));
  } catch (error) {
    throw sanitizeDbError('listActiveEmployees', error);
  }
}

export async function createEmployee(
  name: string,
  email: string,
  defaultPasswordHash?: string | null
) {
  try {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    const [emp] = await db
      .insert(employees)
      .values({
        name: cleanName,
        email: cleanEmail,
        isActive: true,
      })
      .returning();

    let resolvedHash = defaultPasswordHash ?? null;
    if (!resolvedHash) {
      const settings = await getSystemSettings();
      resolvedHash = settings.defaultEmployeePasswordHash ?? null;
    }

    const existingAcc = await findUserAccountByEmail(cleanEmail);
    if (!existingAcc) {
      await db.insert(userAccounts).values({
        email: cleanEmail,
        displayName: cleanName,
        role: 'EMPLOYEE',
        employeeId: emp.id,
        passwordHash: resolvedHash,
        isActive: true,
      });
    } else {
      await db
        .update(userAccounts)
        .set({
          displayName: cleanName,
          employeeId: emp.id,
          passwordHash: existingAcc.passwordHash ?? resolvedHash,
          isActive: true,
          updatedAt: new Date(),
        })
        .where(eq(userAccounts.id, existingAcc.id));
    }

    return emp;
  } catch (error) {
    throw sanitizeDbError('createEmployee', error);
  }
}

export async function updateEmployee(id: number, name: string, email: string) {
  try {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    const [updated] = await db
      .update(employees)
      .set({
        name: cleanName,
        email: cleanEmail,
        updatedAt: new Date(),
      })
      .where(eq(employees.id, id))
      .returning();

    if (updated) {
      await db
        .update(userAccounts)
        .set({
          displayName: cleanName,
          email: cleanEmail,
          updatedAt: new Date(),
        })
        .where(eq(userAccounts.employeeId, id));
    }

    return updated ?? null;
  } catch (error) {
    throw sanitizeDbError('updateEmployee', error);
  }
}

export async function setEmployeeActiveStatus(id: number, isActive: boolean) {
  try {
    const [updated] = await db
      .update(employees)
      .set({
        isActive,
        updatedAt: new Date(),
      })
      .where(eq(employees.id, id))
      .returning();

    if (updated) {
      await db
        .update(userAccounts)
        .set({
          isActive,
          updatedAt: new Date(),
        })
        .where(eq(userAccounts.employeeId, id));
    }

    return updated ?? null;
  } catch (error) {
    throw sanitizeDbError('setEmployeeActiveStatus', error);
  }
}

export async function deleteEmployee(id: number) {
  try {
    await db
      .delete(userAccounts)
      .where(and(eq(userAccounts.employeeId, id), eq(userAccounts.role, 'EMPLOYEE')));

    const [deleted] = await db
      .delete(employees)
      .where(eq(employees.id, id))
      .returning();

    return deleted ?? null;
  } catch (error) {
    throw sanitizeDbError('deleteEmployee', error);
  }
}

// Report Submission & History
export async function getEmployeeReportForSlot(
  employeeId: number,
  reportDate: string,
  periodCode: PeriodCode
) {
  try {
    const rows = await db
      .select()
      .from(employeeReports)
      .where(
        and(
          eq(employeeReports.employeeId, employeeId),
          eq(employeeReports.reportDate, reportDate),
          eq(employeeReports.periodCode, periodCode)
        )
      )
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('getEmployeeReportForSlot', error);
  }
}

export async function submitEmployeeReport(params: {
  employeeId: number;
  reportDate: string;
  periodCode: PeriodCode;
  workDescription: string;
}) {
  try {
    const existing = await getEmployeeReportForSlot(
      params.employeeId,
      params.reportDate,
      params.periodCode
    );

    if (existing) {
      if (existing.lockedAt || existing.status === 'MISSED' || existing.clearedFromWorkspace) {
        return {
          conflict: 'LOCKED' as const,
          report: existing,
        };
      }
      // Allow updating an active, unlocked report before the deadline
      const [updated] = await db
        .update(employeeReports)
        .set({
          workDescription: params.workDescription.trim(),
          status: 'SUBMITTED',
          submittedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(employeeReports.id, existing.id))
        .returning();
      return { conflict: null, report: updated };
    }

    const [created] = await db
      .insert(employeeReports)
      .values({
        employeeId: params.employeeId,
        reportDate: params.reportDate,
        periodCode: params.periodCode,
        workDescription: params.workDescription.trim(),
        status: 'SUBMITTED',
        submittedAt: new Date(),
        clearedFromWorkspace: false,
      })
      .returning();

    return { conflict: null, report: created };
  } catch (error) {
    throw sanitizeDbError('submitEmployeeReport', error);
  }
}

export async function getEmployeeReportById(id: number) {
  try {
    const rows = await db
      .select()
      .from(employeeReports)
      .where(eq(employeeReports.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('getEmployeeReportById', error);
  }
}

export async function updateEmployeeReportWithinWindow(params: {
  reportId: number;
  employeeId: number;
  currentIstDate: string;
  activePeriodCode: PeriodCode;
  workDescription: string;
}) {
  try {
    const existing = await getEmployeeReportById(params.reportId);
    if (!existing || existing.employeeId !== params.employeeId) {
      return { conflict: 'NOT_FOUND' as const, report: null };
    }

    if (
      existing.reportDate !== params.currentIstDate ||
      existing.periodCode !== params.activePeriodCode ||
      existing.lockedAt ||
      existing.status === 'MISSED' ||
      existing.clearedFromWorkspace
    ) {
      return { conflict: 'LOCKED' as const, report: existing };
    }

    const [updated] = await db
      .update(employeeReports)
      .set({
        workDescription: params.workDescription.trim(),
        status: 'SUBMITTED',
        submittedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(employeeReports.id, params.reportId),
          eq(employeeReports.employeeId, params.employeeId),
          sql`${employeeReports.lockedAt} IS NULL`
        )
      )
      .returning();

    if (!updated) {
      return { conflict: 'LOCKED' as const, report: existing };
    }

    return { conflict: null, report: updated };
  } catch (error) {
    throw sanitizeDbError('updateEmployeeReportWithinWindow', error);
  }
}

export async function getEmployeeHistory(params: {
  employeeId: number;
  startDate?: string;
  endDate?: string;
  periodCode?: string;
}) {
  try {
    const conditions = [eq(employeeReports.employeeId, params.employeeId)];
    if (params.startDate) {
      conditions.push(gte(employeeReports.reportDate, params.startDate));
    }
    if (params.endDate) {
      conditions.push(lte(employeeReports.reportDate, params.endDate));
    }
    if (params.periodCode) {
      conditions.push(eq(employeeReports.periodCode, params.periodCode));
    }

    return await db
      .select({
        id: employeeReports.id,
        employeeId: employeeReports.employeeId,
        periodCode: employeeReports.periodCode,
        reportDate: employeeReports.reportDate,
        workDescription: employeeReports.workDescription,
        status: employeeReports.status,
        submittedAt: employeeReports.submittedAt,
        lockedAt: employeeReports.lockedAt,
        clearedFromWorkspace: employeeReports.clearedFromWorkspace,
        createdAt: employeeReports.createdAt,
      })
      .from(employeeReports)
      .where(and(...conditions))
      .orderBy(desc(employeeReports.reportDate), asc(employeeReports.periodCode));
  } catch (error) {
    throw sanitizeDbError('getEmployeeHistory', error);
  }
}

export async function getAdminReportHistory(params: {
  employeeId?: number;
  startDate?: string;
  endDate?: string;
  periodCode?: string;
  status?: string;
}) {
  try {
    const conditions = [];
    if (params.employeeId) {
      conditions.push(eq(employeeReports.employeeId, params.employeeId));
    }
    if (params.startDate) {
      conditions.push(gte(employeeReports.reportDate, params.startDate));
    }
    if (params.endDate) {
      conditions.push(lte(employeeReports.reportDate, params.endDate));
    }
    if (params.periodCode) {
      conditions.push(eq(employeeReports.periodCode, params.periodCode));
    }
    if (params.status) {
      conditions.push(eq(employeeReports.status, params.status));
    }

    return await db
      .select({
        id: employeeReports.id,
        employeeId: employeeReports.employeeId,
        employeeName: employees.name,
        employeeEmail: employees.email,
        periodCode: employeeReports.periodCode,
        reportDate: employeeReports.reportDate,
        workDescription: employeeReports.workDescription,
        status: employeeReports.status,
        submittedAt: employeeReports.submittedAt,
        lockedAt: employeeReports.lockedAt,
        clearedFromWorkspace: employeeReports.clearedFromWorkspace,
        createdAt: employeeReports.createdAt,
      })
      .from(employeeReports)
      .innerJoin(employees, eq(employeeReports.employeeId, employees.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(employeeReports.reportDate), asc(employeeReports.periodCode), asc(employees.name));
  } catch (error) {
    throw sanitizeDbError('getAdminReportHistory', error);
  }
}

export async function getReportsForDateAndPeriod(reportDate: string, periodCode: PeriodCode) {
  try {
    return await db
      .select({
        id: employeeReports.id,
        employeeId: employeeReports.employeeId,
        employeeName: employees.name,
        employeeEmail: employees.email,
        periodCode: employeeReports.periodCode,
        reportDate: employeeReports.reportDate,
        workDescription: employeeReports.workDescription,
        status: employeeReports.status,
        submittedAt: employeeReports.submittedAt,
        lockedAt: employeeReports.lockedAt,
        clearedFromWorkspace: employeeReports.clearedFromWorkspace,
      })
      .from(employeeReports)
      .innerJoin(employees, eq(employeeReports.employeeId, employees.id))
      .where(
        and(
          eq(employeeReports.reportDate, reportDate),
          eq(employeeReports.periodCode, periodCode)
        )
      )
      .orderBy(asc(employees.name));
  } catch (error) {
    throw sanitizeDbError('getReportsForDateAndPeriod', error);
  }
}

export async function getAdminTodaySummary(reportDate: string, activePeriodCode: PeriodCode | null) {
  try {
    const allEmployees = await listEmployees();
    const activeEmployees = allEmployees.filter((e) => e.isActive);

    const todaysReports = await db
      .select()
      .from(employeeReports)
      .where(eq(employeeReports.reportDate, reportDate));

    const todaysLogs = await db
      .select()
      .from(whatsappSubmissionLogs)
      .where(eq(whatsappSubmissionLogs.reportDate, reportDate))
      .orderBy(desc(whatsappSubmissionLogs.createdAt));

    const submittedCount = todaysReports.filter((r) => r.status === 'SUBMITTED').length;
    const missedCount = todaysReports.filter((r) => r.status === 'MISSED').length;

    let pendingCount = 0;
    if (activePeriodCode) {
      const submittedIdsInActive = new Set(
        todaysReports
          .filter((r) => r.periodCode === activePeriodCode)
          .map((r) => r.employeeId)
      );
      pendingCount = activeEmployees.filter((e) => !submittedIdsInActive.has(e.id)).length;
    }

    return {
      totalEmployees: allEmployees.length,
      activeEmployees: activeEmployees.length,
      submittedReportsToday: submittedCount,
      missedReportsToday: missedCount,
      pendingInCurrentPeriod: pendingCount,
      todaysLogs,
    };
  } catch (error) {
    throw sanitizeDbError('getAdminTodaySummary', error);
  }
}

export async function getAdminTodaysEmployeeMatrix(reportDate: string) {
  try {
    const activeEmployees = await listActiveEmployees();
    const todaysReports = await db
      .select()
      .from(employeeReports)
      .where(eq(employeeReports.reportDate, reportDate));

    const byEmpPeriod = new Map<string, typeof todaysReports[number]>();
    for (const r of todaysReports) {
      byEmpPeriod.set(`${r.employeeId}:${r.periodCode}`, r);
    }

    return activeEmployees.map((emp) => {
      const pick = (code: PeriodCode) => {
        const row = byEmpPeriod.get(`${emp.id}:${code}`);
        return row
          ? {
              status: row.status as 'SUBMITTED' | 'MISSED',
              workDescription: row.workDescription,
              submittedAt: row.submittedAt,
            }
          : null;
      };
      return {
        employeeId: emp.id,
        employeeName: emp.name,
        employeeEmail: emp.email,
        periods: {
          REPORT_1: pick('REPORT_1'),
          REPORT_2: pick('REPORT_2'),
          REPORT_3: pick('REPORT_3'),
          REPORT_4: pick('REPORT_4'),
        },
      };
    });
  } catch (error) {
    throw sanitizeDbError('getAdminTodaysEmployeeMatrix', error);
  }
}

export async function getWhatsAppLogs(limit = 50) {
  try {
    return await db
      .select()
      .from(whatsappSubmissionLogs)
      .orderBy(desc(whatsappSubmissionLogs.reportDate), desc(whatsappSubmissionLogs.id))
      .limit(limit);
  } catch (error) {
    throw sanitizeDbError('getWhatsAppLogs', error);
  }
}
