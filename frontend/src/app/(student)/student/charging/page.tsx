'use client';

import { useCallback, useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { BatteryCharging, PlugZap, Square, Zap } from 'lucide-react';
import { api } from '@/lib/api';
import { HubDetail, HubSummary } from '@/type';

interface ChargingSession {
  id: string;
  charging_point_id: string;
  status: 'ACTIVE' | 'COMPLETED';
  started_at: string;
  energy_kwh?: number;
  total_cost?: number;
}

export default function StudentChargingPage() {
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [selectedHubId, setSelectedHubId] = useState('');
  const [hubDetail, setHubDetail] = useState<HubDetail | null>(null);
  const [activeSession, setActiveSession] = useState<ChargingSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadHubs = useCallback(async () => {
    const { data } = await api.get<HubSummary[]>('/hubs');
    setHubs(data ?? []);
    setSelectedHubId((prev) => prev || data[0]?.id || '');
  }, []);

  const loadHubDetail = useCallback(async (hubId: string) => {
    if (!hubId) return;
    const { data } = await api.get<HubDetail>(`/hubs/${hubId}`);
    setHubDetail(data);
  }, []);

  const loadActiveSession = useCallback(async () => {
    try {
      const { data } = await api.get<ChargingSession[]>('/charging/sessions/me');
      const active = (data ?? []).find((s) => s.status === 'ACTIVE') ?? null;
      setActiveSession(active);
    } catch {
      setActiveSession(null);
    }
  }, []);

  useEffect(() => {
    void Promise.all([loadHubs(), loadActiveSession()]).finally(() => setLoading(false));
  }, [loadHubs, loadActiveSession]);

  useEffect(() => {
    if (selectedHubId) void loadHubDetail(selectedHubId);
  }, [selectedHubId, loadHubDetail]);

  const handleStartCharging = async (slotId: string, slotCode: string) => {
    setBusyId(slotId);
    setNotice(null);
    try {
      const { data } = await api.post<ChargingSession>('/charging/start', {
        slot_id: slotId,
      });
      setActiveSession(data);
      setNotice({ type: 'ok', text: `Đã bắt đầu phiên sạc tại trụ ${slotCode}.` });
      await loadHubDetail(selectedHubId);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string | string[] }>;
      const msg = axiosErr.response?.data?.message;
      setNotice({
        type: 'err',
        text: Array.isArray(msg) ? msg[0] : msg || 'Không thể khởi động trụ sạc.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleStopCharging = async () => {
    if (!activeSession) return;
    setBusyId(activeSession.id);
    setNotice(null);
    try {
      await api.post(`/charging/${activeSession.id}/stop`);
      setActiveSession(null);
      setNotice({ type: 'ok', text: 'Đã dừng sạc và thanh toán cước thành công.' });
      await loadHubDetail(selectedHubId);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string | string[] }>;
      const msg = axiosErr.response?.data?.message;
      setNotice({
        type: 'err',
        text: Array.isArray(msg) ? msg[0] : msg || 'Không thể dừng phiên sạc.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const chargerSlots = (hubDetail?.parking_slots ?? []).filter((s) => s.has_charger);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">Trạm sạc thông minh</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Chọn Hub và kích hoạt trụ sạc nhanh cho xe điện cá nhân
        </p>
      </div>

      {notice && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
            notice.type === 'ok'
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Phiên sạc đang chạy */}
      {activeSession && (
        <section className="rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-blue-700 dark:text-blue-400">
              <BatteryCharging className="h-5 w-5 animate-pulse" />
              <span className="text-sm font-bold">Đang sạc xe (#{activeSession.id})</span>
            </div>
            <button
              type="button"
              disabled={busyId === activeSession.id}
              onClick={() => void handleStopCharging()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <Square className="h-3.5 w-3.5" />
              Dừng sạc
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            Bắt đầu lúc: {new Date(activeSession.started_at).toLocaleTimeString('vi-VN')}
          </p>
        </section>
      )}

      {/* Chọn Hub */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {hubs.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => setSelectedHubId(h.id)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
              selectedHubId === h.id
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {h.name}
          </button>
        ))}
      </div>

      {/* Danh sách trụ sạc */}
      {loading ? (
        <p className="py-10 text-center text-xs text-slate-500">Đang tải danh sách trụ sạc...</p>
      ) : chargerSlots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-xs text-slate-500 dark:border-slate-700">
          Hub này hiện chưa có trụ sạc khả dụng.
        </div>
      ) : (
        <div className="space-y-2.5">
          {chargerSlots.map((slot) => {
            const isAvailable = slot.status === 'AVAILABLE';
            return (
              <div
                key={slot.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      isAvailable
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
                        : 'bg-slate-100 text-slate-400 dark:bg-slate-800'
                    }`}
                  >
                    <PlugZap className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">Trụ sạc {slot.slot_code}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <Zap className="h-3.5 w-3.5 text-amber-500" />
                      <span>{isAvailable ? 'Sẵn sàng • 3.500đ/kWh' : `Trạng thái: ${slot.status}`}</span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!isAvailable || !!activeSession || busyId === slot.id}
                  onClick={() => void handleStartCharging(slot.id, slot.slot_code)}
                  className="min-h-10 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-40"
                >
                  {busyId === slot.id ? 'Đang bật...' : 'Bắt đầu sạc'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}