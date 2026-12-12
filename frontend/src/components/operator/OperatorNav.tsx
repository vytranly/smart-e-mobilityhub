'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeftRight,
  Home,
  LayoutDashboard,
  Leaf,
  LogOut,
  ShieldAlert,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth.store';

const NAV_ITEMS = [
  { href: '/operator', label: 'Tổng quan KPI', icon: LayoutDashboard },
  { href: '/operator/redistribution', label: 'Điều chuyển xe', icon: ArrowLeftRight },
  { href: '/operator/incidents', label: 'Xử lý sự cố', icon: ShieldAlert },
  { href: '/operator/incentives', label: 'Luật Điểm Xanh', icon: Leaf },
];

export function OperatorNav() {
  const pathname = usePathname();
  const logout = useAuthStore((s) => s.logout);

  return (
    <nav className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Nhóm tab các phân hệ Command Center */}
      <div className="flex flex-wrap items-center gap-1.5">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive =
            href === '/operator' ? pathname === '/operator' : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>

      {/* Nhóm nút tiện ích: Trang chủ & Đăng xuất */}
      <div className="flex items-center gap-2">
        <Link
          href="/"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Home className="h-3.5 w-3.5" />
          <span>Trang chủ</span>
        </Link>
        <button
          type="button"
          onClick={logout}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Đăng xuất</span>
        </button>
      </div>
    </nav>
  );
}