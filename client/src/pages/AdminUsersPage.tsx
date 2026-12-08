import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Search, Shield, UserX, UserCheck, ArrowLeft, Loader2 } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { adminApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type { UserProfile } from '../types/findora';

export function AdminUsersPage() {
  const { backendStatus, isAuthenticated, user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pendingUserAction, setPendingUserAction] = useState<{
    user: UserProfile;
    role?: 'USER' | 'ADMIN';
    status?: 'ACTIVE' | 'SUSPENDED';
    label: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadUsers = async () => {
    if (backendStatus !== 'online' || !isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const list = await adminApi.listUsers({
        q: q.trim() || undefined,
        role: roleFilter || undefined,
      });
      setUsers(list);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to fetch user directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, [backendStatus, isAuthenticated, roleFilter]);

  const executeUpdate = async () => {
    if (!pendingUserAction) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const updated = await adminApi.updateUserRole(pendingUserAction.user.id, {
        role: pendingUserAction.role,
        status: pendingUserAction.status,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setFeedback(`Updated account for ${updated.name}.`);
      setPendingUserAction(null);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Failed to update user.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout
      title="User & Role Management"
      subtitle="Search registered campus users, manage ADMIN privileges, and handle account access"
      actions={
        <Link to="/admin" className="btn-secondary px-3 py-1.5 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          Admin Overview
        </Link>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void loadUsers();
        }}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, email, or campus zone…"
            aria-label="Search users"
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filter by role"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
        >
          <option value="">All Roles</option>
          <option value="USER">Standard Users</option>
          <option value="ADMIN">Administrators</option>
        </select>
        <button type="submit" className="btn-primary px-4 py-2 text-xs">
          Search
        </button>
      </form>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {feedback && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Loading registered users…
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching users found"
          description="Registered students, staff, and campus administrators appear here."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Zone</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.id === currentUser?.id;
                const isSuspended = u.status === 'SUSPENDED';
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{u.name}</p>
                      <p className="text-[11px] text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.campusZone || '—'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={u.role}
                        tone={u.role === 'ADMIN' ? 'indigo' : 'neutral'}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={u.status || 'ACTIVE'}
                        tone={isSuspended ? 'rose' : 'emerald'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingUserAction({
                                  user: u,
                                  role: u.role === 'ADMIN' ? 'USER' : 'ADMIN',
                                  label:
                                    u.role === 'ADMIN' ? 'Demote to USER' : 'Promote to ADMIN',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              <Shield className="h-3 w-3" />
                              {u.role === 'ADMIN' ? 'Make USER' : 'Make ADMIN'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingUserAction({
                                  user: u,
                                  status: isSuspended ? 'ACTIVE' : 'SUSPENDED',
                                  label: isSuspended ? 'Reactivate Account' : 'Suspend Account',
                                })
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                isSuspended
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                              }`}
                            >
                              {isSuspended ? (
                                <UserCheck className="h-3 w-3" />
                              ) : (
                                <UserX className="h-3 w-3" />
                              )}
                              {isSuspended ? 'Reactivate' : 'Suspend'}
                            </button>
                          </>
                        )}
                        {isSelf && <span className="text-[11px] text-slate-400">Current Admin</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingUserAction)}
        title={`${pendingUserAction?.label || 'Update User'}?`}
        description={`Confirm applying "${pendingUserAction?.label}" to ${pendingUserAction?.user.email}. This action is recorded in the admin audit log.`}
        confirmLabel={pendingUserAction?.label || 'Confirm'}
        tone={pendingUserAction?.status === 'SUSPENDED' ? 'danger' : 'primary'}
        busy={busy}
        onConfirm={() => void executeUpdate()}
        onCancel={() => !busy && setPendingUserAction(null)}
      />
    </AppLayout>
  );
}
