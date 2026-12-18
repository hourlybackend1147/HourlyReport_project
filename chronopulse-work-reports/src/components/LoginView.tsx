import React, { useEffect, useState } from 'react';
import { Clock, Lock, ShieldCheck, ArrowRight, UserCheck, AlertCircle } from 'lucide-react';
import { setMemorySessionToken } from '../lib/api.ts';
import type { AuthUser } from '../types.ts';

interface LoginViewProps {
  onAuthenticated: (user: AuthUser) => void;
  externalError?: string | null;
}

const SCHEDULE_ROWS = [
  { period: 'Report 1', window: '9:30 AM – 11:30 AM', dispatch: '11:45 AM' },
  { period: 'Report 2', window: '11:30 AM – 1:00 PM', dispatch: '1:30 PM' },
  { period: 'Report 3', window: '2:00 PM – 4:00 PM', dispatch: '4:15 PM' },
  { period: 'Report 4', window: '4:00 PM – 6:00 PM', dispatch: '6:10 PM' },
];

export const LoginView: React.FC<LoginViewProps> = ({ onAuthenticated, externalError }) => {
  const [loginRole, setLoginRole] = useState<'EMPLOYEE' | 'ADMIN'>('EMPLOYEE');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(externalError ?? null);
  const [istClock, setIstClock] = useState('');

  useEffect(() => {
    if (externalError) setError(externalError);
  }, [externalError]);

  useEffect(() => {
    const updateClock = () => {
      const formatted = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }).format(new Date());
      setIstClock(formatted);
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          expectedRole: loginRole,
        }),
      });
      const data = (await res.json()) as { token?: string; user?: AuthUser; error?: string };
      if (!res.ok || !data.token || !data.user) {
        throw new Error(data.error || 'Invalid email or password.');
      }
      setMemorySessionToken(data.token);
      onAuthenticated(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs items-stretch">
        {/* Left Corporate Context Column */}
        <div className="lg:col-span-6 bg-slate-900 text-slate-100 p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-800">
              <span className="font-display text-lg font-semibold tracking-tight text-white">
                ChronoPulse Work Reports
              </span>
            </div>

            <h1 className="mt-8 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white text-balance">
              Hourly Work Reporting & Automated WhatsApp Dispatch
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Submit concise hourly progress updates across four daily reporting windows.
              Reports lock automatically at each deadline and consolidate into your team WhatsApp group.
            </p>

            <div className="mt-8">
              <h2 className="text-xs font-medium text-slate-400 mb-3">
                Daily Reporting Schedule
              </h2>
              <div className="border border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/70 text-slate-300">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Period</th>
                      <th className="py-2.5 px-3 font-medium">Working Window</th>
                      <th className="py-2.5 px-3 font-medium text-right">Auto Lock & Send</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-200 font-mono">
                    {SCHEDULE_ROWS.map((row) => (
                      <tr key={row.period}>
                        <td className="py-2.5 px-3 font-sans font-medium text-white">{row.period}</td>
                        <td className="py-2.5 px-3">{row.window}</td>
                        <td className="py-2.5 px-3 text-right text-amber-300">{row.dispatch}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              Strict employee report privacy
            </span>
            <span className="font-mono text-slate-300">{istClock}</span>
          </div>
        </div>

        {/* Right Sign-In Column: ONLY Admin Login and Employee Login */}
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="font-display text-xl font-semibold text-slate-900">
              {loginRole === 'ADMIN' ? 'Admin Login' : 'Employee Login'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {loginRole === 'ADMIN'
                ? 'Sign in with your administrator email ID and password.'
                : 'Sign in with your registered employee email ID and password.'}
            </p>
          </div>

          {/* Strictly Two Tabs: Employee Login & Admin Login */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setLoginRole('EMPLOYEE');
                setError(null);
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                loginRole === 'EMPLOYEE'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Employee Login</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginRole('ADMIN');
                setError(null);
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                loginRole === 'ADMIN'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Login</span>
            </button>
          </div>

          {error && (
            <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {loginRole === 'ADMIN' ? 'Admin Email ID' : 'Employee Email ID'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  loginRole === 'ADMIN' ? 'admin@company.com' : 'employee@company.com'
                }
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <span>
                {loading
                  ? 'Signing in...'
                  : loginRole === 'ADMIN'
                    ? 'Sign In as Admin'
                    : 'Sign In as Employee'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-6 text-xs text-slate-500 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {loginRole === 'ADMIN'
                ? 'Administrator access manages employees, schedule settings, and full audit history.'
                : 'Employees must be added by the Administrator before signing in.'}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
};
