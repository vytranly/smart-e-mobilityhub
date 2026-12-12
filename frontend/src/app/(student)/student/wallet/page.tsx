'use client';

import { useCallback, useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { ArrowDownLeft, ArrowUpRight, Leaf, PlusCircle, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';
import { WalletSummary } from '@/type';

export default function StudentWalletPage() {
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [topupAmount, setTopupAmount] = useState(50000);
  const [redeemPoints, setRedeemPoints] = useState(50);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const loadWallet = useCallback(async () => {
    const { data } = await api.get<WalletSummary>('/billing/wallet');
    setWallet(data);
  }, []);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const handleTopup = async () => {
    setBusy(true);
    setNotice('');
    try {
      await api.post('/billing/topup', { amount: topupAmount });
      setNotice(`Đã nạp ${topupAmount.toLocaleString('vi-VN')}đ vào ví.`);
      await Promise.all([loadWallet(), fetchMe()]);
    } catch (err) {
      const msg = (err as AxiosError<{ message?: string }>).response?.data?.message;
      setNotice(msg || 'Nạp tiền thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleRedeem = async () => {
    setBusy(true);
    setNotice('');
    try {
      await api.post('/billing/redeem', { points: redeemPoints });
      setNotice(`Đã đổi ${redeemPoints} Điểm Xanh thành ${(redeemPoints * 100).toLocaleString('vi-VN')}đ.`);
      await Promise.all([loadWallet(), fetchMe()]);
    } catch (err) {
      const msg = (err as AxiosError<{ message?: string }>).response?.data?.message;
      setNotice(msg || 'Đổi điểm thất bại.');
    } finally {
      setBusy(false);
    }
  };

  if (!wallet) return <p className="py-12 text-center text-sm text-slate-500">Đang tải thông tin ví...</p>;

  return (
    <div className="space-y-4">
      {/* Thẻ Số dư & Điểm Xanh */}
      <section className="rounded-2xl bg-linear-to-br from-emerald-600 to-teal-700 p-5 text-white shadow-md">
        <p className="text-xs opacity-90">Số dư ví sinh viên</p>
        <p className="mt-1 text-3xl font-bold">{wallet.wallet_balance.toLocaleString('vi-VN')}đ</p>
        <div className="mt-4 flex items-center justify-between border-t border-white/20 pt-3 text-xs">
          <span className="flex items-center gap-1.5 font-medium">
            <Leaf className="h-4 w-4" /> Điểm Xanh tích lũy
          </span>
          <span className="text-base font-bold">{wallet.green_points.toLocaleString('vi-VN')} điểm</span>
        </div>
      </section>

      {notice && (
        <div className="rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
          {notice}
        </div>
      )}

      {/* Nạp tiền & Đổi điểm */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold">Nạp tiền nhanh</p>
          <select
            value={topupAmount}
            onChange={(e) => setTopupAmount(Number(e.target.value))}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value={20000}>20.000đ</option>
            <option value={50000}>50.000đ</option>
            <option value={100000}>100.000đ</option>
          </select>
          <button
            disabled={busy}
            onClick={handleTopup}
            className="mt-2.5 flex min-h-10 w-full items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <PlusCircle className="h-3.5 w-3.5" /> Nạp ví
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold">Đổi Điểm Xanh</p>
          <select
            value={redeemPoints}
            onChange={(e) => setRedeemPoints(Number(e.target.value))}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value={50}>50 điểm = 5.000đ</option>
            <option value={100}>100 điểm = 10.000đ</option>
          </select>
          <button
            disabled={busy || wallet.green_points < redeemPoints}
            onClick={handleRedeem}
            className="mt-2.5 flex min-h-10 w-full items-center justify-center gap-1 rounded-xl bg-amber-500 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" /> Đổi ngay
          </button>
        </div>
      </div>

      {/* Lịch sử sổ cái */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Giao dịch gần đây</h3>
        {wallet.recent_transactions.map((tx) => {
          const isPositive = Number(tx.amount) >= 0;
          return (
            <div
              key={tx.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                    isPositive
                      ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950'
                      : 'bg-rose-50 text-rose-600 dark:bg-rose-950'
                  }`}
                >
                  {isPositive ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                </div>
                <div>
                  <p className="text-xs font-bold">{tx.reference_type}</p>
                  <p className="text-[11px] text-slate-500">{new Date(tx.created_at).toLocaleString('vi-VN')}</p>
                </div>
              </div>
              <div className="text-right">
                <p className={`text-xs font-bold ${isPositive ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {isPositive ? '+' : ''}
                  {Number(tx.amount).toLocaleString('vi-VN')}đ
                </p>
                {tx.points_delta !== 0 && (
                  <p className="text-[11px] font-medium text-emerald-600">
                    {tx.points_delta > 0 ? '+' : ''}
                    {tx.points_delta} điểm
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}