import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  ShieldPlus,
  SearchX,
  PackageCheck,
  Loader2,
  Trash2,
  XCircle,
  Search,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { itemsApi, reportsApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type { ItemReport, RegisteredItem } from '../types/findora';
import { cn } from '../utils/cn';

type ReportTab = 'ALL' | 'REGISTERED' | 'LOST' | 'FOUND';

interface PendingAction {
  kind: 'DELETE_BELONGING' | 'CANCEL_LOST' | 'DELETE_LOST' | 'WITHDRAW_FOUND' | 'DELETE_FOUND';
  id: string;
  title: string;
}

export function MyReportsPage() {
  const { backendStatus, isAuthenticated, campus } = useAuth();
  const [tab, setTab] = useState<ReportTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'CAMPUS' | 'EVENT'>('ALL');
  const [registered, setRegistered] = useState<RegisteredItem[]>([]);
  const [reports, setReports] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (backendStatus !== 'online' || !isAuthenticated) {
      setRegistered([]);
      setReports([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([itemsApi.listRegistered(), reportsApi.listReports({ mineOnly: true })])
      .then(([regData, repData]) => {
        if (cancelled) return;
        setRegistered(regData);
        setReports(repData);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiRequestError ? err.message : 'Unable to load your reports.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [backendStatus, isAuthenticated]);

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    setActionBusy(true);
    setError(null);
    try {
      const { kind, id } = pendingAction;
      if (kind === 'DELETE_BELONGING') {
        await itemsApi.deleteBelonging(id);
        setRegistered((prev) => prev.filter((item) => item._id !== id));
      } else if (kind === 'CANCEL_LOST') {
        const updated = await reportsApi.cancelLostReport(id);
        setReports((prev) => prev.map((r) => (r._id === id ? updated : r)));
      } else if (kind === 'DELETE_LOST') {
        await reportsApi.deleteLostReport(id);
        setReports((prev) => prev.filter((r) => r._id !== id));
      } else if (kind === 'WITHDRAW_FOUND') {
        const updated = await reportsApi.withdrawFoundReport(id);
        setReports((prev) => prev.map((r) => (r._id === id ? updated : r)));
      } else if (kind === 'DELETE_FOUND') {
        await reportsApi.deleteFoundReport(id);
        setReports((prev) => prev.filter((r) => r._id !== id));
      }
      setPendingAction(null);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Operation failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const qLower = searchQuery.trim().toLowerCase();
  const matchesFilter = (title: string, desc: string, eventId?: string | null) => {
    if (scopeFilter === 'CAMPUS' && eventId) return false;
    if (scopeFilter === 'EVENT' && !eventId) return false;
    if (!qLower) return true;
    return `${title} ${desc}`.toLowerCase().includes(qLower);
  };

  const showRegistered = tab === 'ALL' || tab === 'REGISTERED';
  const filteredRegistered = showRegistered
    ? registered.filter((item) => matchesFilter(item.title, item.description, item.eventId))
    : [];
  const filteredReports = reports.filter((r) => {
    if (tab === 'LOST' && r.reportType !== 'LOST') return false;
    if (tab === 'FOUND' && r.reportType !== 'FOUND') return false;
    if (tab === 'REGISTERED') return false;
    return matchesFilter(r.title, r.description, r.eventId);
  });

  const hasAny = filteredRegistered.length > 0 || filteredReports.length > 0;

  return (
    <AppLayout
      title="My Reports & Belongings"
      subtitle="Manage your pre-registered belongings, lost reports, and found submissions"
      actions={
        <div className="flex flex-wrap gap-2">
          <Link
            to="/register-item"
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800"
          >
            <ShieldPlus className="h-3.5 w-3.5" /> Register
          </Link>
          <Link
            to="/report-lost"
            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            <SearchX className="h-3.5 w-3.5" /> Lost
          </Link>
          <Link
            to="/report-found"
            className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100"
          >
            <PackageCheck className="h-3.5 w-3.5" /> Found
          </Link>
        </div>
      }
    >
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'ALL', label: 'All Records' },
              { key: 'REGISTERED', label: 'Registered Vault' },
              { key: 'LOST', label: 'Lost Reports' },
              { key: 'FOUND', label: 'Found Reports' },
            ] as { key: ReportTab; label: string }[]
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                tab === item.key
                  ? 'bg-indigo-700 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search my items…"
              aria-label="Search my reports"
              className="rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as 'ALL' | 'CAMPUS' | 'EVENT')}
            aria-label="Filter by scope"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
          >
            <option value="ALL">All Scopes</option>
            <option value="CAMPUS">{campus.name}-Wide Only</option>
            <option value="EVENT">Event-Specific Only</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Loading records…
        </div>
      )}

      {!loading && !hasAny ? (
        <EmptyState
          icon={FolderKanban}
          title="No records in this view"
          description="Your saved belongings and lost/found reports appear here. Start by registering a belonging or reporting a lost or found item."
          actionLabel="Register an Item"
          actionTo="/register-item"
          secondaryLabel="Report Lost Item"
          secondaryTo="/report-lost"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredRegistered.map((item) => (
            <article key={item._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge label="Registered Vault" tone="sky" />
                  <StatusBadge label={item.status} tone="neutral" />
                </div>
                <Link to={`/items/${item._id}?kind=belonging`} className="block text-sm font-bold text-slate-900 hover:text-indigo-700">
                  {item.title}
                </Link>
                <p className="text-xs text-slate-600 line-clamp-2">{item.description}</p>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                <Link to={`/items/${item._id}?kind=belonging`} className="font-semibold text-indigo-700 hover:underline">
                  Details
                </Link>
                <button
                  type="button"
                  onClick={() =>
                    setPendingAction({ kind: 'DELETE_BELONGING', id: item._id, title: item.title })
                  }
                  className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-medium cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </article>
          ))}

          {filteredReports.map((rep) => (
            <article key={rep._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge
                      label={rep.reportType}
                      tone={rep.reportType === 'LOST' ? 'amber' : 'teal'}
                    />
                    <StatusBadge
                      label={rep.eventSummary ? `Event: ${rep.eventSummary.code}` : `${campus.name} Wide`}
                      tone="neutral"
                    />
                  </div>
                  <StatusBadge label={rep.status} tone="indigo" />
                </div>
                <Link
                  to={`/items/${rep._id}?kind=${rep.reportType.toLowerCase()}`}
                  className="block text-sm font-bold text-slate-900 hover:text-indigo-700"
                >
                  {rep.title}
                </Link>
                <p className="text-xs text-slate-600 line-clamp-2">{rep.description}</p>
                <p className="text-[11px] text-slate-500">{rep.location.label}</p>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs gap-2">
                <Link
                  to={`/items/${rep._id}?kind=${rep.reportType.toLowerCase()}`}
                  className="font-semibold text-indigo-700 hover:underline"
                >
                  Details &amp; Edit
                </Link>
                <div className="flex items-center gap-3">
                  {rep.reportType === 'LOST' && rep.status !== 'CANCELLED' && rep.status !== 'RESOLVED' && (
                    <button
                      type="button"
                      onClick={() =>
                        setPendingAction({ kind: 'CANCEL_LOST', id: rep._id, title: rep.title })
                      }
                      className="inline-flex items-center gap-1 text-amber-700 hover:text-amber-800 font-medium cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Cancel
                    </button>
                  )}
                  {rep.reportType === 'FOUND' && rep.status !== 'WITHDRAWN' && rep.status !== 'RESOLVED' && (
                    <button
                      type="button"
                      onClick={() =>
                        setPendingAction({ kind: 'WITHDRAW_FOUND', id: rep._id, title: rep.title })
                      }
                      className="inline-flex items-center gap-1 text-amber-700 hover:text-amber-800 font-medium cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Withdraw
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPendingAction({
                        kind: rep.reportType === 'LOST' ? 'DELETE_LOST' : 'DELETE_FOUND',
                        id: rep._id,
                        title: rep.title,
                      })
                    }
                    className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-medium cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={
          pendingAction?.kind.startsWith('DELETE')
            ? `Delete "${pendingAction?.title}"?`
            : `Update "${pendingAction?.title}"?`
        }
        description={
          pendingAction?.kind.startsWith('DELETE')
            ? 'This permanently removes the record and cleans up any uploaded Cloudinary photos. This action cannot be undone.'
            : 'This stops active AI matching for this report while retaining the record in your history.'
        }
        confirmLabel={pendingAction?.kind.startsWith('DELETE') ? 'Delete Permanently' : 'Confirm'}
        busy={actionBusy}
        onConfirm={() => void executeConfirmedAction()}
        onCancel={() => !actionBusy && setPendingAction(null)}
      />
    </AppLayout>
  );
}
