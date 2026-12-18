import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  Send,
  AlertTriangle,
  Calendar,
  FileText,
  XCircle,
  Pencil,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  PERIOD_LABELS,
  type AuthUser,
  type EmployeeReportRecord,
  type PeriodCode,
  type ScheduleState,
} from '../types.ts';

interface WorkspaceResponse {
  schedule: ScheduleState;
  activeReport: EmployeeReportRecord | null;
  canSubmit: boolean;
  reason: string | null;
}

interface EmployeeWorkspaceProps {
  user: AuthUser;
  tab: 'submit' | 'history';
  onSwitchToSubmit?: () => void;
}

function formatCountdown(seconds: number | null): string {
  if (seconds === null || seconds <= 0) return '00:00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

function formatIstTimestamp(iso: string | null): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}

export const EmployeeWorkspace: React.FC<EmployeeWorkspaceProps> = ({
  user,
  tab,
  onSwitchToSubmit,
}) => {
  const [workspace, setWorkspace] = useState<WorkspaceResponse | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [workDescription, setWorkDescription] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const isEditingRef = React.useRef(false);
  isEditingRef.current = isEditing;
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  // History filters
  const [history, setHistory] = useState<EmployeeReportRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [periodFilter, setPeriodFilter] = useState<string>('');

  const loadWorkspace = useCallback(async () => {
    try {
      const data = await apiFetch<WorkspaceResponse>('/api/reports/my-workspace');
      setWorkspace(data);
      setCountdown(data.schedule.activePeriod?.secondsRemaining ?? null);

      const stillEditable = Boolean(data.canSubmit && data.schedule.activePeriod && data.activeReport);
      if (!stillEditable) {
        setIsEditing(false);
      }
      if (!(isEditingRef.current && stillEditable)) {
        if (data.activeReport && !data.activeReport.clearedFromWorkspace) {
          setWorkDescription(data.activeReport.workDescription);
        } else {
          setWorkDescription('');
        }
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load workspace.',
      });
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (periodFilter) params.set('periodCode', periodFilter);
      const qs = params.toString();
      const data = await apiFetch<{ reports: EmployeeReportRecord[] }>(
        `/api/reports/my-history${qs ? `?${qs}` : ''}`
      );
      setHistory(data.reports);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load report history.',
      });
    } finally {
      setLoadingHistory(false);
    }
  }, [startDate, endDate, periodFilter]);

  useEffect(() => {
    void loadWorkspace();
    const poll = setInterval(() => {
      void loadWorkspace();
    }, 20000);
    return () => clearInterval(poll);
  }, [loadWorkspace]);

  useEffect(() => {
    if (tab === 'history') {
      void loadHistory();
    }
  }, [tab, loadHistory]);

  // 1-second local countdown tick; reloads server workspace when deadline hits zero
  useEffect(() => {
    if (countdown === null) return;
    const t = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          void loadWorkspace();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [countdown, loadWorkspace]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace?.schedule.activePeriod) return;
    setFeedback(null);
    setSubmitting(true);

    try {
      const isUpdate = Boolean(workspace.activeReport && isEditing);
      if (isUpdate && workspace.activeReport) {
        await apiFetch(`/api/reports/${workspace.activeReport.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            workDescription: workDescription.trim(),
          }),
        });
      } else {
        await apiFetch('/api/reports/submit', {
          method: 'POST',
          body: JSON.stringify({
            periodCode: workspace.schedule.activePeriod.code,
            workDescription: workDescription.trim(),
          }),
        });
      }
      setIsEditing(false);
      setFeedback({
        type: 'success',
        text: isUpdate
          ? `${workspace.schedule.activePeriod.name} updated successfully. Further edits remain open until ${workspace.schedule.activePeriod.deadlineLabel}.`
          : `${workspace.schedule.activePeriod.name} submitted successfully. You may edit it until ${workspace.schedule.activePeriod.deadlineLabel}, when it locks automatically.`,
      });
      await loadWorkspace();
      await loadHistory();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit report.',
      });
      await loadWorkspace();
    } finally {
      setSubmitting(false);
    }
  };

  if (tab === 'history') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              My Report History
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Permanent read-only archive of your submitted and missed hourly reports.
            </p>
          </div>
          <div className="text-xs text-slate-500 font-mono">
            Account: {user.email}
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">From Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">To Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Reporting Period</label>
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value="">All Periods</option>
              {(workspace?.schedule.periods ?? []).length > 0
                ? workspace!.schedule.periods.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name} ({p.workingPeriodLabel})
                    </option>
                  ))
                : (Object.keys(PERIOD_LABELS) as PeriodCode[]).map((code) => (
                    <option key={code} value={code}>
                      {PERIOD_LABELS[code]}
                    </option>
                  ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStartDate('');
                setEndDate('');
                setPeriodFilter('');
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {/* History Table */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loadingHistory ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="p-10 text-center">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-800">No historical reports found</p>
              <p className="text-xs text-slate-500 mt-1">
                Your submitted and missed reporting periods will appear here permanently.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-medium">Date</th>
                    <th className="py-3 px-4 font-medium">Reporting Period</th>
                    <th className="py-3 px-4 font-medium">Work Description</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Submitted At</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {history.map((row) => {
                    const editableWithinWindow = Boolean(
                      workspace?.schedule.isWorkingDay &&
                        workspace?.schedule.activePeriod &&
                        row.reportDate === workspace.schedule.istDate &&
                        row.periodCode === workspace.schedule.activePeriod.code &&
                        row.status === 'SUBMITTED' &&
                        !row.lockedAt &&
                        !row.clearedFromWorkspace
                    );
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {row.reportDate}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-800 whitespace-nowrap">
                          {(() => {
                            const matched = workspace?.schedule.periods.find(
                              (p) => p.code === row.periodCode
                            );
                            return matched
                              ? `${matched.name} (${matched.workingPeriodLabel})`
                              : PERIOD_LABELS[row.periodCode as PeriodCode] ?? row.periodCode;
                          })()}
                        </td>
                        <td className="py-3 px-4 text-sm text-slate-700 max-w-md">
                          {row.status === 'MISSED' ? (
                            <span className="text-slate-400 italic">No submission recorded before deadline</span>
                          ) : (
                            row.workDescription
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {row.status === 'SUBMITTED' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Submitted
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                              <XCircle className="w-3.5 h-3.5" />
                              Missed
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 text-right whitespace-nowrap">
                          {formatIstTimestamp(row.submittedAt)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {editableWithinWindow ? (
                            <button
                              type="button"
                              onClick={() => {
                                setWorkDescription(row.workDescription);
                                setIsEditing(true);
                                onSwitchToSubmit?.();
                              }}
                              className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-md inline-flex items-center gap-1 transition-colors"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                              <Lock className="w-3 h-3" />
                              <span>Locked</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (loadingWorkspace || !workspace) {
    return (
      <div className="space-y-4">
        <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  const { schedule, activeReport, canSubmit, reason } = workspace;
  const activePeriod = schedule.activePeriod;

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">
            Welcome, {user.displayName}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{user.email}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{schedule.istDisplayDate}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{schedule.istTime}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex items-center gap-3">
          <Clock className="w-4 h-4 text-slate-500 shrink-0" />
          <div className="text-xs">
            <div className="text-slate-500">
              {activePeriod ? 'Time Until Lock' : 'Next Scheduled Dispatch'}
            </div>
            <div className="font-mono font-semibold text-slate-900 text-sm">
              {activePeriod
                ? formatCountdown(countdown)
                : schedule.nextSubmissionTime
                  ? schedule.nextSubmissionTime
                  : 'Concluded for Today'}
            </div>
          </div>
        </div>
      </div>

      {/* 4-Period Daily Schedule Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {schedule.periods.map((p) => {
          const isOpen = p.phase === 'OPEN';
          const isLocked = p.phase === 'LOCKED';
          return (
            <div
              key={p.code}
              className={`bg-white rounded-xl p-4 border ${
                isOpen ? 'border-slate-900' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold text-slate-900">
                  {p.name}
                </span>
                {isOpen ? (
                  <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Open
                  </span>
                ) : isLocked ? (
                  <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    Locked
                  </span>
                ) : (
                  <span className="text-xs font-medium text-amber-700 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Upcoming
                  </span>
                )}
              </div>
              <div className="mt-2 text-xs text-slate-600">{p.workingPeriodLabel}</div>
              <div className="mt-1 font-mono text-xs text-slate-500">
                Deadline: {p.deadlineLabel}
              </div>
            </div>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Report Submission Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Hourly Work Report Submission
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Reports automatically clear from this workspace after WhatsApp consolidation and lock permanently.
            </p>
          </div>
          {activePeriod && (
            <div className="text-xs font-mono text-slate-700">
              Deadline: {activePeriod.deadlineLabel}
            </div>
          )}
        </div>

        {!activePeriod || !canSubmit ? (
          <div className="py-10 text-center max-w-md mx-auto">
            <Lock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Submission Window Closed
            </h3>
            <p className="text-sm text-slate-600 mt-1.5">
              {reason || 'No active reporting period is currently open.'}
            </p>
          </div>
        ) : activeReport && !isEditing ? (
          <div className="mt-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Employee Name
                </label>
                <input
                  type="text"
                  readOnly
                  value={user.displayName}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Employee Email ID
                </label>
                <input
                  type="email"
                  readOnly
                  value={user.email}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Reporting Period
                </label>
                <input
                  type="text"
                  readOnly
                  value={`${activePeriod.name} (${activePeriod.workingPeriodLabel})`}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium"
                />
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Submitted at {formatIstTimestamp(activeReport.submittedAt)}
                </span>
                <span className="text-xs text-slate-500">
                  Editable until <span className="font-mono font-medium text-slate-700">{activePeriod.deadlineLabel}</span>
                </span>
              </div>
              <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                {activeReport.workDescription}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-500">
                Strict lock enforces at <span className="font-mono font-medium text-slate-700">{activePeriod.deadlineLabel}</span>. No edits allowed after deadline.
              </span>
              <button
                type="button"
                onClick={() => {
                  setWorkDescription(activeReport.workDescription);
                  setFeedback(null);
                  setIsEditing(true);
                }}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Pencil className="w-4 h-4" />
                <span>Edit Report</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Employee Name
                </label>
                <input
                  type="text"
                  readOnly
                  value={user.displayName}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Employee Email ID
                </label>
                <input
                  type="email"
                  readOnly
                  value={user.email}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Reporting Period
                </label>
                <input
                  type="text"
                  readOnly
                  value={`${activePeriod.name} (${activePeriod.workingPeriodLabel})`}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Work Description
                </label>
                {activeReport?.status === 'SUBMITTED' && (
                  <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Editing submission from {formatIstTimestamp(activeReport.submittedAt)}
                  </span>
                )}
              </div>
              <textarea
                rows={5}
                required
                minLength={3}
                maxLength={4000}
                value={workDescription}
                onChange={(e) => setWorkDescription(e.target.value)}
                placeholder="Summarize tasks completed, progress made, and deliverables during this reporting period..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <span className="text-xs text-slate-500">
                Strict lock enforces at <span className="font-mono font-medium text-slate-700">{activePeriod.deadlineLabel}</span>. No late submissions or edits allowed.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {activeReport && isEditing && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setWorkDescription(activeReport.workDescription);
                      setIsEditing(false);
                    }}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Saving...'
                      : activeReport && isEditing
                        ? 'Save Changes'
                        : 'Submit Report'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
