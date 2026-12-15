'use client';

import { useCallback, useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Leaf,
  Loader2,
  PlusCircle,
  Wallet,
  Webhook,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

interface WalletTransaction {
  id: string;
  amount: number;
  reference_type?: 'TOPUP' | 'TRIP' | 'CHARGING' | 'INCENTIVE' | string;
  points_delta?: number;
  status?: 'PENDING' | 'SUCCESS' | 'FAILED' | string;
  created_at: string;
}

interface PendingTopUp {
  transaction_id: string;
  payment_code: string;
  amount: number;
  qr_payload: string;
  expires_in_seconds: number;
}

const MIN_TOPUP = 10000;

const formatCountdown = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const getTransactionLabel = (tx: WalletTransaction, isPositive: boolean) => {
  const refType = (tx.reference_type || '').toUpperCase();
  const map: Record<string, string> = {
    TOPUP: 'Nạp tiền vào ví',
    TRIP: 'Thanh toán chuyến đi',
    CHARGING: 'Thanh toán sạc xe',
    INCENTIVE: tx.amount > 0 ? 'Đổi Điểm Xanh sang tiền' : 'Thưởng Điểm Xanh',
  };
  return map[refType] || (isPositive ? 'Nạp tiền vào ví' : 'Thanh toán dịch vụ');
};

export function StudentWalletClient() {
  const { user, fetchMe } = useAuthStore();
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [topUpLoading, setTopUpLoading] = useState(false);
  const [customAmount, setCustomAmount] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // State cho Modal VietQR
  const [pendingTopUp, setPendingTopUp] = useState<PendingTopUp | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [webhookLoading, setWebhookLoading] = useState(false);
  const [paymentDone, setPaymentDone] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadTransactions = useCallback(async () => {
    try {
      const { data } = await api.get<WalletTransaction[]>('/billing/transactions');
      setTransactions(Array.isArray(data) ? data : []);
    } catch {
      setTransactions([]);
    }
  }, []);

  useEffect(() => {
    void loadTransactions().finally(() => setLoading(false));
  }, [loadTransactions]);

  // Đếm ngược thời hạn QR trong Modal
  useEffect(() => {
    if (!pendingTopUp || paymentDone || countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [pendingTopUp, paymentDone, countdown]);

  // Bước 1: Tạo lệnh nạp tiền & mở Modal VietQR
  const handleInitTopUp = async (amount: number) => {
    if (!Number.isFinite(amount) || amount < MIN_TOPUP) {
      setNotice({
        type: 'err',
        text: `Số tiền nạp tối thiểu là ${MIN_TOPUP.toLocaleString('vi-VN')}đ.`,
      });
      return;
    }

    setTopUpLoading(true);
    setNotice(null);
    try {
      const { data } = await api.post<PendingTopUp>('/billing/topup/init', { amount });
      setPendingTopUp(data);
      setCountdown(data.expires_in_seconds || 600);
      setPaymentDone(false);
      setCopied(false);
      await loadTransactions();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string | string[] }>;
      const msg = axiosErr.response?.data?.message;
      setNotice({
        type: 'err',
        text: Array.isArray(msg) ? msg[0] : msg || 'Không thể khởi tạo giao dịch nạp tiền.',
      });
    } finally {
      setTopUpLoading(false);
    }
  };

  // Bước 2 (Sandbox): Giả lập ngân hàng bắn Webhook báo có
  const handleSimulateWebhook = async () => {
    if (!pendingTopUp || webhookLoading || paymentDone) return;

    setWebhookLoading(true);
    try {
      await api.post('/billing/topup/confirm', {
        transaction_id: pendingTopUp.transaction_id,
      });

      setPaymentDone(true);
      setCustomAmount('');
      await Promise.all([fetchMe(), loadTransactions()]);

      setTimeout(() => {
        setPendingTopUp(null);
        setPaymentDone(false);
        setNotice({
          type: 'ok',
          text: `Đã nhận ${Number(pendingTopUp.amount).toLocaleString('vi-VN')}đ từ ngân hàng vào ví.`,
        });
      }, 1600);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string | string[] }>;
      const msg = axiosErr.response?.data?.message;
      setNotice({
        type: 'err',
        text: Array.isArray(msg) ? msg[0] : msg || 'Giả lập webhook thất bại.',
      });
      setPendingTopUp(null);
    } finally {
      setWebhookLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!pendingTopUp) return;
    await navigator.clipboard.writeText(pendingTopUp.payment_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCustomTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(customAmount.replace(/[^0-9]/g, ''));
    await handleInitTopUp(numericAmount);
  };

  return (
    <div className="space-y-4">
      {/* Thẻ Ví & Điểm Xanh */}
      <section className="rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 p-5 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-xs text-emerald-100">
              <Wallet className="h-4 w-4" />
              Số dư ví hiện tại
            </p>
            <p className="mt-1 text-2xl font-bold">
              {Number(user?.wallet_balance ?? 0).toLocaleString('vi-VN')}đ
            </p>
          </div>

          <div className="rounded-xl bg-white/15 px-3 py-2 text-right backdrop-blur">
            <p className="flex items-center justify-end gap-1 text-[11px] text-emerald-100">
              <Leaf className="h-3.5 w-3.5" />
              Điểm Xanh
            </p>
            <p className="text-base font-bold">
              {Number(user?.green_points ?? 0).toLocaleString('vi-VN')}
            </p>
          </div>
        </div>

        {/* Nạp nhanh */}
        <div className="mt-4 flex gap-2">
          {[50000, 100000, 200000].map((amt) => (
            <button
              key={amt}
              type="button"
              disabled={topUpLoading}
              onClick={() => void handleInitTopUp(amt)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-white/20 py-2 text-xs font-semibold text-white transition hover:bg-white/30 disabled:opacity-50"
            >
              <PlusCircle className="h-3.5 w-3.5" />+{amt / 1000}k
            </button>
          ))}
        </div>

        {/* Nạp số tiền tùy chọn */}
        <form onSubmit={handleCustomTopUp} className="mt-3 flex gap-2">
          <input
            type="number"
            min={MIN_TOPUP}
            step={1000}
            required
            value={customAmount}
            onChange={(e) => setCustomAmount(e.target.value)}
            placeholder="Nhập số tiền (tối thiểu 10.000đ)"
            className="min-w-0 flex-1 rounded-xl border border-white/25 bg-white/15 px-3 py-2 text-xs text-white placeholder:text-emerald-100/80 focus:border-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={topUpLoading || !customAmount}
            className="shrink-0 rounded-xl bg-white px-4 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
          >
            {topUpLoading ? 'Đang tạo...' : 'Nạp tiền'}
          </button>
        </form>
      </section>

      {notice && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
            notice.type === 'ok'
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Lịch sử giao dịch */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 text-sm font-bold">Lịch sử giao dịch</h3>

        {loading ? (
          <p className="py-6 text-center text-xs text-slate-500">Đang tải giao dịch...</p>
        ) : transactions.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">Chưa có giao dịch nào.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {transactions.map((tx) => {
              const isPositive = Number(tx.amount) >= 0;
              return (
                <div key={tx.id} className="flex items-center justify-between gap-2 py-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isPositive
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                          : 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                      }`}
                    >
                      {isPositive ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-semibold">
                          {getTransactionLabel(tx, isPositive)}
                        </p>
                        {tx.status === 'PENDING' && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-400">
                            Chờ ngân hàng
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {new Date(tx.created_at).toLocaleString('vi-VN')}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-xs font-bold ${
                      isPositive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {isPositive ? '+' : '-'}
                    {Math.abs(Number(tx.amount)).toLocaleString('vi-VN')}đ
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Thanh toán VietQR + Sandbox Webhook */}
      {pendingTopUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            {/* Header Modal */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold">Chuyển khoản nhanh VietQR</h3>
                <p className="text-[11px] text-slate-500">
                  Quét mã bằng ứng dụng ngân hàng bất kỳ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingTopUp(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Nội dung Modal */}
            {paymentDone ? (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                  Nạp tiền thành công!
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  +{Number(pendingTopUp.amount).toLocaleString('vi-VN')}đ đã được cộng vào ví của
                  bạn.
                </p>
              </div>
            ) : (
              <div className="p-5">
                {/* Ảnh QR thật */}
                <div className="mx-auto flex w-fit flex-col items-center rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(pendingTopUp.qr_payload)}`}
                    alt="Mã QR nạp tiền"
                    width={184}
                    height={184}
                    className="h-46 w-46 rounded-lg"
                  />
                </div>

                {/* Thông tin chuyển khoản */}
                <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Số tiền nạp</span>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {Number(pendingTopUp.amount).toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Nội dung CK</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className="inline-flex items-center gap-1 font-mono font-bold text-slate-800 hover:text-emerald-600 dark:text-slate-100"
                    >
                      {pendingTopUp.payment_code}
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-slate-400" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Hiệu lực mã QR</span>
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-600 dark:text-amber-400">
                      <Clock className="h-3.5 w-3.5" />
                      {formatCountdown(countdown)}
                    </span>
                  </div>
                </div>

                {/* Trạng thái chờ Webhook */}
                <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                  <span>Đang chờ ngân hàng xác nhận giao dịch...</span>
                </div>

                {/* Thanh công cụ Sandbox dành cho Demo/Thuyết trình */}
                <div className="mt-5 border-t border-dashed border-slate-200 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={webhookLoading || countdown === 0}
                    onClick={() => void handleSimulateWebhook()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-2 text-[11px] font-medium text-slate-500 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400 dark:hover:border-emerald-800 dark:hover:text-emerald-400"
                  >
                    <Webhook className="h-3.5 w-3.5" />
                    {webhookLoading
                      ? 'Đang nhận Webhook từ ngân hàng...'
                      : '[Sandbox] Giả lập ngân hàng báo có (Webhook)'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}