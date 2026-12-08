'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { AdminRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { StatCard } from '@/components/StatCard';
import { StatusBadge } from '@/components/StatusBadge';
import { adminApi } from '@/api';
import type { AdminOverviewStats, AdminReturnRecord } from '@/types/findora';

export default function AdminDashboardPage() {
  return (
    <AdminRoute>
      <AdminDashboardContent />
    </AdminRoute>
  );
}

function AdminDashboardContent() {
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [returns, setReturns] = useState<AdminReturnRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    {
      _id: string;
      action: string;
      resourceType: string;
      actorRole: string;
      outcome: string;
      createdAt: string;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [overviewRes, returnsRes, logsRes] = await Promise.all([
        adminApi.getOverview(),
        adminApi.listReturns(),
        adminApi.getAuditLogs(),
      ]);
      setStats(overviewRes);
      setReturns(returnsRes);
      setAuditLogs(logsRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  return (
    <AppLayout
      title="Admin Operations Console"
      subtitle="Monitor campus recovery metrics, AI engine health, return sessions, and audit trails."
      actions={
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="btn-secondary text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Users"
          value={stats?.totalUsers ?? '—'}
          icon={Users}
          tone="indigo"
        />
        <StatCard
          label="Lost & Found Reports"
          value={(stats?.lostReports ?? 0) + (stats?.foundReports ?? 0)}
          helper={`${stats?.lostReports ?? 0} lost · ${stats?.foundReports ?? 0} found`}
          icon={ClipboardList}
          tone="amber"
        />
        <StatCard
          label="Disputed / Review Queue"
          value={stats?.disputedClaims ?? 0}
          helper={`${stats?.pendingInvestigations ?? 0} pending investigations`}
          icon={ShieldAlert}
          tone="rose"
        />
        <StatCard
          label="Verified Returns"
          value={stats?.returnedItems ?? 0}
          helper={
            stats?.aiServiceHealth?.degradedMode
              ? 'AI: Heuristic Fallback Active'
              : 'AI: Gemini Pipeline Online'
          }
          icon={CheckCircle2}
          tone="teal"
        />
      </div>

      {/* Quick Admin Links */}
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/admin/users"
          className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800 hover:border-indigo-300"
        >
          Manage Users &amp; Roles →
        </Link>
        <Link
          href="/admin/reports"
          className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800 hover:border-indigo-300"
        >
          Reports &amp; Analytics →
        </Link>
        <Link
          href="/admin/reviews"
          className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800 hover:border-indigo-300"
        >
          Moderator Review Queue →
        </Link>
        <Link
          href="/admin/events-locations"
          className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800 hover:border-indigo-300"
        >
          Events &amp; Handoff Desks →
        </Link>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Recovery / Return Sessions */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Recent Recovery Sessions</h2>
            <StatusBadge label={`${returns.length} tracked`} tone="indigo" />
          </div>
          <div className="mt-4 space-y-2.5">
            {returns.length === 0 ? (
              <p className="text-xs text-slate-500">No recovery sessions recorded yet.</p>
            ) : (
              returns.slice(0, 6).map((ret) => (
                <div
                  key={ret._id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{ret.preferredLocation}</p>
                    <p className="text-slate-500">{ret.handoffMethod}</p>
                  </div>
                  <StatusBadge
                    label={ret.status}
                    tone={ret.status === 'COMPLETED' ? 'emerald' : 'amber'}
                  />
                </div>
              ))
            )}
          </div>
        </section>

        {/* Security Audit Logs */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Activity className="h-4 w-4 text-indigo-600" />
              Audit Trail
            </h2>
            {stats?.aiServiceHealth?.degradedMode && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                <AlertTriangle className="h-3.5 w-3.5" />
                Degraded AI Mode
              </span>
            )}
          </div>
          <div className="mt-4 space-y-2">
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No audit entries available.</p>
            ) : (
              auditLogs.slice(0, 8).map((log) => (
                <div
                  key={log._id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-800">{log.action}</span>
                    <span className="ml-2 text-slate-500">{log.resourceType}</span>
                  </div>
                  <StatusBadge
                    label={log.outcome}
                    tone={log.outcome === 'ALLOWED' ? 'emerald' : 'rose'}
                  />
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
