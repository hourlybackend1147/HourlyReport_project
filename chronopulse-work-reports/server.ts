import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { createPool, db } from './src/db/index.ts';
import { whatsappSubmissionLogs } from './src/db/schema.ts';
import {
  createEmployee,
  deleteEmployee,
  findEmployeeByEmail,
  findEmployeeById,
  findUserAccountByEmail,
  getAdminReportHistory,
  getAdminTodaySummary,
  getAdminTodaysEmployeeMatrix,
  getEmployeeHistory,
  getEmployeeReportForSlot,
  getReportingPeriods,
  getSystemSettings,
  getWhatsAppLogs,
  hasAdminWithPassword,
  hasAnyAdminAccount,
  listEmployees,
  setEmployeeActiveStatus,
  setEmployeePasswordFirstTime,
  submitEmployeeReport,
  updateDefaultEmployeePasswordHash,
  updateEmployee,
  updateEmployeeReportWithinWindow,
  updateReportingPeriods,
  updateSystemSettings,
  upsertAdminUser,
} from './src/db/queries.ts';
import {
  getAdminOwnerEmail,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { hashPassword, signSessionToken, verifyPassword } from './src/server/security.ts';
import {
  getScheduleState,
  REPORTING_PERIODS,
  validatePeriodSubmissionWindow,
  validateReportingPeriodsSchedule,
  type PeriodCode,
} from './src/server/time-schedule.ts';
import {
  processPeriodConsolidationAndDispatch,
  startIstScheduler,
  stopIstScheduler,
} from './src/server/scheduler.ts';
import { formatConsolidatedWhatsAppMessage } from './src/server/whatsapp.ts';
import { buildFullStackDeliverableZip } from './src/server/deliverables.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Schemas
const periodCodeSchema = z.enum(['REPORT_1', 'REPORT_2', 'REPORT_3', 'REPORT_4']);

const employeePayloadSchema = z.object({
  name: z.string().trim().max(120).optional().default(''),
  email: z.string().trim().email('Valid employee email ID is required').max(255),
});

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? 'Employee';
  const words = local
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  return words.join(' ') || 'Employee';
}

const employeeStatusSchema = z.object({
  isActive: z.boolean(),
});

const submitReportSchema = z.object({
  periodCode: periodCodeSchema,
  workDescription: z
    .string()
    .trim()
    .min(3, 'Please enter your work description (at least 3 characters)')
    .max(4000, 'Work description must be 4000 characters or fewer'),
});

const updateReportSchema = z.object({
  workDescription: z
    .string()
    .trim()
    .min(3, 'Please enter your work description (at least 3 characters)')
    .max(4000, 'Work description must be 4000 characters or fewer'),
});

const emailLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
  expectedRole: z.enum(['ADMIN', 'EMPLOYEE']).optional(),
});

const activateAccountSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const adminClaimSchema = z.object({
  email: z.string().trim().email(),
  displayName: z.string().trim().min(2).max(120),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const settingsSchema = z.object({
  monday: z.boolean(),
  tuesday: z.boolean(),
  wednesday: z.boolean(),
  thursday: z.boolean(),
  friday: z.boolean(),
  saturday: z.boolean(),
  sunday: z.boolean(),
  holidays: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        label: z.string().trim().min(1).max(100),
      })
    )
    .max(100),
  whatsappGroupId: z.string().trim().max(255),
  whatsappGroupName: z.string().trim().max(150),
  whatsappProviderMode: z.enum(['META_GROUPS_API', 'WEBHOOK_BRIDGE']),
});

const reportTimingsSchema = z.object({
  periods: z
    .array(
      z.object({
        code: periodCodeSchema,
        startTime: z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        endTime: z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        submissionTime: z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      })
    )
    .length(4),
});

// ==========================================
// Public Auth & Bootstrap Endpoints
// ==========================================

app.get('/api/auth/bootstrap-status', async (_req, res) => {
  try {
    const adminPasswordConfigured = await hasAdminWithPassword();
    const anyAdminExists = await hasAnyAdminAccount();
    res.json({
      adminClaimRequired: !adminPasswordConfigured && !anyAdminExists,
      canClaimAdminPassword: !adminPasswordConfigured,
      ownerEmailHint: getAdminOwnerEmail(),
    });
  } catch (error) {
    console.error('Bootstrap status failed:', error);
    res.status(500).json({ error: 'Unable to check system bootstrap status.' });
  }
});

