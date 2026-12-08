'use client';

import { useEffect, useState } from 'react';
import { Search, Shield, UserCheck, UserX } from 'lucide-react';
import { AdminRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { StatusBadge } from '@/components/StatusBadge';
import { INPUT_CLASS } from '@/components/FormField';
import { adminApi } from '@/api';
import type { UserProfile } from '@/types/findora';

export default function AdminUsersPage() {
  return (
    <AdminRoute>
      <AdminUsersContent />
    </AdminRoute>
  );
}

function AdminUsersContent() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await adminApi.listUsers({
        q: q.trim() || undefined,
        role: roleFilter || undefined,
      });
      setUsers(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, [roleFilter]);

  const handleUpdate = async (
    userId: string,
    payload: { role?: 'USER' | 'ADMIN'; status?: 'ACTIVE' | 'SUSPENDED' }
  ) => {
    setBusyId(userId);
    try {
      await adminApi.updateUserRole(userId, payload);
      await loadUsers();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppLayout
      title="User Governance & RBAC"
      subtitle="Search campus users, adjust administrator roles, and suspend or reinstate accounts."
    >
      <div className="mb-6 flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
          <input
            className={`${INPUT_CLASS} pl-10`}
            placeholder="Search by name or email..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadUsers();
            }}
          />
        </div>
        <select
          className={`${INPUT_CLASS} w-44`}
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="">All Roles</option>
          <option value="USER">USER</option>
          <option value="ADMIN">ADMIN</option>
        </select>
        <button type="button" onClick={loadUsers} className="btn-secondary text-xs">
          Filter
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Zone</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-500">
                  Loading users...
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const uid = u.id || u._id || '';
                const isAdmin = u.role === 'ADMIN';
                const isSuspended = u.status === 'SUSPENDED';
                return (
                  <tr key={uid}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={u.role} tone={isAdmin ? 'indigo' : 'neutral'} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={u.status || 'ACTIVE'}
                        tone={isSuspended ? 'rose' : 'emerald'}
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{u.campusZone || '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={busyId === uid}
                          onClick={() =>
                            handleUpdate(uid, { role: isAdmin ? 'USER' : 'ADMIN' })
                          }
                          className="btn-secondary px-2.5 py-1.5 text-xs"
                        >
                          <Shield className="h-3.5 w-3.5" />
                          {isAdmin ? 'Set USER' : 'Promote ADMIN'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === uid}
                          onClick={() =>
                            handleUpdate(uid, {
                              status: isSuspended ? 'ACTIVE' : 'SUSPENDED',
                            })
                          }
                          className="btn-secondary px-2.5 py-1.5 text-xs"
                        >
                          {isSuspended ? (
                            <>
                              <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                              Activate
                            </>
                          ) : (
                            <>
                              <UserX className="h-3.5 w-3.5 text-rose-600" />
                              Suspend
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </AppLayout>
  );
}
