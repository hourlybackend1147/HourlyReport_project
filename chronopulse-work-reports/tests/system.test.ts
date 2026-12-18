import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  buildReportingPeriodDefinitions,
  DEFAULT_WORKING_DAYS,
  getDuePeriodsForDate,
  getScheduleState,
  validatePeriodSubmissionWindow,
  validateReportingPeriodsSchedule,
} from '../src/server/time-schedule.ts';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../src/server/security.ts';
import {
  dispatchWhatsAppGroupMessage,
  extractWhatsAppInviteCode,
  formatConsolidatedWhatsAppMessage,
  normalizeWhatsAppRecipient,
  validateGatewayUrl,
} from '../src/server/whatsapp.ts';
import { buildFullStackDeliverableZip } from '../src/server/deliverables.ts';

// Helper: create Date from IST wall clock string (Asia/Kolkata = UTC+05:30)
function istDate(isoWithoutOffset: string): Date {
  return new Date(`${isoWithoutOffset}+05:30`);
}

test('IST schedule opens Report 1 at 09:30 and permanently locks at 11:45', () => {
  // Monday 2026-06-15 11:44:30 IST -> Report 1 OPEN
  const beforeLock = istDate('2026-06-15T11:44:30');
  const openCheck = validatePeriodSubmissionWindow('REPORT_1', beforeLock, DEFAULT_WORKING_DAYS);
  assert.equal(openCheck.allowed, true);
  assert.equal(openCheck.istDate, '2026-06-15');

  // Monday 2026-06-15 11:45:00 IST -> Report 1 LOCKED, Report 2 OPEN
  const atLock = istDate('2026-06-15T11:45:00');
  const lockedCheck = validatePeriodSubmissionWindow('REPORT_1', atLock, DEFAULT_WORKING_DAYS);
  assert.equal(lockedCheck.allowed, false);
  assert.match(lockedCheck.reason ?? '', /permanently locked/i);

  const report2Check = validatePeriodSubmissionWindow('REPORT_2', atLock, DEFAULT_WORKING_DAYS);
  assert.equal(report2Check.allowed, true);
});

test('IST schedule enforces all four deadlines (11:45, 13:30, 16:15, 18:10) and lunch break gap', () => {
  // 13:30 IST -> Report 2 locked, Report 3 not yet open (opens 14:00)
  const lunch = istDate('2026-06-15T13:45:00');
  const stateLunch = getScheduleState(lunch, DEFAULT_WORKING_DAYS);
  assert.equal(stateLunch.activePeriod, null);
  assert.equal(stateLunch.nextPeriod?.code, 'REPORT_3');

  // 16:14 IST -> Report 3 open
  assert.equal(
    validatePeriodSubmissionWindow('REPORT_3', istDate('2026-06-15T16:14:00'), DEFAULT_WORKING_DAYS).allowed,
    true
  );

  // 16:15 IST -> Report 3 locked, Report 4 open
  assert.equal(
    validatePeriodSubmissionWindow('REPORT_3', istDate('2026-06-15T16:15:00'), DEFAULT_WORKING_DAYS).allowed,
    false
  );
  assert.equal(
    validatePeriodSubmissionWindow('REPORT_4', istDate('2026-06-15T16:15:00'), DEFAULT_WORKING_DAYS).allowed,
    true
  );

  // 18:10 IST -> Report 4 permanently locked
  assert.equal(
    validatePeriodSubmissionWindow('REPORT_4', istDate('2026-06-15T18:10:00'), DEFAULT_WORKING_DAYS).allowed,
    false
  );
});

test('Non-working days and configured holidays block submissions and skip scheduler dispatch', () => {
  // Sunday 2026-06-14 10:00 IST
  const sunday = istDate('2026-06-14T10:00:00');
  const sunCheck = validatePeriodSubmissionWindow('REPORT_1', sunday, DEFAULT_WORKING_DAYS);
  assert.equal(sunCheck.allowed, false);

  // Monday holiday
  const holidayConfig = {
    ...DEFAULT_WORKING_DAYS,
    holidays: [{ date: '2026-06-15', label: 'Company Foundation Day' }],
  };
  const holidayCheck = validatePeriodSubmissionWindow(
    'REPORT_1',
    istDate('2026-06-15T10:00:00'),
    holidayConfig
  );
  assert.equal(holidayCheck.allowed, false);
  assert.match(holidayCheck.reason ?? '', /Company Foundation Day/);
});

test('Due periods calculation supports restart catch-up accurately', () => {
  const dueAt1630 = getDuePeriodsForDate(istDate('2026-06-15T16:30:00'));
  assert.deepEqual(
    dueAt1630.map((p) => p.code),
    ['REPORT_1', 'REPORT_2', 'REPORT_3']
  );
});

test('Password hashing and HMAC session tokens reject tampering and verify valid credentials', () => {
  const hash = hashPassword('StrongPass!2026');
  assert.equal(verifyPassword('StrongPass!2026', hash), true);
  assert.equal(verifyPassword('WrongPass', hash), false);

  const token = signSessionToken({ sub: 42, email: 'emp@company.com', role: 'EMPLOYEE' }, 3600);
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.sub, 42);
  assert.equal(verified.role, 'EMPLOYEE');

  // Tamper signature
  const tampered = `${token.slice(0, -4)}zzzz`;
  assert.equal(verifySessionToken(tampered), null);
});