app.post('/api/auth/admin-claim', async (req, res) => {
  const parsed = adminClaimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  try {
    const passwordAlreadySet = await hasAdminWithPassword();
    if (passwordAlreadySet) {
      res.status(409).json({ error: 'Administrator password is already claimed. Please sign in.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const anyAdmin = await hasAnyAdminAccount();
    const ownerEmail = getAdminOwnerEmail();

    if (anyAdmin) {
      const existing = await findUserAccountByEmail(email);
      if (!existing || existing.role !== 'ADMIN') {
        res.status(403).json({
          error: 'Only the registered Administrator email can claim the admin password.',
        });
        return;
      }
    } else if (email !== ownerEmail && process.env['ADMIN_OWNER_EMAIL']) {
      res.status(403).json({
        error: 'Email does not match configured ADMIN_OWNER_EMAIL.',
      });
      return;
    }

    const hash = hashPassword(parsed.data.password);
    const adminAcc = await upsertAdminUser(null, email, parsed.data.displayName, hash);
    const token = signSessionToken({
      sub: adminAcc.id,
      email: adminAcc.email,
      role: 'ADMIN',
    });

    res.json({
      token,
      user: {
        accountId: adminAcc.id,
        email: adminAcc.email,
        displayName: adminAcc.displayName,
        role: 'ADMIN',
        employeeId: adminAcc.employeeId,
      },
    });
  } catch (error) {
    console.error('Admin claim failed:', error);
    res.status(500).json({ error: 'Failed to claim administrator access.' });
  }
});

app.post('/api/auth/check-email', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email) {
    res.status(400).json({ error: 'Email is required.' });
    return;
  }

  try {
    const account = await findUserAccountByEmail(email);
    const emp = await findEmployeeByEmail(email);

    if (account && account.role === 'ADMIN') {
      res.json({
        exists: true,
        role: 'ADMIN',
        needsActivation: !account.passwordHash,
        isActive: account.isActive,
      });
      return;
    }

    if (!emp) {
      res.json({ exists: false, needsActivation: false, isActive: false });
      return;
    }

    res.json({
      exists: true,
      role: 'EMPLOYEE',
      needsActivation: !account?.passwordHash,
      isActive: emp.isActive,
    });
  } catch (error) {
    console.error('Check email failed:', error);
    res.status(500).json({ error: 'Failed to look up email account.' });
  }
});

app.post('/api/auth/activate-employee', async (req, res) => {
  const parsed = activateAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }

  try {
    const hash = hashPassword(parsed.data.password);
    const result = await setEmployeePasswordFirstTime(parsed.data.email, hash);
    if (!result.ok) {
      res.status(400).json({ error: result.reason });
      return;
    }

    const token = signSessionToken({
      sub: result.account.id,
      email: result.account.email,
      role: 'EMPLOYEE',
    });

    res.json({
      token,
      user: {
        accountId: result.account.id,
        email: result.account.email,
        displayName: result.employee.name,
        role: 'EMPLOYEE',
        employeeId: result.employee.id,
      },
    });
  } catch (error) {
    console.error('Employee activation failed:', error);
    res.status(500).json({ error: 'Failed to activate employee account.' });
  }
});

