import { useState, type FormEvent } from 'react';
import { UserCog, ShieldCheck, Loader2, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { FormField, INPUT_CLASS } from '../components/FormField';
import { StatusBadge } from '../components/StatusBadge';
import { authApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';

export function ProfileSettingsPage() {
  const { user, setUser, isAuthenticated } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [campusZone, setCampusZone] = useState(user?.campusZone || '');
  const [phoneMasked, setPhoneMasked] = useState(user?.phoneMasked || '');
  const [notifyMatches, setNotifyMatches] = useState(true);
  const [notifyMonitoring, setNotifyMonitoring] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (name.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const updated = await authApi.updateProfile({
        name: name.trim(),
        campusZone: campusZone.trim() || undefined,
        phoneMasked: phoneMasked.trim() || undefined,
      });
      setUser(updated);
      setNotice('Profile preferences updated.');
    } catch (err) {
      if (err instanceof ApiRequestError && err.isOffline) {
        setNotice(
          'Client-side validation passed. Profile persistence (PATCH /api/v1/auth/me) requires the backend service (Step 3).'
        );
      } else if (err instanceof ApiRequestError) {
        setError(err.message);
      } else {
        setError('Unable to update profile settings.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout
      title="Profile & Account Settings"
      subtitle="Manage your campus zone, privacy defaults, and trust metrics"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <form
            onSubmit={handleSave}
            noValidate
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                <UserCog className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Account Details</h2>
                <p className="text-xs text-slate-500">
                  {isAuthenticated && user
                    ? `Signed in as ${user.email}`
                    : 'Not signed in — preferences will sync once connected to backend auth'}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="prof-name" label="Full name" required>
                <input
                  id="prof-name"
                  type="text"
                  placeholder="Enter your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField id="prof-zone" label="Default campus zone">
                <input
                  id="prof-zone"
                  type="text"
                  placeholder="e.g., North Campus / Library"
                  value={campusZone}
                  onChange={(e) => setCampusZone(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>

            <FormField
              id="prof-phone"
              label="Masked contact number (optional)"
              hint="Never shared publicly; masked contact is used only for emergency desk handoffs."
            >
              <input
                id="prof-phone"
                type="text"
                placeholder="e.g., +91-XXXX-8210"
                value={phoneMasked}
                onChange={(e) => setPhoneMasked(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Notification Preferences
              </p>
              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyMatches}
                  onChange={(e) => setNotifyMatches(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-700"
                />
                Alert immediately when the Matching Agent detects a possible match
              </label>
              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyMonitoring}
                  onChange={(e) => setNotifyMonitoring(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-700"
                />
                Receive Monitoring Agent stale-case tips and search-radius updates
              </label>
            </div>

            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                  isAuthenticated
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-indigo-200 bg-indigo-50 text-indigo-900'
                }`}
              >
                {isAuthenticated ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                )}
                <span>{notice}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Settings
              </button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Trust &amp; Recovery Metrics</h3>
              <ShieldCheck className="h-4.5 w-4.5 text-teal-700" />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                <p className="text-lg font-bold text-slate-900">
                  {user?.trustMetrics?.itemsRecovered ?? '—'}
                </p>
                <p className="text-[11px] text-slate-500">Recovered</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                <p className="text-lg font-bold text-slate-900">
                  {user?.trustMetrics?.itemsReturned ?? '—'}
                </p>
                <p className="text-[11px] text-slate-500">Returned</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                <p className="text-lg font-bold text-slate-900">
                  {user?.trustMetrics?.falseClaimStrikes ?? '—'}
                </p>
                <p className="text-[11px] text-slate-500">Strikes</p>
              </div>
            </div>
            <StatusBadge
              label={user?.role ? `Role: ${user.role}` : 'Session Not Authenticated'}
              tone={user ? 'indigo' : 'neutral'}
            />
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
