'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Send, ShieldAlert } from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import { formatSeverity, formatStatus, formatTargetType, formatVehicleType, useT } from '@/lib/i18n';
import { getSocket } from '@/lib/socket';
import { HubDetail, HubSummary, IncidentItem, IncidentSeverity, IncidentTargetType } from '@/type';

function StudentIncidentsInner() {
  const searchParams = useSearchParams();
  const { t, lang } = useT();
  const initialHubId = searchParams.get('hub_id') ?? '';

  const [hubs, setHubs] = useState<HubSummary[]>([]);
  const [hubDetail, setHubDetail] = useState<HubDetail | null>(null);
  const [myIncidents, setMyIncidents] = useState<IncidentItem[]>([]);

  const [hubId, setHubId] = useState(initialHubId);
  const [targetType, setTargetType] = useState<IncidentTargetType>('VEHICLE');
  const [targetId, setTargetId] = useState('');
  const [severity, setSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [description, setDescription] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [hubsRes, incRes] = await Promise.all([
        api.get<HubSummary[]>('/hubs'),
        api.get<IncidentItem[]>('/incidents/me'),
      ]);
      setHubs(hubsRes.data);
      setMyIncidents(incRes.data);
      if (!hubId && hubsRes.data[0]) setHubId(hubsRes.data[0].id);
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể tải dữ liệu sự cố.'));
    } finally {
      setLoading(false);
    }
  }, [hubId]);

  useEffect(() => {
    void loadData();
    const socket = getSocket();
    const onUpdate = () => void loadData();
    socket.on('incident:updated', onUpdate);
    return () => {
      socket.off('incident:updated', onUpdate);
    };
  }, [loadData]);

  useEffect(() => {
    if (!hubId) return;
    api
      .get<HubDetail>(`/hubs/${hubId}`)
      .then(({ data }) => {
        setHubDetail(data);
        setTargetId('');
      })
      .catch(() => setHubDetail(null));
  }, [hubId]);

  const targetOptions: Array<{ id: string; label: string }> = (() => {
    if (!hubDetail) return [];
    if (targetType === 'VEHICLE') {
      return (hubDetail.vehicles ?? []).map((v) => ({
        id: v.id,
        label: `${v.code} (${formatVehicleType(v.vehicle_type, lang)} · ${formatStatus(v.status, lang)})`,
      }));
    }
    if (targetType === 'PARKING_SLOT') {
      return (hubDetail.parking_slots ?? []).map((s) => ({
        id: s.id,
        label: `${t('trips.slotPrefix')} ${s.slot_code} (${formatStatus(s.status, lang)})`,
      }));
    }
    return (hubDetail.parking_slots ?? [])
      .filter((s) => s.charging_points)
      .map((s) => ({
        id: s.charging_points!.id,
        label: `${t('charging.chargerPoint')} #${s.charging_points!.id} (${s.slot_code} · ${formatStatus(s.charging_points!.status, lang)})`,
      }));
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hubId || !targetId) {
      setError('Vui lòng chọn Hub và thiết bị gặp sự cố.');
      return;
    }
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await api.post('/incidents', {
        hub_id: hubId,
        target_type: targetType,
        target_id: targetId,
        severity,
        description: description.trim(),
      });
      setDescription('');
      setNotice(t('incidents.submitted'));
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể gửi báo cáo sự cố.'));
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
    <div className="space-y-4">
      <h2 className="flex items-center gap-1.5 text-lg font-bold">
        <ShieldAlert className="h-5 w-5 text-amber-600" />
        {t('incidents.title')}
      </h2>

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

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div>
          <label className="mb-1 block text-xs font-medium">{t('incidents.hub')}</label>
          <select
            value={hubId}
            onChange={(e) => setHubId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            {hubs.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs font-medium">{t('incidents.targetType')}</label>
            <select
              value={targetType}
              onChange={(e) => {
                setTargetType(e.target.value as IncidentTargetType);
                setTargetId('');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="VEHICLE">{formatTargetType('VEHICLE', lang)}</option>
              <option value="CHARGING_POINT">{formatTargetType('CHARGING_POINT', lang)}</option>
              <option value="PARKING_SLOT">{formatTargetType('PARKING_SLOT', lang)}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t('incidents.severity')}</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="LOW">{formatSeverity('LOW', lang)}</option>
              <option value="MEDIUM">{formatSeverity('MEDIUM', lang)}</option>
              <option value="HIGH">{formatSeverity('HIGH', lang)}</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium">{t('incidents.target')}</label>
          <select
            required
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">{t('incidents.targetPlaceholder')}</option>
            {targetOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium">{t('incidents.description')}</label>
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('incidents.descPlaceholder')}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 py-2.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {submitting ? t('common.processing') : t('incidents.submit')}
        </button>
      </form>

      <div className="space-y-2">
        <h3 className="text-sm font-bold">{t('incidents.myHistory')} ({myIncidents.length})</h3>
        {myIncidents.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            {t('incidents.empty')}
          </p>
        ) : (
          myIncidents.map((inc) => (
            <div
              key={inc.id}
              className="rounded-2xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold">
                  #{inc.id} · {formatTargetType(inc.target_type, lang)} #{inc.target_id}
                </span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold dark:bg-slate-800">
                  {formatStatus(inc.status, lang)}
                </span>
              </div>
              <p className="mt-1 text-slate-700 dark:text-slate-300">{inc.description}</p>
              <p className="mt-1 text-[10px] text-slate-500">
                {inc.hubs?.name ?? `${t('common.hub')} #${inc.hub_id}`} · {formatSeverity(inc.severity, lang)} ·{' '}
                {new Date(inc.created_at).toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN')}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default function StudentIncidentsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
        </div>
      }
    >
      <StudentIncidentsInner />
    </Suspense>
  );
}