app.post('/api/auth/login-email', async (req, res) => {
  const parsed = emailLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }

  try {
    const account = await findUserAccountByEmail(parsed.data.email);
    if (!account || !account.passwordHash) {
      res.status(401).json({
        error: 'Invalid credentials or account password not activated yet.',
      });
      return;
    }

    if (!account.isActive) {
      res.status(403).json({ error: 'Account has been deactivated by Administrator.' });
      return;
    }

    if (account.role === 'EMPLOYEE') {
      if (!account.employeeId) {
        res.status(403).json({ error: 'Employee profile is not linked.' });
        return;
      }
      const emp = await findEmployeeById(account.employeeId);
      if (!emp || !emp.isActive) {
        res.status(403).json({ error: 'Employee account is deactivated.' });
        return;
      }
    }

    if (!verifyPassword(parsed.data.password, account.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const role = account.role === 'ADMIN' ? 'ADMIN' : 'EMPLOYEE';
    if (parsed.data.expectedRole && parsed.data.expectedRole !== role) {
      res.status(403).json({
        error:
          parsed.data.expectedRole === 'ADMIN'
            ? 'This account is an Employee account. Please use Employee Login.'
            : 'This account is an Administrator account. Please use Admin Login.',
      });
      return;
    }

    const token = signSessionToken({
      sub: account.id,
      email: account.email,
      role,
    });

    res.json({
      token,
      user: {
        accountId: account.id,
        email: account.email,
        displayName: account.displayName,
        role,
        employeeId: account.employeeId,
      },
    });
  } catch (error) {
    console.error('Email login failed:', error);
    res.status(500).json({ error: 'Authentication failed.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({ user: req.principal });
});

// ==========================================
// Authenticated Schedule & Employee Routes
// ==========================================

app.get('/api/schedule/status', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const [settings, periods] = await Promise.all([getSystemSettings(), getReportingPeriods()]);
    const state = getScheduleState(new Date(), settings.workingDayConfig, periods);
    res.json(state);
  } catch (error) {
    console.error('Schedule status failed:', error);
    res.status(500).json({ error: 'Failed to retrieve schedule status.' });
  }
});

app.get('/api/reports/my-workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const principal = req.principal!;
    const [settings, periods] = await Promise.all([getSystemSettings(), getReportingPeriods()]);
    const schedule = getScheduleState(new Date(), settings.workingDayConfig, periods);

    // If user is an employee (or admin with linked employeeId), show ONLY active un-cleared workspace
    if (!principal.employeeId) {
      res.json({
        schedule,
        activeReport: null,
        canSubmit: false,
        reason:
          principal.role === 'ADMIN'
            ? 'Signed in as Administrator. Switch to Admin Dashboard or log in as an Employee to submit hourly updates.'
            : 'No employee profile linked.',
      });
      return;
    }

    if (!schedule.isWorkingDay) {
      res.json({
        schedule,
        activeReport: null,
        canSubmit: false,
        reason: schedule.nonWorkingReason ?? 'Today is configured as a non-working day.',
      });
      return;
    }

    if (!schedule.activePeriod) {
      res.json({
        schedule,
        activeReport: null,
        canSubmit: false,
        reason: schedule.nextPeriod
          ? `Next reporting window (${schedule.nextPeriod.name}: ${schedule.nextPeriod.workingPeriodLabel}) opens at ${schedule.nextPeriod.openTime}.`
          : 'All reporting periods for today have concluded and been permanently locked.',
      });
      return;
    }

    const existing = await getEmployeeReportForSlot(
      principal.employeeId,
      schedule.istDate,
      schedule.activePeriod.code
    );

    // Automatic report clearing guarantee: never show cleared/locked previous reports in active form
    const activeReport =
      existing && !existing.clearedFromWorkspace ? existing : null;

    res.json({
      schedule,
      activeReport,
      canSubmit: !existing || (!existing.lockedAt && !existing.clearedFromWorkspace && existing.status !== 'MISSED'),
      reason: null,
    });
  } catch (error) {
    console.error('My workspace failed:', error);
    res.status(500).json({ error: 'Failed to load reporting workspace.' });
  }
});

app.post('/api/reports/submit', requireAuth, async (req: AuthRequest, res) => {
  const principal = req.principal!;
  if (!principal.employeeId) {
    res.status(403).json({ error: 'Only registered employees can submit hourly work reports.' });
    return;
  }

  const parsed = submitReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid report payload' });
    return;
  }

  try {
    const emp = await findEmployeeById(principal.employeeId);
    if (!emp || !emp.isActive) {
      res.status(403).json({ error: 'Employee account is inactive.' });
      return;
    }

    const [settings, periods] = await Promise.all([getSystemSettings(), getReportingPeriods()]);
    const windowCheck = validatePeriodSubmissionWindow(
      parsed.data.periodCode,
      new Date(),
      settings.workingDayConfig,
      periods
    );

    if (!windowCheck.allowed) {
      res.status(423).json({ error: windowCheck.reason });
      return;
    }

    const result = await submitEmployeeReport({
      employeeId: emp.id,
      reportDate: windowCheck.istDate,
      periodCode: parsed.data.periodCode,
      workDescription: parsed.data.workDescription,
    });

    if (result.conflict === 'LOCKED') {
      res.status(423).json({
        error: 'This reporting period is permanently locked and cannot be edited.',
      });
      return;
    }

    res.json({ report: result.report });
  } catch (error) {
    console.error('Report submission failed:', error);
    res.status(500).json({ error: 'Failed to submit hourly work report.' });
  }
});

