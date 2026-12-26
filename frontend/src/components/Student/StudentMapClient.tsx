'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bike,
  CheckCircle2,
  Gift,
  KeyRound,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  ParkingSquare,
  ShieldAlert,
  X,
  Zap,
} from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import { BUSINESS_CONSTANTS } from '@/lib/constants';
import { formatCurrency, formatHubType, formatStatus, formatTripRate, formatVehicleType, useT } from '@/lib/i18n';
import { getSocket } from '@/lib/socket';
import { useAuthStore } from '@/store/auth.store';
import { HubDetail, HubSummary, IncentivePreview, ParkingSlotItem, VehicleItem } from '@/type';

const HubLeafletMap = dynamic(
  () => import('./HubLeafletMap').then((mod) => mod.HubLeafletMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-56 items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Đang tải bản đồ OpenStreetMap...
      </div>
    ),
  },
);

export function StudentMapClient() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { t, lang } = useT();
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [selectedHubId, setSelectedHubId] = useState('');
  const [hubDetail, setHubDetail] = useState<HubDetail | null>(null);
  const [incentive, setIncentive] = useState<IncentivePreview | null>(null);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [vehicleFilter, setVehicleFilter] = useState<'ALL' | 'E_BIKE' | 'E_MOTO'>('ALL');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingSlot, setPendingSlot] = useState<ParkingSlotItem | null>(null);
  const [pendingRentVehicle, setPendingRentVehicle] = useState<VehicleItem | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadHubs = useCallback(async () => {
    try {
      const { data } = await api.get<HubSummary[]>('/hubs');
      setHubs(data);
      if (!selectedHubId && data[0]) {
        const queryHub =
          typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('hub') : null;
        const matched = queryHub ? data.find((h) => h.id === queryHub) : undefined;
        setSelectedHubId(matched ? matched.id : data[0].id);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể tải danh sách Hub.'));
    } finally {
      setLoading(false);
    }
  }, [selectedHubId]);

  const loadHubDetail = useCallback(async (hubId: string) => {
    if (!hubId) return;
    try {
      const [detailRes, incRes] = await Promise.all([
        api.get<HubDetail>(`/hubs/${hubId}`),
        api.get<IncentivePreview>(`/incentives/hubs/${hubId}/preview`).catch(() => ({ data: null })),
      ]);
      setHubDetail(detailRes.data);
      setIncentive(incRes.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể tải chi tiết Hub.'));
    }
  }, []);

  useEffect(() => {
    void loadHubs();
  }, [loadHubs]);

  useEffect(() => {
    if (selectedHubId) void loadHubDetail(selectedHubId);
  }, [selectedHubId, loadHubDetail]);

  useEffect(() => {
    const socket = getSocket();
    const onHubUpdated = () => {
      void loadHubs();
      if (selectedHubId) void loadHubDetail(selectedHubId);
    };
    const onTelemetry = (payload: {
      updates?: Array<{ vehicle_id: string; battery_pct: number; status: string }>;
    }) => {
      if (!payload?.updates?.length) return;
      const updateMap = new Map(payload.updates.map((u) => [String(u.vehicle_id), u]));
      setHubDetail((prev) => {
        if (!prev) return prev;
        let touched = false;
        const nextVehicles = prev.vehicles.map((v) => {
          const upd = updateMap.get(String(v.id));
          if (!upd) return v;
          touched = true;
          return {
            ...v,
            battery_pct: upd.battery_pct,
            status: upd.status as VehicleItem['status'],
          };
        });
        return touched ? { ...prev, vehicles: nextVehicles } : prev;
      });
    };

    socket.on('hub:updated', onHubUpdated);
    socket.on('iot:telemetry', onTelemetry);
    return () => {
      socket.off('hub:updated', onHubUpdated);
      socket.off('iot:telemetry', onTelemetry);
    };
  }, [loadHubs, loadHubDetail, selectedHubId]);

  const handleReserveVehicle = async (vehicle: VehicleItem) => {
    setError('');
    setNotice('');
    setBusyId(`res-${vehicle.id}`);
    try {
      await api.post('/reservations', {
        hub_id: selectedHubId,
        vehicle_id: vehicle.id,
        reservation_type: 'RENTAL',
        expected_version: vehicle.version,
      });
      setNotice(`Đã giữ xe ${vehicle.code} trong ${BUSINESS_CONSTANTS.RESERVATION_HOLD_MINUTES} phút!`);
      router.push('/student/trips');
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể giữ xe.'));
      if (selectedHubId) void loadHubDetail(selectedHubId);
    } finally {
      setBusyId(null);
    }
  };

  const handleStartDirect = async (vehicle: VehicleItem) => {
    setError('');
    setNotice('');
    setBusyId(`start-${vehicle.id}`);
    try {
      await api.post('/trips/start', {
        vehicle_id: vehicle.id,
        expected_version: vehicle.version,
      });
      setPendingRentVehicle(null);
      setNotice(
        lang === 'en'
          ? `Unlocked ${vehicle.code} — Have a safe ride!`
          : `Đã mở khóa xe ${vehicle.code} — Chúc bạn di chuyển an toàn!`,
      );
      router.push('/student/trips');
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể mở khóa xe ngay.'));
      if (selectedHubId) void loadHubDetail(selectedHubId);
    } finally {
      setBusyId(null);
    }
  };

  const handleReserveSlot = async (slot: ParkingSlotItem) => {
    setError('');
    setNotice('');
    setBusyId(`slot-${slot.id}`);
    try {
      await api.post('/reservations', {
        hub_id: selectedHubId,
        parking_slot_id: slot.id,
        reservation_type: 'PRIVATE_PARKING',
        expected_version: slot.version,
      });
      setNotice(
        lang === 'en'
          ? `Slot ${slot.slot_code} held for ${BUSINESS_CONSTANTS.RESERVATION_HOLD_MINUTES} min!`
          : `Đã đặt giữ chỗ ${slot.slot_code} trong ${BUSINESS_CONSTANTS.RESERVATION_HOLD_MINUTES} phút!`,
      );
      setPendingSlot(null);
      router.push('/student/trips');
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể giữ chỗ đỗ.'));
      if (selectedHubId) void loadHubDetail(selectedHubId);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  const availableSharedVehicles = (hubDetail?.vehicles ?? []).filter(
    (v) =>
      v.ownership_type === 'SHARED' &&
      v.status === 'AVAILABLE' &&
      (vehicleFilter === 'ALL' || v.vehicle_type === vehicleFilter),
  );

  const stats = hubDetail?.stats;

  return (
    <div className="space-y-4">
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

      {/* Thanh chuyển chế độ Bản đồ | Danh sách */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {lang === 'en' ? `VNU-HCM Hubs (${hubs.length})` : `Mạng lưới trạm (${hubs.length})`}
        </p>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
              viewMode === 'map'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            {lang === 'en' ? 'Map' : 'Bản đồ'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
              viewMode === 'list'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            {lang === 'en' ? 'List' : 'Danh sách'}
          </button>
        </div>
      </div>

      {/* Bản đồ Leaflet + OpenStreetMap */}
      {viewMode === 'map' && (
        <HubLeafletMap hubs={hubs} selectedHubId={selectedHubId} onSelectHub={setSelectedHubId} />
      )}

      {/* Thanh chọn nhanh Hub */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {hubs.map((hub) => {
          const active = hub.id === selectedHubId;
          const isOverloaded = hub.stats?.is_overloaded ?? hub.is_overloaded ?? false;
          return (
            <button
              key={hub.id}
              type="button"
              onClick={() => setSelectedHubId(hub.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>{hub.name}</span>
              {isOverloaded && <AlertTriangle className="h-3 w-3 text-rose-300" />}
            </button>
          );
        })}
      </div>

      {/* Chi tiết Hub đang chọn */}
      {hubDetail && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">{hubDetail.name}</h2>
                <p className="text-[11px] text-slate-500">
                  {t('map.type')}: {formatHubType(hubDetail.hub_type, lang)} · {t('map.occupancy')}:{' '}
                  <strong>{stats?.occupancy_pct ?? 0}%</strong>
                </p>
              </div>
              <Link
                href={`/student/incidents?hub_id=${hubDetail.id}`}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {t('map.reportIncident')}
              </Link>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-emerald-50 p-2 dark:bg-emerald-950/40">
                <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  {stats?.available_vehicles ?? 0}
                </p>
                <p className="text-[10px] text-slate-500">{t('map.availVehicles')}</p>
              </div>
              <div className="rounded-xl bg-sky-50 p-2 dark:bg-sky-950/40">
                <p className="text-lg font-bold text-sky-700 dark:text-sky-400">
                  {stats?.available_slots ?? 0}
                </p>
                <p className="text-[10px] text-slate-500">{t('map.availSlots')}</p>
              </div>
              <div className="rounded-xl bg-amber-50 p-2 dark:bg-amber-950/40">
                <p className="text-lg font-bold text-amber-700 dark:text-amber-400">
                  {stats?.available_chargers ?? 0}
                </p>
                <p className="text-[10px] text-slate-500">{t('map.availChargers')}</p>
              </div>
            </div>

            {incentive && (incentive.discount_pct > 0 || incentive.bonus_points > 0) && (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-3.5 py-2.5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                <Gift className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold">{t('map.returnIncentive')}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    {incentive.discount_pct > 0 && (
                      <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-white">
                        {lang === 'en'
                          ? `${incentive.discount_pct}% ${t('map.discountTripSuffix')}`
                          : `${t('map.discount')} ${incentive.discount_pct}% ${t('map.discountTripSuffix')}`}
                      </span>
                    )}
                    {incentive.bonus_points > 0 && (
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-900/60 dark:text-emerald-200 dark:ring-emerald-800">
                        +{incentive.bonus_points} {t('common.greenPoints')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Sơ đồ bãi đỗ + chú thích 3 màu */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <ParkingSquare className="h-4 w-4 text-sky-600" />
                {t('map.slotsHeader')}
              </h3>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>{t('map.slotsSub')}</span>
                <div className="flex items-center gap-2.5 text-[10px]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" /> {t('map.slotFree')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-amber-500" /> {t('map.slotHeld')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-slate-400" /> {t('map.slotOccupied')}
                  </span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {hubDetail.parking_slots.map((slot) => {
                const isAvail = slot.status === 'AVAILABLE';
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={!isAvail || busyId !== null}
                    onClick={() => setPendingSlot(slot)}
                    title={
                      slot.charging_points
                        ? `${slot.slot_code} · ${t('charging.chargerPoint')} ${slot.charging_points.power_kw}kW (${formatStatus(slot.charging_points.status, lang)})`
                        : `${slot.slot_code} (${formatStatus(slot.status, lang)})`
                    }
                    className={`flex flex-col items-center justify-center rounded-xl border p-1.5 text-[10px] font-bold transition ${
                      isAvail
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : slot.status === 'RESERVED'
                          ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/30'
                          : slot.status === 'OCCUPIED'
                            ? 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-slate-800'
                            : 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-900 dark:bg-rose-950/40'
                    }`}
                  >
                    <span>{slot.slot_code}</span>
                    {slot.has_charger && (
                      <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-normal">
                        <Zap className="h-2.5 w-2.5 text-amber-500" />
                        {slot.charging_points ? `${slot.charging_points.power_kw}kW` : t('map.chargerLabel')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Danh sách xe dùng chung */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <Bike className="h-4 w-4 text-emerald-600" />
                {t('map.vehiclesHeader')} ({availableSharedVehicles.length})
              </h3>
              <div className="flex gap-1">
                {(['ALL', 'E_BIKE', 'E_MOTO'] as const).map((tp) => (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => setVehicleFilter(tp)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                      vehicleFilter === tp
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {tp === 'ALL' ? t('common.all') : formatVehicleType(tp, lang)}
                  </button>
                ))}
              </div>
            </div>

            {availableSharedVehicles.length === 0 ? (
              <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                {t('map.noVehicles')}
              </p>
            ) : (
              availableSharedVehicles.map((v) => {
                const lowBattery = v.battery_pct < BUSINESS_CONSTANTS.MIN_BATTERY_TO_RENT_PCT;
                const BatteryIcon =
                  v.battery_pct >= 70 ? BatteryFull : v.battery_pct >= 30 ? BatteryMedium : BatteryLow;
                return (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold">
                          {formatVehicleType(v.vehicle_type, lang)} ·{' '}
                          <span className="font-semibold text-slate-500 dark:text-slate-400">{v.code}</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatTripRate(v.vehicle_type, lang)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          lowBattery
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        }`}
                      >
                        <BatteryIcon className="h-3.5 w-3.5" />
                        {v.battery_pct}%
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={lowBattery || busyId !== null}
                        onClick={() => void handleReserveVehicle(v)}
                        className="rounded-xl border border-emerald-600 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-40 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                      >
                        {busyId === `res-${v.id}` ? t('map.reserving') : t('map.reserve15m')}
                      </button>
                      <button
                        type="button"
                        disabled={lowBattery || busyId !== null}
                        onClick={() => setPendingRentVehicle(v)}
                        className="rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                      >
                        {busyId === `start-${v.id}` ? t('map.unlocking') : t('map.unlockNow')}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* Popup xác nhận thuê xe (mở khóa ngay) */}
      {pendingRentVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <KeyRound className="h-4 w-4 text-emerald-600" />
                {t('map.rentConfirmTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setPendingRentVehicle(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
              <div className="flex justify-between">
                <span className="text-slate-500">{t('map.rentConfirmVehicle')}</span>
                <span className="font-bold">
                  {formatVehicleType(pendingRentVehicle.vehicle_type, lang)} · {pendingRentVehicle.code}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('common.battery')}</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {pendingRentVehicle.battery_pct}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('map.rentConfirmRate')}</span>
                <span className="font-semibold">{formatTripRate(pendingRentVehicle.vehicle_type, lang)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 dark:border-slate-700">
                <span className="text-slate-500">{t('wallet.balance')}</span>
                <span
                  className={`font-bold ${
                    Number(user?.wallet_balance ?? 0) < BUSINESS_CONSTANTS.MIN_BALANCE_TO_RENT
                      ? 'text-rose-600 dark:text-rose-400'
                      : ''
                  }`}
                >
                  {formatCurrency(Number(user?.wallet_balance ?? 0), lang)}
                </span>
              </div>
            </div>

            {Number(user?.wallet_balance ?? 0) < BUSINESS_CONSTANTS.MIN_BALANCE_TO_RENT ? (
              <div className="mt-2.5 flex items-center justify-between rounded-lg bg-rose-50 px-3 py-2 text-[11px] text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                <span>{t('map.rentMinBalanceWarn')}</span>
                <Link href="/student/wallet" className="shrink-0 font-bold underline">
                  {t('charging.topUpNow')}
                </Link>
              </div>
            ) : (
              <p className="mt-2.5 text-xs text-slate-500">{t('map.rentConfirmNote')}</p>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPendingRentVehicle(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={
                  busyId !== null ||
                  Number(user?.wallet_balance ?? 0) < BUSINESS_CONSTANTS.MIN_BALANCE_TO_RENT
                }
                onClick={() => void handleStartDirect(pendingRentVehicle)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {busyId === `start-${pendingRentVehicle.id}` ? t('map.unlocking') : t('map.rentConfirmBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup xác nhận đặt chỗ đỗ xe cá nhân */}
      {pendingSlot && hubDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <ParkingSquare className="h-4 w-4 text-emerald-600" />
                {t('map.slotConfirmTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setPendingSlot(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
              <p>
                <span className="text-slate-500">{t('common.hub')}:</span>{' '}
                <strong>{hubDetail.name}</strong>
              </p>
              <p>
                <span className="text-slate-500">{t('trips.slotPrefix')}:</span>{' '}
                <strong>{pendingSlot.slot_code}</strong>
                {pendingSlot.charging_points
                  ? ` · ⚡ ${t('charging.chargerPoint')} ${pendingSlot.charging_points.power_kw} kW`
                  : ''}
              </p>
            </div>

            <p className="mt-2.5 text-xs text-slate-500">{t('map.slotConfirmDesc')}</p>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPendingSlot(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void handleReserveSlot(pendingSlot)}
                className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {busyId === `slot-${pendingSlot.id}` ? t('map.reserving') : t('map.slotConfirmBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
