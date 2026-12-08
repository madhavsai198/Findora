import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardCheck,
  ShieldAlert,
  Radar,
  FolderKanban,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { adminApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type { AdminReviewItem, CandidateMatch } from '../types/findora';
import { cn } from '../utils/cn';

type AdminQueueTab = 'REPORTS' | 'MATCHES' | 'DISPUTES';

export function AdminReviewQueuePage() {
  const { backendStatus, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminQueueTab>('DISPUTES');
  const [queue, setQueue] = useState<AdminReviewItem[]>([]);
  const [matches, setMatches] = useState<CandidateMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (backendStatus !== 'online' || !isAuthenticated) {
      setQueue([]);
      setMatches([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    Promise.all([adminApi.getReviewQueue(), adminApi.listMatches()])
      .then(([queueData, matchData]) => {
        if (cancelled) return;
        setQueue(queueData);
        setMatches(matchData);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiRequestError ? err.message : 'Unable to load moderation queue.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [backendStatus, isAuthenticated]);

  const handleDecision = async (reviewId: string, decision: 'APPROVE' | 'REJECT' | 'ESCALATE') => {
    setFeedback(null);
    setError(null);
    try {
      const updated = await adminApi.resolveReview(reviewId, decision);
      setQueue((prev) => prev.map((r) => (r._id === reviewId ? updated : r)));
      setFeedback(`Review item updated (${decision}).`);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to submit moderator decision.');
    }
  };

  const handleMatchDecision = async (
    matchId: string,
    decision: 'APPROVE' | 'REJECT' | 'ESCALATE'
  ) => {
    setFeedback(null);
    setError(null);
    try {
      const updated = await adminApi.reviewMatch(matchId, decision);
      setMatches((prev) =>
        prev.map((m) => (m._id === matchId ? { ...m, status: updated.status } : m))
      );
      setFeedback(`Match status updated (${decision}). Note: Ownership verification remains required.`);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to update AI match.');
    }
  };

  const filteredQueue = queue.filter((item) => {
    if (activeTab === 'DISPUTES') return item.kind === 'DISPUTED_CLAIM' || item.kind === 'MANUAL_VERIFICATION';
    if (activeTab === 'REPORTS') return item.kind === 'PII_FLAGGED_REPORT' || item.kind === 'STALE_REPORT';
    if (activeTab === 'MATCHES') return item.kind === 'AMBIGUOUS_MATCH';
    return true;
  });

  return (
    <AppLayout
      title="Moderation, Match Review & Disputes"
      subtitle="Dedicated admin interface for managing flagged reports, reviewing ambiguous matches, and resolving disputes"
      actions={
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Admin Overview
        </Link>
      }
    >
      {/* Tab Switcher for the 3 Admin Responsibilities */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            { key: 'DISPUTES', label: 'Disputed Claims & Manual Verification', icon: ShieldAlert },
            { key: 'MATCHES', label: 'Possible Match Review', icon: Radar },
            { key: 'REPORTS', label: 'Manage Flagged / Stale Reports', icon: FolderKanban },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
                activeTab === tab.key
                  ? 'bg-indigo-700 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {feedback && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {feedback}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Loading moderation queue…
        </div>
      )}

      {!loading && activeTab === 'MATCHES' ? (
        matches.length === 0 ? (
          <EmptyState
            icon={Radar}
            title="No AI candidate matches found"
            description="When users file lost and found reports, ranked AI candidate matches appear here for audit and triage."
            actionLabel="Back to Admin Overview"
            actionTo="/admin"
          />
        ) : (
          <div className="space-y-3">
            {matches.map((m) => (
              <article
                key={m._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      label={`${Math.round((m.scores?.overall || 0) * 100)}% AI Similarity`}
                      tone="indigo"
                    />
                    <StatusBadge label={m.status} tone="neutral" />
                  </div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Match #{m._id.slice(0, 8)} — Candidate Pair
                  </h2>
                  <p className="text-xs text-slate-600">
                    {(m.explanation && m.explanation[0]) || 'Candidate pair awaiting ownership challenge.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleMatchDecision(m._id, 'APPROVE')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Clear for Claim
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMatchDecision(m._id, 'ESCALATE')}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" /> Keep Pending
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMatchDecision(m._id, 'REJECT')}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Dismiss
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : !loading && filteredQueue.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title={
            activeTab === 'DISPUTES'
              ? 'No disputed claims or manual verifications'
              : activeTab === 'MATCHES'
                ? 'No ambiguous matches queued for review'
                : 'No flagged or stale reports to manage'
          }
          description="Moderator actions connect to GET /api/v1/admin/reviews and POST /api/v1/admin/reviews/:id/resolve once the backend API is active."
          actionLabel="Back to Admin Overview"
          actionTo="/admin"
        />
      ) : (
        <div className="space-y-3">
          {filteredQueue.map((item) => (
            <article
              key={item._id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge label={item.kind.replaceAll('_', ' ')} tone="indigo" />
                  <StatusBadge
                    label={item.severity}
                    tone={item.severity === 'HIGH' ? 'rose' : item.severity === 'MEDIUM' ? 'amber' : 'neutral'}
                  />
                  <StatusBadge label={item.status} tone="neutral" />
                </div>
                <h2 className="text-sm font-bold text-slate-900">{item.title}</h2>
                <p className="text-xs text-slate-600">{item.summary}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDecision(item._id, 'APPROVE')}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </button>
                <button
                  type="button"
                  onClick={() => void handleDecision(item._id, 'ESCALATE')}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  <AlertTriangle className="h-3.5 w-3.5" /> Hold / Desk Check
                </button>
                <button
                  type="button"
                  onClick={() => void handleDecision(item._id, 'REJECT')}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