app.put('/api/reports/:id', requireAuth, async (req: AuthRequest, res) => {
  const principal = req.principal!;
  if (!principal.employeeId) {
    res.status(403).json({ error: 'Only registered employees can edit their hourly work reports.' });
    return;
  }

  const reportId = Number(req.params['id']);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }

  const parsed = updateReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid report update payload' });
    return;
  }

  try {
    const emp = await findEmployeeById(principal.employeeId);
    if (!emp || !emp.isActive) {
      res.status(403).json({ error: 'Employee account is inactive.' });
      return;
    }

    const [settings, periods] = await Promise.all([getSystemSettings(), getReportingPeriods()]);
    const schedule = getScheduleState(new Date(), settings.workingDayConfig, periods);
    if (!schedule.isWorkingDay || !schedule.activePeriod) {
      res.status(423).json({
        error: 'Editing is locked because no reporting period is currently open.',
      });
      return;
    }

    const windowCheck = validatePeriodSubmissionWindow(
      schedule.activePeriod.code,
      new Date(),
      settings.workingDayConfig,
      periods
    );
    if (!windowCheck.allowed) {
      res.status(423).json({ error: windowCheck.reason });
      return;
    }

    const result = await updateEmployeeReportWithinWindow({
      reportId,
      employeeId: emp.id,
      currentIstDate: schedule.istDate,
      activePeriodCode: schedule.activePeriod.code,
      workDescription: parsed.data.workDescription,
    });

    if (result.conflict === 'NOT_FOUND') {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    if (result.conflict === 'LOCKED') {
      res.status(423).json({
        error: 'This report can no longer be edited because its reporting window has closed and locked.',
      });
      return;
    }

    res.json({ report: result.report });
  } catch (error) {
    console.error('Report update failed:', error);
    res.status(500).json({ error: 'Failed to update hourly work report.' });
  }
});

app.get('/api/reports/my-history', requireAuth, async (req: AuthRequest, res) => {
  const principal = req.principal!;
  if (!principal.employeeId) {
    res.json({ reports: [] });
    return;
  }

  const startDate =
    typeof req.query['startDate'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query['startDate'])
      ? req.query['startDate']
      : undefined;
  const endDate =
    typeof req.query['endDate'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query['endDate'])
      ? req.query['endDate']
      : undefined;
  const periodCode =
    typeof req.query['periodCode'] === 'string' &&
    ['REPORT_1', 'REPORT_2', 'REPORT_3', 'REPORT_4'].includes(req.query['periodCode'])
      ? req.query['periodCode']
      : undefined;

  try {
    // Strictly scoped to principal.employeeId — employees can NEVER access other employees' reports
    const reports = await getEmployeeHistory({
      employeeId: principal.employeeId,
      startDate,
      endDate,
      periodCode,
    });
    res.json({ reports });
  } catch (error) {
    console.error('My history failed:', error);
    res.status(500).json({ error: 'Failed to load report history.' });
  }
});

// ==========================================
// Administrator Routes (Strict RBAC)
// ==========================================

