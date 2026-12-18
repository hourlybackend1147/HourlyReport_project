import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  History,
  MessageSquare,
  FileEdit,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { setMemorySessionToken } from './lib/api.ts';
import { LoginView } from './components/LoginView.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { EmployeeManagement } from './components/EmployeeManagement.tsx';
import { AdminReportHistory } from './components/AdminReportHistory.tsx';
import { WhatsAppAndSettings } from './components/WhatsAppAndSettings.tsx';
import { EmployeeWorkspace } from './components/EmployeeWorkspace.tsx';
import type { AuthUser } from './types.ts';

type AdminTab = 'dashboard' | 'employees' | 'history' | 'whatsapp';
type EmployeeTab = 'submit' | 'history';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminTab, setAdminTab] = useState<AdminTab>('dashboard');
  const [employeeTab, setEmployeeTab] = useState<EmployeeTab>('submit');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [istClock, setIstClock] = useState('');

  useEffect(() => {
    const updateClock = () => {
      const formatted = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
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

  const handleSignOut = () => {
    setMemorySessionToken(null);
    setUser(null);
    setAuthError(null);
  };

  if (!user) {
    return (
      <LoginView
        externalError={authError}
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          setAuthError(null);
          setAdminTab('dashboard');
          setEmployeeTab('submit');
        }}
      />
    );
  }

  const isAdmin = user.role === 'ADMIN';

  const navItems = isAdmin
    ? [
        { id: 'dashboard' as const, label: 'Dashboard', icon: LayoutDashboard },
        { id: 'employees' as const, label: 'Employees', icon: Users },
        { id: 'history' as const, label: 'Report History', icon: History },
        { id: 'whatsapp' as const, label: 'WhatsApp & Schedule', icon: MessageSquare },
      ]
    : [
        { id: 'submit' as const, label: 'Submit Report', icon: FileEdit },
        { id: 'history' as const, label: 'My History', icon: History },
      ];

  const activeTitle = isAdmin
    ? navItems.find((i) => i.id === adminTab)?.label ?? 'Dashboard'
    : navItems.find((i) => i.id === employeeTab)?.label ?? 'Submit Report';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            ChronoPulse
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isAdmin ? adminTab === item.id : employeeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (isAdmin) setAdminTab(item.id as AdminTab);
                  else setEmployeeTab(item.id as EmployeeTab);
                }}
                className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-900 truncate">{user.displayName}</div>
          <div className="truncate font-mono">{user.email}</div>
          <div className="text-slate-500">{isAdmin ? 'Administrator' : 'Employee'}</div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-base font-bold text-slate-900">
                ChronoPulse
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isAdmin ? adminTab === item.id : employeeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (isAdmin) setAdminTab(item.id as AdminTab);
                      else setEmployeeTab(item.id as EmployeeTab);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>{isAdmin ? 'Admin Console' : 'Employee Portal'}</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-medium text-slate-900">{activeTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline font-mono text-xs text-slate-500 whitespace-nowrap">
              {istClock}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {isAdmin ? (
            adminTab === 'dashboard' ? (
              <AdminDashboard onNavigate={(v) => setAdminTab(v)} />
            ) : adminTab === 'employees' ? (
              <EmployeeManagement />
            ) : adminTab === 'history' ? (
              <AdminReportHistory />
            ) : (
              <WhatsAppAndSettings />
            )
          ) : (
            <EmployeeWorkspace
              user={user}
              tab={employeeTab}
              onSwitchToSubmit={() => setEmployeeTab('submit')}
            />
          )}
        </main>
      </div>
    </div>
  );
}
