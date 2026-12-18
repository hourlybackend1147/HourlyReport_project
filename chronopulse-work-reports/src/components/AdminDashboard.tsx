import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  MessageSquare,
  Download,
  ArrowRight,
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import { apiFetch, downloadProtectedFile } from '../lib/api.ts';
import {
  PERIOD_LABELS,
  type PeriodCode,
  type ScheduleState,
  type WhatsAppLogRecord,
} from '../types.ts';

interface MatrixPeriodCell {
  status: 'SUBMITTED' | 'MISSED';
  workDescription: string;
  submittedAt: string | null;
}

interface TodayMatrixRow {
  employeeId: number;
  employeeName: string;
  employeeEmail: string;
  periods: {
    REPORT_1: MatrixPeriodCell | null;
    REPORT_2: MatrixPeriodCell | null;
    REPORT_3: MatrixPeriodCell | null;
    REPORT_4: MatrixPeriodCell | null;
  };
}

interface AdminDashboardPayload {
  schedule: ScheduleState;
  summary: {
    totalEmployees: number;
    activeEmployees: number;
    submittedReportsToday: number;
    missedReportsToday: number;
    pendingInCurrentPeriod: number;
    todaysLogs: WhatsAppLogRecord[];
  };
  todaysMatrix: TodayMatrixRow[];
  whatsappSettings: {
    groupId: string;
    groupName: string;
    providerMode: 'META_GROUPS_API' | 'WEBHOOK_BRIDGE';
    credentialsConfigured: boolean;
  };
  previewPeriodCode: PeriodCode;
  previewMessage: string;
}

