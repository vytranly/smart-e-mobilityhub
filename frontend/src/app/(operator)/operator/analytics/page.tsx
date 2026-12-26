'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  Info,
  Loader2,
  Moon,
  RefreshCw,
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
import { formatShortTime, useT } from '@/lib/i18n';
import { AnalyticsSummary, ForecastItem, HeatmapResponse, HubSummary } from '@/type';

function getHeatColor(count: number, max: number): string {
  if (count <= 0 || max <= 0) return 'bg-slate-100 text-slate-400 dark:bg-slate-800/60 dark:text-slate-600';
  const ratio = count / max;
  if (ratio >= 0.75) return 'bg-rose-600 text-white font-bold';
  if (ratio >= 0.5) return 'bg-amber-500 text-white font-semibold';
  if (ratio >= 0.25) return 'bg-emerald-500 text-white';
  return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300';
}

export default function OperatorAnalyticsPage() {
  const { lang } = useT();
  const isEn = lang === 'en';

  const [metric, setMetric] = useState<'departures' | 'arrivals' | 'charging'>('departures');
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [selectedHubId, setSelectedHubId] = useState('');
  const [forecasts, setForecasts] = useState<ForecastItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAnalytics = useCallback(async () => {
    try {
      const [sumRes, heatRes, hubsRes] = await Promise.all([
        api.get<AnalyticsSummary>('/analytics/summary', { params: { days: 28 } }),
        api.get<HeatmapResponse>('/analytics/heatmap', { params: { metric } }),
        api.get<HubSummary[]>('/hubs'),
      ]);
      setSummary(sumRes.data);
      setHeatmap(heatRes.data);
      setHubs(hubsRes.data);
      if (!selectedHubId && hubsRes.data[0]) setSelectedHubId(hubsRes.data[0].id);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load analytics.' : 'Không thể tải dữ liệu phân tích nhu cầu.'));
    } finally {
      setLoading(false);
    }
  }, [metric, selectedHubId, isEn]);

  const loadForecasts = useCallback(async (hubId: string) => {
    if (!hubId) return;
    try {
      const { data } = await api.get<ForecastItem[]>('/analytics/forecasts', {
        params: { hub_id: hubId, hours: 24 },
      });
      setForecasts(data);
    } catch {
      setForecasts([]);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (selectedHubId) void loadForecasts(selectedHubId);
  }, [selectedHubId, loadForecasts]);

  const handleGenerate = async () => {
    setError('');
    setNotice('');
    setGenerating(true);
    try {
      await api.post('/analytics/forecasts/generate', null, { params: { hours: 24 } });
      setNotice(
        isEn
          ? 'Updated 24-hour demand forecast from the past 4 weeks.'
          : 'Đã cập nhật dự báo nhu cầu 24 giờ tới từ dữ liệu 4 tuần gần nhất.',
      );
      if (selectedHubId) await loadForecasts(selectedHubId);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to update forecast.' : 'Không thể cập nhật dự báo.'));
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  const depKey = isEn ? 'Rentals' : 'Lượt thuê';
  const arrKey = isEn ? 'Returns' : 'Lượt trả';
  const chgKey = isEn ? 'Charging' : 'Nhu cầu sạc';

  const metricUnitLabel =
    metric === 'departures'
      ? isEn
        ? 'rentals'
        : 'lượt thuê'
      : metric === 'arrivals'
        ? isEn
          ? 'returns'
          : 'lượt trả'
        : isEn
          ? 'charging sessions'
          : 'lượt sạc';

  const forecastChartData = forecasts.map((f) => ({
    slot: formatShortTime(f.forecast_slot),
    [depKey]: f.predicted_departures,
    [arrKey]: f.predicted_arrivals,
    [chgKey]: f.predicted_charge_demand,
  }));

  const peakStart = summary ? String(summary.peak_hour_vn).padStart(2, '0') : '07';
  const peakEnd = summary ? String((summary.peak_hour_vn + 1) % 24).padStart(2, '0') : '08';
  const formattedOffPeakPct = summary
    ? Number(summary.off_peak_charge_ratio_pct).toLocaleString(isEn ? 'en-US' : 'vi-VN', {
        maximumFractionDigits: 1,
      })
    : '0';
  const offPeakRatio = Number(summary?.off_peak_charge_ratio_pct ?? 0);
  const offPeakSessions = summary
    ? Math.round((offPeakRatio / 100) * summary.total_charging_sessions)
    : 0;
  const offPeakColorClass =
    offPeakRatio >= 30
      ? 'text-emerald-600'
      : offPeakRatio >= 15
        ? 'text-sky-600'
        : 'text-amber-600';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">
            {isEn ? 'Demand Analytics & Forecasting' : 'Phân tích & Dự báo nhu cầu'}
          </h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
            <span>
              {isEn
                ? 'Track hourly usage density and 24-hour demand forecasts from the past 4 weeks.'
                : 'Theo dõi mật độ sử dụng theo khung giờ và dự báo nhu cầu 24 giờ tới từ dữ liệu 4 tuần gần nhất.'}
            </span>
            <span className="group relative inline-flex">
              <button
                type="button"
                aria-label={isEn ? 'Forecast method details' : 'Chi tiết phương pháp dự báo'}
                className="inline-flex cursor-help text-slate-400 hover:text-emerald-600 focus:outline-none"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
              <span className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 hidden w-72 -translate-x-1/2 rounded-xl border border-slate-200 bg-slate-900 px-3 py-2 text-[11px] leading-relaxed text-white shadow-lg group-hover:block group-focus-within:block dark:border-slate-700">
                {isEn
                  ? 'Forecast method: 4-week weighted moving average by day-of-week & hour (weights 0.4 / 0.3 / 0.2 / 0.1).'
                  : 'Phương pháp dự báo: trung bình trượt có trọng số 4 tuần cùng thứ & khung giờ (trọng số 0,4 / 0,3 / 0,2 / 0,1).'}
              </span>
            </span>
          </p>
        </div>
        <button
          type="button"
          disabled={generating}
          onClick={() => void handleGenerate()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
          {generating
            ? isEn
              ? 'Updating...'
              : 'Đang cập nhật...'
            : isEn
              ? 'Update Forecast'
              : 'Cập nhật dự báo'}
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

      {/* Summary KPIs */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <BarChart3 className="h-4 w-4 text-emerald-600" />
              {isEn ? `Total Trips (${summary.period_days}d)` : `Tổng chuyến (${summary.period_days} ngày)`}
            </p>
            <p className="mt-1.5 text-2xl font-bold">{summary.total_trips}</p>
            <p className="text-[11px] text-slate-500">
              {isEn ? 'Charging sessions' : 'Phiên sạc'}: {summary.total_charging_sessions}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="h-4 w-4 text-rose-600" />
              {isEn ? 'Peak Hour Window' : 'Khung giờ cao điểm'}
            </p>
            <p className="mt-1.5 text-2xl font-bold">
              {peakStart}:00 – {peakEnd}:00
            </p>
            <p className="text-[11px] text-slate-500">
              {summary.peak_hour_trips} {isEn ? 'rentals' : 'lượt thuê'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Flame className="h-4 w-4 text-amber-500" />
              {isEn ? 'Top Hub by Rentals' : 'Hub nhiều lượt nhất'}
            </p>
            <p className="mt-1.5 truncate text-base font-bold">
              {summary.busiest_hub?.hub_name ?? '--'}
            </p>
            <p className="text-[11px] text-slate-500">
              {summary.busiest_hub?.total ?? 0} {isEn ? 'rentals' : 'lượt thuê'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Moon className="h-4 w-4 text-sky-600" />
              {isEn ? 'Off-Peak Charging' : 'Sạc giờ thấp điểm'}
            </p>
            <p className={`mt-1.5 text-2xl font-bold tabular-nums ${offPeakColorClass}`}>
              {formattedOffPeakPct}%
            </p>
            <p className="text-[11px] tabular-nums text-slate-500">
              {summary.total_charging_sessions > 0
                ? isEn
                  ? `22:00 – 06:00 · ${offPeakSessions}/${summary.total_charging_sessions} sessions`
                  : `22:00 – 06:00 · ${offPeakSessions}/${summary.total_charging_sessions} phiên`
                : '22:00 – 06:00'}
            </p>
          </div>
        </div>
      )}

      {/* Biểu đồ nhiệt theo Hub và khung giờ */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-bold">
              {isEn ? 'Usage Heatmap by Hub & Hour' : 'Biểu đồ nhiệt theo Hub và khung giờ'}
            </h2>
            <div className="flex items-center gap-1 text-[10px] text-slate-500">
              <span>{isEn ? 'Low' : 'Thấp'}</span>
              <span className="h-3 w-3 rounded bg-slate-100 dark:bg-slate-800" />
              <span className="h-3 w-3 rounded bg-emerald-100 dark:bg-emerald-950" />
              <span className="h-3 w-3 rounded bg-emerald-500" />
              <span className="h-3 w-3 rounded bg-amber-500" />
              <span className="h-3 w-3 rounded bg-rose-600" />
              <span>{isEn ? 'High' : 'Cao'}</span>
            </div>
          </div>
          <div className="flex gap-1.5">
            {([
              ['departures', isEn ? 'Rentals' : 'Lượt thuê'],
              ['arrivals', isEn ? 'Returns' : 'Lượt trả'],
              ['charging', isEn ? 'Charging' : 'Nhu cầu sạc'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMetric(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  metric === key
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto lg:overflow-visible">
          <table className="w-full border-collapse text-center text-[10px]">
            <thead>
              <tr>
                <th className="min-w-44 whitespace-nowrap py-1.5 pr-2 text-left text-xs font-bold">Hub</th>
                {Array.from({ length: 24 }, (_, h) => (
                  <th key={h} className="px-0.5 py-1 font-mono text-[10px] text-slate-500">
                    {String(h).padStart(2, '0')}
                  </th>
                ))}
                <th className="py-1.5 pl-2 text-xs font-bold">{isEn ? 'Total' : 'Tổng'}</th>
              </tr>
            </thead>
            <tbody>
              {(heatmap?.matrix ?? []).map((row) => (
                <tr key={row.hub_id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="whitespace-nowrap py-1.5 pr-2 text-left text-xs font-semibold">
                    {row.hub_name}
                  </td>
                  {row.hours.map((cell) => {
                    const hourStart = `${String(cell.hour).padStart(2, '0')}:00`;
                    const hourEnd = `${String((cell.hour + 1) % 24).padStart(2, '0')}:00`;
                    const tooltipText = `${row.hub_name} · ${hourStart} – ${hourEnd} · ${cell.count} ${metricUnitLabel}`;
                    const alignClass =
                      cell.hour <= 2
                        ? 'left-0'
                        : cell.hour >= 21
                          ? 'right-0'
                          : 'left-1/2 -translate-x-1/2';
                    return (
                      <td key={cell.hour} className="p-0.5">
                        <div className="group relative mx-auto flex h-6 w-6 items-center justify-center">
                          <div
                            title={tooltipText}
                            className={`flex h-6 w-6 cursor-default items-center justify-center rounded tabular-nums transition group-hover:ring-2 group-hover:ring-slate-900/40 dark:group-hover:ring-white/50 ${getHeatColor(
                              cell.count,
                              heatmap?.max_value ?? 0,
                            )}`}
                          >
                            {cell.count > 0 ? cell.count : ''}
                          </div>
                          <span
                            className={`pointer-events-none absolute bottom-full z-30 mb-1.5 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white shadow-md group-hover:block dark:border dark:border-slate-700 ${alignClass}`}
                          >
                            {tooltipText}
                          </span>
                        </div>
                      </td>
                    );
                  })}
                  <td className="py-1.5 pl-2 text-xs font-bold tabular-nums">{row.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Biểu đồ dự báo 24 giờ tới */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">
            {isEn ? '24-Hour Demand Forecast by Hub' : 'Dự báo nhu cầu 24 giờ tới theo Hub'}
          </h2>
          <select
            value={selectedHubId}
            onChange={(e) => setSelectedHubId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            {hubs.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={forecastChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="slot" interval={1} tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey={depKey} stroke="#059669" strokeWidth={2} />
              <Line type="monotone" dataKey={arrKey} stroke="#0284c7" strokeWidth={2} />
              <Line type="monotone" dataKey={chgKey} stroke="#d97706" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
