'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import { formatShortDateTime, formatVehicleType, useT } from '@/lib/i18n';
import { getSocket } from '@/lib/socket';
import { HubSummary, OrderStatus, RedistributionOrderItem, VehicleItem } from '@/type';

function formatOrderStatus(status: OrderStatus | string, isEn: boolean): string {
  const map: Record<string, { vi: string; en: string }> = {
    PENDING: { vi: 'Chờ thực hiện', en: 'Pending' },
    IN_PROGRESS: { vi: 'Đang chuyển', en: 'In Transit' },
    COMPLETED: { vi: 'Hoàn tất', en: 'Completed' },
    CANCELLED: { vi: 'Đã hủy', en: 'Cancelled' },
  };
  return map[status]?.[isEn ? 'en' : 'vi'] ?? status;
}

export default function OperatorRedistributionPage() {
  const { lang } = useT();
  const isEn = lang === 'en';

  const [orders, setOrders] = useState<RedistributionOrderItem[]>([]);
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [sourceVehicles, setSourceVehicles] = useState<VehicleItem[]>([]);

  const [fromHubId, setFromHubId] = useState('');
  const [toHubId, setToHubId] = useState('');
  const [selectedVehicleIds, setSelectedVehicleIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [ordersRes, hubsRes] = await Promise.all([
        api.get<RedistributionOrderItem[]>('/operations/redistributions'),
        api.get<HubSummary[]>('/hubs'),
      ]);
      setOrders(ordersRes.data);
      setHubs(hubsRes.data);
      if (!fromHubId && hubsRes.data[0]) setFromHubId(hubsRes.data[0].id);
      if (!toHubId && hubsRes.data[1]) setToHubId(hubsRes.data[1].id);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load transfers.' : 'Không thể tải danh sách điều chuyển.'));
    } finally {
      setLoading(false);
    }
  }, [fromHubId, toHubId, isEn]);

  const loadSourceVehicles = useCallback(async (hubId: string) => {
    if (!hubId) return;
    try {
      const { data } = await api.get<VehicleItem[]>('/vehicles', {
        params: { hub_id: hubId, status: 'AVAILABLE' },
      });
      setSourceVehicles(data.filter((v) => v.ownership_type === 'SHARED'));
      setSelectedVehicleIds([]);
    } catch {
      setSourceVehicles([]);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const socket = getSocket();
    const onUpdate = () => void loadData();
    socket.on('redistribution:updated', onUpdate);
    socket.on('hub:updated', onUpdate);
    return () => {
      socket.off('redistribution:updated', onUpdate);
      socket.off('hub:updated', onUpdate);
    };
  }, [loadData]);

  useEffect(() => {
    if (fromHubId) void loadSourceVehicles(fromHubId);
  }, [fromHubId, loadSourceVehicles]);

  const toggleVehicle = (id: string) => {
    setSelectedVehicleIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromHubId || !toHubId || fromHubId === toHubId) {
      setError(isEn ? 'Please select two different hubs.' : 'Vui lòng chọn Hub lấy xe và Hub nhận xe khác nhau.');
      return;
    }
    if (selectedVehicleIds.length === 0) {
      setError(isEn ? 'Select at least 1 available vehicle.' : 'Vui lòng chọn ít nhất 1 xe sẵn sàng để điều chuyển.');
      return;
    }
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.post('/operations/redistributions', {
        from_hub_id: fromHubId,
        to_hub_id: toHubId,
        vehicle_ids: selectedVehicleIds,
      });
      setNotice(
        isEn
          ? `Created transfer order for ${selectedVehicleIds.length} vehicles.`
          : `Đã tạo lệnh điều chuyển ${selectedVehicleIds.length} xe thành công.`,
      );
      setSelectedVehicleIds([]);
      await Promise.all([loadData(), loadSourceVehicles(fromHubId)]);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to create transfer order.' : 'Không thể tạo lệnh điều chuyển.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (orderId: string, action: 'start' | 'complete' | 'cancel') => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.patch(`/operations/redistributions/${orderId}/${action}`);
      const labels = isEn
        ? { start: 'started', complete: 'completed', cancel: 'cancelled' }
        : { start: 'đã bắt đầu thực hiện', complete: 'đã hoàn tất', cancel: 'đã hủy' };
      setNotice(
        isEn ? `Order #${orderId} ${labels[action]}.` : `Lệnh điều chuyển #${orderId} ${labels[action]}.`,
      );
      await Promise.all([loadData(), fromHubId ? loadSourceVehicles(fromHubId) : Promise.resolve()]);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Action failed.' : 'Thao tác lệnh điều chuyển thất bại.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{isEn ? 'Fleet Redistribution' : 'Điều chuyển xe liên Hub'}</h1>
          <p className="text-xs text-slate-500">
            {isEn
              ? 'Workflow: Pending → In Transit (vehicles temporarily locked) → Completed (moved to destination & reopened).'
              : 'Quy trình: Chờ thực hiện → Đang chuyển (tạm khóa xe) → Hoàn tất (chuyển về Hub đích & mở cho thuê).'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {isEn ? 'Refresh' : 'Làm mới'}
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

      {/* Form tạo lệnh điều chuyển */}
      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="flex items-center gap-1.5 text-sm font-bold">
          <Plus className="h-4 w-4 text-emerald-600" />
          {isEn ? 'Create Transfer Order' : 'Tạo lệnh điều chuyển mới'}
        </h2>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {isEn ? 'Source Hub' : 'Hub lấy xe'}
            </label>
            <select
              value={fromHubId}
              onChange={(e) => setFromHubId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({isEn ? 'Ready' : 'Sẵn sàng'}: {h.stats?.available_vehicles ?? h.available_vehicles ?? 0})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              {isEn ? 'Destination Hub' : 'Hub nhận xe'}
            </label>
            <select
              value={toHubId}
              onChange={(e) => setToHubId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({isEn ? 'Occupancy' : 'Lấp đầy'}: {Math.round(h.stats?.occupancy_pct ?? h.occupancy_pct ?? 0)}%)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {isEn
                ? `Select vehicles to transfer (${selectedVehicleIds.length}/${sourceVehicles.length})`
                : `Chọn xe cần điều chuyển (${selectedVehicleIds.length}/${sourceVehicles.length})`}
            </span>
            {sourceVehicles.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedVehicleIds(
                    selectedVehicleIds.length === sourceVehicles.length
                      ? []
                      : sourceVehicles.map((v) => v.id),
                  )
                }
                className="text-xs font-semibold text-emerald-600 hover:underline"
              >
                {selectedVehicleIds.length === sourceVehicles.length
                  ? isEn
                    ? 'Clear all'
                    : 'Bỏ chọn tất cả'
                  : isEn
                    ? 'Select all'
                    : 'Chọn tất cả'}
              </button>
            )}
          </div>

          {sourceVehicles.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-800">
              {isEn
                ? 'No ready shared vehicles at the source hub.'
                : 'Không có xe dùng chung nào đang sẵn sàng tại Hub lấy xe.'}
            </p>
          ) : (
            <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 lg:grid-cols-5">
              {sourceVehicles.map((v) => {
                const checked = selectedVehicleIds.includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => toggleVehicle(v.id)}
                    className={`rounded-xl border p-2 text-left text-xs transition ${
                      checked
                        ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                    }`}
                  >
                    <p className="truncate font-bold">{v.code}</p>
                    <p className="text-[11px] text-slate-500">
                      {formatVehicleType(v.vehicle_type, lang)} · {isEn ? 'Battery' : 'Pin'} {v.battery_pct}%
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting || selectedVehicleIds.length === 0}
          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {submitting
            ? isEn
              ? 'Creating...'
              : 'Đang tạo...'
            : isEn
              ? `Create Transfer Order (${selectedVehicleIds.length})`
              : `Tạo lệnh điều chuyển (${selectedVehicleIds.length} xe)`}
        </button>
      </form>

      {/* Danh sách lệnh */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold">
          {isEn ? 'Transfer Orders' : 'Danh sách lệnh điều chuyển'} ({orders.length})
        </h2>
        {orders.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            {isEn ? 'No transfer orders yet.' : 'Chưa có lệnh điều chuyển nào.'}
          </div>
        ) : (
          orders.map((order) => (
            <div
              key={order.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <span>{isEn ? `Order #${order.id}` : `Lệnh #${order.id}`}</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    {order.hubs_redistribution_orders_from_hub_idTohubs?.name ?? `Hub #${order.from_hub_id}`}
                    <ArrowRight className="h-3.5 w-3.5" />
                    {order.hubs_redistribution_orders_to_hub_idTohubs?.name ?? `Hub #${order.to_hub_id}`}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {isEn ? 'Vehicles' : 'Số xe'}: <strong>{order.redistribution_items?.length ?? 0}</strong> (
                  {order.redistribution_items?.map((i) => i.vehicles?.code ?? `#${i.vehicle_id}`).join(', ')}) ·{' '}
                  {formatShortDateTime(order.created_at)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                    order.status === 'COMPLETED'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : order.status === 'IN_PROGRESS'
                        ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                        : order.status === 'CANCELLED'
                          ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {formatOrderStatus(order.status, isEn)}
                </span>

                {order.status === 'PENDING' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleAction(order.id, 'start')}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {isEn ? 'Start' : 'Bắt đầu'}
                  </button>
                )}

                {order.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleAction(order.id, 'complete')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isEn ? 'Complete' : 'Hoàn tất'}
                  </button>
                )}

                {(order.status === 'PENDING' || order.status === 'IN_PROGRESS') && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleAction(order.id, 'cancel')}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-950/50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    {isEn ? 'Cancel' : 'Hủy'}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
