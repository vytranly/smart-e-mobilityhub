'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Edit2, Leaf, Loader2, Plus, Power, Save, X } from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import { BUSINESS_CONSTANTS } from '@/lib/constants';
import { useT } from '@/lib/i18n';
import { IncentiveRuleItem, IncentiveRuleType } from '@/type';

function formatRuleType(type: IncentiveRuleType, isEn: boolean): string {
  if (type === 'RETURN_LOW_HUB') {
    return isEn ? 'Return to Low-Stock Hub' : 'Trả xe tại Hub thiếu xe';
  }
  return isEn ? 'Off-Peak Charging' : 'Sạc giờ thấp điểm';
}

function formatRuleCondition(rule: IncentiveRuleItem, isEn: boolean): string {
  const c = rule.condition_json ?? {};
  if (rule.rule_type === 'RETURN_LOW_HUB') {
    const parts: string[] = [];
    if (typeof c.max_occupancy_pct === 'number') {
      parts.push(isEn ? `Occupancy ≤ ${c.max_occupancy_pct}%` : `Lấp đầy ≤ ${c.max_occupancy_pct}%`);
    }
    if (typeof c.max_available_vehicles === 'number') {
      parts.push(
        isEn
          ? `≤ ${c.max_available_vehicles} ready vehicles`
          : `còn ≤ ${c.max_available_vehicles} xe sẵn sàng`,
      );
    }
    return parts.join(isEn ? ' or ' : ' hoặc ') || '--';
  }
  const sh = String(c.start_hour ?? 22).padStart(2, '0');
  const eh = String(c.end_hour ?? 6).padStart(2, '0');
  return isEn ? `Time window ${sh}:00 – ${eh}:00` : `Khung giờ ${sh}:00 – ${eh}:00`;
}

