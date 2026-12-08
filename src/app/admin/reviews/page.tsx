'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { AdminRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { EmptyState } from '@/components/EmptyState';
import { StatusBadge } from '@/components/StatusBadge';
import { adminApi } from '@/api';
import type { AdminReviewItem, CandidateMatch } from '@/types/findora';

export default function AdminReviewQueuePage() {
  return (
    <AdminRoute>
      <AdminReviewsContent />
    </AdminRoute>
  );
}

function AdminReviewsContent() {
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);
  const [matches, setMatches] = useState<CandidateMatch[]>([]);
  const [loading, setLoading] = useState(true);

  const loadQueue = async () => {
    setLoading(true);
    try {
      const [revRes, matchRes] = await Promise.all([
        adminApi.getReviewQueue(),
        adminApi.listMatches(),
      ]);
      setReviews(revRes);
      setMatches(matchRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQueue();
  }, []);

  const handleResolveReview = async (
    reviewId: string,
    decision: 'APPROVE' | 'REJECT' | 'ESCALATE'
  ) => {
    await adminApi.resolveReview(reviewId, decision);
    await loadQueue();
  };

  const handleReviewMatch = async (
    matchId: string,
    decision: 'APPROVE' | 'REJECT' | 'ESCALATE'
  ) => {
    await adminApi.reviewMatch(matchId, decision);
    await loadQueue();
  };

  return (
    <AppLayout
      title="Moderator Review Queue"
      subtitle="Adjudicate ambiguous ownership verifications, disputed claims, and escalated candidate matches."
    >
      <section>
        <h2 className="text-base font-bold text-slate-900">
          Verification &amp; Dispute Queue ({reviews.length})
        </h2>
        <div className="mt-3 space-y-3">
          {!loading && reviews.length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="Review queue is clear"
              description="Escalated verifications and ambiguous claims requiring human approval appear here."
            />
          ) : (
            reviews.map((item) => (
              <div
                key={item._id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <StatusBadge label={item.kind} tone="amber" />
                    <StatusBadge
                      label={item.severity}
                      tone={item.severity === 'HIGH' ? 'rose' : 'indigo'}
                    />
                  </div>
                  <p className="mt-2 text-sm font-bold text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{item.summary}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleResolveReview(item._id, 'APPROVE')}
                    className="btn-primary text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveReview(item._id, 'REJECT')}
                    className="btn-secondary text-xs"
                  >
                    <XCircle className="h-3.5 w-3.5 text-rose-600" />
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-base font-bold text-slate-900">
          All Candidate Matches ({matches.length})
        </h2>
        <div className="mt-3 space-y-3">
          {matches.map((m) => (
            <div
              key={m._id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge label={`${Math.round(m.scores.overall * 100)}%`} tone="indigo" />
                  <StatusBadge label={m.status} tone="neutral" />
                </div>
                <p className="mt-2 text-sm font-bold text-slate-900">
                  {m.foundSummary?.title || 'Found Item'} ↔ {m.lostSummary?.title || 'Lost Item'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleReviewMatch(m._id, 'APPROVE')}
                  className="btn-secondary text-xs"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewMatch(m._id, 'REJECT')}
                  className="btn-secondary text-xs"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </AppLayout>
  );
}
