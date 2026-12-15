'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MapPin, Bike, Zap, Wallet, User, Leaf } from 'lucide-react';
import { RouteGuard } from '@/components/auth/RouteGuard';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { useAuthStore } from '@/store/auth.store';

const NAV_ITEMS = [
  { href: '/student', label: 'Bản đồ', icon: MapPin },
  { href: '/student/trips', label: 'Chuyến đi', icon: Bike },
  { href: '/student/charging', label: 'Trạm sạc', icon: Zap },
  { href: '/student/wallet', label: 'Ví & Điểm', icon: Wallet },
  { href: '/student/profile', label: 'Cá nhân', icon: User },
];

export function StudentShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);

  return (
    <RouteGuard allowedRoles={['STUDENT']}>
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">ĐHQG-HCM</p>
              <h1 className="truncate text-sm font-bold tracking-tight">SMART E-MOBILITY HUB</h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {user && (
                <Link
                  href="/student/wallet"
                  className="flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <Leaf className="h-3.5 w-3.5" />
                  <span>{user.green_points.toLocaleString('vi-VN')} Điểm Xanh</span>
                </Link>
              )}
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-md px-4 pb-24 pt-4">{children}</main>

        <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto grid max-w-md grid-cols-5">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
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