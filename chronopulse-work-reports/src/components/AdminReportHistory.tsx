import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Download, FileText, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  PERIOD_LABELS,
  type EmployeeRecord,
  type EmployeeReportRecord,
  type PeriodCode,
} from '../types.ts';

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

export const AdminReportHistory: React.FC = () => {
  const [reports, setReports] = useState<EmployeeReportRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [employeeFilter, setEmployeeFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [periodFilter, setPeriodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    apiFetch<{ employees: EmployeeRecord[] }>('/api/admin/employees')
      .then((res) => setEmployees(res.employees))
      .catch(() => {
        // handled by main load
      });
  }, []);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (employeeFilter) params.set('employeeId', employeeFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (periodFilter) params.set('periodCode', periodFilter);
      if (statusFilter) params.set('status', statusFilter);

      const qs = params.toString();
      const data = await apiFetch<{ reports: EmployeeReportRecord[] }>(
        `/api/admin/reports${qs ? `?${qs}` : ''}`
      );
      setReports(data.reports);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report history.');
    } finally {
      setLoading(false);
    }
  }, [employeeFilter, startDate, endDate, periodFilter, statusFilter]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleExportCsv = () => {
    const header = ['Date', 'Period', 'Employee Name', 'Employee Email', 'Status', 'Work Description', 'Submitted At'];
    const escapeCsv = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = reports.map((r) => [
      r.reportDate,
      PERIOD_LABELS[r.periodCode as PeriodCode] ?? r.periodCode,
      r.employeeName ?? '',
      r.employeeEmail ?? '',
      r.status,
      r.workDescription || '',
      formatIstTimestamp(r.submittedAt),
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hourly-work-reports-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">
            Date-Wise Report History
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Permanent PostgreSQL audit trail across all employees, dates, and reporting periods.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={reports.length === 0}
          className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 disabled:opacity-50 text-slate-800 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Multi-Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Employee</label>
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            <option value="">All Employees</option>
            {employees.map((e) => (
              <option key={e.id} value={String(e.id)}>
                {e.name}
              </option>
            ))}
          </select>
        </div>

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
          <label className="block text-xs font-medium text-slate-600 mb-1">Period</label>
          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            <option value="">All Periods</option>
            <option value="REPORT_1">Report 1</option>
            <option value="REPORT_2">Report 2</option>
            <option value="REPORT_3">Report 3</option>
            <option value="REPORT_4">Report 4</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            <option value="">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="MISSED">Missed</option>
          </select>
        </div>

        <div>
          <button
            type="button"
            onClick={() => {
              setEmployeeFilter('');
              setStartDate('');
              setEndDate('');
              setPeriodFilter('');
              setStatusFilter('');
            }}
            className="w-full px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-800">No reports match your filters</p>
            <p className="text-xs text-slate-500 mt-1">
              Submitted and missed employee reports are permanently archived here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Period</th>
                  <th className="py-3 px-4 font-medium">Employee</th>
                  <th className="py-3 px-4 font-medium">Work Description</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Submitted At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {reports.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {row.reportDate}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-800 whitespace-nowrap">
                      {PERIOD_LABELS[row.periodCode as PeriodCode] ?? row.periodCode}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{row.employeeName}</div>
                      <div className="font-mono text-xs text-slate-500">{row.employeeEmail}</div>
                    </td>
                    <td className="py-3 px-4 text-sm text-slate-700 max-w-md">
                      {row.status === 'MISSED' ? (
                        <span className="text-slate-400 italic">Missed before deadline</span>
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
