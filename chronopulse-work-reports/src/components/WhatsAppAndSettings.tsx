import React, { useCallback, useEffect, useState } from 'react';
import {
  RotateCw,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Info,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  PERIOD_LABELS,
  type HolidayEntry,
  type ReportingPeriodConfig,
  type SystemSettingsRecord,
  type WhatsAppLogRecord,
} from '../types.ts';

const DEFAULT_PERIOD_TIMINGS: Array<{
  code: ReportingPeriodConfig['code'];
  name: string;
  startTime: string;
  endTime: string;
  submissionTime: string;
}> = [
  { code: 'REPORT_1', name: 'Report 1', startTime: '09:30', endTime: '11:30', submissionTime: '11:45' },
  { code: 'REPORT_2', name: 'Report 2', startTime: '11:30', endTime: '13:00', submissionTime: '13:30' },
  { code: 'REPORT_3', name: 'Report 3', startTime: '14:00', endTime: '16:00', submissionTime: '16:15' },
  { code: 'REPORT_4', name: 'Report 4', startTime: '16:00', endTime: '18:00', submissionTime: '18:10' },
];

export const WhatsAppAndSettings: React.FC = () => {
  const [logs, setLogs] = useState<WhatsAppLogRecord[]>([]);
  const [settings, setSettings] = useState<SystemSettingsRecord | null>(null);
  const [periods, setPeriods] = useState<ReportingPeriodConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingTimings, setSavingTimings] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayLabel, setNewHolidayLabel] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [logsRes, settingsRes] = await Promise.all([
        apiFetch<{ logs: WhatsAppLogRecord[] }>('/api/admin/whatsapp-logs'),
        apiFetch<{ settings: SystemSettingsRecord; periods?: ReportingPeriodConfig[] }>('/api/admin/settings'),
      ]);
      setLogs(logsRes.logs);
      setSettings(settingsRes.settings);
      if (settingsRes.periods && settingsRes.periods.length > 0) {
        setPeriods(settingsRes.periods);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load WhatsApp logs and settings.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveTimings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (periods.length !== 4) return;
    setSavingTimings(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ periods: ReportingPeriodConfig[] }>('/api/admin/settings/timings', {
        method: 'PUT',
        body: JSON.stringify({
          periods: periods.map((p) => ({
            code: p.code,
            startTime: p.startTime,
            endTime: p.endTime,
            submissionTime: p.submissionTime,
          })),
        }),
      });
      setPeriods(res.periods);
      setFeedback({
        type: 'success',
        text: 'Report timings and submit deadlines updated across the portal and scheduler.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save report timings.',
      });
    } finally {
      setSavingTimings(false);
    }
  };

  const handleResetDefaultTimings = () => {
    setPeriods((prev) =>
      prev.map((p, idx) => {
        const def = DEFAULT_PERIOD_TIMINGS[idx];
        return def
          ? {
              ...p,
              startTime: def.startTime,
              endTime: def.endTime,
              submissionTime: def.submissionTime,
            }
          : p;
      })
    );
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          monday: settings.monday,
          tuesday: settings.tuesday,
          wednesday: settings.wednesday,
          thursday: settings.thursday,
          friday: settings.friday,
          saturday: settings.saturday,
          sunday: settings.sunday,
          holidays: settings.holidays,
          whatsappGroupId: settings.whatsappGroupId,
          whatsappGroupName: settings.whatsappGroupName,
          whatsappProviderMode: settings.whatsappProviderMode,
        }),
      });
      setFeedback({ type: 'success', text: 'WhatsApp & working-day schedule settings saved.' });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddHoliday = () => {
    if (!settings || !newHolidayDate || !newHolidayLabel.trim()) return;
    if (settings.holidays.some((h) => h.date === newHolidayDate)) return;
    const updated: HolidayEntry[] = [
      ...settings.holidays,
      { date: newHolidayDate, label: newHolidayLabel.trim() },
    ].sort((a, b) => a.date.localeCompare(b.date));
    setSettings({ ...settings, holidays: updated });
    setNewHolidayDate('');
    setNewHolidayLabel('');
  };

  const handleRemoveHoliday = (date: string) => {
    if (!settings) return;
    setSettings({
      ...settings,
      holidays: settings.holidays.filter((h) => h.date !== date),
    });
  };

  const handleRetryLog = async (logId: number) => {
    setRetryingId(logId);
    setFeedback(null);
    try {
      const res = await apiFetch<{ status: string; errorMessage?: string }>(
        `/api/admin/whatsapp-logs/${logId}/retry`,
        { method: 'POST' }
      );
      if (res.status === 'SENT') {
        setFeedback({ type: 'success', text: 'WhatsApp consolidated report delivered successfully.' });
      } else {
        setFeedback({
          type: 'error',
          text: res.errorMessage || `Delivery status: ${res.status}`,
        });
      }
      await loadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Retry failed.',
      });
    } finally {
      setRetryingId(null);
    }
  };

  if (loading || !settings) {
    return (
      <div className="space-y-4">
        <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  const weekdayFields: Array<{ key: keyof SystemSettingsRecord; label: string }> = [
    { key: 'monday', label: 'Monday' },
    { key: 'tuesday', label: 'Tuesday' },
    { key: 'wednesday', label: 'Wednesday' },
    { key: 'thursday', label: 'Thursday' },
    { key: 'friday', label: 'Friday' },
    { key: 'saturday', label: 'Saturday' },
    { key: 'sunday', label: 'Sunday' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-slate-900">
          WhatsApp Automation & Working-Day Settings
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure target WhatsApp group routing, working days, holidays, and inspect delivery logs.
        </p>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* WhatsApp API Routing Notice */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600 space-y-1.5 leading-relaxed">
            <div className="font-display text-sm font-semibold text-slate-900">
              Automated WhatsApp Report Delivery
            </div>
            <p>
              <strong>Official Meta WhatsApp Cloud API:</strong> Consolidated reports can be delivered directly to a recipient WhatsApp phone number (e.g., <code className="font-mono">7411379828</code>, automatically routed as <code className="font-mono">917411379828</code>) or a WABA-managed Group ID using server-side <code className="font-mono">META_WHATSAPP_ACCESS_TOKEN</code> and <code className="font-mono">META_WHATSAPP_PHONE_NUMBER_ID</code>.
            </p>
            <p>
              <strong>Webhook Bridge Mode:</strong> Alternatively, route scheduled consolidated reports as JSON payloads to your own WhatsApp gateway endpoint configured via <code className="font-mono">WHATSAPP_GATEWAY_URL</code>.
            </p>
          </div>
        </div>
      </div>

      {/* Settings Form */}
      <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              WhatsApp Integration Mode
            </label>
            <select
              value={settings.whatsappProviderMode}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  whatsappProviderMode: e.target.value as 'META_GROUPS_API' | 'WEBHOOK_BRIDGE',
                })
              }
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value="META_GROUPS_API">Official Meta WhatsApp Cloud API</option>
              <option value="WEBHOOK_BRIDGE">Compliant Gateway Bridge (Webhook)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Recipient Label
            </label>
            <input
              type="text"
              value={settings.whatsappGroupName}
              onChange={(e) => setSettings({ ...settings, whatsappGroupName: e.target.value })}
              placeholder="Admin WhatsApp (+91 7411379828)"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              WhatsApp Phone Number
            </label>
            <input
              type="text"
              value={settings.whatsappGroupId}
              onChange={(e) => setSettings({ ...settings, whatsappGroupId: e.target.value })}
              placeholder="7411379828 or +919876543210"
              className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        {/* Working Days */}
        <div className="pt-4 border-t border-slate-200">
          <div className="text-xs font-medium text-slate-700 mb-3">
            Active Working Days
          </div>
          <div className="flex flex-wrap gap-3">
            {weekdayFields.map((day) => {
              const checked = Boolean(settings[day.key]);
              return (
                <label
                  key={day.key}
                  className="inline-flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSettings({ ...settings, [day.key]: e.target.checked })
                    }
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>{day.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Holiday Exceptions */}
        <div className="pt-4 border-t border-slate-200">
          <div className="text-xs font-medium text-slate-700 mb-3">
            Configured Holidays (Scheduler Skips Automatic Submissions)
          </div>
          <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
            <input
              type="date"
              value={newHolidayDate}
              onChange={(e) => setNewHolidayDate(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
            <input
              type="text"
              value={newHolidayLabel}
              onChange={(e) => setNewHolidayLabel(e.target.value)}
              placeholder="Holiday name (e.g., Republic Day)"
              className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={handleAddHoliday}
              className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Holiday</span>
            </button>
          </div>

          {settings.holidays.length > 0 && (
            <div className="mt-3 divide-y divide-slate-200 border border-slate-200 rounded-lg max-w-xl">
              {settings.holidays.map((h) => (
                <div
                  key={h.date}
                  className="px-3 py-2 flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-mono font-medium text-slate-900">{h.date}</span>
                    <span className="mx-2 text-slate-400">·</span>
                    <span className="text-slate-700">{h.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveHoliday(h.date)}
                    className="text-red-600 hover:text-red-800 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-lg inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      {/* Report Timings & Submit Deadlines */}
      <form onSubmit={handleSaveTimings} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-700" />
              <span>Report Timings &amp; Submit Deadlines</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Customize working hours and automatic submit/lock cutoff times for each of the four reporting periods.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetDefaultTimings}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            Reset to Default Timings
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-medium">Reporting Period</th>
                <th className="py-2.5 px-3 font-medium">Working Start</th>
                <th className="py-2.5 px-3 font-medium">Working End</th>
                <th className="py-2.5 px-3 font-medium">Submit / Lock Deadline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {periods.map((period) => (
                <tr key={period.code}>
                  <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap">
                    {period.name}
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="time"
                      required
                      value={period.startTime}
                      onChange={(e) =>
                        setPeriods((prev) =>
                          prev.map((p) =>
                            p.code === period.code ? { ...p, startTime: e.target.value } : p
                          )
                        )
                      }
                      className="px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="time"
                      required
                      value={period.endTime}
                      onChange={(e) =>
                        setPeriods((prev) =>
                          prev.map((p) =>
                            p.code === period.code ? { ...p, endTime: e.target.value } : p
                          )
                        )
                      }
                      className="px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="time"
                      required
                      value={period.submissionTime}
                      onChange={(e) =>
                        setPeriods((prev) =>
                          prev.map((p) =>
                            p.code === period.code ? { ...p, submissionTime: e.target.value } : p
                          )
                        )
                      }
                      className="px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Periods must remain sequential with Submit / Lock Deadline at or after Working End.
          </span>
          <button
            type="submit"
            disabled={savingTimings}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-lg inline-flex items-center gap-2 whitespace-nowrap self-end"
          >
            <Save className="w-4 h-4" />
            <span>{savingTimings ? 'Saving Timings...' : 'Save Report Timings'}</span>
          </button>
        </div>
      </form>

      {/* WhatsApp Delivery Audit Log */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              WhatsApp Delivery Audit Log
            </h2>
            <p className="text-xs text-slate-500">
              Only confirmed provider 2xx responses are marked SENT. Failed attempts retry automatically.
            </p>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No scheduled WhatsApp dispatches have executed yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Period</th>
                  <th className="py-3 px-4 font-medium">Recipient Target</th>
                  <th className="py-3 px-4 font-medium">Counts</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Details / Error</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logs.map((log) => (
                  <React.Fragment key={log.id}>
                    <tr className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-slate-800 whitespace-nowrap">
                        {log.reportDate}
                      </td>
                      <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                        {(() => {
                          const matched = periods.find((p) => p.code === log.periodCode);
                          return matched
                            ? `${matched.name} (${matched.workingPeriodLabel})`
                            : PERIOD_LABELS[log.periodCode] ?? log.periodCode;
                        })()}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 max-w-[180px] truncate">
                        {log.groupIdentifier}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {log.submittedCount} sent · {log.missedCount} missed
                      </td>
                      <td className="py-3 px-4 font-medium whitespace-nowrap">
                        <span
                          className={
                            log.status === 'SENT'
                              ? 'text-emerald-700'
                              : log.status === 'FAILED'
                                ? 'text-red-700'
                                : 'text-slate-600'
                          }
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs">
                        {log.errorMessage ? (
                          <span className="text-red-700">{log.errorMessage}</span>
                        ) : log.providerMessageId ? (
                          <span className="font-mono">ID: {log.providerMessageId}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedLogId(expandedLogId === log.id ? null : log.id)
                            }
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded"
                          >
                            {expandedLogId === log.id ? 'Hide Message' : 'View Message'}
                          </button>
                          {log.status === 'FAILED' && (
                            <button
                              type="button"
                              disabled={retryingId === log.id}
                              onClick={() => handleRetryLog(log.id)}
                              className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded inline-flex items-center gap-1"
                            >
                              <RotateCw className="w-3 h-3" />
                              <span>{retryingId === log.id ? 'Retrying...' : 'Retry'}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {expandedLogId === log.id && (
                      <tr>
                        <td colSpan={7} className="bg-slate-50 px-4 py-3 space-y-2">
                          <pre className="font-mono text-xs text-slate-800 whitespace-pre-wrap">
                            {log.messagePayload}
                          </pre>
                          {(() => {
                            const digits = settings.whatsappGroupId.replace(/\D/g, '');
                            const waDigits = digits.length === 10 ? `91${digits}` : digits;
                            if (waDigits.length >= 10 && !settings.whatsappGroupId.includes('@')) {
                              return (
                                <a
                                  href={`https://wa.me/${waDigits}?text=${encodeURIComponent(log.messagePayload)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded inline-flex items-center gap-1.5"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>Send via WhatsApp</span>
                                </a>
                              );
                            }
                            return null;
                          })()}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
