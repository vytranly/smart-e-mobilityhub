'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bike,
  CheckCircle2,
  Clock,
  KeyRound,
  Leaf,
  Loader2,
  LogIn,
  LogOut,
  ParkingSquare,
  Receipt,
  StopCircle,
  X,
  XCircle,
} from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import { BUSINESS_CONSTANTS } from '@/lib/constants';
import {
  formatCurrency,
  formatRemainingMinutes,
  formatShortDateTime,
  formatShortTime,
  formatStatus,
  formatVehicleType,
  useT,
} from '@/lib/i18n';
import { useAuthStore } from '@/store/auth.store';
import { HubDetail, HubSummary, ParkingSlotItem, ReservationItem, TripItem } from '@/type';

export default function StudentTripsPage() {
  const { user, fetchMe } = useAuthStore();
  const { t, lang } = useT();
  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [endHubId, setEndHubId] = useState('');
  const [endSlots, setEndSlots] = useState<ParkingSlotItem[]>([]);
  const [endSlotId, setEndSlotId] = useState('');
  const [pointsToUse, setPointsToUse] = useState(0);

  const [elapsedMin, setElapsedMin] = useState(1);
  const [confirmingEndTrip, setConfirmingEndTrip] = useState(false);
  const [receipt, setReceipt] = useState<TripItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [resData, tripData, hubData] = await Promise.all([
        api.get<ReservationItem[]>('/reservations/me'),
        api.get<TripItem[]>('/trips/me'),
        api.get<HubSummary[]>('/hubs'),
      ]);
      setReservations(resData.data);
      setTrips(tripData.data);
      setHubs(hubData.data);
      if (!endHubId && hubData.data[0]) {
        setEndHubId(hubData.data[0].id);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể tải danh sách chuyến đi.'));
    } finally {
      setLoading(false);
    }
  }, [endHubId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!endHubId) return;
    api
      .get<HubDetail>(`/hubs/${endHubId}`)
      .then(({ data }) => {
        const avail = (data.parking_slots ?? []).filter((s) => s.status === 'AVAILABLE');
        setEndSlots(avail);
        setEndSlotId('');
      })
      .catch(() => setEndSlots([]));
  }, [endHubId]);

  const ongoingTrip = trips.find((t) => t.status === 'ONGOING') ?? null;

  useEffect(() => {
    if (!ongoingTrip) return;
    const updateTimer = () => {
      const diff = Math.max(1, Math.ceil((Date.now() - new Date(ongoingTrip.start_time).getTime()) / 60000));
      setElapsedMin(diff);
    };
    updateTimer();
    const id = setInterval(updateTimer, 15000);
    return () => clearInterval(id);
  }, [ongoingTrip]);

  const handleStartFromReservation = async (resId: string) => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.post('/trips/start', { reservation_id: resId });
      setNotice('Đã mở khóa xe và bắt đầu chuyến đi!');
      await Promise.all([loadData(), fetchMe()]);
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể bắt đầu chuyến đi.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReservationAction = async (resId: string, action: 'cancel' | 'check-in' | 'check-out') => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.patch(`/reservations/${resId}/${action}`);
      const msgs = {
        cancel: 'Đã hủy đơn đặt chỗ.',
        'check-in': 'Check-in vào bãi đỗ xe cá nhân thành công!',
        'check-out': 'Check-out rời bãi đỗ thành công!',
      };
      setNotice(msgs[action]);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Thao tác thất bại.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEndTrip = async () => {
    if (!ongoingTrip || !endHubId) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const { data } = await api.post<TripItem>(`/trips/${ongoingTrip.id}/end`, {
        end_hub_id: endHubId,
        ...(endSlotId ? { end_slot_id: endSlotId } : {}),
        points_to_use: pointsToUse,
      });
      setConfirmingEndTrip(false);
      setReceipt(data);
      setPointsToUse(0);
      await Promise.all([loadData(), fetchMe()]);
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể kết thúc chuyến đi.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  const activeReservations = reservations.filter((r) => r.status === 'CONFIRMED' || r.status === 'CHECKED_IN');
  const completedTrips = trips.filter((t) => t.status === 'COMPLETED');

  const estimatedBaseCost = ongoingTrip
    ? (() => {
        const rate =
          ongoingTrip.vehicles?.vehicle_type === 'E_MOTO'
            ? BUSINESS_CONSTANTS.TRIP_RATES.E_MOTO
            : BUSINESS_CONSTANTS.TRIP_RATES.E_BIKE;
        return rate.unlock + elapsedMin * rate.perMin;
      })()
    : 0;

  const maxPointsUsable = Math.min(
    user?.green_points ?? 0,
    Math.ceil(estimatedBaseCost / BUSINESS_CONSTANTS.VND_PER_POINT),
  );

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">{t('trips.title')}</h2>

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

      {/* Chuyến đi đang chạy */}
      {ongoingTrip && (
        <div className="space-y-3 rounded-2xl border-2 border-emerald-500 bg-emerald-50/70 p-4 dark:bg-emerald-950/30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bike className="h-5 w-5 text-emerald-600" />
              <div>
                <p className="text-sm font-bold">
                  {t('trips.ongoing')} · {ongoingTrip.vehicles?.code ?? `#${ongoingTrip.vehicle_id}`}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {t('trips.startedAt')} {formatShortTime(ongoingTrip.start_time)}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                {elapsedMin} {t('trips.minutes')}
              </p>
              <p className="text-[11px] text-slate-500">
                ~{formatCurrency(estimatedBaseCost, lang)}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl bg-white p-3 dark:bg-slate-900">
            <div>
              <label className="mb-1 block text-xs font-medium">{t('trips.selectEndHub')}</label>
              <select
                value={endHubId}
                onChange={(e) => setEndHubId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {hubs.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({t('map.availSlots')}: {h.stats?.available_slots ?? h.available_slots ?? 0})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">{t('trips.selectEndSlot')}</label>
              <select
                value={endSlotId}
                onChange={(e) => setEndSlotId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">{t('trips.noSpecificSlot')}</option>
                {endSlots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.slot_code} {s.has_charger ? t('trips.hasChargerTag') : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                  <Leaf className="h-3.5 w-3.5" />
                  {t('trips.useGreenPoints')} {user?.green_points ?? 0})
                </span>
                <span className="font-bold">
                  -{formatCurrency((pointsToUse || 0) * BUSINESS_CONSTANTS.VND_PER_POINT, lang)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={maxPointsUsable}
                step={1}
                value={pointsToUse}
                onChange={(e) => setPointsToUse(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>{t('trips.pointsScaleZero')}</span>
                <span>
                  {t('trips.pointsUsing')} {pointsToUse} {t('common.pointsUnit')} ({t('trips.pointsRate')})
                </span>
                <span>
                  {t('trips.pointsScaleMax')} {maxPointsUsable}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmingEndTrip(true)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <StopCircle className="h-4 w-4" />
              {submitting ? t('trips.settling') : t('trips.endAndPay')}
            </button>
          </div>
        </div>
      )}

      {/* Đơn đặt chỗ đang hoạt động */}
      <div className="space-y-2.5">
        <h3 className="flex items-center gap-1.5 text-sm font-bold">
          <Clock className="h-4 w-4 text-amber-600" />
          {t('trips.activeReservations')} ({activeReservations.length})
        </h3>
        {activeReservations.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            {t('trips.noReservations')}
          </p>
        ) : (
          activeReservations.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {r.reservation_type === 'PRIVATE_PARKING' ? (
                    <ParkingSquare className="h-4 w-4 text-sky-600" />
                  ) : (
                    <Bike className="h-4 w-4 text-emerald-600" />
                  )}
                  <div>
                    <p className="text-xs font-bold">
                      {r.reservation_type === 'PRIVATE_PARKING'
                        ? `${t('trips.privateParkingLabel')} · ${t('trips.slotPrefix')} ${r.parking_slots?.slot_code ?? `#${r.parking_slot_id}`}`
                        : `${t('trips.rentalLabel')} · ${r.vehicles?.code ?? `#${r.vehicle_id}`}`}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {r.hubs?.name ?? `${t('common.hub')} #${r.hub_id}`} · {t('trips.heldUntil')}{' '}
                      {formatShortTime(r.expires_at)} ·{' '}
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        {formatRemainingMinutes(r.expires_at, lang)}
                      </span>
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  {formatStatus(r.status, lang)}
                </span>
              </div>

              <div className="mt-3 flex gap-2">
                {r.reservation_type === 'RENTAL' && r.status === 'CONFIRMED' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleStartFromReservation(r.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {t('trips.unlockAndGo')}
                  </button>
                )}

                {r.reservation_type === 'PRIVATE_PARKING' && r.status === 'CONFIRMED' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleReservationAction(r.id, 'check-in')}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-sky-600 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    {t('trips.checkIn')}
                  </button>
                )}

                {r.reservation_type === 'PRIVATE_PARKING' && r.status === 'CHECKED_IN' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleReservationAction(r.id, 'check-out')}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {t('trips.checkOut')}
                  </button>
                )}

                {r.status === 'CONFIRMED' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleReservationAction(r.id, 'cancel')}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-950/40"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    {t('common.cancel')}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Lịch sử chuyến đi */}
      <div className="space-y-2">
        <h3 className="text-sm font-bold">{t('trips.history')} ({completedTrips.length})</h3>
        {completedTrips.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            {t('trips.noHistory')}
          </p>
        ) : (
          completedTrips.slice(0, 15).map((trip) => {
            const mins =
              trip.duration_minutes ??
              (trip.end_time && trip.start_time
                ? Math.max(
                    1,
                    Math.ceil((new Date(trip.end_time).getTime() - new Date(trip.start_time).getTime()) / 60000),
                  )
                : 0);
            const vehicleTitle = trip.vehicles
              ? `${formatVehicleType(trip.vehicles.vehicle_type, lang)} · ${trip.vehicles.code}`
              : `${t('trips.tripPrefix')} #${trip.id}`;
            return (
              <div
                key={trip.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <p className="font-bold">{vehicleTitle}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {formatShortDateTime(trip.start_time)} · {mins} {t('trips.minutes')}
                  </p>
                </div>
                <div className="text-right">
                  {typeof trip.total_cost === 'number' ? (
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      -{formatCurrency(trip.total_cost, lang)}
                    </p>
                  ) : null}
                  <span className="mt-0.5 inline-block rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    {formatStatus(trip.status, lang)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Xác nhận Trả xe & Thanh toán */}
      {confirmingEndTrip && ongoingTrip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <Receipt className="h-4 w-4 text-rose-600" />
                {t('trips.endConfirmTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmingEndTrip(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
              <div className="flex justify-between">
                <span className="text-slate-500">{t('trips.endConfirmHub')}</span>
                <span className="font-bold">
                  {hubs.find((h) => h.id === endHubId)?.name ?? `#${endHubId}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('trips.endConfirmSlot')}</span>
                <span className="font-semibold">
                  {endSlotId
                    ? (endSlots.find((s) => s.id === endSlotId)?.slot_code ?? `#${endSlotId}`)
                    : t('trips.noSpecificSlot')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('trips.endConfirmEstFare')}</span>
                <span>
                  ~{formatCurrency(estimatedBaseCost, lang)} ({elapsedMin} {t('trips.minutes')})
                </span>
              </div>
              {pointsToUse > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>
                    {t('trips.receiptPointsUsed')} ({pointsToUse})
                  </span>
                  <span>
                    -{formatCurrency(pointsToUse * BUSINESS_CONSTANTS.VND_PER_POINT, lang)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold dark:border-slate-700">
                <span>{t('trips.endConfirmEstPay')}</span>
                <span>
                  ~{formatCurrency(
                    Math.max(0, estimatedBaseCost - pointsToUse * BUSINESS_CONSTANTS.VND_PER_POINT),
                    lang,
                  )}
                </span>
              </div>
            </div>

            <p className="mt-2.5 text-[11px] text-slate-500">{t('trips.endConfirmIncentiveNote')}</p>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmingEndTrip(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('trips.goBack')}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleEndTrip()}
                className="flex-1 rounded-xl bg-rose-600 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {submitting ? t('trips.settling') : t('trips.endConfirmBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hóa đơn Quyết toán */}
      {receipt && receipt.settlement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-base font-bold text-emerald-700 dark:text-emerald-400">
                <Receipt className="h-5 w-5" />
                {t('trips.receiptTitle')} #{receipt.id}
              </h3>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">{t('trips.receiptDuration')}</span>
                <span className="font-semibold">
                  {receipt.duration_minutes} {t('trips.minutes')} · {receipt.distance_km} km
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('trips.receiptBaseCost')}</span>
                <span>{formatCurrency(receipt.settlement.base_cost, lang)}</span>
              </div>
              {receipt.settlement.discount_pct > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>
                    {t('trips.receiptReturnDiscount')} ({receipt.settlement.discount_pct}%)
                  </span>
                  <span>
                    -{formatCurrency(receipt.settlement.base_cost - receipt.settlement.final_cost, lang)}
                  </span>
                </div>
              )}
              {receipt.settlement.points_used > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>
                    {t('trips.receiptPointsUsed')} ({receipt.settlement.points_used})
                  </span>
                  <span>-{formatCurrency(receipt.settlement.points_discount_vnd, lang)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold dark:border-slate-700">
                <span>{t('trips.receiptWalletPay')}</span>
                <span>{formatCurrency(receipt.settlement.payable_from_wallet, lang)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>{t('trips.receiptPointsEarned')}</span>
                <span className="font-bold">
                  +{receipt.settlement.total_green_points} {t('common.pointsUnit')}
                </span>
              </div>
              {receipt.auto_queued_charging && (
                <p className="rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                  {t('trips.receiptAutoCharge')}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="mt-4 w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              {t('trips.closeReceipt')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
