'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AxiosError } from 'axios';
import {
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bike,
  Gift,
  Info,
  LayoutDashboard,
  Leaf,
  List,
  LogIn,
  LogOut,
  Map as MapIcon,
  MapPin,
  ParkingSquare,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { api } from '@/lib/api';
import { formatStatus, formatTripRate, formatVehicleType, useT } from '@/lib/i18n';
import { getSocket } from '@/lib/socket';
import { useAuthStore } from '@/store/auth.store';
import { HubDetail, HubSummary, IncentivePreview, ParkingSlotItem, VehicleItem } from '@/type';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const HubLeafletMap = dynamic(
  () => import('@/components/Student/HubLeafletMap').then((mod) => mod.HubLeafletMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-56 items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Đang tải bản đồ...
      </div>
    ),
  },
);
type FilterTab = 'ALL' | 'E_MOTO' | 'E_BIKE';
const getBatteryBadgeClass = (pct: number) => {
  if (pct < 30) {
    return 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-400';
  }
  if (pct < 60) {
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400';
  }
  return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400';
};
export default function HomePage() {
  const router = useRouter();
  const { user, isInitialized, fetchMe, logout, setLanguage } = useAuthStore();
  const { t, lang } = useT();

  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [selectedHubId, setSelectedHubId] = useState<string>('');
  const [hubDetail, setHubDetail] = useState<HubDetail | null>(null);
  const [incentive, setIncentive] = useState<IncentivePreview | null>(null);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [loading, setLoading] = useState(true);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [slotNotice, setSlotNotice] = useState<{
    slot: ParkingSlotItem;
    canPromptLogin: boolean;
    canOpenStudentMap: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isInitialized) {
      void fetchMe();
    }
  }, [isInitialized, fetchMe]);

  const loadHubs = useCallback(async () => {
    const { data } = await api.get<HubSummary[]>('/hubs');
    setHubs(data);
    setSelectedHubId((prev) => prev || data[0]?.id || '');
  }, []);

  const loadHubDetail = useCallback(async (hubId: string) => {
    if (!hubId) return;
    const [detailRes, incentiveRes] = await Promise.all([
      api.get<HubDetail>(`/hubs/${hubId}`),
      api.get<IncentivePreview>(`/incentives/hubs/${hubId}/preview`).catch(() => ({ data: null })),
    ]);
    setHubDetail(detailRes.data);
    setIncentive(incentiveRes.data);
  }, []);

  useEffect(() => {
    void loadHubs()
      .catch(() => setMessage({ type: 'err', text: 'Không thể tải danh sách Hub. Vui lòng thử lại.' }))
      .finally(() => setLoading(false));
  }, [loadHubs]);

  useEffect(() => {
    if (selectedHubId) {
      setSlotNotice(null);
      void loadHubDetail(selectedHubId);
    }
  }, [selectedHubId, loadHubDetail]);

  useEffect(() => {
    const socket = getSocket();
    const onHubUpdated = () => {
      void loadHubs();
      if (selectedHubId) void loadHubDetail(selectedHubId);
    };
    socket.on('hub:updated', onHubUpdated);
    socket.on('iot:telemetry', onHubUpdated);
    return () => {
      socket.off('hub:updated', onHubUpdated);
      socket.off('iot:telemetry', onHubUpdated);
    };
  }, [selectedHubId, loadHubs, loadHubDetail]);

  const loginRedirectHref = selectedHubId
    ? `/login?redirect=${encodeURIComponent(`/student?hub=${selectedHubId}`)}`
    : '/login';

  const handleSlotClick = (slot: ParkingSlotItem) => {
    const isEn = lang === 'en';
    if (slot.status === 'AVAILABLE') {
      const chargerSuffix = slot.has_charger
        ? isEn
          ? ' (with charger)'
          : ' (có trụ sạc)'
        : '';
      if (!user) {
        setSlotNotice({
          slot,
          canPromptLogin: true,
          canOpenStudentMap: false,
          text: isEn
            ? `Slot ${slot.slot_code} is available${chargerSuffix}. Sign in to reserve it.`
            : `Ô ${slot.slot_code} đang trống${chargerSuffix}. Đăng nhập để đặt giữ chỗ.`,
        });
        return;
      }
      if (user.role === 'STUDENT') {
        setSlotNotice({
          slot,
          canPromptLogin: false,
          canOpenStudentMap: true,
          text: isEn
            ? `Slot ${slot.slot_code} is available${chargerSuffix}. Open the Student Map to reserve this slot.`
            : `Ô ${slot.slot_code} đang trống${chargerSuffix}. Mở bản đồ sinh viên để đặt giữ chỗ.`,
        });
        return;
      }
      setSlotNotice({
        slot,
        canPromptLogin: false,
        canOpenStudentMap: false,
        text: isEn
          ? `Slot ${slot.slot_code} is currently available${chargerSuffix}.`
          : `Ô ${slot.slot_code} hiện đang trống${chargerSuffix}.`,
      });
      return;
    }

    const statusText =
      slot.status === 'RESERVED'
        ? isEn
          ? `Slot ${slot.slot_code} is currently reserved.`
          : `Ô ${slot.slot_code} đang được giữ chỗ.`
        : slot.status === 'MAINTENANCE'
          ? isEn
            ? `Slot ${slot.slot_code} is currently under maintenance.`
            : `Ô ${slot.slot_code} hiện đang bảo trì.`
          : isEn
            ? `Slot ${slot.slot_code} is currently occupied.`
            : `Ô ${slot.slot_code} đang được sử dụng.`;

    setSlotNotice({
      slot,
      canPromptLogin: false,
      canOpenStudentMap: false,
      text: statusText,
    });
  };

  const handleReserve = async (vehicle: VehicleItem) => {
    if (!user) {
      router.push(loginRedirectHref);
      return;
    }

    if (user.role !== 'STUDENT') {
      setMessage({ type: 'err', text: 'Chỉ tài khoản Sinh viên mới có thể đặt xe.' });
      return;
    }

    setBookingId(vehicle.id);
    setMessage(null);
    try {
      await api.post('/reservations', {
        hub_id: selectedHubId,
        vehicle_id: vehicle.id,
        reservation_type: 'RENTAL',
        expected_version: vehicle.version,
      });
      setMessage({ type: 'ok', text: `Đã giữ xe ${vehicle.code} trong 15 phút!` });
      setTimeout(() => router.push('/student/trips'), 800);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string | string[] }>;
      const msg = axiosErr.response?.data?.message;
      setMessage({ type: 'err', text: Array.isArray(msg) ? msg[0] : msg || 'Không thể đặt xe.' });
      await loadHubDetail(selectedHubId);
    } finally {
      setBookingId(null);
    }
  };

  const availableVehicles = (hubDetail?.vehicles ?? []).filter(
    (v) => v.status === 'AVAILABLE' && (filter === 'ALL' || v.vehicle_type === filter),
  );

  // Ưu tiên stats từ API /hubs/:id
  const totalSlots = hubDetail?.stats?.total_slots ?? hubDetail?.parking_slots?.length ?? 0;
  const availSlots =
    hubDetail?.stats?.available_slots ??
    hubDetail?.available_slots ??
    hubDetail?.parking_slots?.filter((s) => s.status === 'AVAILABLE').length ??
    0;
  const availChargers =
    hubDetail?.stats?.available_chargers ??
    hubDetail?.available_chargers ??
    hubDetail?.parking_slots?.filter((s) => s.has_charger && s.status === 'AVAILABLE').length ??
    0;
  const availVehicles =
    hubDetail?.stats?.available_vehicles ??
    hubDetail?.available_vehicles ??
    hubDetail?.vehicles?.filter((v) => v.status === 'AVAILABLE').length ??
    0;
  const occupancyPct =
    typeof hubDetail?.stats?.occupancy_pct === 'number'
      ? Math.round(hubDetail.stats.occupancy_pct)
      : typeof hubDetail?.occupancy_pct === 'number' && !Number.isNaN(hubDetail.occupancy_pct)
        ? Math.round(hubDetail.occupancy_pct)
        : totalSlots > 0
          ? Math.round(((totalSlots - availSlots) / totalSlots) * 100)
          : 0;
  const isOverloaded = hubDetail?.stats?.is_overloaded ?? hubDetail?.is_overloaded ?? occupancyPct >= 80;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Header công khai có nút Đăng nhập / Đăng ký hoặc Đăng xuất */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {lang === 'en' ? 'VNU-HCM' : 'ĐHQG-HCM'}
            </p>
            <h1 className="truncate text-sm font-bold tracking-tight">SMART E-MOBILITY HUB</h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!user ? (
              <>
                <Link
                  href="/login"
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {t('auth.login')}
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {t('auth.register')}
                </Link>
              </>
            ) : (
              <>
                <Link
                  href={user.role === 'OPERATOR' ? '/operator' : '/student'}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  {user.role === 'OPERATOR' ? (
                    <>
                      <LayoutDashboard className="h-3.5 w-3.5" />
                      Command Center
                    </>
                  ) : (
                    <>
                      <Leaf className="h-3.5 w-3.5" />
                      {user.green_points.toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN')} {t('common.pointsUnit')}
                    </>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  title={t('common.logout')}
                  aria-label={t('common.logout')}
                  className="inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-300 px-2 text-xs font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void setLanguage(lang === 'vi' ? 'en' : 'vi')}
              className="flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {lang.toUpperCase()}
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-md space-y-4 px-4 pb-10 pt-4">
        {/* Banner nhắc đăng nhập cho khách chưa có phiên */}
        {isInitialized && !user && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
            <span>{t('home.guestBanner')}</span>
            <Link href="/login" className="shrink-0 font-bold text-emerald-700 underline dark:text-emerald-400">
              {t('auth.login')}
            </Link>
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">{t('home.loadingHubs')}</p>
        ) : (
          <>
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

            {/* Bản đồ đồng bộ với selectedHubId */}
            {viewMode === 'map' && hubs.length > 0 && (
              <HubLeafletMap
                hubs={hubs}
                selectedHubId={selectedHubId}
                onSelectHub={setSelectedHubId}
              />
            )}

            {/* Chọn Hub */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {hubs.map((h) => (
                <button
                  key={h.id}
                  onClick={() => setSelectedHubId(h.id)}
                  className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                    selectedHubId === h.id
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {h.name}
                </button>
              ))}
            </div>

            {/* Thông tin Hub đang chọn */}
            {hubDetail && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-lg font-bold">{hubDetail.name}</h2>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                      <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                      {hubDetail.address || t('home.campusAddress')}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      isOverloaded
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                    }`}
                  >
                    {occupancyPct}% {t('home.fullPct')}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-emerald-50 p-2 dark:bg-emerald-950/40">
                    <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                      {availVehicles}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{t('map.availVehicles')}</p>
                  </div>
                  <div className="rounded-xl bg-blue-50 p-2 dark:bg-blue-950/40">
                    <p className="text-base font-bold text-blue-600 dark:text-blue-400">
                      {availChargers}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{t('map.availChargers')}</p>
                  </div>
                  <div className="rounded-xl bg-slate-100 p-2 dark:bg-slate-800">
                    <p className="text-base font-bold">{availSlots}</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{t('map.availSlots')}</p>
                  </div>
                </div>
              </section>
            )}

            {/* Banner ưu đãi khi trả xe tại trạm */}
            {incentive && (incentive.bonus_points > 0 || incentive.discount_pct > 0) && (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-3.5 py-2.5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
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

            {/* Sơ đồ bãi đỗ */}
            {hubDetail && hubDetail.parking_slots?.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 space-y-1.5">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold">
                    <ParkingSquare className="h-4 w-4 text-sky-600" />
                    <span>
                      {lang === 'en'
                        ? `Parking Layout · ${availSlots}/${totalSlots} free`
                        : `Sơ đồ bãi đỗ · ${availSlots}/${totalSlots} ô trống`}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    {user?.role === 'STUDENT'
                      ? lang === 'en'
                        ? 'Select an available slot to reserve'
                        : 'Chọn ô trống để đặt chỗ'
                      : lang === 'en'
                        ? 'Select a slot for details'
                        : 'Chọn ô để xem chi tiết'}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      {t('map.slotFree')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-flex h-2.5 w-2.5 items-center justify-center rounded-full bg-blue-500" />
                      <Zap className="h-2.5 w-2.5 text-blue-500" />
                      {lang === 'en' ? 'Free (charger)' : 'Trống (có sạc)'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                      {t('map.slotHeld')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                      {t('map.slotOccupied')}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {hubDetail.parking_slots.map((slot) => {
                    const colorMap = {
                      AVAILABLE: slot.has_charger
                        ? 'bg-blue-500 text-white hover:bg-blue-600'
                        : 'bg-emerald-500 text-white hover:bg-emerald-600',
                      RESERVED: 'bg-amber-500 text-white hover:bg-amber-600',
                      OCCUPIED:
                        'bg-slate-200 text-slate-600 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700',
                      MAINTENANCE: 'bg-rose-500 text-white hover:bg-rose-600',
                    };
                    const isSelected = slotNotice?.slot.id === slot.id;
                    return (
                      <button
                        type="button"
                        key={slot.id}
                        onClick={() => handleSlotClick(slot)}
                        className={`flex h-9 cursor-pointer flex-col items-center justify-center rounded-lg text-[10px] font-bold transition active:scale-95 ${colorMap[slot.status]} ${
                          isSelected ? 'ring-2 ring-slate-900 ring-offset-1 dark:ring-white dark:ring-offset-slate-900' : ''
                        }`}
                        title={`${slot.slot_code} - ${formatStatus(slot.status, lang)}`}
                      >
                        {slot.has_charger && <Zap className="h-2.5 w-2.5" />}
                        <span>{slot.slot_code}</span>
                      </button>
                    );
                  })}
                </div>

                {slotNotice && (
                  <div
                    className={`mt-3 rounded-xl border p-3 text-xs ${
                      slotNotice.canPromptLogin || slotNotice.canOpenStudentMap
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <p className="font-medium leading-relaxed">{slotNotice.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSlotNotice(null)}
                        aria-label={t('common.close')}
                        className="rounded p-0.5 text-slate-400 hover:bg-black/5 hover:text-slate-700 dark:hover:bg-white/10"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {slotNotice.canPromptLogin && (
                      <div className="mt-2.5 flex justify-end">
                        <Link
                          href={loginRedirectHref}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          {lang === 'en' ? 'Sign in now' : 'Đăng nhập ngay'}
                        </Link>
                      </div>
                    )}
                    {slotNotice.canOpenStudentMap && (
                      <div className="mt-2.5 flex justify-end">
                        <Link
                          href={`/student?hub=${selectedHubId}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          {lang === 'en' ? 'Reserve on Map' : 'Đặt chỗ trên bản đồ'}
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Thông báo */}
            {message && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                  message.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400'
                }`}
              >
                {message.text}
              </div>
            )}

            {/* Bộ lọc loại xe */}
            <div className="flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
              {(['ALL', 'E_MOTO', 'E_BIKE'] as const).map((key) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    filter === key
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {key === 'ALL' ? t('common.all') : formatVehicleType(key, lang)}
                </button>
              ))}
            </div>

            {/* Danh sách xe sẵn sàng */}
            <div className="space-y-2.5">
              {availableVehicles.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500 dark:border-slate-700">
                  {t('map.noVehicles')}
                </p>
              ) : (
                availableVehicles.map((v) => {
                  const BatteryIcon =
                    v.battery_pct >= 70 ? BatteryFull : v.battery_pct >= 30 ? BatteryMedium : BatteryLow;
                  return (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                          <Bike className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold">
                            {formatVehicleType(v.vehicle_type, lang)} ·{' '}
                            <span className="font-semibold text-slate-500 dark:text-slate-400">{v.code}</span>
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${getBatteryBadgeClass(v.battery_pct)}`}
                            >
                              <BatteryIcon className="h-3.5 w-3.5" />
                              {v.battery_pct}%
                            </span>
                            <span className="text-slate-500">{formatTripRate(v.vehicle_type, lang)}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        disabled={bookingId === v.id || v.battery_pct < 15}
                        onClick={() => handleReserve(v)}
                        className="min-h-10 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {!user
                          ? t('home.loginToReserve')
                          : bookingId === v.id
                            ? t('map.reserving')
                            : t('map.reserve15m')}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}