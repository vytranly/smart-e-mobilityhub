'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import {
  formatSeverity,
  formatShortDateTime,
  formatStatus,
  formatTargetType,
  useT,
} from '@/lib/i18n';
import { getSocket } from '@/lib/socket';
import {
  HubSummary,
  IncidentItem,
  IncidentSeverity,
  IncidentStatus,
  IncidentTargetType,
} from '@/type';

export default function OperatorIncidentsPage() {
  const { lang } = useT();
  const isEn = lang === 'en';

  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | IncidentStatus>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | IncidentSeverity>('ALL');
  const [restoreTargetMap, setRestoreTargetMap] = useState<Record<string, boolean>>({});

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    hub_id: '',
    target_type: 'VEHICLE' as IncidentTargetType,
    target_id: '',
    severity: 'MEDIUM' as IncidentSeverity,
    description: '',
  });

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [incRes, hubsRes] = await Promise.all([
        api.get<IncidentItem[]>('/incidents'),
        api.get<HubSummary[]>('/hubs'),
      ]);
      setIncidents(incRes.data);
      setHubs(hubsRes.data);
      if (!createForm.hub_id && hubsRes.data[0]) {
        setCreateForm((prev) => ({ ...prev, hub_id: hubsRes.data[0].id }));
      }
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load incidents.' : 'Không thể tải danh sách sự cố.'));
    } finally {
      setLoading(false);
    }
  }, [createForm.hub_id, isEn]);

  useEffect(() => {
    void loadData();
    const socket = getSocket();
    const onUpdate = () => void loadData();
    socket.on('incident:updated', onUpdate);
    return () => {
      socket.off('incident:updated', onUpdate);
    };
  }, [loadData]);

  const handleUpdateStatus = async (id: string, nextStatus: 'IN_PROGRESS' | 'RESOLVED') => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const restoreTarget = restoreTargetMap[id] ?? true;
      await api.patch(`/incidents/${id}/status`, {
        status: nextStatus,
        ...(nextStatus === 'RESOLVED' ? { restore_target: restoreTarget } : {}),
      });
      setNotice(
        nextStatus === 'RESOLVED'
          ? isEn
            ? `Resolved issue #${id}${restoreTarget ? ' and restored equipment to Available' : ''}.`
            : `Đã xử lý xong sự cố #${id}${restoreTarget ? ' và khôi phục thiết bị về trạng thái Sẵn sàng' : ''}.`
          : isEn
            ? `Issue #${id} is now in progress.`
            : `Đã tiếp nhận xử lý sự cố #${id}.`,
      );
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to update status.' : 'Không thể cập nhật trạng thái sự cố.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.post('/incidents', createForm);
      setNotice(isEn ? 'Recorded new incident.' : 'Đã ghi nhận sự cố mới.');
      setShowCreate(false);
      setCreateForm((prev) => ({ ...prev, target_id: '', description: '' }));
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to record incident.' : 'Không thể tạo sự cố.'));
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = incidents.filter((item) => {
    if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
    if (severityFilter !== 'ALL' && item.severity !== severityFilter) return false;
    return true;
  });

  const statusTabs: Array<{ key: 'ALL' | IncidentStatus; label: string }> = [
    { key: 'ALL', label: isEn ? 'All' : 'Tất cả' },
    { key: 'OPEN', label: isEn ? 'Open' : 'Chưa xử lý' },
    { key: 'IN_PROGRESS', label: isEn ? 'In Progress' : 'Đang xử lý' },
    { key: 'RESOLVED', label: isEn ? 'Resolved' : 'Đã xử lý' },
  ];

  const formatTargetDisplay = (inc: IncidentItem) => {
    const label = inc.target_label ?? `#${inc.target_id}`;
    if (inc.target_type === 'VEHICLE') {
      return isEn ? `Vehicle ${label}` : `Xe ${label}`;
    }
    if (inc.target_type === 'PARKING_SLOT') {
      return isEn ? `Slot ${label}` : `Ô đỗ ${label}`;
    }
    return isEn ? `Charger ${label}` : `Trụ sạc ${label}`;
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{isEn ? 'Incident Management' : 'Xử lý sự cố'}</h1>
          <p className="text-xs text-slate-500">
            {isEn
              ? 'High-severity incidents automatically lock equipment; resolving with restore returns it to Available.'
              : 'Sự cố mức Nghiêm trọng tự động tạm khóa thiết bị; khi hoàn tất xử lý kèm khôi phục, thiết bị sẽ trở lại trạng thái Sẵn sàng.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            {isEn ? 'Log Incident' : 'Ghi nhận sự cố'}
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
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

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium">Hub</label>
            <select
              value={createForm.hub_id}
              onChange={(e) => setCreateForm({ ...createForm, hub_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{isEn ? 'Equipment Type' : 'Loại thiết bị'}</label>
            <select
              value={createForm.target_type}
              onChange={(e) => setCreateForm({ ...createForm, target_type: e.target.value as IncidentTargetType })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {(['VEHICLE', 'CHARGING_POINT', 'PARKING_SLOT'] as const).map((tt) => (
                <option key={tt} value={tt}>
                  {formatTargetType(tt, lang)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{isEn ? 'Equipment ID *' : 'Mã số thiết bị *'}</label>
            <input
              type="text"
              required
              value={createForm.target_id}
              onChange={(e) => setCreateForm({ ...createForm, target_id: e.target.value })}
              placeholder={isEn ? 'e.g. 1' : 'VD: 1'}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{isEn ? 'Severity' : 'Mức độ'}</label>
            <select
              value={createForm.severity}
              onChange={(e) => setCreateForm({ ...createForm, severity: e.target.value as IncidentSeverity })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="LOW">{formatSeverity('LOW', lang)}</option>
              <option value="MEDIUM">{formatSeverity('MEDIUM', lang)}</option>
              <option value="HIGH">
                {formatSeverity('HIGH', lang)} ({isEn ? 'Auto-lock' : 'Tự tạm khóa'})
              </option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium">{isEn ? 'Description *' : 'Mô tả sự cố *'}</label>
            <input
              type="text"
              required
              value={createForm.description}
              onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
              placeholder={isEn ? 'Describe the issue...' : 'Mô tả chi tiết lỗi phát hiện...'}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {isEn ? 'Save Incident' : 'Lưu sự cố'}
            </button>
          </div>
        </form>
      )}

      {/* Bộ lọc */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1.5">
          {statusTabs.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === key
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | IncidentSeverity)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="ALL">{isEn ? 'All severities' : 'Mọi mức độ'}</option>
          <option value="HIGH">{formatSeverity('HIGH', lang)}</option>
          <option value="MEDIUM">{formatSeverity('MEDIUM', lang)}</option>
          <option value="LOW">{formatSeverity('LOW', lang)}</option>
        </select>
      </div>

      {/* Danh sách sự cố */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            {isEn ? 'No incidents match this filter.' : 'Không có sự cố nào phù hợp bộ lọc.'}
          </div>
        ) : (
          filtered.map((inc) => {
            const restoreChecked = restoreTargetMap[inc.id] ?? true;
            return (
              <div
                key={inc.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldAlert
                      className={`h-4 w-4 ${
                        inc.severity === 'HIGH'
                          ? 'text-rose-600'
                          : inc.severity === 'MEDIUM'
                            ? 'text-amber-500'
                            : 'text-slate-400'
                      }`}
                    />
                    <span className="text-sm font-bold">
                      {isEn ? `Issue #${inc.id}` : `Sự cố #${inc.id}`} · {formatTargetDisplay(inc)}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        inc.severity === 'HIGH'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          : inc.severity === 'MEDIUM'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {formatSeverity(inc.severity, lang)}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold dark:bg-slate-800">
                      {formatStatus(inc.status, lang)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200">{inc.description}</p>
                  <p className="text-xs text-slate-500">
                    Hub: {inc.hubs?.name ?? `#${inc.hub_id}`} · {isEn ? 'Reported by' : 'Báo bởi'}:{' '}
                    {inc.users?.full_name ?? `#${inc.reported_by}`} · {formatShortDateTime(inc.created_at)}
                  </p>
                </div>

                {inc.status !== 'RESOLVED' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={restoreChecked}
                        onChange={(e) =>
                          setRestoreTargetMap((prev) => ({ ...prev, [inc.id]: e.target.checked }))
                        }
                        className="accent-emerald-600"
                      />
                      {isEn ? 'Restore equipment' : 'Khôi phục thiết bị'}
                    </label>

                    {inc.status === 'OPEN' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleUpdateStatus(inc.id, 'IN_PROGRESS')}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        {isEn ? 'Start Fix' : 'Tiếp nhận'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleUpdateStatus(inc.id, 'RESOLVED')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isEn ? 'Resolve' : 'Hoàn tất'}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