export default function OperatorIncentivesPage() {
  const { lang } = useT();
  const isEn = lang === 'en';

  const [rules, setRules] = useState<IncentiveRuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Form tạo mới
  const [ruleName, setRuleName] = useState('');
  const [ruleType, setRuleType] = useState<IncentiveRuleType>('RETURN_LOW_HUB');
  const [discountPct, setDiscountPct] = useState(15);
  const [rewardPoints, setRewardPoints] = useState(10);
  const [maxOccupancyPct, setMaxOccupancyPct] = useState(30);
  const [maxAvailableVehicles, setMaxAvailableVehicles] = useState(3);
  const [startHour, setStartHour] = useState(22);
  const [endHour, setEndHour] = useState(6);

  // Chỉnh sửa inline
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    rule_name: '',
    discount_pct: 0,
    reward_points: 0,
  });

  const loadRules = useCallback(async () => {
    try {
      const { data } = await api.get<IncentiveRuleItem[]>('/incentives/rules');
      setRules(data);
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to load incentive policies.' : 'Không thể tải danh sách chính sách ưu đãi.'));
    } finally {
      setLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const condition_json =
        ruleType === 'RETURN_LOW_HUB'
          ? {
              max_occupancy_pct: Number(maxOccupancyPct),
              max_available_vehicles: Number(maxAvailableVehicles),
            }
          : {
              start_hour: Number(startHour),
              end_hour: Number(endHour),
            };

      await api.post('/incentives/rules', {
        rule_name: ruleName.trim(),
        rule_type: ruleType,
        condition_json,
        discount_pct: Math.min(BUSINESS_CONSTANTS.MAX_DISCOUNT_PCT, Number(discountPct)),
        reward_points: Number(rewardPoints),
        is_active: true,
      });

      setRuleName('');
      setNotice(isEn ? 'Created new green incentive policy.' : 'Đã thêm chính sách ưu đãi mới.');
      await loadRules();
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to create policy.' : 'Không thể tạo chính sách ưu đãi.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (rule: IncentiveRuleItem) => {
    setError('');
    try {
      await api.patch(`/incentives/rules/${rule.id}`, { is_active: !rule.is_active });
      await loadRules();
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to toggle policy.' : 'Không thể đổi trạng thái chính sách.'));
    }
  };

  const startEdit = (rule: IncentiveRuleItem) => {
    setEditingId(rule.id);
    setEditForm({
      rule_name: rule.rule_name,
      discount_pct: Number(rule.discount_pct),
      reward_points: rule.reward_points,
    });
  };

  const handleSaveEdit = async (id: string) => {
    setError('');
    setSubmitting(true);
    try {
      await api.patch(`/incentives/rules/${id}`, {
        rule_name: editForm.rule_name.trim(),
        discount_pct: Math.min(BUSINESS_CONSTANTS.MAX_DISCOUNT_PCT, Number(editForm.discount_pct)),
        reward_points: Number(editForm.reward_points),
      });
      setEditingId(null);
      setNotice(isEn ? `Updated policy #${id}.` : `Đã cập nhật chính sách #${id}.`);
      await loadRules();
    } catch (err) {
      setError(getErrorMessage(err, isEn ? 'Failed to save changes.' : 'Không thể lưu chỉnh sửa.'));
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
      <div>
        <h1 className="text-xl font-bold">{isEn ? 'Green Incentives Policy' : 'Chính sách Điểm Xanh'}</h1>
        <p className="text-xs text-slate-500">
          {isEn
            ? `Encourage balanced returns & off-peak charging — Maximum total discount ${BUSINESS_CONSTANTS.MAX_DISCOUNT_PCT}%.`
            : `Khuyến khích trả xe về trạm thiếu xe & sạc giờ thấp điểm — Giảm giá tối đa ${BUSINESS_CONSTANTS.MAX_DISCOUNT_PCT}%.`}
        </p>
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

      {/* Form tạo chính sách mới */}
      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="flex items-center gap-1.5 text-sm font-bold">
          <Plus className="h-4 w-4 text-emerald-600" />
          {isEn ? 'Add New Incentive Policy' : 'Thêm chính sách ưu đãi mới'}
        </h2>

        <div className="grid gap-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium">{isEn ? 'Policy Name *' : 'Tên chương trình *'}</label>
            <input
              type="text"
              required
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder={isEn ? 'e.g. Return to Dorm B when low' : 'VD: Trả xe tại KTX Khu B khi thiếu xe'}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{isEn ? 'Policy Type *' : 'Loại ưu đãi *'}</label>
            <select
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value as IncentiveRuleType)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="RETURN_LOW_HUB">{formatRuleType('RETURN_LOW_HUB', isEn)}</option>
              <option value="OFF_PEAK_CHARGE">{formatRuleType('OFF_PEAK_CHARGE', isEn)}</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium">
                {isEn ? 'Discount (% ≤ 50)' : 'Giảm giá (% ≤ 50)'}
              </label>
              <input
                type="number"
                min={0}
                max={BUSINESS_CONSTANTS.MAX_DISCOUNT_PCT}
                value={discountPct}
                onChange={(e) => setDiscountPct(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{isEn ? 'Bonus Points' : 'Điểm thưởng'}</label>
              <input
                type="number"
                min={0}
                value={rewardPoints}
                onChange={(e) => setRewardPoints(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
        </div>

        {/* Điều kiện áp dụng */}
        {ruleType === 'RETURN_LOW_HUB' ? (
          <div className="grid gap-4 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">
                {isEn ? 'Apply when hub occupancy is at most (%)' : 'Áp dụng khi tỷ lệ lấp đầy trạm tối đa (%)'}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={maxOccupancyPct}
                onChange={(e) => setMaxOccupancyPct(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                {isEn ? 'Or ready vehicles at most (count)' : 'Hoặc số xe sẵn sàng tại trạm tối đa (chiếc)'}
              </label>
              <input
                type="number"
                min={0}
                value={maxAvailableVehicles}
                onChange={(e) => setMaxAvailableVehicles(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
        ) : (
          <div className="grid gap-4 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">
                {isEn ? 'Start hour (0–23)' : 'Giờ bắt đầu (0–23h)'}
              </label>
              <input
                type="number"
                min={0}
                max={23}
                value={startHour}
                onChange={(e) => setStartHour(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                {isEn ? 'End hour (0–23)' : 'Giờ kết thúc (0–23h)'}
              </label>
              <input
                type="number"
                min={0}
                max={23}
                value={endHour}
                onChange={(e) => setEndHour(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {submitting
            ? isEn
              ? 'Saving...'
              : 'Đang lưu...'
            : isEn
              ? 'Create Policy'
              : 'Tạo chính sách'}
        </button>
      </form>

      {/* Danh sách chính sách */}
      <div className="space-y-3">
        {rules.map((rule) => {
          const isEditing = editingId === rule.id;
          return (
            <div
              key={rule.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              {isEditing ? (
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <input
                    value={editForm.rule_name}
                    onChange={(e) => setEditForm({ ...editForm, rule_name: e.target.value })}
                    className="min-w-48 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={editForm.discount_pct}
                    onChange={(e) => setEditForm({ ...editForm, discount_pct: Number(e.target.value) })}
                    className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <input
                    type="number"
                    min={0}
                    value={editForm.reward_points}
                    onChange={(e) => setEditForm({ ...editForm, reward_points: Number(e.target.value) })}
                    className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveEdit(rule.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                  >
                    <Save className="h-3.5 w-3.5" /> {isEn ? 'Save' : 'Lưu'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded-lg border border-slate-300 p-1.5 text-slate-500"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Leaf className="h-4 w-4 text-emerald-600" />
                    <span className="text-sm font-bold">{rule.rule_name}</span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {formatRuleType(rule.rule_type, isEn)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {isEn ? 'Discount' : 'Giảm'} <strong>{Number(rule.discount_pct)}%</strong> ·{' '}
                    {isEn ? 'Bonus' : 'Thưởng'} <strong>+{rule.reward_points} {isEn ? 'pts' : 'Điểm Xanh'}</strong> ·{' '}
                    {isEn ? 'Condition' : 'Điều kiện'}:{' '}
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {formatRuleCondition(rule, isEn)}
                    </span>
                  </p>
                </div>
              )}

              {!isEditing && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(rule)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    {isEn ? 'Edit' : 'Sửa'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggle(rule)}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      rule.is_active
                        ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-600 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {rule.is_active ? (isEn ? 'Active' : 'Đang bật') : isEn ? 'Disabled' : 'Đã tắt'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
