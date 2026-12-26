'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bike,
  Building2,
  CheckCircle2,
  Loader2,
  ParkingSquare,
  Plus,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import {
  formatHubType,
  formatOwnership,
  formatSlotStatus,
  formatStatus,
  formatVehicleType,
  useT,
} from '@/lib/i18n';
import {
  ChargerStatus,
  HubDetail,
  HubSummary,
  HubType,
  SlotStatus,
  VehicleStatus,
  VehicleType,
} from '@/type';

export default function OperatorHubsPage() {
  const { lang } = useT();
  const isEn = lang === 'en';

  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [selectedHubId, setSelectedHubId] = useState('');
  const [detail, setDetail] = useState<HubDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Form tạo Hub mới
  const [showCreateHub, setShowCreateHub] = useState(false);
  const [hubForm, setHubForm] = useState({
    name: '',
    hub_type: 'CAMPUS' as HubType,
    latitude: 10.876,
    longitude: 106.801,
    max_parking_capacity: 25,
    warning_threshold_pct: 85,
  });

  // Form tạo ô đỗ hàng loạt
  const [bulkSlotForm, setBulkSlotForm] = useState({ prefix: 'A', count: 5, has_charger: false });

  // Form gắn trụ sạc
  const [chargerForm, setChargerForm] = useState({ parking_slot_id: '', power_kw: 7.4 });

  // Form thêm xe dùng chung
  const [vehicleForm, setVehicleForm] = useState({
    code: '',
    vehicle_type: 'E_BIKE' as VehicleType,
    battery_pct: 100,
  });

  const loadHubs = useCallback(async () => {
    try {
      const { data } = await api.get<HubSummary[]>('/hubs');
      setHubs(data);
      if (!selectedHubId && data[0]) setSelectedHubId(data[0].id);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load hubs.' : 'Không thể tải danh sách Hub.'));
    } finally {
      setLoading(false);
    }
  }, [selectedHubId, isEn]);

  const loadDetail = useCallback(async (hubId: string) => {
    if (!hubId) return;
    try {
      const { data } = await api.get<HubDetail>(`/hubs/${hubId}`);
      setDetail(data);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load hub details.' : 'Không thể tải chi tiết Hub.'));
    }
  }, [isEn]);

  useEffect(() => {
    void loadHubs();
  }, [loadHubs]);

  useEffect(() => {
    if (selectedHubId) void loadDetail(selectedHubId);
  }, [selectedHubId, loadDetail]);

  const handleCreateHub = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const { data } = await api.post<HubSummary>('/hubs', {
        ...hubForm,
        latitude: Number(hubForm.latitude),
        longitude: Number(hubForm.longitude),
        max_parking_capacity: Number(hubForm.max_parking_capacity),
        warning_threshold_pct: Number(hubForm.warning_threshold_pct),
      });
      setShowCreateHub(false);
      setHubForm((p) => ({ ...p, name: '' }));
      setNotice(isEn ? `Created hub "${data.name}".` : `Đã tạo Hub "${data.name}".`);
      await loadHubs();
      setSelectedHubId(data.id);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to create hub.' : 'Không thể tạo Hub.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkSlots = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHubId) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.post(`/hubs/${selectedHubId}/slots/bulk`, {
        prefix: bulkSlotForm.prefix.trim(),
        count: Number(bulkSlotForm.count),
        charger_slot_count: bulkSlotForm.has_charger ? Number(bulkSlotForm.count) : 0,
      });
      setNotice(
        isEn
          ? `Created ${bulkSlotForm.count} parking slots.`
          : `Đã tạo ${bulkSlotForm.count} ô đỗ mới.`,
      );
      await Promise.all([loadHubs(), loadDetail(selectedHubId)]);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to create slots.' : 'Không thể tạo ô đỗ hàng loạt.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddCharger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHubId || !chargerForm.parking_slot_id) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.post(`/hubs/${selectedHubId}/chargers`, {
        parking_slot_id: chargerForm.parking_slot_id,
        power_kw: Number(chargerForm.power_kw),
      });
      setChargerForm({ parking_slot_id: '', power_kw: 7.4 });
      setNotice(isEn ? 'Attached new charger to slot.' : 'Đã gắn trụ sạc mới vào ô đỗ.');
      await Promise.all([loadHubs(), loadDetail(selectedHubId)]);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          isEn
            ? 'Failed to attach charger (slot must support charging and have no existing charger).'
            : 'Không thể gắn trụ sạc (ô đỗ cần hỗ trợ lắp sạc và chưa có trụ).',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHubId) return;
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.post('/vehicles', {
        code: vehicleForm.code.trim().toUpperCase(),
        vehicle_type: vehicleForm.vehicle_type,
        current_hub_id: selectedHubId,
        battery_pct: Number(vehicleForm.battery_pct),
      });
      setVehicleForm({ code: '', vehicle_type: 'E_BIKE', battery_pct: 100 });
      setNotice(isEn ? 'Added shared vehicle to hub.' : 'Đã thêm xe dùng chung mới vào Hub.');
      await Promise.all([loadHubs(), loadDetail(selectedHubId)]);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to add vehicle.' : 'Không thể thêm xe.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransition = async (
    kind: 'vehicles' | 'slots' | 'chargers',
    id: string,
    status: VehicleStatus | SlotStatus | ChargerStatus,
    version: number,
  ) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/${kind}/${id}/status`, { status, expected_version: version });
      setNotice(
        isEn
          ? `Status updated to ${formatStatus(status, lang)}.`
          : `Đã cập nhật trạng thái sang ${formatStatus(status, lang)}.`,
      );
      if (selectedHubId) await Promise.all([loadHubs(), loadDetail(selectedHubId)]);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          isEn
            ? 'Status transition not allowed or data was modified concurrently.'
            : 'Chuyển trạng thái không hợp lệ hoặc dữ liệu vừa bị thay đổi đồng thời.',
        ),
      );
      if (selectedHubId) void loadDetail(selectedHubId);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  const slotsEligibleForCharger = (detail?.parking_slots ?? []).filter(
    (s) => s.has_charger && !s.charging_points,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{isEn ? 'Hubs & Fleet Management' : 'Quản lý Hub & Đội xe'}</h1>
          <p className="text-xs text-slate-500">
            {isEn
              ? 'Valid state transitions and concurrent update protection are enforced automatically.'
              : 'Hệ thống tự động kiểm tra quy trình hợp lệ và chống xung đột khi cập nhật.'}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowCreateHub((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            {isEn ? 'Add Hub' : 'Tạo Hub mới'}
          </button>
          <button
            type="button"
            onClick={() => {
              void loadHubs();
              if (selectedHubId) void loadDetail(selectedHubId);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {isEn ? 'Refresh' : 'Làm mới'}
          </button>
        </div>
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

      {showCreateHub && (
        <form
          onSubmit={handleCreateHub}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-6"
        >
          <div className="md:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              {isEn ? 'Hub Name *' : 'Tên Hub *'}
            </label>
            <input
              type="text"
              required
              placeholder={isEn ? 'e.g. Science Library Hub' : 'VD: Thư viện Trung tâm'}
              value={hubForm.name}
              onChange={(e) => setHubForm({ ...hubForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              {isEn ? 'Area Type' : 'Loại khu vực'}
            </label>
            <select
              value={hubForm.hub_type}
              onChange={(e) => setHubForm({ ...hubForm, hub_type: e.target.value as HubType })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {(['METRO', 'DORM', 'CAMPUS', 'SERVICE'] as const).map((ht) => (
                <option key={ht} value={ht}>
                  {formatHubType(ht, lang)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              {isEn ? 'Latitude' : 'Vĩ độ'}
            </label>
            <input
              type="number"
              step="0.0001"
              value={hubForm.latitude}
              onChange={(e) => setHubForm({ ...hubForm, latitude: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              {isEn ? 'Longitude' : 'Kinh độ'}
            </label>
            <input
              type="number"
              step="0.0001"
              value={hubForm.longitude}
              onChange={(e) => setHubForm({ ...hubForm, longitude: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              {isEn ? 'Capacity' : 'Sức chứa tối đa'}
            </label>
            <input
              type="number"
              min={1}
              value={hubForm.max_parking_capacity}
              onChange={(e) => setHubForm({ ...hubForm, max_parking_capacity: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 md:col-span-6"
          >
            {isEn ? 'Save New Hub' : 'Lưu Hub mới'}
          </button>
        </form>
      )}

      {/* Chọn Hub */}
      <div className="flex flex-wrap gap-2">
        {hubs.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => setSelectedHubId(h.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              selectedHubId === h.id
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-200 bg-white hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            {h.name} ({Math.round(h.stats?.occupancy_pct ?? 0)}%)
          </button>
        ))}
      </div>

      {detail && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* 1. Tạo ô đỗ hàng loạt */}
          <form
            onSubmit={handleBulkSlots}
            className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="space-y-3">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <ParkingSquare className="h-4 w-4 text-sky-600" />
                {isEn ? 'Bulk Add Parking Slots' : 'Tạo chỗ đỗ hàng loạt'}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    {isEn ? 'Row Prefix' : 'Ký hiệu dãy'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: B"
                    value={bulkSlotForm.prefix}
                    onChange={(e) => setBulkSlotForm({ ...bulkSlotForm, prefix: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    {isEn ? 'Slot Count' : 'Số lượng ô'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={bulkSlotForm.count}
                    onChange={(e) => setBulkSlotForm({ ...bulkSlotForm, count: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={bulkSlotForm.has_charger}
                  onChange={(e) => setBulkSlotForm({ ...bulkSlotForm, has_charger: e.target.checked })}
                  className="accent-emerald-600"
                />
                {isEn ? 'Charger-ready slots' : 'Hỗ trợ lắp trụ sạc'}
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-sky-600 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              {isEn ? 'Create Slots' : 'Tạo ô đỗ'}
            </button>
          </form>

          {/* 2. Gắn trụ sạc vào ô đỗ */}
          <form
            onSubmit={handleAddCharger}
            className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="space-y-3">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <Zap className="h-4 w-4 text-amber-500" />
                {isEn ? 'Install Charger on Slot' : 'Gắn trụ sạc vào ô đỗ'}
              </h3>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  {isEn ? 'Target Slot' : 'Ô đỗ lắp đặt'}
                </label>
                <select
                  required
                  value={chargerForm.parking_slot_id}
                  onChange={(e) => setChargerForm({ ...chargerForm, parking_slot_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">
                    {isEn
                      ? `Select slot without charger (${slotsEligibleForCharger.length})`
                      : `Chọn ô đỗ chưa gắn trụ (${slotsEligibleForCharger.length})`}
                  </option>
                  {slotsEligibleForCharger.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.slot_code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  {isEn ? 'Power Output (kW)' : 'Công suất (kW)'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={1}
                  value={chargerForm.power_kw}
                  onChange={(e) => setChargerForm({ ...chargerForm, power_kw: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting || !chargerForm.parking_slot_id}
              className="w-full rounded-lg bg-amber-600 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {isEn ? 'Install Charger' : 'Gắn trụ sạc'}
            </button>
          </form>

          {/* 3. Thêm xe dùng chung */}
          <form
            onSubmit={handleAddVehicle}
            className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="space-y-3">
              <h3 className="flex items-center gap-1.5 text-sm font-bold">
                <Bike className="h-4 w-4 text-emerald-600" />
                {isEn ? 'Add Shared Vehicle' : 'Thêm xe dùng chung'}
              </h3>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">
                  {isEn ? 'Vehicle Code' : 'Mã xe'}
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: VNU-NEW-01"
                  value={vehicleForm.code}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, code: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    {isEn ? 'Vehicle Type' : 'Loại xe'}
                  </label>
                  <select
                    value={vehicleForm.vehicle_type}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, vehicle_type: e.target.value as VehicleType })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="E_BIKE">{formatVehicleType('E_BIKE', lang)}</option>
                    <option value="E_MOTO">{formatVehicleType('E_MOTO', lang)}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    {isEn ? 'Battery (%)' : 'Mức pin (%)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={vehicleForm.battery_pct}
                    onChange={(e) => setVehicleForm({ ...vehicleForm, battery_pct: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              {isEn ? 'Add Vehicle to Hub' : 'Thêm xe vào Hub'}
            </button>
          </form>
        </div>
      )}

      {/* Bảng đội xe & ô đỗ / trụ sạc */}
      {detail && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-bold">
              {isEn ? `Fleet at ${detail.name}` : `Đội xe tại ${detail.name}`} ({detail.vehicles.length})
            </h3>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {detail.vehicles.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800"
                >
                  <div>
                    <p className="font-bold">
                      {v.code}{' '}
                      <span className="font-normal text-slate-500">
                        ({formatOwnership(v.ownership_type, lang)})
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formatVehicleType(v.vehicle_type, lang)} · {isEn ? 'Battery' : 'Pin'} {v.battery_pct}%
                    </p>
                  </div>
                  <select
                    value={v.status}
                    onChange={(e) =>
                      void handleTransition('vehicles', v.id, e.target.value as VehicleStatus, v.version)
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900"
                  >
                    {(['AVAILABLE', 'RESERVED', 'IN_USE', 'CHARGING', 'MAINTENANCE'] as const).map((st) => (
                      <option key={st} value={st}>
                        {formatStatus(st, lang)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-bold">
              {isEn ? 'Parking Slots & Chargers' : 'Ô đỗ & Trụ sạc'} ({detail.parking_slots.length})
            </h3>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {detail.parking_slots.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800"
                >
                  <div>
                    <p className="flex items-center gap-1 font-bold">
                      <span>{s.slot_code}</span>
                      {s.charging_points ? (
                        <Zap
                          className="h-3.5 w-3.5 text-amber-500"
                          aria-label={isEn ? 'Charger installed' : 'Đã gắn trụ sạc'}
                        />
                      ) : s.has_charger ? (
                        <Zap
                          className="h-3.5 w-3.5 text-slate-400"
                          aria-label={isEn ? 'Charger-ready, not installed' : 'Hỗ trợ sạc, chưa gắn trụ'}
                        />
                      ) : null}
                    </p>
                    {s.charging_points ? (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        {isEn ? 'Charger' : 'Trụ sạc'} #{s.charging_points.id} (
                        {Number(s.charging_points.power_kw).toLocaleString(isEn ? 'en-US' : 'vi-VN')} kW)
                      </p>
                    ) : s.has_charger ? (
                      <p className="text-[11px] text-slate-400">
                        {isEn ? 'No charger installed' : 'Chưa gắn trụ'}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={s.status}
                      onChange={(e) =>
                        void handleTransition('slots', s.id, e.target.value as SlotStatus, s.version)
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900"
                    >
                      {(['AVAILABLE', 'RESERVED', 'OCCUPIED', 'MAINTENANCE'] as const).map((st) => (
                        <option key={st} value={st}>
                          {isEn ? 'Slot:' : 'Ô đỗ:'} {formatSlotStatus(st, lang)}
                        </option>
                      ))}
                    </select>
                    {s.charging_points && (
                      <select
                        value={s.charging_points.status}
                        onChange={(e) =>
                          void handleTransition(
                            'chargers',
                            s.charging_points!.id,
                            e.target.value as ChargerStatus,
                            s.charging_points!.version,
                          )
                        }
                        className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                      >
                        {(['AVAILABLE', 'CHARGING', 'FAULT', 'MAINTENANCE'] as const).map((st) => (
                          <option key={st} value={st}>
                            {isEn ? 'Charger:' : 'Trụ:'} {formatStatus(st, lang)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
