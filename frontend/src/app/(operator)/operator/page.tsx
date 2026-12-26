'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  BatteryCharging,
  Bike,
  Building2,
  Camera,
  CheckCircle2,
  Loader2,
  Navigation,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, getErrorMessage } from '@/lib/api';
import { formatHubHealth, formatHubType, formatShortTime, useT } from '@/lib/i18n';
import { getSocket } from '@/lib/socket';
import { OperationsDashboard, TelemetryLogItem } from '@/type';

export default function OperatorDashboardPage() {
  const { lang } = useT();
  const isEn = lang === 'en';

  const [dashboard, setDashboard] = useState<OperationsDashboard | null>(null);
  const [selectedHubId, setSelectedHubId] = useState('');
  const [telemetry, setTelemetry] = useState<TelemetryLogItem[]>([]);
  const [liveAlerts, setLiveAlerts] = useState<Array<{ type: string; message: string; time: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [snapshotting, setSnapshotting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const { data } = await api.get<OperationsDashboard>('/operations/dashboard');
      setDashboard(data);
      if (!selectedHubId && data.hubs[0]) {
        setSelectedHubId(data.hubs[0].hub_id);
      }
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load operations dashboard.' : 'Không thể tải dữ liệu tổng quan vận hành.'));
    } finally {
      setLoading(false);
    }
  }, [selectedHubId, isEn]);

  const loadTelemetry = useCallback(async (hubId: string) => {
    if (!hubId) return;
    try {
      const { data } = await api.get<TelemetryLogItem[]>(`/operations/hubs/${hubId}/telemetry`, {
        params: { limit: 24 },
      });
      setTelemetry([...data].reverse());
    } catch {
      setTelemetry([]);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const socket = getSocket();
    const onRefresh = () => void loadDashboard();
    const onAlert = (payload: { type?: string; message?: string }) => {
      setLiveAlerts((prev) => [
        {
          type: payload.type ?? 'ALERT',
          message: payload.message ?? (isEn ? 'New system alert' : 'Phát sinh cảnh báo vận hành mới'),
          time: formatShortTime(new Date().toISOString()),
        },
        ...prev.slice(0, 9),
      ]);
      void loadDashboard();
    };

    socket.on('hub:updated', onRefresh);
    socket.on('incident:updated', onRefresh);
    socket.on('redistribution:updated', onRefresh);
    socket.on('operator:alert', onAlert);
    return () => {
      socket.off('hub:updated', onRefresh);
      socket.off('incident:updated', onRefresh);
      socket.off('redistribution:updated', onRefresh);
      socket.off('operator:alert', onAlert);
    };
  }, [loadDashboard, isEn]);

  useEffect(() => {
    if (selectedHubId) void loadTelemetry(selectedHubId);
  }, [selectedHubId, loadTelemetry]);

  const handleManualSnapshot = async () => {
    setError('');
    setNotice('');
    setSnapshotting(true);
    try {
      await api.post('/operations/telemetry/snapshot');
      setNotice(
        isEn
          ? 'Saved current operational snapshot for all active hubs.'
          : 'Đã lưu bản ghi dữ liệu vận hành hiện tại cho toàn bộ trạm đang hoạt động.',
      );
      await loadDashboard();
      if (selectedHubId) await loadTelemetry(selectedHubId);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to save snapshot.' : 'Không thể lưu bản ghi dữ liệu.'));
    } finally {
      setSnapshotting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  const summary = dashboard?.summary;
  const activeHubsCount = (dashboard?.hubs ?? []).filter((h) => h.status === 'ACTIVE').length;
  const totalChargingQueue = (dashboard?.hubs ?? []).reduce(
    (sum, h) => sum + (h.charging_queue_len ?? 0),
    0,
  );
  const utilizationPct =
    summary && summary.total_vehicles > 0
      ? Math.round((summary.vehicles_in_use / summary.total_vehicles) * 100)
      : 0;
  const chartData = telemetry.map((t) => ({
    time: formatShortTime(t.recorded_at),
    occupancy: Math.round(Number(t.occupancy_pct)),
    vehicles: t.available_vehicles,
    queue: t.charging_queue_len,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{isEn ? 'Operations Overview' : 'Tổng quan vận hành'}</h1>
          <p className="text-xs text-slate-500">
            {isEn ? 'Updated at:' : 'Cập nhật lúc:'}{' '}
            {dashboard ? formatShortTime(dashboard.generated_at) : '--'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={snapshotting}
            onClick={() => void handleManualSnapshot()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Camera className="h-3.5 w-3.5" />
            {snapshotting
              ? isEn
                ? 'Saving...'
                : 'Đang lưu...'
              : isEn
                ? 'Save Current Record'
                : 'Lưu bản ghi hiện tại'}
          </button>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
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

      {/* KPI Cards */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{isEn ? 'Total Hubs' : 'Tổng số Hub'}</span>
              <Building2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{summary.total_hubs}</p>
            <p className="text-[11px] text-slate-500">
              {isEn ? `Active: ${activeHubsCount}` : `Đang hoạt động: ${activeHubsCount}`}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{isEn ? 'Available Vehicles' : 'Xe sẵn sàng'}</span>
              <Bike className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-600">{summary.vehicles_available}</p>
            <p className="text-[11px] text-slate-500">
              {isEn
                ? `Total: ${summary.total_vehicles} · Maint: ${summary.vehicles_maintenance}`
                : `Tổng: ${summary.total_vehicles} · Bảo trì: ${summary.vehicles_maintenance}`}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{isEn ? 'In Use' : 'Đang di chuyển'}</span>
              <Navigation className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-blue-600">{summary.vehicles_in_use}</p>
            <p className="text-[11px] text-slate-500">
              {isEn
                ? `Active trips · ${utilizationPct}% fleet`
                : `Chuyến đang chạy · ${utilizationPct}% đội xe`}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{isEn ? 'Charging' : 'Đang sạc'}</span>
              <BatteryCharging className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-amber-600">{summary.vehicles_charging}</p>
            <p className="text-[11px] text-slate-500">
              {isEn ? `Queued: ${totalChargingQueue}` : `Chờ sạc: ${totalChargingQueue}`}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{isEn ? 'Unresolved Issues' : 'Sự cố chưa xử lý'}</span>
              <ShieldAlert className="h-4 w-4 text-rose-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-rose-600">{summary.open_incidents}</p>
            <p className="text-[11px] text-slate-500">
              {isEn ? `Alerts: ${dashboard?.alerts.length ?? 0}` : `Cảnh báo: ${dashboard?.alerts.length ?? 0}`}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{isEn ? 'Redistributions' : 'Lệnh điều chuyển'}</span>
              <ArrowLeftRight className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold">{summary.active_redistributions}</p>
            <p className="text-[11px] text-slate-500">{isEn ? 'In progress' : 'Đang thực hiện'}</p>
          </div>
        </div>
      )}

      {/* Biểu đồ 2 trục tung (trái: số lượng xe/hàng đợi · phải: % lấp đầy 0–100%) + Cảnh báo */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold">
              <Activity className="h-4 w-4 text-emerald-600" />
              {isEn ? 'Hub Activity Trends' : 'Biến động vận hành theo Hub'}
            </h2>
            <select
              value={selectedHubId}
              onChange={(e) => setSelectedHubId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {(dashboard?.hubs ?? []).map((h) => (
                <option key={h.hub_id} value={h.hub_id}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>

          {chartData.length === 0 ? (
            <div className="flex h-60 flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <p>{isEn ? 'No historical records for this hub yet.' : 'Chưa có bản ghi lịch sử cho Hub này.'}</p>
              <button
                type="button"
                onClick={() => void handleManualSnapshot()}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white"
              >
                {isEn ? 'Save record now' : 'Lưu bản ghi ngay'}
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="occupancy"
                    name={isEn ? 'Occupancy (%)' : 'Lấp đầy (%)'}
                    stroke="#e11d48"
                    strokeWidth={2}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="vehicles"
                    name={isEn ? 'Available Vehicles' : 'Xe sẵn sàng'}
                    stroke="#059669"
                    strokeWidth={2}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="queue"
                    name={isEn ? 'Charging Queue' : 'Hàng đợi sạc'}
                    stroke="#d97706"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Cảnh báo hiện tại */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            {isEn ? 'Active Alerts' : 'Cảnh báo hiện tại'} ({(dashboard?.alerts.length ?? 0) + liveAlerts.length})
          </h2>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {liveAlerts.map((a, idx) => (
              <div
                key={`live-${idx}`}
                className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
              >
                <p className="font-bold">
                  {formatHubHealth(a.type, lang)} <span className="font-normal opacity-75">· {a.time}</span>
                </p>
                <p className="mt-0.5">{a.message}</p>
              </div>
            ))}
            {(dashboard?.alerts ?? []).map((a, idx) => (
              <div
                key={`db-${idx}`}
                className={`rounded-xl border p-2.5 text-xs ${
                  a.severity === 'HIGH'
                    ? 'border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
                    : 'border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                }`}
              >
                <p className="font-bold">
                  {formatHubHealth(a.type, lang)} · {a.hub_name}
                </p>
                <p className="mt-0.5">{a.message}</p>
              </div>
            ))}
            {(dashboard?.alerts.length ?? 0) === 0 && liveAlerts.length === 0 && (
              <p className="py-8 text-center text-xs text-slate-500">
                {isEn ? 'All hubs are operating smoothly.' : 'Toàn mạng lưới đang hoạt động ổn định.'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Bảng trạng thái từng Hub */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
            <tr>
              <th className="px-4 py-3">Hub</th>
              <th className="px-4 py-3">{isEn ? 'Status' : 'Trạng thái'}</th>
              <th className="px-4 py-3 text-right">{isEn ? 'Occupancy' : 'Lấp đầy'}</th>
              <th className="px-4 py-3 text-right">{isEn ? 'Available / Total' : 'Xe sẵn sàng / Tổng'}</th>
              <th className="px-4 py-3 text-right">{isEn ? 'Chargers Free / Total' : 'Trụ trống / Tổng'}</th>
              <th className="px-4 py-3 text-right">{isEn ? 'Charge Queue' : 'Chờ sạc'}</th>
              <th className="px-4 py-3 text-right">{isEn ? 'Avg Battery' : 'Pin TB'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(dashboard?.hubs ?? []).map((h) => (
              <tr
                key={h.hub_id}
                onClick={() => setSelectedHubId(h.hub_id)}
                title={
                  isEn
                    ? 'Click to view activity trend chart for this hub'
                    : 'Bấm để xem biểu đồ biến động của trạm này'
                }
                className={`cursor-pointer transition-colors hover:bg-emerald-50/40 dark:hover:bg-slate-800/70 ${
                  selectedHubId === h.hub_id
                    ? 'bg-emerald-50/70 ring-1 ring-inset ring-emerald-200/70 dark:bg-emerald-950/30 dark:ring-emerald-900/60'
                    : ''
                }`}
              >
                <td className="px-4 py-3 font-bold">
                  {h.name}
                  <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {formatHubType(h.hub_type, lang)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      h.health_status === 'NORMAL'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : h.health_status === 'OVERLOADED'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {formatHubHealth(h.health_status, lang)}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">
                  {Math.round(h.occupancy_pct)}%
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {h.available_vehicles} / {h.total_vehicles}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {h.available_chargers} / {h.total_chargers}{' '}
                  {h.faulty_chargers > 0 && (
                    <span className="font-bold text-rose-600">
                      ({h.faulty_chargers} {isEn ? 'fault' : 'lỗi'})
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{h.charging_queue_len}</td>
                <td className="px-4 py-3 text-right tabular-nums">{Math.round(h.avg_battery_pct)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
