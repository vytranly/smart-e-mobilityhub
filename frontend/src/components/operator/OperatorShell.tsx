'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  BatteryCharging,
  Bell,
  Building2,
  FlaskConical,
  Home,
  LayoutDashboard,
  Leaf,
  LogOut,
  ShieldAlert,
  UserPlus,
  X,
} from 'lucide-react';
import { RouteGuard } from '@/components/auth/RouteGuard';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useT } from '@/lib/i18n';
import { getSocket } from '@/lib/socket';
import { useAuthStore } from '@/store/auth.store';

export interface OperatorAlert {
  id: string;
  type?: string;
  severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  message: string;
  hub_name?: string;
  timestamp: string;
}

const NAV_ITEMS = [
  { href: '/operator', labelKey: 'op.nav.dashboard', icon: LayoutDashboard },
  { href: '/operator/hubs', labelKey: 'op.nav.hubs', icon: Building2 },
  { href: '/operator/charging', labelKey: 'op.nav.charging', icon: BatteryCharging },
  { href: '/operator/redistribution', labelKey: 'op.nav.redistribution', icon: ArrowLeftRight },
  { href: '/operator/incidents', labelKey: 'op.nav.incidents', icon: ShieldAlert },
  { href: '/operator/incentives', labelKey: 'op.nav.incentives', icon: Leaf },
  { href: '/operator/simulator', labelKey: 'op.nav.simulator', icon: Activity },
  { href: '/operator/simulation', labelKey: 'op.nav.simulation', icon: FlaskConical },
  { href: '/operator/analytics', labelKey: 'op.nav.analytics', icon: BarChart3 },
  { href: '/operator/users', labelKey: 'op.nav.users', icon: UserPlus },
];

export function OperatorShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout, updateUiConfig } = useAuthStore();
  const { t, lang } = useT();
  const [liveAlert, setLiveAlert] = useState<OperatorAlert | null>(null);

  useEffect(() => {
    const socket = getSocket();
    const onAlert = (payload: Partial<OperatorAlert>) => {
      setLiveAlert({
        id: payload.id ?? String(Date.now()),
        type: payload.type ?? 'SYSTEM',
        severity: payload.severity ?? 'HIGH',
        message: payload.message ?? 'Phát hiện cảnh báo vận hành mới từ hệ thống.',
        hub_name: payload.hub_name,
        timestamp: payload.timestamp ?? new Date().toISOString(),
      });
    };

    socket.on('operator:alert', onAlert);
    return () => {
      socket.off('operator:alert', onAlert);
    };
  }, []);

  return (
    <RouteGuard allowedRoles={['OPERATOR']}>
      <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {/* Sidebar Desktop */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Command Center
            </p>
            <h1 className="mt-0.5 text-base font-bold tracking-tight">SMART E-MOBILITY</h1>
          </div>

          <nav className="flex-1 space-y-1 p-3">
            {NAV_ITEMS.map(({ href, labelKey, icon: Icon }) => {
              const isActive =
                href === '/operator' ? pathname === '/operator' : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t(labelKey)}</span>
                </Link>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-slate-200 p-3 dark:border-slate-800">
            <Link
              href="/"
              className="flex min-h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Home className="h-4 w-4" />
              {t('op.publicHome')}
            </Link>
            <div className="flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-800">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold">{user?.full_name || 'Operator'}</p>
                <p className="truncate text-[11px] text-slate-500">{user?.phone}</p>
              </div>
              <button
                type="button"
                onClick={logout}
                title="Đăng xuất"
                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950 dark:hover:text-rose-400"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Nội dung chính */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Topbar Mobile & Live Status */}
          <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('op.topbarSub')}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href="/"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 lg:hidden"
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>{t('op.publicHome')}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void updateUiConfig({ language: lang === 'vi' ? 'en' : 'vi' })}
                  className="flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {lang.toUpperCase()}
                </button>
                <ThemeToggle />
                <button
                  type="button"
                  onClick={logout}
                  title={t('common.logout')}
                  aria-label={t('common.logout')}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-rose-900 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Thanh Tab điều hướng ngang (hiện khi Sidebar ẩn ở màn hình < lg) */}
            <div className="flex gap-1.5 overflow-x-auto border-t border-slate-200 px-4 py-2 dark:border-slate-800 lg:hidden">
              {NAV_ITEMS.map(({ href, labelKey, icon: Icon }) => {
                const isActive =
                  href === '/operator' ? pathname === '/operator' : pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t(labelKey)}</span>
                  </Link>
                );
              })}
            </div>
          </header>

          {/* Banner cảnh báo Real-time (operator:alert) */}
          {liveAlert && (
            <div className="flex items-center justify-between gap-3 border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/70 dark:text-rose-200 lg:px-6">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 shrink-0 animate-bounce text-rose-600 dark:text-rose-400" />
                <span>
                  <strong>[{liveAlert.severity}]</strong> {liveAlert.message}
                  {liveAlert.hub_name ? ` — ${liveAlert.hub_name}` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLiveAlert(null)}
                className="rounded p-1 hover:bg-rose-200/60 dark:hover:bg-rose-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6">{children}</main>
        </div>
      </div>
    </RouteGuard>
  );
}