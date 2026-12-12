'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BatteryCharging,
  Bike,
  Building2,
  RefreshCw,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { api } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { OperatorAlert } from '@/components/operator/OperatorShell';

interface HubOverview {
  id: string;
  name: string;
  hub_type?: string;
  max_parking_capacity?: number;
  occupancy_pct?: number;
  is_overloaded?: boolean;
  available_vehicles?: number;
  available_chargers?: number;
  available_slots?: number;
}

export default function OperatorDashboardPage() {
  const [hubs, setHubs] = useState<HubOverview[]>([]);
  const [openIncidents, setOpenIncidents] = useState<number>(0);
  const [alerts, setAlerts] = useState<OperatorAlert[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hubsRes, incidentsRes] = await Promise.all([
        api.get<HubOverview[]>('/hubs'),
        api.get<{ status?: string }[]>('/incidents').catch(() => ({ data: [] })),
      ]);
      setHubs(hubsRes.data ?? []);
      const activeCount = (incidentsRes.data ?? []).filter(
        (i) => i.status !== 'RESOLVED' && i.status !== 'CLOSED',
      ).length;
      setOpenIncidents(activeCount);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const socket = getSocket();
    const onAlert = (payload: Partial<OperatorAlert>) => {
      const item: OperatorAlert = {
        id: payload.id ?? String(Date.now()),
        type: payload.type ?? 'ALERT',
        severity: payload.severity ?? 'HIGH',
        message: payload.message ?? 'Cảnh báo vận hành mới',
        hub_name: payload.hub_name,
        timestamp: payload.timestamp ?? new Date().toISOString(),
      };
      setAlerts((prev) => [item, ...prev].slice(0, 15));
      void loadData();
    };

    const onHubUpdated = () => {
      void loadData();
    };

    socket.on('operator:alert', onAlert);
    socket.on('hub:updated', onHubUpdated);
    return () => {
      socket.off('operator:alert', onAlert);
      socket.off('hub:updated', onHubUpdated);
    };
  }, [loadData]);

  const totalVehicles = hubs.reduce((sum, h) => sum + (h.available_vehicles ?? 0), 0);
  const totalChargers = hubs.reduce((sum, h) => sum + (h.available_chargers ?? 0), 0);
  const overloadedHubs = hubs.filter((h) => h.is_overloaded || (h.occupancy_pct ?? 0) >= 80).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Tổng quan vận hành (KPI)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Giám sát toàn mạng lưới Hub, tải trạm sạc và cảnh báo real-time
          </p>
        </div>

        
      </div>

      {/* 4 Thẻ KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Mạng lưới Hub</span>
            <Building2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold">{hubs.length}</p>
          <p className="mt-1 text-xs text-slate-500">{overloadedHubs} Hub đang quá tải (≥80%)</p>
        </div>

        <Link
          href="/operator/redistribution"
          className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-emerald-400 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Xe sẵn sàng</span>
            <Bike className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {totalVehicles}
          </p>
          <p className="mt-1 text-xs text-slate-500">Bấm để điều chuyển đội xe →</p>
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Trụ sạc khả dụng</span>
            <Zap className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-600 dark:text-blue-400">
            {totalChargers}
          </p>
          <p className="mt-1 text-xs text-slate-500">Sẵn sàng cấp nguồn</p>
        </div>

        <Link
          href="/operator/incidents"
          className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-rose-400 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Sự cố chưa xử lý</span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {openIncidents}
          </p>
          <p className="mt-1 text-xs text-slate-500">Bấm để mở danh sách sự cố →</p>
        </Link>
      </div>

      {/* Bảng trạng thái Hub + Feed cảnh báo Real-time */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 xl:col-span-2">
          <h3 className="mb-3 text-sm font-bold">Trạng thái lấp đầy các Hub</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3">Tên Hub</th>
                  <th className="py-2 px-2">Lấp đầy</th>
                  <th className="py-2 px-2">Xe sẵn sàng</th>
                  <th className="py-2 px-2">Trụ sạc trống</th>
                  <th className="py-2 pl-2 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {hubs.map((h) => {
                  const pct = Math.round(h.occupancy_pct ?? 0);
                  const overloaded = h.is_overloaded || pct >= 80;
                  return (
                    <tr key={h.id}>
                      <td className="py-3 pr-3 font-semibold">{h.name}</td>
                      <td className="py-3 px-2">{pct}%</td>
                      <td className="py-3 px-2 font-medium text-emerald-600 dark:text-emerald-400">
                        {h.available_vehicles ?? 0}
                      </td>
                      <td className="py-3 px-2 font-medium text-blue-600 dark:text-blue-400">
                        {h.available_chargers ?? 0}
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            overloaded
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                          }`}
                        >
                          {overloaded ? 'Quá tải' : 'Ổn định'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Luồng cảnh báo operator:alert */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Cảnh báo Live
            </h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold dark:bg-slate-800">
              {alerts.length}
            </span>
          </div>

          {alerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500 dark:border-slate-800">
              <BatteryCharging className="mb-2 h-6 w-6 text-emerald-500" />
              Chưa có cảnh báo mới
            </div>
          ) : (
            <div className="space-y-2.5">
              {alerts.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs dark:border-rose-900/60 dark:bg-rose-950/40"
                >
                  <div className="flex items-center justify-between font-bold text-rose-700 dark:text-rose-400">
                    <span>{a.severity || 'ALERT'}</span>
                    <span className="font-normal text-slate-500">
                      {new Date(a.timestamp).toLocaleTimeString('vi-VN')}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-800 dark:text-slate-200">{a.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}