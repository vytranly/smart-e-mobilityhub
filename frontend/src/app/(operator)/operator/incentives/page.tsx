'use client';

import { useCallback, useEffect, useState } from 'react';
import { Leaf, PlusCircle, Power } from 'lucide-react';
import { api } from '@/lib/api';

interface IncentiveRule {
  id: string;
  rule_name: string;
  discount_pct: number;
  reward_points: number;
  is_active: boolean;
}

export default function IncentivesConfigPage() {
  const [rules, setRules] = useState<IncentiveRule[]>([]);
  const [form, setForm] = useState({ rule_name: '', discount_pct: 10, reward_points: 15 });
  const [saving, setSaving] = useState(false);

  const loadRules = useCallback(async () => {
    try {
      const { data } = await api.get<IncentiveRule[]>('/incentives/rules');
      setRules(data ?? []);
    } catch {
      setRules([]);
    }
  }, []);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.rule_name.trim()) return;
    setSaving(true);
    try {
      await api.post('/incentives/rules', {
        rule_name: form.rule_name.trim(),
        discount_pct: Number(form.discount_pct),
        reward_points: Number(form.reward_points),
        is_active: true,
      });
      setForm({ rule_name: '', discount_pct: 10, reward_points: 15 });
      await loadRules();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (rule: IncentiveRule) => {
    await api.patch(`/incentives/rules/${rule.id}`, { is_active: !rule.is_active });
    await loadRules();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Cấu hình Luật Điểm Xanh (incentive_rules)</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Điều chỉnh mức thưởng Điểm Xanh & chiết khấu cước để điều tiết sinh viên trả xe về Hub thiếu xe
        </p>
      </div>

      {/* Form thêm luật mới */}
      <form
        onSubmit={handleCreate}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-4 md:items-end"
      >
        <div>
          <label className="mb-1 block text-xs font-semibold">Tên luật (Code)</label>
          <input
            type="text"
            required
            placeholder="VD: RETURN_LOW_HUB"
            value={form.rule_name}
            onChange={(e) => setForm({ ...form, rule_name: e.target.value })}
            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold">Giảm cước (%)</label>
          <input
            type="number"
            min={0}
            max={100}
            value={form.discount_pct}
            onChange={(e) => setForm({ ...form, discount_pct: Number(e.target.value) })}
            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold">Điểm Xanh thưởng</label>
          <input
            type="number"
            min={0}
            value={form.reward_points}
            onChange={(e) => setForm({ ...form, reward_points: Number(e.target.value) })}
            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <PlusCircle className="h-4 w-4" />
          {saving ? 'Đang lưu...' : 'Thêm luật mới'}
        </button>
      </form>

      {/* Danh sách luật */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {rules.map((r) => (
          <div
            key={r.id}
            className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Leaf className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold">{r.rule_name}</p>
                <p className="text-xs text-slate-500">
                  +{r.reward_points} Điểm Xanh • Giảm {r.discount_pct}% cước
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void toggleActive(r)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                r.is_active
                  ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-950 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {r.is_active ? 'Đang bật' : 'Đang tắt'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}