'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, getErrorMessage } from '@/lib/api';
import { formatShortDateTime, formatShortTime, useT } from '@/lib/i18n';
import { ForecastItem, HubSummary, SimulationScenarioItem } from '@/type';

function formatImpactLevel(level: string | undefined, isEn: boolean): string {
  const map: Record<string, { vi: string; en: string }> = {
    LOW: { vi: 'Thấp', en: 'Low' },
    MEDIUM: { vi: 'Trung bình', en: 'Medium' },
    HIGH: { vi: 'Cao', en: 'High' },
    CRITICAL: { vi: 'Nghiêm trọng', en: 'Critical' },
  };
  return level ? (map[level]?.[isEn ? 'en' : 'vi'] ?? level) : '--';
}

function formatRecommendationAction(action: string, isEn: boolean): string {
  const map: Record<string, { vi: string; en: string }> = {
    REDISTRIBUTE_IN: { vi: 'Điều chuyển xe bổ sung', en: 'Redistribute Vehicles In' },
    REDISTRIBUTE_OUT: { vi: 'Giải tỏa xe sang trạm khác', en: 'Redistribute Vehicles Out' },
    REDIRECT_USERS: { vi: 'Điều hướng sinh viên sang trạm lân cận', en: 'Redirect Users Nearby' },
    ADJUST_CHARGING_SCHEDULE: { vi: 'Điều chỉnh lịch sạc ưu tiên', en: 'Adjust Charging Schedule' },
  };
  return map[action]?.[isEn ? 'en' : 'vi'] ?? action;
}

