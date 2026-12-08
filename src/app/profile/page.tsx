'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, MapPin, Phone, ShieldCheck, User } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { FormField, INPUT_CLASS } from '@/components/FormField';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiRequestError, authApi } from '@/api';
import { useAuth } from '@/context/AuthContext';

export default function ProfileSettingsPage() {
  return (
    <ProtectedRoute>
      <ProfileContent />
    </ProtectedRoute>
  );
}

function ProfileContent() {
  const { user, setUser, campus } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [campusZone, setCampusZone] = useState(user?.campusZone || '');
  const [phoneMasked, setPhoneMasked] = useState(user?.phoneMasked || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      const updated = await authApi.updateProfile({
        name: name.trim(),
        campusZone: campusZone.trim(),
        phoneMasked: phoneMasked.trim(),
      });
      setUser(updated);
      setSavedMsg('Profile settings saved successfully.');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout
      title="Profile & Campus Settings"
      subtitle={`Manage your ${campus.name} campus profile and review account trust metrics.`}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 lg:col-span-2"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Account Identity</h2>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
            <StatusBadge label={user?.role || 'USER'} tone="indigo" />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
              {error}
            </div>
          )}
          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              {savedMsg}
            </div>
          )}

          <FormField label="Full Name" htmlFor="prof-name" required>
            <div className="relative">
              <User className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
              <input
                id="prof-name"
                className={`${INPUT_CLASS} pl-10`}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          </FormField>

          <FormField label="Campus Zone" htmlFor="prof-zone">
            <div className="relative">
              <MapPin className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
              <input
                id="prof-zone"
                className={`${INPUT_CLASS} pl-10`}
                placeholder="Hostel Wing B / Academic Block A"
                value={campusZone}
                onChange={(e) => setCampusZone(e.target.value)}
              />
            </div>
          </FormField>

          <FormField
            label="Masked Contact Hint (Optional)"
            htmlFor="prof-phone"
            hint="Optional desk reference only; full contact is never exposed publicly."
          >
            <div className="relative">
              <Phone className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
              <input
                id="prof-phone"
                className={`${INPUT_CLASS} pl-10`}
                placeholder="+91 ******4321"
                value={phoneMasked}
                onChange={(e) => setPhoneMasked(e.target.value)}
              />
            </div>
          </FormField>

          <div className="flex justify-end pt-2">
            <button type="submit" disabled={saving} className="btn-primary text-xs">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Trust Metrics
          </div>
          <div className="grid grid-cols-1 gap-3">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">Items Recovered</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {user?.trustMetrics?.itemsRecovered ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">Items Returned</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {user?.trustMetrics?.itemsReturned ?? 0}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="text-xs text-slate-500">False Claim Strikes</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {user?.trustMetrics?.falseClaimStrikes ?? 0}
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