interface AdminDashboardProps {
  onNavigate: (view: 'employees' | 'history' | 'whatsapp') => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [copiedPreview, setCopiedPreview] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<AdminDashboardPayload>('/api/admin/dashboard');
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const timer = setInterval(() => {
      void loadDashboard();
    }, 20000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      await downloadProtectedFile(
        '/api/admin/deliverables/project.zip',
        'employee-hourly-work-report-system.zip'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ZIP download failed.');
    } finally {
      setDownloadingZip(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  const { schedule, summary, todaysMatrix, whatsappSettings, previewPeriodCode, previewMessage } = data;
  const latestLog = summary.todaysLogs[0] ?? null;

  const handleCopyPreview = async () => {
    try {
      await navigator.clipboard.writeText(previewMessage);
      setCopiedPreview(true);
      setTimeout(() => setCopiedPreview(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">
            Operations Overview
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono">{schedule.istDisplayDate}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{schedule.istTime}</span>
            <span aria-hidden="true">·</span>
            <span>
              {schedule.isWorkingDay ? 'Active Working Day' : schedule.nonWorkingReason ?? 'Non-Working Day'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={downloadingZip}
          className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>{downloadingZip ? 'Preparing Archive...' : 'Download Spring Boot + React ZIP'}</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Employees</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900">
            {summary.activeEmployees}{' '}
            <span className="text-xs font-normal text-slate-500">
              active / {summary.totalEmployees} total
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('employees')}
            className="mt-3 text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
          >
            <span>Manage Employees</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Submitted Reports (Today)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900">
            {summary.submittedReportsToday}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="mt-3 text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
          >
            <span>View Report History</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Missed / Pending</span>
            <XCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900">
            {summary.missedReportsToday}{' '}
            <span className="text-xs font-normal text-slate-500">
              missed · {summary.pendingInCurrentPeriod} pending now
            </span>
          </div>
          <div className="mt-3 text-xs text-slate-500">
            Auto-marks missed at deadline
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>WhatsApp Delivery</span>
            <MessageSquare className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 text-base font-semibold text-slate-900">
            {latestLog ? (
              <span
                className={
                  latestLog.status === 'SENT'
                    ? 'text-emerald-700'
                    : latestLog.status === 'FAILED'
                      ? 'text-red-700'
                      : 'text-slate-800'
                }
              >
                {latestLog.status}
              </span>
            ) : (
              <span className="text-slate-700">Awaiting Schedule</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('whatsapp')}
            className="mt-3 text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
          >
            <span>Configure & View Logs</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Current Period & Next Automatic Submission Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div>
          <div className="text-xs text-slate-500">Current Reporting Period</div>
          <div className="mt-1 font-display text-base font-semibold text-slate-900">
            {schedule.activePeriod
              ? `${schedule.activePeriod.name} (${schedule.activePeriod.workingPeriodLabel})`
              : 'No Active Window Open'}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Next Automatic WhatsApp Submission</div>
          <div className="mt-1 font-mono text-base font-semibold text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-400" />
            <span>
              {schedule.nextSubmissionTime
                ? schedule.nextSubmissionTime
                : 'Completed for Today'}
            </span>
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Target WhatsApp Recipient</div>
          <div className="mt-1 text-sm font-medium text-slate-900 truncate">
            {whatsappSettings.groupName || whatsappSettings.groupId || 'Not configured'}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Mode: {whatsappSettings.providerMode === 'META_GROUPS_API' ? 'Meta Cloud API' : 'Webhook Bridge'}{' '}
            · {whatsappSettings.credentialsConfigured ? 'Credentials Ready' : 'Credentials Pending'}
          </div>
        </div>
      </div>

      {/* Live Consolidated Message Preview + Recent Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Consolidated WhatsApp Message Preview
              </h2>
              <p className="text-xs text-slate-500">
                {schedule.periods.find((p) => p.code === previewPeriodCode)?.name ?? previewPeriodCode} (
                {schedule.periods.find((p) => p.code === previewPeriodCode)?.workingPeriodLabel ??
                  PERIOD_LABELS[previewPeriodCode]}
                )
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(() => {
                const digits = whatsappSettings.groupId.replace(/\D/g, '');
                const waDigits = digits.length === 10 ? `91${digits}` : digits;
                if (waDigits.length >= 10 && !whatsappSettings.groupId.includes('@')) {
                  return (
                    <a
                      href={`https://wa.me/${waDigits}?text=${encodeURIComponent(previewMessage)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Send via WhatsApp</span>
                    </a>
                  );
                }
                return null;
              })()}
              <button
                type="button"
                onClick={handleCopyPreview}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {copiedPreview ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedPreview ? 'Copied' : 'Copy Message'}</span>
              </button>
            </div>
          </div>
          <pre className="mt-4 flex-1 bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed overflow-x-auto">
            {previewMessage}
          </pre>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Today&apos;s Scheduled Dispatches
              </h2>
              <p className="text-xs text-slate-500">
                Automatic idempotent scheduler execution log
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('whatsapp')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
            >
              View All
            </button>
          </div>

          {summary.todaysLogs.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <Clock className="w-7 h-7 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-800">
                No scheduled dispatches processed yet today
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Consolidated reports automatically trigger at{' '}
                {schedule.periods.map((p) => p.deadlineLabel).join(', ')}.
              </p>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-200">
              {summary.todaysLogs.map((log) => (
                <div key={log.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                  <div>
                    <div className="font-medium text-slate-900">
                      {PERIOD_LABELS[log.periodCode] ?? log.periodCode}
                    </div>
                    <div className="text-slate-500 mt-0.5 font-mono">
                      Submitted: {log.submittedCount} · Missed: {log.missedCount} · Attempts: {log.attemptCount}/{log.maxAttempts}
                    </div>
                    {log.errorMessage && (
                      <div className="text-red-700 mt-1">{log.errorMessage}</div>
                    )}
                  </div>
                  <span
                    className={`font-medium whitespace-nowrap ${
                      log.status === 'SENT'
                        ? 'text-emerald-700'
                        : log.status === 'FAILED'
                          ? 'text-red-700'
                          : 'text-slate-600'
                    }`}
                  >
                    {log.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Today's All-Employee Reports Overview */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Today&apos;s Employee Reports ({schedule.istDate})
            </h2>
            <p className="text-xs text-slate-500">
              Live period-by-period visibility across all active employees (visible exclusively to Administrators).
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>Full Date-Wise History</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {todaysMatrix.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No active employees registered yet. Add employees in the Employees tab.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Employee</th>
                  {schedule.periods.map((p) => (
                    <th key={p.code} className="py-3 px-4 font-medium">
                      {p.name} ({p.workingPeriodLabel})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {todaysMatrix.map((row) => (
                  <tr key={row.employeeId} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{row.employeeName}</div>
                      <div className="font-mono text-slate-500">{row.employeeEmail}</div>
                    </td>
                    {(['REPORT_1', 'REPORT_2', 'REPORT_3', 'REPORT_4'] as PeriodCode[]).map((code) => {
                      const cell = row.periods[code];
                      return (
                        <td key={code} className="py-3 px-4 min-w-[160px] max-w-[220px]">
                          {!cell ? (
                            <span className="text-slate-400">Pending</span>
                          ) : cell.status === 'SUBMITTED' ? (
                            <div>
                              <span className="font-medium text-emerald-700">Submitted</span>
                              <p className="text-slate-600 mt-0.5 line-clamp-2">
                                {cell.workDescription}
                              </p>
                            </div>
                          ) : (
                            <span className="font-medium text-red-700">Missed</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
