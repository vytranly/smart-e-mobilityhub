'use client';

import { useCallback, useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { Bike, CheckCircle2, Clock, Play, Square } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';
import { HubSummary, ReservationItem, TripItem } from '@/type';

export default function StudentTripsPage() {
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [returnHubId, setReturnHubId] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    const [resR, tripR, hubR] = await Promise.all([
      api.get<ReservationItem[]>('/reservations/me'),
      api.get<TripItem[]>('/trips/me'),
      api.get<HubSummary[]>('/hubs'),
    ]);
    setReservations(resR.data);
    setTrips(tripR.data);
    setHubs(hubR.data);
    setReturnHubId((prev) => prev || hubR.data[0]?.id || '');
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleStartFromReservation = async (resId: string) => {
    setBusyId(resId);
    setNotice('');
    try {
      await api.post('/trips/start', { reservation_id: resId });
      setNotice('Đã mở khóa xe! Chúc bạn có chuyến đi an toàn.');
      await loadData();
    } catch (err) {
      const msg = (err as AxiosError<{ message?: string }>).response?.data?.message;
      setNotice(msg || 'Không thể bắt đầu chuyến đi.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelReservation = async (resId: string) => {
    setBusyId(resId);
    await api.patch(`/reservations/${resId}/cancel`);
    await loadData();
    setBusyId(null);
  };

  const handleEndTrip = async (tripId: string) => {
    if (!returnHubId) return;
    setBusyId(tripId);
    setNotice('');
    try {
      const { data } = await api.post(`/trips/${tripId}/end`, { end_hub_id: returnHubId });
      setNotice(
        `Đã trả xe! Cước phí: ${Number(data.total_cost).toLocaleString('vi-VN')}đ • +${data.earned_green_points} Điểm Xanh`,
      );
      await Promise.all([loadData(), fetchMe()]);
    } catch (err) {
      const msg = (err as AxiosError<{ message?: string }>).response?.data?.message;
      setNotice(msg || 'Không thể kết thúc chuyến đi.');
    } finally {
      setBusyId(null);
    }
  };

  const activeReservations = reservations.filter((r) => r.status === 'CONFIRMED');
  const ongoingTrip = trips.find((t) => t.status === 'ONGOING');
  const pastTrips = trips.filter((t) => t.status === 'COMPLETED');

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold">Chuyến đi của tôi</h2>

      {notice && (
        <div className="rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
          {notice}
        </div>
      )}

      {/* Chuyến đi đang chạy */}
      {ongoingTrip && (
        <section className="rounded-2xl border-2 border-emerald-500 bg-white p-4 shadow-sm dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-400">
              <Bike className="h-3.5 w-3.5" /> Đang di chuyển
            </span>
            <span className="text-xs text-slate-500">
              Bắt đầu: {new Date(ongoingTrip.start_time).toLocaleTimeString('vi-VN')}
            </span>
          </div>

          <p className="mt-2 text-base font-bold">
            Xe #{ongoingTrip.vehicles?.code ?? ongoingTrip.vehicle_id}
          </p>

          <div className="mt-3 space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Chọn Hub trả xe
            </label>
            <select
              value={returnHubId}
              onChange={(e) => setReturnHubId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({Math.round(h.occupancy_pct)}% lấp đầy)
                </option>
              ))}
            </select>

            <button
              disabled={busyId === ongoingTrip.id}
              onClick={() => handleEndTrip(ongoingTrip.id)}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-rose-600 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
            >
              <Square className="h-4 w-4" />
              {busyId === ongoingTrip.id ? 'Đang thanh toán...' : 'Trả xe & Kết thúc chuyến'}
            </button>
          </div>
        </section>
      )}

      {/* Đơn đặt trước đang giữ chỗ */}
      {activeReservations.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Đang giữ chỗ (15 phút)</h3>
          {activeReservations.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-amber-300 bg-white p-4 dark:border-amber-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-amber-600">Đơn #{r.id}</span>
                <span className="flex items-center gap-1 text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  Hết hạn: {new Date(r.expires_at).toLocaleTimeString('vi-VN')}
                </span>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  disabled={busyId === r.id}
                  onClick={() => handleStartFromReservation(r.id)}
                  className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Play className="h-4 w-4" /> Mở khóa & Đi ngay
                </button>
                <button
                  disabled={busyId === r.id}
                  onClick={() => handleCancelReservation(r.id)}
                  className="min-h-11 rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Lịch sử chuyến đi */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Lịch sử ({pastTrips.length})
        </h3>
        {pastTrips.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">Chưa có chuyến đi nào hoàn tất.</p>
        ) : (
          pastTrips.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <div>
                  <p className="text-sm font-semibold">Xe #{t.vehicles?.code ?? t.vehicle_id}</p>
                  <p className="text-[11px] text-slate-500">
                    {new Date(t.start_time).toLocaleString('vi-VN')}
                  </p>
                </div>
              </div>
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                Hoàn tất
              </span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}