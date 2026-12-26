'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MapPin, Bike, Zap, Wallet, User, Leaf, LogOut } from 'lucide-react';
import { RouteGuard } from '@/components/auth/RouteGuard';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useT } from '@/lib/i18n';
import { useAuthStore } from '@/store/auth.store';

export function StudentShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const updateUiConfig = useAuthStore((s) => s.updateUiConfig);
  const logout = useAuthStore((s) => s.logout);
  const { t, lang } = useT();

  const navItems = [
    { href: '/student', label: t('nav.map'), icon: MapPin },
    { href: '/student/trips', label: t('nav.trips'), icon: Bike },
    { href: '/student/charging', label: t('nav.charging'), icon: Zap },
    { href: '/student/wallet', label: t('nav.wallet'), icon: Wallet },
    { href: '/student/profile', label: t('nav.profile'), icon: User },
  ];

  return (
    <RouteGuard allowedRoles={['STUDENT']}>
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
          <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {lang === 'en' ? 'VNU-HCM' : 'ĐHQG-HCM'}
              </p>
              <h1 className="truncate text-sm font-bold tracking-tight">SMART E-MOBILITY HUB</h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {user && (
                <Link
                  href="/student/wallet"
                  className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <Leaf className="h-3.5 w-3.5" />
                  <span>
                    {user.green_points.toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN')}{' '}
                    <span className="hidden xs:inline sm:inline">{t('common.greenPoints')}</span>
                  </span>
                </Link>
              )}
              <button
                type="button"
                onClick={() => void updateUiConfig({ language: lang === 'vi' ? 'en' : 'vi' })}
                title={lang === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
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
        </header>

        <main className="mx-auto max-w-md px-4 pb-24 pt-5">{children}</main>

        <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto grid max-w-md grid-cols-5">
            {navItems.map(({ href, label, icon: Icon }) => {
              const isActive = href === '/student' ? pathname === '/student' : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                    isActive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </RouteGuard>
  );
}