export default function OperatorSimulationPage() {
  const { lang } = useT();
  const isEn = lang === 'en';

  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [scenarios, setScenarios] = useState<SimulationScenarioItem[]>([]);
  const [activeResult, setActiveResult] = useState<SimulationScenarioItem | null>(null);

  const [form, setForm] = useState({
    scenario_name: '',
    target_hub_id: '',
    extra_arrivals: 10,
    extra_departures: 15,
    extra_charge_requests: 6,
    faulty_chargers_count: 1,
    force_hub_full: false,
    save_scenario: true,
  });

  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [hubsRes, scenRes] = await Promise.all([
        api.get<HubSummary[]>('/hubs'),
        api.get<SimulationScenarioItem[]>('/simulation/scenarios'),
      ]);
      setHubs(hubsRes.data);
      setScenarios(scenRes.data);
      if (!form.target_hub_id && hubsRes.data[0]) {
        setForm((p) => ({ ...p, target_hub_id: hubsRes.data[0].id }));
      }
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load scenarios.' : 'Không thể tải dữ liệu mô phỏng kịch bản.'));
    } finally {
      setLoading(false);
    }
  }, [form.target_hub_id, isEn]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedHub = hubs.find((h) => h.id === form.target_hub_id);
  const defaultScenarioName = selectedHub
    ? isEn
      ? `Peak load at ${selectedHub.name}`
      : `Cao điểm tại ${selectedHub.name}`
    : isEn
      ? 'Peak hour stress test'
      : 'Kịch bản giờ cao điểm';

  const handleApplyForecast = async () => {
    if (!form.target_hub_id) return;
    setError('');
    try {
      const { data } = await api.get<ForecastItem[]>('/analytics/forecasts', {
        params: { hub_id: form.target_hub_id, hours: 24 },
      });
      if (!data.length) {
        setError(isEn ? 'No forecast data available for this hub.' : 'Chưa có dữ liệu dự báo cho Hub này.');
        return;
      }
      const peak = data.reduce((best, cur) => {
        const curScore = cur.predicted_arrivals + cur.predicted_departures + cur.predicted_charge_demand;
        const bestScore = best.predicted_arrivals + best.predicted_departures + best.predicted_charge_demand;
        return curScore > bestScore ? cur : best;
      }, data[0]);

      const peakTime = formatShortTime(peak.forecast_slot);
      setForm((prev) => ({
        ...prev,
        scenario_name: isEn
          ? `Forecast peak (${peakTime}) — ${selectedHub?.name ?? ''}`
          : `Dự báo cao điểm (${peakTime}) — ${selectedHub?.name ?? ''}`,
        extra_arrivals: Math.max(1, peak.predicted_arrivals),
        extra_departures: Math.max(1, peak.predicted_departures),
        extra_charge_requests: Math.max(0, peak.predicted_charge_demand),
      }));
      setNotice(
        isEn
          ? 'Auto-filled parameters from the busiest forecasted hour.'
          : 'Đã điền tham số tự động từ khung giờ có nhu cầu dự báo cao nhất.',
      );
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load forecast data.' : 'Không thể tải dữ liệu dự báo.'));
    }
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.target_hub_id) return;
    setError('');
    setNotice('');
    setRunning(true);
    try {
      const finalName = form.scenario_name.trim() || defaultScenarioName;
      const { data } = await api.post<SimulationScenarioItem>('/simulation/run', {
        ...form,
        scenario_name: finalName,
        extra_arrivals: Number(form.extra_arrivals),
        extra_departures: Number(form.extra_departures),
        extra_charge_requests: Number(form.extra_charge_requests),
        faulty_chargers_count: Number(form.faulty_chargers_count),
      });
      setActiveResult(data);
      setNotice(
        isEn
          ? 'Simulation completed cleanly without affecting live data.'
          : 'Đã chạy mô phỏng thành công (không ảnh hưởng dữ liệu vận hành thật).',
      );
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Simulation failed.' : 'Lỗi chạy mô phỏng kịch bản.'));
    } finally {
      setRunning(false);
    }
  };

  const handleDeleteScenario = async (id: string) => {
    try {
      await api.delete(`/simulation/scenarios/${id}`);
      if (activeResult?.id === id) setActiveResult(null);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to delete scenario.' : 'Không thể xóa kịch bản.'));
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  const before = (activeResult?.result_metrics?.before ?? {}) as Record<string, number>;
  const after = (activeResult?.result_metrics?.after ?? {}) as Record<string, number>;
  const beforeKey = isEn ? 'Before' : 'Trước';
  const afterKey = isEn ? 'After' : 'Sau';
  const comparisonData = activeResult
    ? [
        {
          name: isEn ? 'Occupancy (%)' : 'Lấp đầy (%)',
          [beforeKey]: Math.round(Number(before.occupancy_pct ?? 0)),
          [afterKey]: Math.round(Number(after.occupancy_pct ?? 0)),
        },
        {
          name: isEn ? 'Available Vehicles' : 'Xe sẵn sàng',
          [beforeKey]: Number(before.available_vehicles ?? 0),
          [afterKey]: Number(after.available_vehicles ?? 0),
        },
        {
          name: isEn ? 'Charging Queue' : 'Hàng đợi sạc',
          [beforeKey]: Number(before.charging_queue_len ?? 0),
          [afterKey]: Number(after.charging_queue_len ?? 0),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">
            {isEn ? 'Operational Scenario Simulation' : 'Mô phỏng kịch bản vận hành'}
          </h1>
          <p className="text-xs text-slate-500">
            {isEn
              ? 'Run isolated simulations (without affecting live data) to evaluate demand spikes and generate dispatch advice.'
              : 'Chạy mô phỏng độc lập (không ảnh hưởng dữ liệu thật) để đánh giá tải đột biến và đề xuất điều phối.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleApplyForecast()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {isEn ? 'Load from Forecast' : 'Lấy dữ liệu từ Dự báo'}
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

      {/* Form cấu hình kịch bản */}
      <form
        onSubmit={handleRun}
        className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-4"
      >
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-medium">{isEn ? 'Scenario Name' : 'Tên kịch bản'}</label>
          <input
            type="text"
            value={form.scenario_name}
            onChange={(e) => setForm({ ...form, scenario_name: e.target.value })}
            placeholder={defaultScenarioName}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-medium">{isEn ? 'Target Hub *' : 'Hub mục tiêu *'}</label>
          <select
            value={form.target_hub_id}
            onChange={(e) => setForm({ ...form, target_hub_id: e.target.value })}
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
          <label className="mb-1 block text-xs font-medium">
            {isEn ? 'Extra Returns' : 'Lượt trả xe thêm'}
          </label>
          <input
            type="number"
            min={0}
            value={form.extra_arrivals}
            onChange={(e) => setForm({ ...form, extra_arrivals: Number(e.target.value) })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">
            {isEn ? 'Extra Rentals' : 'Lượt thuê xe thêm'}
          </label>
          <input
            type="number"
            min={0}
            value={form.extra_departures}
            onChange={(e) => setForm({ ...form, extra_departures: Number(e.target.value) })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">
            {isEn ? 'Extra Charging Requests' : 'Yêu cầu sạc thêm'}
          </label>
          <input
            type="number"
            min={0}
            value={form.extra_charge_requests}
            onChange={(e) => setForm({ ...form, extra_charge_requests: Number(e.target.value) })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">
            {isEn ? 'Additional Faulty Chargers' : 'Số trụ sạc hỏng thêm'}
          </label>
          <input
            type="number"
            min={0}
            value={form.faulty_chargers_count}
            onChange={(e) => setForm({ ...form, faulty_chargers_count: Number(e.target.value) })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-4">
          <div className="flex items-center gap-4 text-xs">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={form.force_hub_full}
                onChange={(e) => setForm({ ...form, force_hub_full: e.target.checked })}
                className="accent-rose-600"
              />
              {isEn ? 'Simulate Full Hub (100%)' : 'Giả lập đầy bãi (100%)'}
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={form.save_scenario}
                onChange={(e) => setForm({ ...form, save_scenario: e.target.checked })}
                className="accent-emerald-600"
              />
              {isEn ? 'Save to history' : 'Lưu vào lịch sử'}
            </label>
          </div>
          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? (isEn ? 'Simulating...' : 'Đang mô phỏng...') : isEn ? 'Run Simulation' : 'Chạy mô phỏng'}
          </button>
        </div>
      </form>

      {/* Kết quả mô phỏng */}
      {activeResult && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-bold">
                <FlaskConical className="h-4 w-4 text-emerald-600" />
                {activeResult.scenario_name}
              </h2>
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 font-bold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                  {isEn ? 'Service Level' : 'Đáp ứng'}: {activeResult.result_metrics?.service_level_pct ?? '--'}%
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-bold ${
                    activeResult.result_metrics?.impact_level === 'CRITICAL' ||
                    activeResult.result_metrics?.impact_level === 'HIGH'
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {isEn ? 'Impact' : 'Ảnh hưởng'}:{' '}
                  {formatImpactLevel(activeResult.result_metrics?.impact_level, isEn)}
                </span>
              </div>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey={beforeKey} fill="#64748b" radius={[6, 6, 0, 0]} />
                  <Bar dataKey={afterKey} fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-bold">
              {isEn ? 'Recommended Actions' : 'Đề xuất điều phối'} ({activeResult.recommendations?.length ?? 0})
            </h2>
            {!activeResult.recommendations || activeResult.recommendations.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isEn
                  ? 'The network handles this scenario well; no urgent action required.'
                  : 'Hệ thống đáp ứng tốt kịch bản này, chưa cần can thiệp khẩn cấp.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {activeResult.recommendations.map((rec, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/70"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {formatRecommendationAction(rec.action, isEn)}
                      </span>
                      {rec.priority && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          {formatImpactLevel(rec.priority, isEn)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">
                      {rec.message || rec.reason || ''}
                    </p>
                    {(rec.action === 'REDISTRIBUTE_IN' || rec.action === 'REDISTRIBUTE_OUT') && (
                      <Link
                        href="/operator/redistribution"
                        className="mt-2 inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline"
                      >
                        <ArrowLeftRight className="h-3 w-3" />
                        {isEn ? 'Go to Fleet Redistribution' : 'Đi tới tạo lệnh điều chuyển'}
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lịch sử kịch bản */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-sm font-bold">
          {isEn ? 'Saved Scenarios' : 'Lịch sử kịch bản đã lưu'} ({scenarios.length})
        </h2>
        {scenarios.length === 0 ? (
          <p className="py-4 text-xs text-slate-500">
            {isEn ? 'No saved scenarios yet.' : 'Chưa có kịch bản nào được lưu.'}
          </p>
        ) : (
          <div className="space-y-2">
            {scenarios.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-800"
              >
                <button
                  type="button"
                  onClick={() => setActiveResult(s)}
                  className="text-left hover:underline"
                >
                  <p className="font-bold">{s.scenario_name}</p>
                  <p className="text-[11px] text-slate-500">
                    {isEn ? 'Service Level' : 'Đáp ứng'}: {s.result_metrics?.service_level_pct ?? '--'}% ·{' '}
                    {isEn ? 'Impact' : 'Ảnh hưởng'}:{' '}
                    {formatImpactLevel(s.result_metrics?.impact_level, isEn)}
                    {s.created_at ? ` · ${formatShortDateTime(s.created_at)}` : ''}
                  </p>
                </button>
                {s.id && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteScenario(s.id!)}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950"
                    title={isEn ? 'Delete scenario' : 'Xóa kịch bản'}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
