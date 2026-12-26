'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BatteryLow,
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  StepForward,
  ZapOff,
} from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import { formatOwnership, formatShortTime, formatStatus, useT } from '@/lib/i18n';
import { getSocket } from '@/lib/socket';
import { HubDetail, HubSummary, SimulatorStatus, VehicleItem } from '@/type';

export default function OperatorSimulatorPage() {
  const { lang } = useT();
  const isEn = lang === 'en';

  const [status, setStatus] = useState<SimulatorStatus | null>(null);
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [selectedHubId, setSelectedHubId] = useState('');
  const [hubDetail, setHubDetail] = useState<HubDetail | null>(null);
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);

  const [tickIntervalSec, setTickIntervalSec] = useState(5);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [randomFault, setRandomFault] = useState(false);

  const [injectVehicleId, setInjectVehicleId] = useState('');
  const [injectBatteryPct, setInjectBatteryPct] = useState(12);
  const [injectChargerId, setInjectChargerId] = useState('');

  const [logs, setLogs] = useState<Array<{ time: string; text: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [simRes, hubsRes, vehiclesRes] = await Promise.all([
        api.get<SimulatorStatus>('/simulator/status'),
        api.get<HubSummary[]>('/hubs'),
        api.get<VehicleItem[]>('/vehicles'),
      ]);
      setStatus(simRes.data);
      setTickIntervalSec(Math.max(1, Math.round(simRes.data.tick_interval_ms / 1000)));
      setSpeedMultiplier(simRes.data.speed_multiplier);
      setRandomFault(simRes.data.random_fault_enabled);
      setHubs(hubsRes.data);
      setVehicles(vehiclesRes.data);
      if (!selectedHubId && hubsRes.data[0]) setSelectedHubId(hubsRes.data[0].id);
      if (!injectVehicleId && vehiclesRes.data[0]) setInjectVehicleId(vehiclesRes.data[0].id);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load simulation status.' : 'Không thể tải trạng thái mô phỏng IoT.'));
    } finally {
      setLoading(false);
    }
  }, [selectedHubId, injectVehicleId, isEn]);

  useEffect(() => {
    void loadData();
    const socket = getSocket();
    const onTelemetry = (payload: {
      tick?: number;
      updates?: Array<{ vehicle_id: string; battery_pct: number; status: string }>;
    }) => {
      const count = payload.updates?.length ?? 0;
      const details = (payload.updates ?? [])
        .slice(0, 4)
        .map((u) => `#${u.vehicle_id} (${u.battery_pct}% · ${formatStatus(u.status, lang)})`)
        .join(', ');
      setLogs((prev) => [
        {
          time: formatShortTime(new Date().toISOString()),
          text: isEn
            ? `Cycle #${payload.tick ?? '?'} — Updated ${count} vehicles${details ? `: ${details}` : ''}`
            : `Chu kỳ #${payload.tick ?? '?'} — Cập nhật ${count} xe${details ? `: ${details}` : ''}`,
        },
        ...prev.slice(0, 19),
      ]);
    };
    socket.on('iot:telemetry', onTelemetry);
    return () => {
      socket.off('iot:telemetry', onTelemetry);
    };
  }, [loadData, isEn, lang]);

  useEffect(() => {
    if (!selectedHubId) return;
    api
      .get<HubDetail>(`/hubs/${selectedHubId}`)
      .then(({ data }) => {
        setHubDetail(data);
        const firstCharger = data.parking_slots.find((s) => s.charging_points)?.charging_points?.id ?? '';
        setInjectChargerId(firstCharger);
      })
      .catch(() => setHubDetail(null));
  }, [selectedHubId]);

  const updateConfig = async (patch: Partial<SimulatorStatus>) => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const { data } = await api.patch<SimulatorStatus>('/simulator/config', patch);
      setStatus(data);
      setNotice(isEn ? 'Simulation settings updated.' : 'Đã cập nhật cấu hình mô phỏng.');
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to update settings.' : 'Không thể cập nhật cấu hình mô phỏng.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualTick = async () => {
    setError('');
    setSubmitting(true);
    try {
      await api.post('/simulator/tick');
      setNotice(isEn ? 'Completed 1 simulation cycle.' : 'Đã chạy xong 1 chu kỳ mô phỏng.');
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to run cycle.' : 'Lỗi khi chạy chu kỳ mô phỏng.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleInjectBattery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!injectVehicleId) return;
    setError('');
    setSubmitting(true);
    try {
      const targetVehicle = vehicles.find((v) => v.id === injectVehicleId);
      await api.post('/simulator/inject/battery', {
        vehicle_id: injectVehicleId,
        battery_pct: Number(injectBatteryPct),
      });
      setNotice(
        isEn
          ? `Updated battery to ${injectBatteryPct}% for ${targetVehicle?.code ?? `#${injectVehicleId}`}.`
          : `Đã cập nhật mức pin ${injectBatteryPct}% cho xe ${targetVehicle?.code ?? `#${injectVehicleId}`}.`,
      );
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to update battery.' : 'Không thể cập nhật mức pin.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleInjectFault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!injectChargerId) return;
    setError('');
    setSubmitting(true);
    try {
      await api.post('/simulator/inject/charger-fault', {
        charger_id: injectChargerId,
      });
      setNotice(
        isEn
          ? `Simulated fault on charger #${injectChargerId}.`
          : `Đã kích hoạt trạng thái lỗi cho trụ sạc #${injectChargerId}.`,
      );
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to trigger charger fault.' : 'Không thể kích hoạt lỗi trụ sạc.'));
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

  const hubChargers = (hubDetail?.parking_slots ?? [])
    .filter((s) => s.charging_points)
    .map((s) => ({ slotCode: s.slot_code, ...s.charging_points! }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{isEn ? 'IoT Data Simulation' : 'Mô phỏng dữ liệu IoT'}</h1>
          <p className="text-xs text-slate-500">
            {isEn
              ? 'Simulate battery drain while riding, charging progress, and equipment faults on live operational data.'
              : 'Mô phỏng hao pin khi xe đang di chuyển, nạp pin khi đang sạc và giả lập sự cố trên dữ liệu vận hành.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void updateConfig({ is_running: !status?.is_running })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white ${
              status?.is_running ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {status?.is_running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {status?.is_running
              ? isEn
                ? 'Pause Simulation'
                : 'Tạm dừng mô phỏng'
              : isEn
                ? 'Start Simulation'
                : 'Bắt đầu mô phỏng'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleManualTick()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700"
          >
            <StepForward className="h-3.5 w-3.5" />
            {isEn ? 'Run 1 Cycle' : 'Chạy 1 chu kỳ'}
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

      {/* Cấu hình chu kỳ */}
      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-4">
        <div>
          <p className="text-xs text-slate-500">{isEn ? 'Status' : 'Trạng thái'}</p>
          <p className="mt-1 flex items-center gap-2 text-base font-bold">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                status?.is_running ? 'animate-pulse bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            {status?.is_running
              ? isEn
                ? `Running (Cycle #${status?.tick_count ?? 0})`
                : `Đang chạy (Chu kỳ #${status?.tick_count ?? 0})`
              : isEn
                ? `Stopped (Cycle #${status?.tick_count ?? 0})`
                : `Đang dừng (Chu kỳ #${status?.tick_count ?? 0})`}
          </p>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">
            {isEn ? 'Update Interval (sec)' : 'Chu kỳ cập nhật (giây)'}
          </label>
          <input
            type="number"
            min={1}
            max={60}
            step={1}
            value={tickIntervalSec}
            onChange={(e) => setTickIntervalSec(Math.max(1, Number(e.target.value)))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">
            {isEn ? `Speed Multiplier (x${speedMultiplier})` : `Hệ số tốc độ (x${speedMultiplier})`}
          </label>
          <input
            type="range"
            min={1}
            max={20}
            value={speedMultiplier}
            onChange={(e) => setSpeedMultiplier(Number(e.target.value))}
            className="w-full accent-emerald-600"
          />
        </div>
        <div className="flex flex-col justify-between gap-2">
          <label className="flex items-center gap-2 whitespace-nowrap text-xs">
            <input
              type="checkbox"
              checked={randomFault}
              onChange={(e) => setRandomFault(e.target.checked)}
              className="shrink-0 accent-rose-600"
            />
            <span>{isEn ? 'Random faults (0.5%/cycle)' : 'Lỗi ngẫu nhiên (0,5%/chu kỳ)'}</span>
          </label>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void updateConfig({
                tick_interval_ms: Math.round(Math.max(1, tickIntervalSec) * 1000),
                speed_multiplier: speedMultiplier,
                random_fault_enabled: randomFault,
              })
            }
            className="rounded-lg bg-slate-900 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-700"
          >
            {isEn ? 'Apply Settings' : 'Áp dụng cấu hình'}
          </button>
        </div>
      </div>

      {/* Điều chỉnh pin & giả lập lỗi trụ */}
      <div className="grid gap-6 md:grid-cols-2">
        <form
          onSubmit={handleInjectBattery}
          className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <h3 className="flex items-center gap-1.5 text-sm font-bold">
            <BatteryLow className="h-4 w-4 text-amber-600" />
            {isEn ? 'Set Battery Level Manually' : 'Đặt mức pin thủ công'}
          </h3>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {isEn ? 'Select vehicle' : 'Chọn xe'}
            </label>
            <select
              value={injectVehicleId}
              onChange={(e) => setInjectVehicleId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {vehicles.length === 0 ? (
                <option value="">{isEn ? 'No vehicles available' : 'Chưa có xe nào'}</option>
              ) : (
                vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} ({formatOwnership(v.ownership_type, lang)} · {formatStatus(v.status, lang)} ·{' '}
                    {isEn ? 'Battery' : 'Pin'} {v.battery_pct}%)
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {isEn ? 'Target battery level:' : 'Mức pin muốn đặt:'}{' '}
              <strong className="text-slate-900 tabular-nums dark:text-slate-100">{injectBatteryPct}%</strong>
            </label>
            <input
              type="range"
              min={0}
              max={100}
              value={injectBatteryPct}
              onChange={(e) => setInjectBatteryPct(Number(e.target.value))}
              className="w-full accent-amber-600"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !injectVehicleId}
            className="mt-auto w-full rounded-xl bg-amber-600 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {isEn ? 'Update Battery Level' : 'Cập nhật mức pin'}
          </button>
        </form>

        <form
          onSubmit={handleInjectFault}
          className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <h3 className="flex items-center gap-1.5 text-sm font-bold">
            <ZapOff className="h-4 w-4 text-rose-600" />
            {isEn ? 'Simulate Charger Fault' : 'Giả lập lỗi trụ sạc'}
          </h3>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {isEn ? 'Select hub' : 'Chọn Hub'}
            </label>
            <select
              value={selectedHubId}
              onChange={(e) => setSelectedHubId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {isEn ? 'Select charger' : 'Chọn trụ sạc'}
            </label>
            <select
              value={injectChargerId}
              onChange={(e) => setInjectChargerId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {hubChargers.length === 0 ? (
                <option value="">{isEn ? 'No chargers at this hub' : 'Hub này chưa có trụ sạc'}</option>
              ) : (
                hubChargers.map((c) => {
                  const kw = Number(c.power_kw).toLocaleString(isEn ? 'en-US' : 'vi-VN');
                  return (
                    <option key={c.id} value={c.id}>
                      {isEn ? 'Charger' : 'Trụ'} #{c.id} ({isEn ? 'Slot' : 'Ô'} {c.slotCode} · {kw} kW ·{' '}
                      {formatStatus(c.status, lang)})
                    </option>
                  );
                })
              )}
            </select>
          </div>
          <button
            type="submit"
            disabled={submitting || !injectChargerId}
            className="mt-auto w-full rounded-xl bg-rose-600 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {isEn ? 'Trigger Charger Fault' : 'Kích hoạt lỗi trụ'}
          </button>
        </form>
      </div>

      {/* Nhật ký mô phỏng trực tiếp */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold">
          <Activity className="h-4 w-4 text-emerald-600" />
          {isEn ? 'Live Simulation Log' : 'Nhật ký mô phỏng trực tiếp'}
        </h3>
        {logs.length === 0 ? (
          <p className="py-4 text-xs text-slate-500">
            {isEn
              ? 'No simulation data yet. Click "Start Simulation" or "Run 1 Cycle".'
              : 'Chưa có dữ liệu mô phỏng. Hãy nhấn "Bắt đầu mô phỏng" hoặc "Chạy 1 chu kỳ".'}
          </p>
        ) : (
          <div className="max-h-56 space-y-1 overflow-y-auto font-mono text-[11px]">
            {logs.map((l, i) => (
              <div key={i} className="rounded bg-slate-50 px-2.5 py-1 dark:bg-slate-800">
                <span className="text-emerald-600">[{l.time}]</span> {l.text}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
