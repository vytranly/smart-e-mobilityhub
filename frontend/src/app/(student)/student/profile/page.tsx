'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Home, Leaf, LogOut, Mail, Moon, Phone, Sun, User, Wallet } from 'lucide-react';
import { useAuthStore } from '@/store/auth.store';

export default function StudentProfilePage() {
  const { user, logout } = useAuthStore();
  const [darkMode, setDarkMode] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
  };

  if (!user) return null;

  return (
    <div className="space-y-4">
      {/* Thẻ hồ sơ */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3.5">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white">
            <User className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold">{user.full_name}</h2>
            <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
              Tài khoản Sinh viên
            </span>
          </div>
        </div>

        <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-500">
              <Phone className="h-4 w-4" />
              Số điện thoại
            </span>
            <span className="font-semibold">{user.phone}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-500">
              <Mail className="h-4 w-4" />
              Email
            </span>
            <span className="font-semibold">{user.email || 'Chưa cập nhật'}</span>
          </div>
        </div>
      </section>

      {/* Thống kê nhanh Ví & Điểm Xanh */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/student/wallet"
          className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Wallet className="h-4 w-4 text-emerald-600" />
            Số dư ví
          </div>
          <p className="mt-1.5 text-base font-bold">
            {Number(user.wallet_balance ?? 0).toLocaleString('vi-VN')}đ
          </p>
        </Link>

        <Link
          href="/student/wallet"
          className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Leaf className="h-4 w-4 text-emerald-600" />
            Điểm Xanh
          </div>
          <p className="mt-1.5 text-base font-bold text-emerald-600 dark:text-emerald-400">
            {Number(user.green_points ?? 0).toLocaleString('vi-VN')} điểm
          </p>
        </Link>
      </div>

      {/* Tùy chọn & Đăng xuất */}
      <section className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex min-h-12 w-full items-center justify-between px-4 text-xs font-semibold"
        >
          <span className="flex items-center gap-2.5">
            {darkMode ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4 text-slate-500" />}
            Giao diện {darkMode ? 'Tối (Dark)' : 'Sáng (Light)'}
          </span>
          <span className="text-emerald-600">Chuyển đổi</span>
        </button>

        <Link
          href="/"
          className="flex min-h-12 items-center gap-2.5 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <Home className="h-4 w-4 text-slate-500" />
          Về trang chủ công khai
        </Link>

        <button
          type="button"
          onClick={logout}
          className="flex min-h-12 w-full items-center gap-2.5 px-4 text-xs font-semibold text-rose-600 dark:text-rose-400"
        >
          <LogOut className="h-4 w-4" />
          Đăng xuất tài khoản
        </button>
      </section>
    </div>
  );
}