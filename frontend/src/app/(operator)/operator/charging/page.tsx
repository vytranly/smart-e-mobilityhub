'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BatteryCharging,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  StopCircle,
  X,
  Zap,
} from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import {
  formatOwnership,
  formatShortTime,
  formatStatus,
  formatVehicleType,
  useT,
} from '@/lib/i18n';
import { getSocket } from '@/lib/socket';
import { ChargingSessionItem, HubSummary, VehicleItem } from '@/type';

export default function OperatorChargingPage() {
  const { lang } = useT();
  const isEn = lang === 'en';

  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [selectedHubId, setSelectedHubId] = useState('');
  const [queue, setQueue] = useState<ChargingSessionItem[]>([]);
  const [availSharedVehicles, setAvailSharedVehicles] = useState<VehicleItem[]>([]);
  const [vehicleIdToEnqueue, setVehicleIdToEnqueue] = useState('');
  const [pendingStopSession, setPendingStopSession] = useState<ChargingSessionItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadHubs = useCallback(async () => {
    try {
      const { data } = await api.get<HubSummary[]>('/hubs');
      setHubs(data);
      if (!selectedHubId && data[0]) setSelectedHubId(data[0].id);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load hubs.' : 'Không thể tải danh sách Hub.'));
    } finally {
      setLoading(false);
    }
  }, [selectedHubId, isEn]);

  const loadHubCharging = useCallback(
    async (hubId: string) => {
      if (!hubId) return;
      try {
        const [queueRes, vehiclesRes] = await Promise.all([
          api.get<ChargingSessionItem[]>(`/charging/hubs/${hubId}/queue`),
          api.get<VehicleItem[]>('/vehicles', { params: { hub_id: hubId, status: 'AVAILABLE' } }),
        ]);
        setQueue(queueRes.data);
        const shared = vehiclesRes.data.filter((v) => v.ownership_type === 'SHARED' && v.battery_pct < 90);
        setAvailSharedVehicles(shared);
        if (!vehicleIdToEnqueue && shared[0]) setVehicleIdToEnqueue(shared[0].id);
      } catch (err) {
        setError(getErrorMessage(err, isEn ? 'Failed to load charging queue.' : 'Không thể tải hàng đợi sạc.'));
      }
    },
    [vehicleIdToEnqueue, isEn],
  );

  useEffect(() => {
    void loadHubs();
  }, [loadHubs]);

  useEffect(() => {
    if (selectedHubId) void loadHubCharging(selectedHubId);
  }, [selectedHubId, loadHubCharging]);

  useEffect(() => {
    const socket = getSocket();
    const onRefresh = () => {
      if (selectedHubId) void loadHubCharging(selectedHubId);
    };
    socket.on('charging:queue_updated', onRefresh);
    socket.on('charging:started', onRefresh);
    socket.on('charging:completed', onRefresh);
    return () => {
      socket.off('charging:queue_updated', onRefresh);
      socket.off('charging:started', onRefresh);
      socket.off('charging:completed', onRefresh);
    };
  }, [selectedHubId, loadHubCharging]);

  const handleDispatch = async () => {
    if (!selectedHubId) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.post(`/charging/hubs/${selectedHubId}/dispatch`);
      setNotice(
        isEn
          ? 'Smart charging dispatch triggered for this hub.'
          : 'Đã điều phối trụ sạc thông minh cho Hub.',
      );
      await loadHubCharging(selectedHubId);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Dispatch failed.' : 'Không thể điều phối sạc.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnqueueShared = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHubId || !vehicleIdToEnqueue) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.post('/charging/requests', {
        hub_id: selectedHubId,
        vehicle_id: vehicleIdToEnqueue,
      });
      setNotice(
        isEn
          ? 'Added shared vehicle to the charging queue.'
          : 'Đã đưa xe dùng chung vào hàng đợi sạc.',
      );
      setVehicleIdToEnqueue('');
      await loadHubCharging(selectedHubId);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to enqueue vehicle.' : 'Không thể xếp hàng sạc xe này.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmStop = async () => {
    if (!pendingStopSession) return;
    setError('');
    setSubmitting(true);
    try {
      await api.patch(`/charging/requests/${pendingStopSession.id}/cancel`);
      setNotice(
        isEn
          ? `Stopped charging session for ${pendingStopSession.vehicles?.code ?? `#${pendingStopSession.vehicle_id}`}.`
          : `Đã dừng phiên sạc của xe ${pendingStopSession.vehicles?.code ?? `#${pendingStopSession.vehicle_id}`}.`,
      );
      setPendingStopSession(null);
      if (selectedHubId) await loadHubCharging(selectedHubId);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to stop session.' : 'Không thể dừng phiên sạc.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{isEn ? 'Smart Charging Dispatch' : 'Điều phối sạc thông minh'}</h1>
          <p className="text-xs text-slate-500">
            {isEn
              ? 'Auto-dispatches every 30 seconds · Lowers target charge to 80% when more than 5 vehicles are waiting.'
              : 'Tự động điều phối mỗi 30 giây · Giảm mức sạc mục tiêu xuống 80% khi có trên 5 xe chờ.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={submitting || !selectedHubId}
            onClick={() => void handleDispatch()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            {isEn ? 'Dispatch Now' : 'Điều phối ngay'}
          </button>
          <button
            type="button"
            onClick={() => selectedHubId && void loadHubCharging(selectedHubId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {isEn ? 'Refresh' : 'Làm mới'}
          </button>
        </div>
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

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <label className="mb-1.5 block text-xs font-semibold">
            {isEn ? 'Select Hub to Monitor' : 'Chọn Hub giám sát'}
          </label>
          <select
            value={selectedHubId}
            onChange={(e) => setSelectedHubId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            {hubs.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} ({isEn ? 'Free chargers' : 'Trụ trống'}: {h.stats?.available_chargers ?? 0})
              </option>
            ))}
          </select>
        </div>

        <form
          onSubmit={handleEnqueueShared}
          className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <label className="text-xs font-semibold">
            {isEn
              ? 'Queue shared vehicle (battery < 90%)'
              : 'Đưa xe dùng chung (pin dưới 90%) vào hàng đợi sạc'}
          </label>
          <div className="flex gap-2">
            <select
              value={vehicleIdToEnqueue}
              onChange={(e) => setVehicleIdToEnqueue(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">
                {isEn
                  ? `Select shared vehicle (${availSharedVehicles.length})`
                  : `Chọn xe dùng chung (${availSharedVehicles.length})`}
              </option>
              {availSharedVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.code} ({formatVehicleType(v.vehicle_type, lang)} · {isEn ? 'Battery' : 'Pin'} {v.battery_pct}%)
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={submitting || !vehicleIdToEnqueue}
              className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {isEn ? 'Queue' : 'Xếp hàng'}
            </button>
          </div>
        </form>
      </div>

      {/* Bảng hàng đợi */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold">
          <BatteryCharging className="h-4 w-4 text-emerald-600" />
          {isEn ? 'Charging & Waiting List' : 'Danh sách đang sạc & chờ sạc'} ({queue.length})
        </h2>
        {queue.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            {isEn ? 'Charging queue at this hub is empty.' : 'Hàng đợi sạc tại Hub này đang trống.'}
          </p>
        ) : (
          <div className="space-y-2">
            {queue.map((s, idx) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-xs dark:bg-slate-800"
              >
                <div>
                  <p className="font-bold">
                    #{idx + 1} · {s.vehicles?.code ?? `#${s.vehicle_id}`}{' '}
                    <span className="font-normal text-slate-500">
                      ({formatOwnership(s.vehicles?.ownership_type ?? 'SHARED', lang)})
                    </span>
                    {s.is_vip ? ' · VIP' : ''}
                    {(s.bonus_priority ?? 0) > 0
                      ? isEn
                        ? ` (+${s.bonus_priority} recovery)`
                        : ` (+${s.bonus_priority} bù sự cố)`
                      : ''}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {isEn ? 'Battery' : 'Pin'}: {s.vehicles?.battery_pct ?? s.start_battery_pct}% →{' '}
                    {s.target_battery_pct}% · {isEn ? 'Charger' : 'Trụ'}:{' '}
                    {s.charging_point_id ? `#${s.charging_point_id}` : isEn ? 'Waiting' : 'Chờ gán'} ·{' '}
                    {isEn ? 'Requested at' : 'Yêu cầu lúc'} {formatShortTime(s.requested_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-lg bg-slate-200 px-2.5 py-1 text-[11px] font-semibold dark:bg-slate-700">
                    {isEn ? 'Priority' : 'Ưu tiên'}: {Math.round(Number(s.priority_score))}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      s.status === 'CHARGING'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {formatStatus(s.status, lang)}
                  </span>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setPendingStopSession(s)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2.5 py-1 font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-950/40"
                  >
                    <StopCircle className="h-3.5 w-3.5" />
                    {isEn ? 'Stop Charging' : 'Dừng sạc'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Popup xác nhận dừng sạc */}
      {pendingStopSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-rose-600">
                {isEn ? 'Confirm Stop Charging' : 'Xác nhận dừng phiên sạc'}
              </h3>
              <button
                type="button"
                onClick={() => setPendingStopSession(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300">
              {isEn
                ? `Stop charging for vehicle ${pendingStopSession.vehicles?.code ?? `#${pendingStopSession.vehicle_id}`}? If this is a private vehicle, any unused prepaid amount will be refunded automatically.`
                : `Bạn có chắc muốn ngắt phiên sạc của xe ${pendingStopSession.vehicles?.code ?? `#${pendingStopSession.vehicle_id}`}? Với xe cá nhân, hệ thống sẽ tự động hoàn lại phần tiền chưa sạc.`}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPendingStopSession(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                {isEn ? 'Cancel' : 'Hủy'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmStop()}
                className="flex-1 rounded-xl bg-rose-600 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {isEn ? 'Stop Charging' : 'Xác nhận dừng sạc'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
