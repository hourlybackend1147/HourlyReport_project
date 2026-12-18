import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const employees = pgTable(
  'employees',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_employees_active').on(table.isActive)]
);

export const userAccounts = pgTable(
  'user_accounts',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').unique(),
    email: text('email').notNull().unique(),
    displayName: text('display_name').notNull(),
    role: text('role').notNull().default('EMPLOYEE'), // 'ADMIN' | 'EMPLOYEE'
    employeeId: integer('employee_id').references(() => employees.id, {
      onDelete: 'set null',
    }),
    passwordHash: text('password_hash'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_user_accounts_role').on(table.role)]
);

export const reportingPeriods = pgTable('reporting_periods', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // 'REPORT_1' | 'REPORT_2' | 'REPORT_3' | 'REPORT_4'
  name: text('name').notNull(),
  startTime: text('start_time').notNull(), // HH:mm IST
  endTime: text('end_time').notNull(), // HH:mm IST
  submissionTime: text('submission_time').notNull(), // HH:mm IST (strict deadline & WhatsApp dispatch)
  displayOrder: integer('display_order').notNull(),
});

export const employeeReports = pgTable(
  'employee_reports',
  {
    id: serial('id').primaryKey(),
    employeeId: integer('employee_id')
      .references(() => employees.id, { onDelete: 'cascade' })
      .notNull(),
    periodCode: text('period_code').notNull(),
    reportDate: text('report_date').notNull(), // YYYY-MM-DD (Asia/Kolkata)
    workDescription: text('work_description').notNull(),
    status: text('status').notNull(), // 'SUBMITTED' | 'MISSED'
    submittedAt: timestamp('submitted_at'),
    lockedAt: timestamp('locked_at'),
    clearedFromWorkspace: boolean('cleared_from_workspace').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_employee_report_slot').on(
      table.employeeId,
      table.reportDate,
      table.periodCode
    ),
    index('idx_employee_reports_date_period').on(table.reportDate, table.periodCode),
    index('idx_employee_reports_employee_date').on(table.employeeId, table.reportDate),
  ]
);

export const whatsappSubmissionLogs = pgTable(
  'whatsapp_submission_logs',
  {
    id: serial('id').primaryKey(),
    reportDate: text('report_date').notNull(), // YYYY-MM-DD (Asia/Kolkata)
    periodCode: text('period_code').notNull(),
    groupIdentifier: text('group_identifier').notNull(),
    messagePayload: text('message_payload').notNull(),
    totalActiveEmployees: integer('total_active_employees').notNull().default(0),
    submittedCount: integer('submitted_count').notNull().default(0),
    missedCount: integer('missed_count').notNull().default(0),
    status: text('status').notNull().default('PENDING'), // 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED' | 'SKIPPED_NON_WORKING_DAY'
    attemptCount: integer('attempt_count').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    nextRetryAt: timestamp('next_retry_at'),
    providerMessageId: text('provider_message_id'),
    errorMessage: text('error_message'),
    sentAt: timestamp('sent_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_whatsapp_log_date_period').on(table.reportDate, table.periodCode),
    index('idx_whatsapp_log_status').on(table.status),
  ]
);

export const workingDaySettings = pgTable('working_day_settings', {
  id: serial('id').primaryKey(),
  monday: boolean('monday').notNull().default(true),
  tuesday: boolean('tuesday').notNull().default(true),
  wednesday: boolean('wednesday').notNull().default(true),
  thursday: boolean('thursday').notNull().default(true),
  friday: boolean('friday').notNull().default(true),
  saturday: boolean('saturday').notNull().default(false),
  sunday: boolean('sunday').notNull().default(false),
  holidaysJson: text('holidays_json').notNull().default('[]'),
  whatsappGroupId: text('whatsapp_group_id').notNull().default(''),
  whatsappGroupName: text('whatsapp_group_name').notNull().default(''),
  whatsappProviderMode: text('whatsapp_provider_mode').notNull().default('META_GROUPS_API'),
  defaultEmployeePasswordHash: text('default_employee_password_hash'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const employeesRelations = relations(employees, ({ many, one }) => ({
  reports: many(employeeReports),
  userAccount: one(userAccounts, {
    fields: [employees.id],
    references: [userAccounts.employeeId],
  }),
}));

export const employeeReportsRelations = relations(employeeReports, ({ one }) => ({
  employee: one(employees, {
    fields: [employeeReports.employeeId],
    references: [employees.id],
  }),
}));