test('WhatsApp message consolidation formats submitted updates and missed employees cleanly', () => {
  const state = getScheduleState(istDate('2026-12-18T13:00:00'), DEFAULT_WORKING_DAYS);
  const period = state.periods[1]; // Report 2: 11:30 - 13:00, dispatch 13:30
  const msg = formatConsolidatedWhatsAppMessage({
    period,
    reportDate: '2026-12-18',
    rows: [
      { employeeName: 'Aarav Mehta', status: 'SUBMITTED', workDescription: 'Built JPA repositories.' },
      { employeeName: 'Diya Nair', status: 'MISSED', workDescription: '' },
    ],
  });

  assert.match(msg, /Hi Good Afternoon Ma’am\./);
  assert.match(msg, /@Anagha Ma'am/);
  assert.match(msg, /Java Back-End Team Report \| Friday\| 18 \/ December \/2026 \|/);
  assert.match(msg, /Report Time: 11:30 to 1:00/);
  assert.match(msg, /\*Aarav Mehta\*: Built JPA repositories\./);
  assert.match(msg, /Did Not Submit \/ Marked MISSED \(1\)/);
  assert.match(msg, /- Diya Nair/);
  assert.doesNotMatch(msg, /Submitted Updates/);
  assert.doesNotMatch(msg, /Summary:/);
});

test('WhatsApp gateway validator blocks SSRF private/loopback targets and invite links', async () => {
  assert.equal(validateGatewayUrl('http://127.0.0.1:8080/hook').valid, false);
  assert.equal(validateGatewayUrl('http://169.254.169.254/latest').valid, false);
  assert.equal(validateGatewayUrl('https://gateway.company.com/wa-send').valid, true);

  const inviteResult = await dispatchWhatsAppGroupMessage({
    providerMode: 'META_GROUPS_API',
    groupId: 'https://chat.whatsapp.com/AbCdEfGhIjK',
    groupName: 'Team',
    messagePayload: 'Test',
    reportDate: '2026-06-15',
    periodCode: 'REPORT_1',
  });
  assert.equal(inviteResult.success, false);
  assert.match(inviteResult.errorMessage ?? '', /invite links/i);
});

test('Spring Boot + React deliverable ZIP contains complete backend, migrations, docker, and tests', async () => {
  const zipBuf = await buildFullStackDeliverableZip();
  const zip = await JSZip.loadAsync(zipBuf);
  const paths = Object.keys(zip.files);

  assert.ok(paths.some((p) => p.endsWith('pom.xml')));
  assert.ok(paths.some((p) => p.endsWith('docker-compose.yml')));
  assert.ok(paths.some((p) => p.endsWith('V1__init_schema.sql')));
  assert.ok(paths.some((p) => p.endsWith('ReportDispatchScheduler.java')));
  assert.ok(paths.some((p) => p.endsWith('ScheduleClockServiceTest.java')));
  assert.ok(paths.some((p) => p.endsWith('API_COLLECTION.postman_collection.json')));
});

test('WhatsApp recipient normalization formats 10-digit phone numbers cleanly', () => {
  const num = normalizeWhatsAppRecipient('7411379828');
  assert.equal(num.kind, 'PHONE');
  assert.equal(num.normalized, '917411379828');

  const intl = normalizeWhatsAppRecipient('+91 74113-79828');
  assert.equal(intl.kind, 'PHONE');
  assert.equal(intl.normalized, '917411379828');

  const code = extractWhatsAppInviteCode('https://chat.whatsapp.com/Izi9OgOHx8mLVVEVjeEKO3');
  assert.equal(code, 'Izi9OgOHx8mLVVEVjeEKO3');
});

test('Custom report timing validation enforces chronological order and derives non-overlapping windows', () => {
  const valid = validateReportingPeriodsSchedule([
    { code: 'REPORT_1', startTime: '09:00', endTime: '11:00', submissionTime: '11:15' },
    { code: 'REPORT_2', startTime: '11:00', endTime: '13:00', submissionTime: '13:15' },
    { code: 'REPORT_3', startTime: '14:00', endTime: '16:00', submissionTime: '16:15' },
    { code: 'REPORT_4', startTime: '16:00', endTime: '18:00', submissionTime: '18:15' },
  ]);
  assert.equal(valid.valid, true);

  const built = buildReportingPeriodDefinitions([
    { code: 'REPORT_1', name: 'Report 1', startTime: '09:00', endTime: '11:00', submissionTime: '11:15', displayOrder: 1 },
    { code: 'REPORT_2', name: 'Report 2', startTime: '11:00', endTime: '13:00', submissionTime: '13:15', displayOrder: 2 },
    { code: 'REPORT_3', name: 'Report 3', startTime: '14:00', endTime: '16:00', submissionTime: '16:15', displayOrder: 3 },
    { code: 'REPORT_4', name: 'Report 4', startTime: '16:00', endTime: '18:00', submissionTime: '18:15', displayOrder: 4 },
  ]);
  assert.equal(built[1].openTime, '11:15');
  assert.equal(built[2].openTime, '14:00');

  const invalidOverlap = validateReportingPeriodsSchedule([
    { code: 'REPORT_1', startTime: '09:00', endTime: '11:30', submissionTime: '11:45' },
    { code: 'REPORT_2', startTime: '11:00', endTime: '13:00', submissionTime: '13:15' },
    { code: 'REPORT_3', startTime: '14:00', endTime: '16:00', submissionTime: '16:15' },
    { code: 'REPORT_4', startTime: '16:00', endTime: '18:00', submissionTime: '18:15' },
  ]);
  assert.equal(invalidOverlap.valid, false);
});

