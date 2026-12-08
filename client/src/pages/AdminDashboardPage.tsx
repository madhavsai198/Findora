import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  ShieldCheck,
  SearchX,
  PackageCheck,
  Radar,
  AlertOctagon,
  Activity,
  ClipboardCheck,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { StatCard } from '../components/StatCard';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { adminApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type { AdminOverviewStats, AdminReviewItem } from '../types/findora';

export function AdminDashboardPage() {
  const { backendStatus, isAuthenticated } = useAuth();
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    { _id: string; action: string; resourceType: string; actorRole: string; outcome: string; createdAt: string }[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (backendStatus !== 'online' || !isAuthenticated) {
      setStats(null);
      setReviews([]);
      setAuditLogs([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([adminApi.getOverview(), adminApi.getReviewQueue(), adminApi.getAuditLogs()])
      .then(([overview, queue, logs]) => {
        if (cancelled) return;
        setStats(overview);
        setReviews(queue);
        setAuditLogs(logs);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiRequestError ? err.message : 'Unable to load admin metrics.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [backendStatus, isAuthenticated]);

  return (
    <AppLayout
      title="Admin & Moderation Overview"
      subtitle="Platform-wide investigation health, pending reviews, and disputed claims"
      actions={
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/users"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Manage Users
          </Link>
          <Link
            to="/admin/reports"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Reports &amp; Analytics
          </Link>
          <Link
            to="/admin/events-locations"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Events &amp; Desks
          </Link>
          <Link
            to="/admin/reviews"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Review &amp; Dispute Queue
          </Link>
        </div>
      }
    >
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Loading platform metrics…
        </div>
      )}

      {/* 6 Requested Admin Metrics */}
      <section aria-label="Platform Statistics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Users"
          value={stats ? stats.totalUsers : '—'}
          helper="Registered campus accounts"
          icon={Users}
          tone="indigo"
        />
        <StatCard
          label="Registered Items"
          value={stats ? stats.registeredItems : '—'}
          helper="Pre-loss vault items"
          icon={ShieldCheck}
          tone="slate"
        />
        <StatCard
          label="Lost Reports"
          value={stats ? stats.lostReports : '—'}
          helper="Submitted missing item cases"
          icon={SearchX}
          tone="amber"
        />
        <StatCard
          label="Found Reports"
          value={stats ? stats.foundReports : '—'}
          helper="Logged discovered items"
          icon={PackageCheck}
          tone="teal"
        />
        <StatCard
          label="Pending Investigations"
          value={stats ? stats.pendingInvestigations : '—'}
          helper="Awaiting match or verification"
          icon={Radar}
          tone="indigo"
        />
        <StatCard
          label="Disputed Claims"
          value={stats ? stats.disputedClaims : '—'}
          helper="Escalated to human moderator"
          icon={AlertOctagon}
          tone="rose"
        />
        <StatCard
          label="Potential Matches"
          value={stats?.potentialMatches ?? '—'}
          helper="AI candidate pairs ready"
          icon={Radar}
          tone="indigo"
        />
        <StatCard
          label="Returned Items"
          value={stats?.returnedItems ?? '—'}
          helper="Verified safe handoffs completed"
          icon={ShieldCheck}
          tone="teal"
        />
        <StatCard
          label="AI Service Status"
          value={stats?.aiServiceHealth ? stats.aiServiceHealth.status.toUpperCase() : '—'}
          helper={
            stats?.aiServiceHealth?.degradedMode
              ? 'Fallback heuristic mode'
              : 'Live Gemini vision ready'
          }
          icon={Activity}
          tone="slate"
        />
      </section>

      {/* Bottom Panels */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Reports Requiring Manual Review</h2>
              <p className="text-xs text-slate-500">
                Ambiguous verifications, PII-flagged uploads, and disputed claims
              </p>
            </div>
            <Link to="/admin/reviews" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
              Manage queue <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4">
            {reviews.length === 0 ? (
              <EmptyState
                icon={ClipboardCheck}
                title="No manual reviews pending"
                description="Cases escalated by the Verification Agent (score 0.45–0.69), PII-flagged documents, or disputed claims appear here once the backend API is connected."
                actionLabel="Open Review Interface"
                actionTo="/admin/reviews"
              />
            ) : (
              <ul className="space-y-3">
                {reviews.slice(0, 5).map((item) => (
                  <li key={item._id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{item.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{item.summary}</p>
                    </div>
                    <StatusBadge
                      label={item.severity}
                      tone={item.severity === 'HIGH' ? 'rose' : item.severity === 'MEDIUM' ? 'amber' : 'neutral'}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">Recent Platform Activity</h2>
            <StatusBadge label="Audit Log" tone="neutral" />
          </div>
          <div className="mt-4">
            {auditLogs.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No live platform telemetry yet"
                description="Audit events, report submissions, and moderator decisions appear here once actions occur."
              />
            ) : (
              <ul className="space-y-2.5 text-xs">
                {auditLogs.slice(0, 6).map((log) => (
                  <li key={log._id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">{log.action}</p>
                      <p className="text-[11px] text-slate-500">
                        {log.resourceType} • {log.actorRole}
                      </p>
                    </div>
                    <StatusBadge
                      label={log.outcome}
                      tone={log.outcome === 'DENIED' ? 'rose' : 'neutral'}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
