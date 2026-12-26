'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BatteryCharging,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Info,
  Loader2,
  RefreshCw,
  StopCircle,
  Wallet,
  Zap,
} from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import { BUSINESS_CONSTANTS } from '@/lib/constants';
import { formatCurrency, formatStatus, formatVehicleType, useT } from '@/lib/i18n';
import { getSocket } from '@/lib/socket';
import { useAuthStore } from '@/store/auth.store';
import { ChargingSessionItem, HubSummary, IncentiveRuleItem, VehicleItem } from '@/type';

interface CreateChargingResponse extends ChargingSessionItem {
  payment?: {
    estimated_energy_kwh: number;
    base_cost: number;
    discount_pct: number;
    final_cost: number;
    bonus_green_points: number;
    wallet_balance: number;
  } | null;
}

interface CancelChargingResponse extends ChargingSessionItem {
  refund_amount?: number;
}

export default function StudentChargingPage() {
  const { t, lang } = useT();
  const { user, fetchMe } = useAuthStore();
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [myVehicles, setMyVehicles] = useState<VehicleItem[]>([]);
  const [mySessions, setMySessions] = useState<ChargingSessionItem[]>([]);
  const [hubQueue, setHubQueue] = useState<ChargingSessionItem[]>([]);
  const [offPeakRules, setOffPeakRules] = useState<IncentiveRuleItem[]>([]);

  const [selectedHubId, setSelectedHubId] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [targetBattery, setTargetBattery] = useState(90);
  const [isVip, setIsVip] = useState(false);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadHubQueue = useCallback(async (hubId: string) => {
    if (!hubId) return;
    try {
      const { data } = await api.get<ChargingSessionItem[]>(`/charging/hubs/${hubId}/queue`);
      setHubQueue(data);
    } catch {
      setHubQueue([]);
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [hubsRes, vehiclesRes, sessionsRes, rulesRes] = await Promise.all([
        api.get<HubSummary[]>('/hubs'),
        api.get<VehicleItem[]>('/users/me/vehicles'),
        api.get<ChargingSessionItem[]>('/charging/me'),
        api
          .get<IncentiveRuleItem[]>('/incentives/rules', { params: { active: 'true' } })
          .catch(() => ({ data: [] as IncentiveRuleItem[] })),
      ]);
      setHubs(hubsRes.data);
      setMyVehicles(vehiclesRes.data);
      setMySessions(sessionsRes.data);
      setOffPeakRules(rulesRes.data.filter((r) => r.rule_type === 'OFF_PEAK_CHARGE' && r.is_active));

      const defaultHub = selectedHubId || hubsRes.data[0]?.id || '';
      if (!selectedHubId && defaultHub) setSelectedHubId(defaultHub);
      if (!selectedVehicleId && vehiclesRes.data[0]?.id) {
        setSelectedVehicleId(vehiclesRes.data[0].id);
      }
      if (defaultHub) {
        await loadHubQueue(defaultHub);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể tải dữ liệu trạm sạc.'));
    } finally {
      setLoading(false);
    }
  }, [selectedHubId, selectedVehicleId, loadHubQueue]);

  useEffect(() => {
    void loadData();
    const socket = getSocket();
    const onRefresh = () => void loadData();
    const onCompleted = (payload: { vehicle_id?: string; battery_pct?: number }) => {
      setNotice(
        lang === 'en'
          ? `Vehicle #${payload.vehicle_id ?? ''} finished charging (${payload.battery_pct ?? 100}%).`
          : `Xe #${payload.vehicle_id ?? ''} đã sạc hoàn tất (${payload.battery_pct ?? 100}%).`,
      );
      void loadData();
    };
    socket.on('charging:completed', onCompleted);
    socket.on('charging:started', onRefresh);
    socket.on('charging:queue_updated', onRefresh);
    socket.on('iot:telemetry', onRefresh);
    return () => {
      socket.off('charging:completed', onCompleted);
      socket.off('charging:started', onRefresh);
      socket.off('charging:queue_updated', onRefresh);
      socket.off('iot:telemetry', onRefresh);
    };
  }, [loadData]);

  useEffect(() => {
    if (selectedHubId) void loadHubQueue(selectedHubId);
  }, [selectedHubId, loadHubQueue]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHubId || !selectedVehicleId) {
      setError('Vui lòng chọn xe cá nhân và Hub cần sạc.');
      return;
    }
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const { data } = await api.post<CreateChargingResponse>('/charging/requests', {
        hub_id: selectedHubId,
        vehicle_id: selectedVehicleId,
        target_battery_pct: targetBattery,
        is_vip: isVip,
      });
      const paidText = data.payment
        ? lang === 'en'
          ? `Paid ${formatCurrency(data.payment.final_cost, lang)} upfront. `
          : `Đã thanh toán trước ${formatCurrency(data.payment.final_cost, lang)}. `
        : '';
      setNotice(
        lang === 'en'
          ? `${paidText}Joined queue at #${data.queue_position ?? 1} — Est. wait ~${data.estimated_wait_min ?? 0} min.`
          : `${paidText}Đã vào hàng đợi ở vị trí #${data.queue_position ?? 1} — Ước tính chờ ~${data.estimated_wait_min ?? 0} phút.`,
      );
      await Promise.all([loadData(), fetchMe()]);
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể tạo yêu cầu sạc.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrStop = async (sessionId: string, status: string) => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const { data } = await api.patch<CancelChargingResponse>(`/charging/requests/${sessionId}/cancel`);
      const refund = data.refund_amount ?? 0;
      const refundNote =
        refund > 0
          ? lang === 'en'
            ? ` Refunded ${formatCurrency(refund, lang)} to your wallet.`
            : ` Đã hoàn lại ${formatCurrency(refund, lang)} vào ví.`
          : '';
      setNotice(
        status === 'CHARGING'
          ? lang === 'en'
            ? `Charging stopped early.${refundNote}`
            : `Đã dừng sạc sớm.${refundNote}`
          : lang === 'en'
            ? `You have left the charging queue.${refundNote}`
            : `Đã hủy chờ sạc.${refundNote}`,
      );
      await Promise.all([loadData(), fetchMe()]);
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể hủy/dừng phiên sạc.'));
    } finally {
      setSubmitting(false);
    }
  };

  const activeSessions = mySessions.filter((s) => s.status === 'QUEUED' || s.status === 'CHARGING');
  const historySessions = mySessions.filter((s) => s.status === 'COMPLETED' || s.status === 'INTERRUPTED');

  const selectedVehicle = myVehicles.find((v) => v.id === selectedVehicleId) ?? null;
  const batteryDelta = selectedVehicle ? Math.max(0, targetBattery - selectedVehicle.battery_pct) : 0;
  const estimatedKwh = Number((batteryDelta * BUSINESS_CONSTANTS.KWH_PER_BATTERY_PCT).toFixed(2));
  const baseFee = Math.round(estimatedKwh * BUSINESS_CONSTANTS.CHARGE_RATE_VND_PER_KWH);

  // Tính chính xác ưu đãi giờ thấp điểm (UTC+7) đang áp dụng tại thời điểm hiện tại
  const vnHour = (new Date().getUTCHours() + 7) % 24;
  const rawOffPeakPct = offPeakRules.reduce((sum, rule) => {
    const startH = Number(rule.condition_json?.start_hour ?? -1);
    const endH = Number(rule.condition_json?.end_hour ?? -1);
    if (startH < 0 || endH < 0) return sum;
    const match = startH < endH ? vnHour >= startH && vnHour < endH : vnHour >= startH || vnHour < endH;
    return match ? sum + Number(rule.discount_pct) : sum;
  }, 0);
  const offPeakDiscountPct = Math.min(BUSINESS_CONSTANTS.MAX_DISCOUNT_PCT, rawOffPeakPct);
  const discountAmount = Math.round((baseFee * offPeakDiscountPct) / 100);
  const finalEstimatedFee = Math.max(0, baseFee - discountAmount);

  const walletBalance = Number(user?.wallet_balance ?? 0);
  const insufficientBalance = finalEstimatedFee > 0 && walletBalance < finalEstimatedFee;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">{t('charging.title')}</h2>
          <p className="text-xs text-slate-500">{t('charging.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          title={t('common.refresh')}
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Phiên đang chờ / đang sạc */}
      {activeSessions.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">{t('charging.activeSessions')}</h3>
          {activeSessions.map((s) => {
            const currentBattery = s.vehicles?.battery_pct ?? s.start_battery_pct;
            const queueIdx = hubQueue.findIndex((q) => q.id === s.id);
            const progress = Math.min(100, Math.max(0, Math.round((currentBattery / s.target_battery_pct) * 100)));
            return (
              <div
                key={s.id}
                className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/30"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BatteryCharging className="h-5 w-5 text-emerald-600" />
                    <div>
                      <p className="text-sm font-bold">{s.vehicles?.code ?? `Xe #${s.vehicle_id}`}</p>
                      <p className="text-[11px] text-slate-500">
                        {t('charging.priorityScore')}: <strong>{Number(s.priority_score).toFixed(1)}</strong>
                        {s.is_vip ? ' · VIP' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                      {t('charging.paidBadge')}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        s.status === 'CHARGING'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                      }`}
                    >
                      {s.status === 'CHARGING'
                        ? t('charging.chargingNow')
                        : `${t('charging.queued')}${queueIdx >= 0 ? ` #${queueIdx + 1}` : ''}`}
                    </span>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-xs">
                    <span>
                      {t('common.battery')}: {currentBattery}% → {t('charging.toTarget')} {s.target_battery_pct}%
                    </span>
                    {s.charging_points && (
                      <span>
                        {t('charging.chargerPoint')} #{s.charging_points.id} ({s.charging_points.power_kw} kW)
                      </span>
                    )}
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${progress}%` }} />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCancelOrStop(s.id, s.status)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  <StopCircle className="h-4 w-4" />
                  {s.status === 'CHARGING' ? t('charging.stopAndPay') : t('charging.cancelQueue')}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Form đăng ký sạc mới */}
      <form
        onSubmit={handleCreateRequest}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-bold">
            <Zap className="h-4 w-4 text-emerald-600" />
            {t('charging.newRequest')}
          </h3>
          {myVehicles.length === 0 && (
            <Link href="/student/profile" className="text-xs font-semibold text-emerald-600 hover:underline">
              {t('charging.addVehicleLink')}
            </Link>
          )}
        </div>

        {myVehicles.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800">
            {t('charging.noVehiclePrompt')}
          </p>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                {t('charging.selectVehicle')}
              </label>
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {myVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} ({formatVehicleType(v.vehicle_type, lang)}) — {t('common.battery')} {v.battery_pct}% — {formatStatus(v.status, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                {t('charging.selectHub')}
              </label>
              <select
                value={selectedHubId}
                onChange={(e) => setSelectedHubId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {hubs.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({t('charging.freeChargers')}: {h.stats?.available_chargers ?? h.available_chargers ?? 0})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex-1">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t('charging.targetBattery')} <strong>{targetBattery}%</strong>
                </label>
                <input
                  type="range"
                  min={50}
                  max={100}
                  step={5}
                  value={targetBattery}
                  onChange={(e) => setTargetBattery(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                <input
                  type="checkbox"
                  checked={isVip}
                  onChange={(e) => setIsVip(e.target.checked)}
                  className="accent-amber-600"
                />
                <Crown className="h-3.5 w-3.5" />
                {t('charging.vipLabel')}
              </label>
            </div>

            <div className="flex items-start gap-1.5 rounded-xl bg-amber-50/70 p-2.5 text-[11px] leading-relaxed text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>{t('charging.vipHint')}</span>
            </div>

            {/* Tạm tính chi phí sạc */}
            {selectedVehicle && (
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/70">
                <p className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                  <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                  {t('charging.prepayTitle')}
                </p>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-500">{t('charging.estEnergy')}</span>
                  <span className="font-semibold">
                    +{batteryDelta}% (≈ {estimatedKwh} kWh)
                  </span>
                </div>
                {offPeakDiscountPct > 0 ? (
                  <>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">{t('charging.baseFee')}</span>
                      <span className="text-slate-500 line-through">{formatCurrency(baseFee, lang)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-emerald-600 dark:text-emerald-400">
                      <span>
                        {t('charging.offPeakDiscount')} (-{offPeakDiscountPct}%)
                      </span>
                      <span className="font-semibold">-{formatCurrency(discountAmount, lang)}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1.5 text-xs dark:border-slate-700">
                      <span className="font-semibold">{t('charging.totalPay')}</span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(finalEstimatedFee, lang)}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500">{t('charging.estFee')}</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(finalEstimatedFee, lang)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-500">{t('charging.walletBalance')}</span>
                  <span
                    className={`font-semibold ${
                      insufficientBalance ? 'text-rose-600 dark:text-rose-400' : ''
                    }`}
                  >
                    {formatCurrency(walletBalance, lang)}
                  </span>
                </div>
                <p className="pt-1 text-[10px] leading-relaxed text-slate-500">
                  {offPeakDiscountPct > 0 ? t('charging.offPeakAppliedNote') : t('charging.refundNote')}
                </p>
                {insufficientBalance && (
                  <div className="flex items-center justify-between rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    <span>{t('charging.insufficientBalance')}</span>
                    <Link href="/student/wallet" className="shrink-0 font-bold underline">
                      {t('charging.topUpNow')}
                    </Link>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || insufficientBalance || batteryDelta <= 0}
              className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold text-white transition disabled:opacity-50 ${
                isVip ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isVip ? <Crown className="h-4 w-4" /> : <CreditCard className="h-4 w-4" />}
              {submitting
                ? t('common.processing')
                : `${t('charging.payAndQueue')} ${formatCurrency(finalEstimatedFee, lang)} ${
                    isVip ? t('charging.andQueueVip') : t('charging.andQueue')
                  }`}
            </button>
          </>
        )}
      </form>

      {/* Hàng đợi hiện tại tại Hub */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-bold">
          <Clock className="h-4 w-4 text-sky-600" />
          {t('charging.hubQueue')} ({hubQueue.length})
        </h3>
        {hubQueue.length === 0 ? (
          <p className="text-xs text-slate-500">{t('charging.queueEmpty')}</p>
        ) : (
          <div className="space-y-2">
            {hubQueue.map((q, idx) => (
              <div
                key={q.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/70"
              >
                <div>
                  <span className="font-bold">#{idx + 1} · {q.vehicles?.code ?? `#${q.vehicle_id}`}</span>
                  <span className="ml-2 text-slate-500">
                    {t('common.battery')} {q.vehicles?.battery_pct ?? q.start_battery_pct}% → {q.target_battery_pct}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {q.is_vip && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      VIP
                    </span>
                  )}
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      q.status === 'CHARGING'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                    }`}
                  >
                    {formatStatus(q.status, lang)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lịch sử sạc */}
      {historySessions.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-2.5 text-sm font-bold">{t('charging.history')}</h3>
          <div className="space-y-2">
            {historySessions.slice(0, 8).map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs dark:border-slate-800"
              >
                <div>
                  <p className="font-semibold">{s.vehicles?.code ?? `Xe #${s.vehicle_id}`}</p>
                  <p className="text-[11px] text-slate-500">
                    {new Date(s.requested_at).toLocaleString('vi-VN')} · {Number(s.energy_kwh).toFixed(2)} kWh
                  </p>
                </div>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold dark:bg-slate-800">
                  {formatStatus(s.status, lang)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