app.get('/api/admin/dashboard', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const [settings, periods] = await Promise.all([getSystemSettings(), getReportingPeriods()]);
    const schedule = getScheduleState(new Date(), settings.workingDayConfig, periods);
    const summary = await getAdminTodaySummary(
      schedule.istDate,
      schedule.activePeriod?.code ?? null
    );
    const todaysMatrix = await getAdminTodaysEmployeeMatrix(schedule.istDate);

    // Build live preview of consolidated message for active or latest period
    const previewPeriod = schedule.activePeriod ?? periods[0] ?? REPORTING_PERIODS[0];
    const todaysAllReports = await getAdminReportHistory({
      startDate: schedule.istDate,
      endDate: schedule.istDate,
      periodCode: previewPeriod.code,
    });

    const previewMessage = formatConsolidatedWhatsAppMessage({
      period: previewPeriod,
      reportDate: schedule.istDate,
      rows: todaysAllReports.map((r) => ({
        employeeName: r.employeeName,
        status: r.status === 'SUBMITTED' ? 'SUBMITTED' : 'MISSED',
        workDescription: r.workDescription,
      })),
    });

    res.json({
      schedule,
      summary,
      todaysMatrix,
      whatsappSettings: {
        groupId: settings.whatsappGroupId,
        groupName: settings.whatsappGroupName,
        providerMode: settings.whatsappProviderMode,
        credentialsConfigured:
          settings.whatsappProviderMode === 'META_GROUPS_API'
            ? Boolean(
                process.env['META_WHATSAPP_ACCESS_TOKEN'] &&
                  process.env['META_WHATSAPP_PHONE_NUMBER_ID']
              )
            : Boolean(process.env['WHATSAPP_GATEWAY_URL']),
      },
      previewPeriodCode: previewPeriod.code,
      previewMessage,
    });
  } catch (error) {
    console.error('Admin dashboard failed:', error);
    res.status(500).json({ error: 'Failed to load admin dashboard.' });
  }
});

app.get('/api/admin/employees', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const rows = await listEmployees();
    res.json({ employees: rows });
  } catch (error) {
    console.error('List employees failed:', error);
    res.status(500).json({ error: 'Failed to load employees.' });
  }
});

app.post('/api/admin/employees', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = employeePayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid employee details' });
    return;
  }

  try {
    const existing = await findEmployeeByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({ error: 'An employee with this email ID already exists.' });
      return;
    }

    const envDefault = process.env['DEFAULT_EMPLOYEE_PASSWORD']?.trim();
    const defaultHash = envDefault ? hashPassword(envDefault) : undefined;
    const resolvedName =
      parsed.data.name && parsed.data.name.length >= 2
        ? parsed.data.name
        : deriveNameFromEmail(parsed.data.email);

    const created = await createEmployee(resolvedName, parsed.data.email, defaultHash);
    res.status(201).json({ employee: created });
  } catch (error) {
    console.error('Create employee failed:', error);
    res.status(500).json({ error: 'Failed to create employee.' });
  }
});

app.put('/api/admin/employees/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid employee ID.' });
    return;
  }

  const parsed = employeePayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid employee details' });
    return;
  }

  try {
    const conflict = await findEmployeeByEmail(parsed.data.email);
    if (conflict && conflict.id !== id) {
      res.status(409).json({ error: 'Another employee already uses this email ID.' });
      return;
    }

    const resolvedName =
      parsed.data.name && parsed.data.name.length >= 2
        ? parsed.data.name
        : deriveNameFromEmail(parsed.data.email);

    const updated = await updateEmployee(id, resolvedName, parsed.data.email);
    if (!updated) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }
    res.json({ employee: updated });
  } catch (error) {
    console.error('Update employee failed:', error);
    res.status(500).json({ error: 'Failed to update employee.' });
  }
});

app.patch(
  '/api/admin/employees/:id/status',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid employee ID.' });
      return;
    }

    const parsed = employeeStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid active status.' });
      return;
    }

    try {
      const updated = await setEmployeeActiveStatus(id, parsed.data.isActive);
      if (!updated) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      res.json({ employee: updated });
    } catch (error) {
      console.error('Toggle employee status failed:', error);
      res.status(500).json({ error: 'Failed to update employee status.' });
    }
  }
);

app.delete(
  '/api/admin/employees/:id',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid employee ID.' });
      return;
    }

    try {
      const deleted = await deleteEmployee(id);
      if (!deleted) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      res.json({ deletedId: deleted.id });
    } catch (error) {
      console.error('Delete employee failed:', error);
      res.status(500).json({ error: 'Failed to delete employee.' });
    }
  }
);

