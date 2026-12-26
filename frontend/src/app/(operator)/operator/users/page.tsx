'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import { formatPhoneDisplay, formatShortDateTime, useT } from '@/lib/i18n';

interface OperatorAccount {
  id: number;
  full_name: string;
  phone: string;
  email: string | null;
  created_at: string;
}

export default function OperatorUsersPage() {
  const { lang } = useT();
  const tr = useCallback((vi: string, en: string) => (lang === 'en' ? en : vi), [lang]);
  const [operators, setOperators] = useState<OperatorAccount[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    password: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadOperators = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await api.get<OperatorAccount[]>('/auth/operators');
      setOperators(res.data);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          tr('Không thể tải danh sách tài khoản vận hành.', 'Failed to load operator accounts.'),
        ),
      );
    } finally {
      setLoadingList(false);
    }
  }, [tr]);

  useEffect(() => {
    loadOperators();
  }, [loadOperators]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const phone = form.phone.trim();
      await api.post('/auth/operators', {
        full_name: form.full_name.trim(),
        phone,
        email: form.email.trim() || undefined,
        password: form.password,
      });
      setNotice(
        tr(
          `Đã tạo tài khoản vận hành mới cho số điện thoại ${formatPhoneDisplay(phone)}.`,
          `Created a new operator account for ${formatPhoneDisplay(phone)}.`,
        ),
      );
      setForm({ full_name: '', phone: '', email: '', password: '' });
      await loadOperators();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          tr('Không thể tạo tài khoản vận hành.', 'Failed to create operator account.'),
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">
            {tr('Tạo tài khoản vận hành', 'Operator Accounts')}
          </h1>
          <p className="text-xs text-slate-500">
            {tr(
              'Chỉ nhân sự vận hành đã đăng nhập mới có quyền tạo thêm tài khoản quản trị nội bộ.',
              'Only signed-in operations staff can create additional internal operator accounts.',
            )}
          </p>
        </div>
        <button
          onClick={loadOperators}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
          {tr('Làm mới', 'Refresh')}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-semibold">
              {tr('Thêm nhân sự mới', 'Add New Operator')}
            </h2>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              {tr('Họ và tên *', 'Full name *')}
            </label>
            <input
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder={tr('Ví dụ: Nguyễn Văn An', 'e.g. John Doe')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              {tr('Số điện thoại *', 'Phone number *')}
            </label>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="0912345679"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              {tr('Email (không bắt buộc)', 'Email (optional)')}
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="ops@vnuhcm.edu.vn"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              {tr('Mật khẩu * (tối thiểu 8 ký tự)', 'Password * (min. 8 characters)')}
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {submitting
              ? tr('Đang tạo...', 'Creating...')
              : tr('Tạo tài khoản', 'Create Account')}
          </button>
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold">
                {tr(
                  `Tài khoản vận hành hiện có (${operators.length})`,
                  `Existing Operator Accounts (${operators.length})`,
                )}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {tr('Quản trị nội bộ', 'Internal Access')}
            </span>
          </div>

          {loadingList && operators.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              {tr('Đang tải danh sách tài khoản...', 'Loading operator accounts...')}
            </p>
          ) : operators.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              {tr('Chưa có tài khoản vận hành nào.', 'No operator accounts found.')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 text-xs uppercase text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 pr-3">{tr('Họ và tên', 'Full name')}</th>
                    <th className="py-2.5 pr-3">{tr('Số điện thoại', 'Phone')}</th>
                    <th className="py-2.5 pr-3">Email</th>
                    <th className="py-2.5">{tr('Ngày tạo', 'Created')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {operators.map((op) => (
                    <tr key={op.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-3 font-medium">{op.full_name}</td>
                      <td className="py-3 pr-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatPhoneDisplay(op.phone)}
                      </td>
                      <td className="py-3 pr-3 text-slate-500 dark:text-slate-400">
                        {op.email || '—'}
                      </td>
                      <td className="py-3 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                        {formatShortDateTime(op.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
