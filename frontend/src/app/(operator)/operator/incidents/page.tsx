'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, Wrench } from 'lucide-react';
import { api } from '@/lib/api';

type IncidentStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
type FilterStatus = 'ALL' | IncidentStatus;
type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

interface IncidentItem {
  id: string;
  incident_type?: string;
  severity?: IncidentSeverity;
  description: string;
  status: IncidentStatus;
  created_at?: string;
}

const STATUS_LABELS: Record<FilterStatus, string> = {
  ALL: 'Tất cả',
  OPEN: 'Chưa xử lý',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã xử lý',
};

const SEVERITY_LABELS: Record<IncidentSeverity, string> = {
  LOW: 'Thấp',
  MEDIUM: 'Trung bình',
  HIGH: 'Cao',
  CRITICAL: 'Khẩn cấp',
};

export default function IncidentsPage() {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [filter, setFilter] = useState<FilterStatus>('ALL');
  const [loading, setLoading] = useState(true);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<IncidentItem[]>('/incidents');
      setIncidents(data ?? []);
    } catch {
      setIncidents([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIncidents();
  }, [loadIncidents]);

  const updateStatus = async (id: string, status: 'IN_PROGRESS' | 'RESOLVED') => {
    await api.patch(`/incidents/${id}`, { status });
    await loadIncidents();
  };

  const filtered = incidents.filter((i) => filter === 'ALL' || i.status === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Quản lý & Xử lý sự cố</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Theo dõi lỗi trụ sạc, xe hỏng pin và phản ánh từ sinh viên
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === st
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {STATUS_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="py-10 text-center text-xs text-slate-500">Đang tải danh sách sự cố...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-xs text-slate-500 dark:border-slate-700">
          Không có sự cố nào trong mục này.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const severity = item.severity ?? 'MEDIUM';
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-rose-500" />
                    <span className="text-sm font-bold">
                      {item.incident_type || 'Sự cố hệ thống'} #{item.id}
                    </span>
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-400">
                      {SEVERITY_LABELS[severity]}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{item.description}</p>
                </div>

                <div className="flex items-center gap-2">
                  {item.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => void updateStatus(item.id, 'IN_PROGRESS')}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-white hover:bg-amber-600"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      Tiếp nhận
                    </button>
                  )}
                  {item.status !== 'RESOLVED' && (
                    <button
                      type="button"
                      onClick={() => void updateStatus(item.id, 'RESOLVED')}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Đã xử lý
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}