app.get('/api/admin/reports', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const employeeIdRaw = req.query['employeeId'];
  const employeeId =
    typeof employeeIdRaw === 'string' && /^\d+$/.test(employeeIdRaw)
      ? Number(employeeIdRaw)
      : undefined;
  const startDate =
    typeof req.query['startDate'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query['startDate'])
      ? req.query['startDate']
      : undefined;
  const endDate =
    typeof req.query['endDate'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query['endDate'])
      ? req.query['endDate']
      : undefined;
  const periodCode =
    typeof req.query['periodCode'] === 'string' &&
    ['REPORT_1', 'REPORT_2', 'REPORT_3', 'REPORT_4'].includes(req.query['periodCode'])
      ? req.query['periodCode']
      : undefined;
  const status =
    typeof req.query['status'] === 'string' && ['SUBMITTED', 'MISSED'].includes(req.query['status'])
      ? req.query['status']
      : undefined;

  try {
    const reports = await getAdminReportHistory({
      employeeId,
      startDate,
      endDate,
      periodCode,
      status,
    });
    res.json({ reports });
  } catch (error) {
    console.error('Admin reports query failed:', error);
    res.status(500).json({ error: 'Failed to query report history.' });
  }
});

app.get('/api/admin/whatsapp-logs', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const logs = await getWhatsAppLogs(100);
    res.json({ logs });
  } catch (error) {
    console.error('WhatsApp logs failed:', error);
    res.status(500).json({ error: 'Failed to load WhatsApp submission logs.' });
  }
});

app.post(
  '/api/admin/whatsapp-logs/:id/retry',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid log ID.' });
      return;
    }

    try {
      const rows = await db
        .select()
        .from(whatsappSubmissionLogs)
        .where(eq(whatsappSubmissionLogs.id, id))
        .limit(1);

      const log = rows[0];
      if (!log) {
        res.status(404).json({ error: 'Submission log not found.' });
        return;
      }

      if (log.status === 'SENT') {
        res.status(409).json({ error: 'Message was already sent. Duplicate resend blocked.' });
        return;
      }

      const result = await processPeriodConsolidationAndDispatch({
        reportDate: log.reportDate,
        periodCode: log.periodCode as PeriodCode,
        isManualRetry: true,
      });

      res.json(result);
    } catch (error) {
      console.error('Retry failed:', error);
      res.status(500).json({ error: 'Failed to retry WhatsApp delivery.' });
    }
  }
);

app.get('/api/admin/settings', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const [settings, periods] = await Promise.all([getSystemSettings(), getReportingPeriods()]);
    res.json({ settings, periods });
  } catch (error) {
    console.error('Get settings failed:', error);
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

app.put('/api/admin/settings', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid settings payload' });
    return;
  }

  try {
    const updated = await updateSystemSettings(parsed.data);
    res.json({ settings: updated });
  } catch (error) {
    console.error('Update settings failed:', error);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

app.put('/api/admin/settings/timings', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  const parsed = reportTimingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid report timings payload' });
    return;
  }

  const validation = validateReportingPeriodsSchedule(parsed.data.periods);
  if (!validation.valid) {
    res.status(400).json({ error: validation.error ?? 'Invalid report timings schedule.' });
    return;
  }

  try {
    const updatedPeriods = await updateReportingPeriods(parsed.data.periods);
    res.json({ periods: updatedPeriods });
  } catch (error) {
    console.error('Update report timings failed:', error);
    res.status(500).json({ error: 'Failed to update report timings.' });
  }
});

app.put(
  '/api/admin/settings/default-employee-password',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Default password must be between 8 and 128 characters.' });
      return;
    }
    try {
      await updateDefaultEmployeePasswordHash(hashPassword(password));
      res.json({ ok: true });
    } catch (error) {
      console.error('Update default employee password failed:', error);
      res.status(500).json({ error: 'Failed to update default employee password.' });
    }
  }
);

app.get(
  '/api/admin/deliverables/project.zip',
  requireAuth,
  requireAdmin,
  async (_req: AuthRequest, res) => {
    try {
      const zipBuffer = await buildFullStackDeliverableZip();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="employee-hourly-work-report-system.zip"'
      );
      res.send(zipBuffer);
    } catch (error) {
      console.error('ZIP generation failed:', error);
      res.status(500).json({ error: 'Failed to generate deliverables ZIP.' });
    }
  }
);

// ==========================================
// Vite / Static Frontend Serving on Port 3000
// ==========================================

async function startServer() {
  const PORT = 3000;
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output missing. Run npm run build.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`ChronoPulse Work Reports server listening on http://0.0.0.0:${PORT}`);
    startIstScheduler();
  });

  const shutdown = () => {
    stopIstScheduler();
    server.close(() => {
      void createPool().end().catch(() => {});
      process.exit(0);
    });
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

void startServer();
