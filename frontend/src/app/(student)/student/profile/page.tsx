'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '@/lib/api';
import { formatPhoneDisplay, formatStatus, formatVehicleType, useT } from '@/lib/i18n';
import { useAuthStore } from '@/store/auth.store';
import { VehicleItem, VehicleType } from '@/type';

export default function StudentProfilePage() {
  const { user, fetchMe, logout } = useAuthStore();
  const { t, lang } = useT();

  // Trạng thái đóng/mở gọn các form
  const [editingProfile, setEditingProfile] = useState(false);
  const [addingVehicle, setAddingVehicle] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [myVehicles, setMyVehicles] = useState<VehicleItem[]>([]);
  const [newVehicle, setNewVehicle] = useState({
    code: '',
    vehicle_type: 'E_BIKE' as VehicleType,
    battery_pct: 80,
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setEmail(user.email ?? '');
    }
  }, [user]);

  const loadMyVehicles = useCallback(async () => {
    try {
      const { data } = await api.get<VehicleItem[]>('/users/me/vehicles');
      setMyVehicles(data);
    } catch {
      setMyVehicles([]);
    }
  }, []);

  useEffect(() => {
    void loadMyVehicles();
  }, [loadMyVehicles]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await api.patch('/users/me', {
        full_name: fullName.trim(),
        email: email.trim() || undefined,
      });
      await fetchMe();
      setEditingProfile(false);
      setNotice(t('profile.savedProfile'));
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể cập nhật hồ sơ.'));
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await api.patch('/users/me', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setChangingPassword(false);
      setNotice(t('profile.savedPassword'));
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể đổi mật khẩu.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await api.post('/users/me/vehicles', {
        code: newVehicle.code.trim().toUpperCase(),
        vehicle_type: newVehicle.vehicle_type,
        battery_pct: Number(newVehicle.battery_pct),
      });
      setNewVehicle({ code: '', vehicle_type: 'E_BIKE', battery_pct: 80 });
      setAddingVehicle(false);
      setNotice(t('profile.addedVehicle'));
      await loadMyVehicles();
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể thêm xe cá nhân.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    setError('');
    setNotice('');
    try {
      await api.delete(`/users/me/vehicles/${id}`);
      setNotice(t('profile.deletedVehicle'));
      await loadMyVehicles();
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể xóa xe này.'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{t('profile.title')}</h2>
        <Link
          href="/student/incidents"
          className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          {t('profile.myIncidents')}
        </Link>
      </div>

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

      {/* 1. Hồ sơ cá nhân (thu gọn mặc định, bấm cây bút để chỉnh sửa) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
              <User className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{user?.full_name || '--'}</p>
              <p className="truncate text-xs text-slate-500">
                {formatPhoneDisplay(user?.phone)} · {user?.email || t('profile.noEmail')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingProfile((prev) => !prev);
              setFullName(user?.full_name ?? '');
              setEmail(user?.email ?? '');
            }}
            title={t('profile.editInfo')}
            aria-label={t('profile.editInfo')}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
              editingProfile
                ? 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-400'
            }`}
          >
            {editingProfile ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
          </button>
        </div>

        {editingProfile && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-4 space-y-3 border-t border-slate-100 pt-3.5 dark:border-slate-800"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                {t('profile.fullName')}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                {t('profile.email')}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {t('profile.saveInfo')}
              </button>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2. Xe điện cá nhân (chỉ hiện form nhập khi bấm nút "+ Thêm xe") */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-bold">
            <Bike className="h-4 w-4 text-emerald-600" />
            {t('profile.privateVehicles')} ({myVehicles.length})
          </h3>
          <button
            type="button"
            onClick={() => setAddingVehicle((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
              addingVehicle
                ? 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {addingVehicle ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {addingVehicle ? t('common.cancel') : t('profile.addBtn')}
          </button>
        </div>

        {addingVehicle && (
          <form
            onSubmit={handleAddVehicle}
            className="grid grid-cols-6 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"
          >
            <input
              type="text"
              required
              placeholder={t('profile.platePlaceholder')}
              value={newVehicle.code}
              onChange={(e) => setNewVehicle({ ...newVehicle, code: e.target.value })}
              className="col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <select
              value={newVehicle.vehicle_type}
              onChange={(e) => setNewVehicle({ ...newVehicle, vehicle_type: e.target.value as VehicleType })}
              className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="E_BIKE">{formatVehicleType('E_BIKE', lang)}</option>
              <option value="E_MOTO">{formatVehicleType('E_MOTO', lang)}</option>
            </select>
            <input
              type="number"
              min={0}
              max={100}
              value={newVehicle.battery_pct}
              onChange={(e) => setNewVehicle({ ...newVehicle, battery_pct: Number(e.target.value) })}
              title={`${t('common.battery')} (%)`}
              className="col-span-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={saving}
              className="col-span-6 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('profile.addVehicle')}
            </button>
          </form>
        )}

        {myVehicles.length === 0 ? (
          <p className="text-xs text-slate-500">{t('profile.noVehicles')}</p>
        ) : (
          <div className="space-y-2">
            {myVehicles.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800"
              >
                <div>
                  <p className="font-bold">{v.code}</p>
                  <p className="text-[11px] text-slate-500">
                    {formatVehicleType(v.vehicle_type, lang)} · {t('common.battery')} {v.battery_pct}%
                    {v.status !== 'AVAILABLE' ? ` · ${formatStatus(v.status, lang)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteVehicle(v.id)}
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950"
                  title="Xóa xe"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Đổi mật khẩu (thu gọn mặc định, bấm để mở) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setChangingPassword((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold">{t('profile.changePassword')}</p>
              <p className="text-[11px] text-slate-500">{t('profile.passwordSub')}</p>
            </div>
          </div>
          {changingPassword ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {changingPassword && (
          <form
            onSubmit={handleChangePassword}
            className="mt-3.5 space-y-2.5 border-t border-slate-100 pt-3.5 dark:border-slate-800"
          >
            <input
              type="password"
              required
              placeholder={t('profile.currentPassword')}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder={t('profile.newPassword')}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-700"
              >
                {t('profile.updatePassword')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setChangingPassword(false);
                  setCurrentPassword('');
                  setNewPassword('');
                }}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}
      </div>

      <button
        type="button"
        onClick={logout}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-300 bg-rose-50 py-3 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
      >
        <LogOut className="h-4 w-4" />
        {t('common.logout')}
      </button>
    </div>
  );
}
