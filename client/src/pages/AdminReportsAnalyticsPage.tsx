import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  SearchX,
  PackageCheck,
  HandHelping,
  ArrowLeft,
  Loader2,
  Radar,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { StatusBadge } from '../components/StatusBadge';
import { StatCard } from '../components/StatCard';
import { EmptyState } from '../components/EmptyState';
import { adminApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type { AdminOverviewStats, AdminReturnRecord, ItemReport } from '../types/findora';
import { cn } from '../utils/cn';

type AdminReportsTab = 'LOST' | 'FOUND' | 'RETURNS' | 'ANALYTICS';

export function AdminReportsAnalyticsPage() {
  const { backendStatus, isAuthenticated, campus } = useAuth();
  const [tab, setTab] = useState<AdminReportsTab>('LOST');
  const [reports, setReports] = useState<ItemReport[]>([]);
  const [returns, setReturns] = useState<AdminReturnRecord[]>([]);
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [scopeFilter, setScopeFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = async () => {
    if (backendStatus !== 'online' || !isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const [repData, retData, ovData] = await Promise.all([
        adminApi.getReports('ALL', { scope: scopeFilter || undefined }),
        adminApi.listReturns(),
        adminApi.getOverview(),
      ]);
      setReports(repData);
      setReturns(retData);
      setOverview(ovData);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to load reports and analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [backendStatus, isAuthenticated, scopeFilter]);

  const handleStatusChange = async (rep: ItemReport, nextStatus: string) => {
    setFeedback(null);
    setError(null);
    try {
      const updated = await adminApi.updateReportStatus(
        rep.reportType === 'LOST' ? 'lost' : 'found',
        rep._id,
        nextStatus
      );
      setReports((prev) => prev.map((r) => (r._id === rep._id ? { ...r, status: updated.status } : r)));
      setFeedback(`Updated "${rep.title}" to status ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Failed to update status.');
    }
  };

  const lostReports = reports.filter((r) => r.reportType === 'LOST');
  const foundReports = reports.filter((r) => r.reportType === 'FOUND');
  const displayedReports = tab === 'LOST' ? lostReports : foundReports;

  const eventReportCount = reports.filter((r) => Boolean(r.eventId)).length;
  const campusWideCount = reports.length - eventReportCount;

  return (
    <AppLayout
      title="Reports, Returns & Analytics"
      subtitle="Manage lost/found report lifecycles, completed handoffs, and campus vs event resolution metrics"
      actions={
        <Link to="/admin" className="btn-secondary px-3 py-1.5 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          Admin Overview
        </Link>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'LOST', label: `Lost Reports (${lostReports.length})`, icon: SearchX },
              { key: 'FOUND', label: `Found Reports (${foundReports.length})`, icon: PackageCheck },
              { key: 'RETURNS', label: `Returned Items (${returns.length})`, icon: HandHelping },
              { key: 'ANALYTICS', label: 'Analytics & AI Health', icon: BarChart3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer',
                  tab === item.key
                    ? 'bg-indigo-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {(tab === 'LOST' || tab === 'FOUND') && (
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            aria-label="Filter by scope"
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
          >
            <option value="">All Scopes</option>
            <option value="campus">{campus.name}-Wide Only</option>
            <option value="event">Event-Specific Only</option>
          </select>
        )}
      </div>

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

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Loading admin records…
        </div>
      )}

      {!loading && (tab === 'LOST' || tab === 'FOUND') && (
        displayedReports.length === 0 ? (
          <EmptyState
            icon={tab === 'LOST' ? SearchX : PackageCheck}
            title={`No ${tab.toLowerCase()} reports found`}
            description="Submitted campus-wide and event-specific reports will appear here."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Scope</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Update Lifecycle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedReports.map((rep) => (
                  <tr key={rep._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <Link
                        to={`/items/${rep._id}?kind=${rep.reportType.toLowerCase()}`}
                        className="font-semibold text-indigo-700 hover:underline"
                      >
                        {rep.title}
                      </Link>
                      <p className="text-[11px] text-slate-500">
                        {new Date(rep.createdAt).toLocaleString()}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{rep.category}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={rep.eventId ? 'Event Report' : `${campus.name} Wide`}
                        tone={rep.eventId ? 'sky' : 'neutral'}
                      />
                    </td>
                    <td className="px-4 py-3 text-slate-600">{rep.location?.label || '—'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge label={rep.status} tone="indigo" />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <select
                        value={rep.status}
                        onChange={(e) => void handleStatusChange(rep, e.target.value)}
                        aria-label={`Change status for ${rep.title}`}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800"
                      >
                        {(rep.reportType === 'LOST'
                          ? ['OPEN', 'MATCH_FOUND', 'VERIFYING', 'RECOVERY_IN_PROGRESS', 'RESOLVED', 'CANCELLED']
                          : ['OPEN', 'MATCH_FOUND', 'VERIFYING', 'RECOVERY_IN_PROGRESS', 'RESOLVED', 'WITHDRAWN']
                        ).map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {!loading && tab === 'RETURNS' && (
        returns.length === 0 ? (
          <EmptyState
            icon={HandHelping}
            title="No recovery handoff records yet"
            description="Verified claims that enter safe return handoff appear here with their desk location and completion status."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {returns.map((rec) => (
              <article key={rec._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <StatusBadge label={rec.handoffMethod.replaceAll('_', ' ')} tone="teal" />
                  <StatusBadge
                    label={rec.status}
                    tone={rec.status === 'COMPLETED' ? 'emerald' : 'amber'}
                  />
                </div>
                <p className="text-sm font-bold text-slate-900">{rec.preferredLocation}</p>
                <p className="text-xs text-slate-500">
                  Match ID: <code>{rec.match_id || '—'}</code>
                </p>
                <p className="text-[11px] text-slate-500">
                  {rec.completedAt
                    ? `Returned: ${new Date(rec.completedAt).toLocaleString()}`
                    : `Created: ${new Date(rec.createdAt).toLocaleString()}`}
                </p>
              </article>
            ))}
          </div>
        )
      )}

      {!loading && tab === 'ANALYTICS' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Unresolved Reports"
              value={overview?.unresolvedReports ?? '—'}
              helper="Open lost + found backlog"
              icon={SearchX}
              tone="amber"
            />
            <StatCard
              label="Potential Matches"
              value={overview?.potentialMatches ?? '—'}
              helper="Awaiting verification"
              icon={Radar}
              tone="indigo"
            />
            <StatCard
              label="Verified & Returned"
              value={overview?.returnedItems ?? '—'}
              helper="Completed handoff codes"
              icon={HandHelping}
              tone="teal"
            />
            <StatCard
              label="AI Service Health"
              value={overview?.aiServiceHealth?.status?.toUpperCase() || 'UNKNOWN'}
              helper={overview?.aiServiceHealth?.degradedMode ? 'Degraded / fallback mode' : 'Gemini active'}
              icon={BarChart3}
              tone="slate"
            />
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Campus-Wide vs Event-Specific Breakdown</h2>
            <div className="grid gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-semibold text-slate-700">{campus.name}-Wide Reports</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">{campusWideCount}</p>
                <p className="mt-1 text-slate-500">General campus reports outside specific events</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-semibold text-slate-700">Event-Associated Reports</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">{eventReportCount}</p>
                <p className="mt-1 text-slate-500">Tagged to {overview?.activeEvents ?? 0} active event(s)</p>
              </div>
            </div>
          </section>
        </div>
      )}
    </AppLayout>
  );
}
