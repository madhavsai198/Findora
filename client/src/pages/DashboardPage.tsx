import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldPlus,
  SearchX,
  PackageCheck,
  Radar,
  Bell,
  Activity,
  FolderCheck,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { StatCard } from '../components/StatCard';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import {
  itemsApi,
  reportsApi,
  investigationsApi,
  notificationsApi,
  ApiRequestError,
} from '../api';
import { useAuth } from '../context/AuthContext';
import type {
  AppNotification,
  CandidateMatch,
  ItemReport,
  RegisteredItem,
} from '../types/findora';

export function DashboardPage() {
  const { backendStatus, isAuthenticated } = useAuth();
  const [loading, setLoading] = useState(false);
  const [registeredItems, setRegisteredItems] = useState<RegisteredItem[]>([]);
  const [myReports, setMyReports] = useState<ItemReport[]>([]);
  const [matches, setMatches] = useState<CandidateMatch[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (backendStatus !== 'online' || !isAuthenticated) {
      setRegisteredItems([]);
      setMyReports([]);
      setMatches([]);
      setNotifications([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    Promise.all([
      itemsApi.listRegistered(),
      reportsApi.listReports({ mineOnly: true }),
      investigationsApi.listMatches(),
      notificationsApi.list(),
    ])
      .then(([items, reports, candidateMatches, notifs]) => {
        if (cancelled) return;
        setRegisteredItems(items);
        setMyReports(reports);
        setMatches(candidateMatches);
        setNotifications(notifs);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof ApiRequestError ? err.message : 'Failed to load dashboard data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [backendStatus, isAuthenticated]);

  const lostReports = myReports.filter((r) => r.reportType === 'LOST');
  const foundReports = myReports.filter((r) => r.reportType === 'FOUND');

  const quickActions = (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        to="/register-item"
        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 transition-colors"
      >
        <ShieldPlus className="h-3.5 w-3.5" />
        Register Item
      </Link>
      <Link
        to="/report-lost"
        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
      >
        <SearchX className="h-3.5 w-3.5" />
        Report Lost
      </Link>
      <Link
        to="/report-found"
        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100 transition-colors"
      >
        <PackageCheck className="h-3.5 w-3.5" />
        Report Found
      </Link>
    </div>
  );

  return (
    <AppLayout
      title="User Dashboard"
      subtitle="Overview of your registered belongings, active reports, and AI investigation status"
      actions={quickActions}
    >
      {loadError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {loadError}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Loading your workspace data…
        </div>
      )}

      {/* Overview Statistics */}
      <section aria-label="Overview Statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Registered Belongings"
          value={backendStatus === 'online' && isAuthenticated ? registeredItems.length : '—'}
          helper={backendStatus === 'online' ? 'Protected in private vault' : 'Requires backend connection'}
          icon={FolderCheck}
          tone="indigo"
        />
        <StatCard
          label="My Lost Reports"
          value={backendStatus === 'online' && isAuthenticated ? lostReports.length : '—'}
          helper={backendStatus === 'online' ? 'Active or resolved cases' : 'Requires backend connection'}
          icon={SearchX}
          tone="amber"
        />
        <StatCard
          label="My Found Reports"
          value={backendStatus === 'online' && isAuthenticated ? foundReports.length : '—'}
          helper={backendStatus === 'online' ? 'Items logged for return' : 'Requires backend connection'}
          icon={PackageCheck}
          tone="teal"
        />
        <StatCard
          label="Possible Matches"
          value={backendStatus === 'online' && isAuthenticated ? matches.length : '—'}
          helper="Unverified until proof passes"
          icon={Radar}
          tone="slate"
        />
      </section>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* My Registered Belongings */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">My Registered Belongings</h2>
                <p className="text-xs text-slate-500">Pre-registered items ready for one-click lost reporting</p>
              </div>
              <Link to="/register-item" className="text-xs font-semibold text-indigo-700 hover:underline">
                + Register New
              </Link>
            </div>

            <div className="mt-4">
              {registeredItems.length === 0 ? (
                <EmptyState
                  icon={ShieldPlus}
                  title="No registered belongings yet"
                  description="Register valuables like laptops, headphones, IDs, or backpacks beforehand so private proof clues are ready if anything goes missing."
                  actionLabel="Register an Item"
                  actionTo="/register-item"
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {registeredItems.slice(0, 4).map((item) => (
                    <li key={item._id} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <Link to={`/items/${item._id}?kind=belonging`} className="text-sm font-semibold text-slate-900 hover:text-indigo-700 truncate block">
                          {item.title}
                        </Link>
                        <p className="text-xs text-slate-500 truncate">
                          {item.category} {item.brand ? `• ${item.brand}` : ''} {item.primaryColor ? `• ${item.primaryColor}` : ''}
                        </p>
                      </div>
                      <StatusBadge
                        label={item.status === 'REGISTERED_SAFE' ? 'Safe in Vault' : item.status}
                        tone={item.status === 'REGISTERED_SAFE' ? 'sky' : 'amber'}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* My Lost & Found Reports */}
          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900">My Lost Reports</h2>
                <Link to="/my-reports" className="text-xs font-semibold text-indigo-700 hover:underline">
                  View all
                </Link>
              </div>
              <div className="mt-4">
                {lostReports.length === 0 ? (
                  <EmptyState
                    icon={SearchX}
                    title="No lost reports"
                    description="Nothing reported missing. If you lose an item, report it immediately to start AI investigation."
                    actionLabel="Report Lost Item"
                    actionTo="/report-lost"
                  />
                ) : (
                  <ul className="space-y-3">
                    {lostReports.slice(0, 3).map((r) => (
                      <li key={r._id} className="rounded-xl border border-slate-200 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <Link to={`/items/${r._id}?kind=lost`} className="text-xs font-semibold text-slate-900 hover:text-indigo-700 truncate">
                            {r.title}
                          </Link>
                          <StatusBadge label={r.status} tone="amber" />
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 truncate">{r.location.label}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900">My Found Reports</h2>
                <Link to="/my-reports" className="text-xs font-semibold text-indigo-700 hover:underline">
                  View all
                </Link>
              </div>
              <div className="mt-4">
                {foundReports.length === 0 ? (
                  <EmptyState
                    icon={PackageCheck}
                    title="No found reports"
                    description="Found a misplaced item on campus? Log photos and discovery context so FINDORA can match the owner."
                    actionLabel="Report Found Item"
                    actionTo="/report-found"
                  />
                ) : (
                  <ul className="space-y-3">
                    {foundReports.slice(0, 3).map((r) => (
                      <li key={r._id} className="rounded-xl border border-slate-200 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <Link to={`/items/${r._id}?kind=found`} className="text-xs font-semibold text-slate-900 hover:text-indigo-700 truncate">
                            {r.title}
                          </Link>
                          <StatusBadge label={r.status} tone="teal" />
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 truncate">{r.location.label}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>

          {/* Possible Matches */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Possible Matches</h2>
                <p className="text-xs text-slate-500">
                  Candidate matches surfaced by the AI Matching Agent — ownership always requires verification
                </p>
              </div>
              <Link to="/investigations" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
                Investigate <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-4">
              {matches.length === 0 ? (
                <EmptyState
                  icon={Radar}
                  title="No candidate matches available"
                  description="Candidate matches will appear here once backend persistence and the AI Matching Agent evaluate your active reports."
                  actionLabel="Open Match Investigation"
                  actionTo="/investigations"
                />
              ) : (
                <ul className="space-y-3">
                  {matches.slice(0, 3).map((m) => (
                    <li key={m._id} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {m.foundSummary?.title || `Candidate Match #${m._id.slice(-6)}`}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Match score: {Math.round(m.scores.overall * 100)}% • {m.explanation[0] || 'Multi-signal match'}
                        </p>
                      </div>
                      <StatusBadge label="Possible Match" tone="indigo" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Notifications & Recent Activity */}
        <div className="lg:col-span-4 space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">Recent Notifications</h2>
              <Link to="/notifications" className="text-xs font-semibold text-indigo-700 hover:underline">
                View all
              </Link>
            </div>
            <div className="mt-4">
              {notifications.length === 0 ? (
                <EmptyState
                  icon={Bell}
                  title="No notifications yet"
                  description="Real-time alerts from Socket.IO (match alerts, verification challenges, and handoff updates) appear here."
                />
              ) : (
                <ul className="space-y-2.5">
                  {notifications.slice(0, 5).map((n) => (
                    <li key={n._id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                      <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600">{n.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">Recent Activity</h2>
              <StatusBadge label="Live Feed" tone="neutral" />
            </div>
            <div className="mt-4">
              {myReports.length === 0 && registeredItems.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No recent activity"
                  description="Your registrations, submitted reports, verification steps, and recovery milestones will be logged chronologically here."
                />
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {myReports.slice(0, 4).map((r) => (
                    <li key={r._id} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-600 shrink-0" />
                      <div>
                        <p className="font-medium text-slate-800">
                          {r.reportType === 'LOST' ? 'Lost report:' : 'Found report:'} {r.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Status: {r.status} • {new Date(r.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </AppLayout>
  );
}
