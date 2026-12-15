'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AxiosError } from 'axios';
import {
  BatteryCharging,
  Bike,
  LayoutDashboard,
  Leaf,
  LogIn,
  LogOut,
  MapPin,
  UserPlus,
  Zap,
} from 'lucide-react';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAuthStore } from '@/store/auth.store';
import { HubDetail, HubSummary, IncentivePreview, VehicleItem } from '@/type';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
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
  const { user, isInitialized, fetchMe, logout } = useAuthStore();

  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [selectedHubId, setSelectedHubId] = useState<string>('');
  const [hubDetail, setHubDetail] = useState<HubDetail | null>(null);
  const [incentive, setIncentive] = useState<IncentivePreview | null>(null);
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [loading, setLoading] = useState(true);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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
    if (selectedHubId) void loadHubDetail(selectedHubId);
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

  const handleReserve = async (vehicle: VehicleItem) => {
    if (!user) {
      router.push('/login');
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

  // Tính dự phòng nếu API /hubs/:id chưa trả sẵn các trường tổng hợp
  const totalSlots = hubDetail?.parking_slots?.length ?? 0;
  const availSlots =
    hubDetail?.available_slots ??
    hubDetail?.parking_slots?.filter((s) => s.status === 'AVAILABLE').length ??
    0;
  const availChargers =
    hubDetail?.available_chargers ??
    hubDetail?.parking_slots?.filter((s) => s.has_charger && s.status === 'AVAILABLE').length ??
    0;
  const availVehicles =
    hubDetail?.available_vehicles ??
    hubDetail?.vehicles?.filter((v) => v.status === 'AVAILABLE').length ??
    0;
  const occupancyPct =
    typeof hubDetail?.occupancy_pct === 'number' && !Number.isNaN(hubDetail.occupancy_pct)
      ? Math.round(hubDetail.occupancy_pct)
      : totalSlots > 0
        ? Math.round(((totalSlots - availSlots) / totalSlots) * 100)
        : 0;
  const isOverloaded = hubDetail?.is_overloaded ?? occupancyPct >= 80;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Header công khai có nút Đăng nhập / Đăng ký hoặc Đăng xuất */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">ĐHQG-HCM</p>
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
                  Đăng nhập
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Đăng ký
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
                      {user.green_points.toLocaleString('vi-VN')} điểm
                    </>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                  className="inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-300 px-2 text-xs font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-md space-y-4 px-4 pb-10 pt-4">
        {/* Banner nhắc đăng nhập cho khách chưa có phiên */}
        {isInitialized && !user && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
            <span>Bạn đang xem ở chế độ khách. Đăng nhập để đặt xe & tích Điểm Xanh.</span>
            <Link href="/login" className="shrink-0 font-bold text-emerald-700 underline dark:text-emerald-400">
              Đăng nhập
            </Link>
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">Đang tải mạng lưới Hub...</p>
        ) : (
          <>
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
                      {hubDetail.address || 'Khu đô thị ĐHQG-HCM'}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      isOverloaded
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                    }`}
                  >
                    {occupancyPct}% lấp đầy
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-emerald-50 p-2 dark:bg-emerald-950/40">
                    <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                      {availVehicles}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">Xe sẵn sàng</p>
                  </div>
                  <div className="rounded-xl bg-blue-50 p-2 dark:bg-blue-950/40">
                    <p className="text-base font-bold text-blue-600 dark:text-blue-400">
                      {availChargers}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">Trụ sạc trống</p>
                  </div>
                  <div className="rounded-xl bg-slate-100 p-2 dark:bg-slate-800">
                    <p className="text-base font-bold">{availSlots}</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">Chỗ đỗ trống</p>
                  </div>
                </div>
              </section>
            )}

            {/* Banner ưu đãi RETURN_LOW_HUB */}
            {incentive && (incentive.bonus_points > 0 || incentive.discount_pct > 0) && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-medium text-white shadow-sm">
                <Leaf className="h-4 w-4 shrink-0" />
                <span>
                  Ưu đãi trả xe tại đây: +{incentive.bonus_points} Điểm Xanh
                  {incentive.discount_pct > 0 ? ` & giảm ${incentive.discount_pct}% cước` : ''}
                </span>
              </div>
            )}

            {/* Sơ đồ chỗ đỗ Live */}
            {hubDetail && hubDetail.parking_slots?.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Sơ đồ vị trí live ({hubDetail.parking_slots.length} chỗ)
                </h3>
                <div className="grid grid-cols-6 gap-1.5">
                  {hubDetail.parking_slots.map((slot) => {
                    const colorMap = {
                      AVAILABLE: slot.has_charger
                        ? 'bg-blue-500 text-white'
                        : 'bg-emerald-500 text-white',
                      RESERVED: 'bg-amber-500 text-white',
                      OCCUPIED: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
                      MAINTENANCE: 'bg-rose-500 text-white',
                    };
                    return (
                      <div
                        key={slot.id}
                        className={`flex h-9 flex-col items-center justify-center rounded-lg text-[10px] font-bold ${colorMap[slot.status]}`}
                        title={`${slot.slot_code} - ${slot.status}`}
                      >
                        {slot.has_charger && <Zap className="h-2.5 w-2.5" />}
                        <span>{slot.slot_code}</span>
                      </div>
                    );
                  })}
                </div>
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
              {(
                [
                  ['ALL', 'Tất cả'],
                  ['E_MOTO', 'Xe máy (E-MOTO)'],
                  ['E_BIKE', 'Xe đạp (E-BIKE)'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    filter === key
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Danh sách xe sẵn sàng */}
            <div className="space-y-2.5">
              {availableVehicles.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500 dark:border-slate-700">
                  Hiện không có xe khả dụng tại Hub này.
                </p>
              ) : (
                availableVehicles.map((v) => {
                  const isMoto = v.vehicle_type === 'E_MOTO';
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
                            {v.vehicle_type} #{v.code}
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${getBatteryBadgeClass(v.battery_pct)}`}
                            >
                              <BatteryCharging className="h-3.5 w-3.5" />
                              {v.battery_pct}% Pin
                            </span>
                            <span className="text-slate-500">
                              {isMoto ? '5.000đ + 1.000đ/p' : '2.000đ + 500đ/p'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        disabled={bookingId === v.id || v.battery_pct < 15}
                        onClick={() => handleReserve(v)}
                        className="min-h-10 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {!user
                          ? 'Đăng nhập để đặt'
                          : bookingId === v.id
                            ? 'Đang giữ...'
                            : 'Đặt trước (15p)'}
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