'use client';

import { useCallback, useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { ArrowRight, CheckCircle2, PlusCircle, Truck } from 'lucide-react';
import { api } from '@/lib/api';

interface HubItem {
  id: string;
  name: string;
}

interface RedistributionOrder {
  id: string;
  from_hub_id: string;
  to_hub_id: string;
  from_hub?: { name: string };
  to_hub?: { name: string };
  vehicle_count?: number;
  vehicle_id?: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  created_at?: string;
}

export default function RedistributionPage() {
  const [hubs, setHubs] = useState<HubItem[]>([]);
  const [orders, setOrders] = useState<RedistributionOrder[]>([]);
  const [fromHubId, setFromHubId] = useState('');
  const [toHubId, setToHubId] = useState('');
  const [vehicleCount, setVehicleCount] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    const [hubsRes, ordersRes] = await Promise.all([
      api.get<HubItem[]>('/hubs'),
      api.get<RedistributionOrder[]>('/redistribution').catch(() => ({ data: [] })),
    ]);
    setHubs(hubsRes.data ?? []);
    setOrders(ordersRes.data ?? []);
    if (hubsRes.data?.length >= 2) {
      setFromHubId((prev) => prev || hubsRes.data[0].id);
      setToHubId((prev) => prev || hubsRes.data[1].id);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromHubId || !toHubId || fromHubId === toHubId) {
      setNotice({ type: 'err', text: 'Vui lòng chọn Hub nguồn và Hub đích khác nhau.' });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      await api.post('/redistribution', {
        from_hub_id: fromHubId,
        to_hub_id: toHubId,
        vehicle_count: Number(vehicleCount),
      });
      setNotice({ type: 'ok', text: 'Đã tạo lệnh điều chuyển xe thành công.' });
      await loadData();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string | string[] }>;
      const msg = axiosErr.response?.data?.message;
      setNotice({ type: 'err', text: Array.isArray(msg) ? msg[0] : msg || 'Không thể tạo lệnh.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async (orderId: string) => {
    try {
      await api.patch(`/redistribution/${orderId}/status`, { status: 'COMPLETED' });
      setNotice({ type: 'ok', text: `Đã hoàn tất lệnh điều chuyển #${orderId}.` });
      await loadData();
    } catch {
      setNotice({ type: 'err', text: 'Không thể cập nhật trạng thái lệnh.' });
    }
  };

  const hubName = (id: string, fallback?: string) =>
    fallback || hubs.find((h) => h.id === id)?.name || `Hub #${id}`;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Điều chuyển & Cân bằng đội xe</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Tạo lệnh điều phối xe từ Hub quá tải sang Hub thiếu xe
        </p>
      </div>

      {notice && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-medium ${
            notice.type === 'ok'
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Form tạo lệnh */}
      <form
        onSubmit={handleCreateOrder}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-4 md:items-end"
      >
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Hub nguồn (Quá tải)
          </label>
          <select
            value={fromHubId}
            onChange={(e) => setFromHubId(e.target.value)}
            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            {hubs.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Hub đích (Cần bổ sung)
          </label>
          <select
            value={toHubId}
            onChange={(e) => setToHubId(e.target.value)}
            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            {hubs.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Số lượng xe
          </label>
          <input
            type="number"
            min={1}
            max={20}
            value={vehicleCount}
            onChange={(e) => setVehicleCount(Number(e.target.value))}
            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
        >
          <PlusCircle className="h-4 w-4" />
          {submitting ? 'Đang tạo...' : 'Tạo lệnh điều chuyển'}
        </button>
      </form>

      {/* Danh sách lệnh */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
          <Truck className="h-4 w-4 text-emerald-600" />
          Danh sách lệnh điều chuyển ({orders.length})
        </h3>

        {orders.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">Chưa có lệnh điều chuyển nào.</p>
        ) : (
          <div className="space-y-2.5">
            {orders.map((o) => (
              <div
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                <div className="flex items-center gap-2 font-semibold">
                  <span>{hubName(o.from_hub_id, o.from_hub?.name)}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{hubName(o.to_hub_id, o.to_hub?.name)}</span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium dark:bg-slate-800">
                    {o.vehicle_count ?? 1} xe
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      o.status === 'COMPLETED'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                    }`}
                  >
                    {o.status}
                  </span>
                  {o.status !== 'COMPLETED' && o.status !== 'CANCELLED' && (
                    <button
                      type="button"
                      onClick={() => void handleComplete(o.id)}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Hoàn tất
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}