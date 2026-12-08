'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookmarkCheck,
  CheckCircle2,
  ClipboardList,
  PlusCircle,
  Radar,
  RefreshCw,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { StatCard } from '@/components/StatCard';
import { StatusBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/EmptyState';
import { itemsApi, investigationsApi, notificationsApi, reportsApi } from '@/api';
import type {
  AppNotification,
  CandidateMatch,
  ItemReport,
  RegisteredItem,
} from '@/types/findora';

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <DashboardContent />
    </ProtectedRoute>
  );
}

function DashboardContent() {
  const [belongings, setBelongings] = useState<RegisteredItem[]>([]);
  const [reports, setReports] = useState<ItemReport[]>([]);
  const [matches, setMatches] = useState<CandidateMatch[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [itemsRes, reportsRes, matchesRes, notifRes] = await Promise.all([
        itemsApi.listRegistered(),
        reportsApi.listReports(),
        investigationsApi.listMatches(),
        notificationsApi.list(),
      ]);
      setBelongings(itemsRes);
      setReports(reportsRes);
      setMatches(matchesRes);
      setNotifications(notifRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load dashboard summary.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const activeLostCount = reports.filter(
    (r) => r.reportType === 'LOST' && !['CANCELLED', 'CLOSED', 'RECOVERED', 'RESOLVED'].includes(r.status)
  ).length;
  const activeFoundCount = reports.filter(
    (r) => r.reportType === 'FOUND' && !['WITHDRAWN', 'CLOSED', 'CLAIMED', 'RESOLVED'].includes(r.status)
  ).length;
  const unreadNotifications = notifications.filter((n) => !n.read).length;

  return (
    <AppLayout
      title="Workspace Overview"
      subtitle="Track registered belongings, active lost & found reports, and AI candidate matches."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="btn-secondary text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link href="/report-lost" className="btn-primary text-xs">
            <PlusCircle className="h-3.5 w-3.5" />
            Report Lost
          </Link>
        </div>
      }
    >
      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Registered Belongings"
          value={belongings.length}
          helper="Pre-loss vault items"
          icon={BookmarkCheck}
          tone="indigo"
        />
        <StatCard
          label="Active Lost & Found"
          value={activeLostCount + activeFoundCount}
          helper={`${activeLostCount} lost · ${activeFoundCount} found`}
          icon={ClipboardList}
          tone="amber"
        />
        <StatCard
          label="AI Candidate Matches"
          value={matches.length}
          helper="Available for investigation"
          icon={Radar}
          tone="teal"
        />
        <StatCard
          label="Unread Alerts"
          value={unreadNotifications}
          helper={`${notifications.length} total alerts`}
          icon={Bell}
          tone="slate"
        />
      </div>

      {/* Quick Shortcuts */}
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <Link
          href="/register-item"
          className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-300"
        >
          <div>
            <p className="text-sm font-bold text-slate-900">Register a Valuable</p>
            <p className="mt-0.5 text-xs text-slate-500">Save serials &amp; private proof before loss</p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
        </Link>

        <Link
          href="/report-lost"
          className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-300"
        >
          <div>
            <p className="text-sm font-bold text-slate-900">Report Lost Item</p>
            <p className="mt-0.5 text-xs text-slate-500">Launch AI matching across campus zones</p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
        </Link>

        <Link
          href="/report-found"
          className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-300"
        >
          <div>
            <p className="text-sm font-bold text-slate-900">Report Found Item</p>
            <p className="mt-0.5 text-xs text-slate-500">Submit intake with private proof clue</p>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
        </Link>
      </div>

      {/* Two Column Workspace Summary */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Candidate Matches */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">AI Match Candidates</h2>
            <Link
              href="/investigations"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Open Investigations →
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {matches.length === 0 ? (
              <EmptyState
                icon={Radar}
                title="No candidate matches yet"
                description="Matches appear automatically as lost and found reports align in category, location, or semantics."
                actionLabel="Browse Found Items"
                actionTo="/found-items"
              />
            ) : (
              matches.slice(0, 4).map((m) => (
                <div
                  key={m._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {m.foundSummary?.title || m.lostSummary?.title || 'Candidate Match'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Confidence: {Math.round(m.scores.overall * 100)}% ·{' '}
                      {m.foundSummary?.locationLabel || m.lostSummary?.locationLabel || 'Campus'}
                    </p>
                  </div>
                  <Link href={`/verification/${m._id}`} className="btn-secondary shrink-0 text-xs">
                    Verify
                  </Link>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Notifications & Reports */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Recent Notifications</h2>
            <Link
              href="/notifications"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View All →
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {notifications.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="All caught up"
                description="Notifications about match discoveries, ownership checks, and handoff updates will appear here."
                actionLabel="View My Reports"
                actionTo="/my-reports"
              />
            ) : (
              notifications.slice(0, 4).map((n) => (
                <div
                  key={n._id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{n.title}</p>
                      {!n.read && <StatusBadge label="New" tone="indigo" dot />}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
