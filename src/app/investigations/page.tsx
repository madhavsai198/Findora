'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Radar, ShieldCheck, XCircle } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { EmptyState } from '@/components/EmptyState';
import { StatusBadge } from '@/components/StatusBadge';
import { investigationsApi } from '@/api';
import type { CandidateMatch } from '@/types/findora';

export default function InvestigationsPage() {
  return (
    <ProtectedRoute>
      <InvestigationsContent />
    </ProtectedRoute>
  );
}

function InvestigationsContent() {
  const [matches, setMatches] = useState<CandidateMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadMatches = async () => {
    setLoading(true);
    try {
      const data = await investigationsApi.listMatches();
      setMatches(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMatches();
  }, []);

  const handleDismiss = async (matchId: string) => {
    setBusyId(matchId);
    try {
      await investigationsApi.dismissMatch(matchId);
      await loadMatches();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppLayout
      title="AI Match Investigations"
      subtitle="Review candidate matches scored by semantic text, visual signals, attributes, and campus proximity."
    >
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <EmptyState
          icon={Radar}
          title="No candidate matches available"
          description="Submit a lost or found report to let FINDORA correlate attributes and spatial-temporal clues."
          actionLabel="Report Lost Item"
          actionTo="/report-lost"
          secondaryLabel="Report Found Item"
          secondaryTo="/report-found"
        />
      ) : (
        <div className="space-y-4">
          {matches.map((match) => {
            const pct = Math.round(match.scores.overall * 100);
            const isVerified =
              match.status === 'VERIFIED' || match.verificationStatus === 'VERIFIED';

            return (
              <div
                key={match._id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge label={`${pct}% Match Confidence`} tone="indigo" dot />
                      <StatusBadge label={match.status} tone={isVerified ? 'emerald' : 'amber'} />
                      {match.ambiguityGroupSize > 1 && (
                        <StatusBadge
                          label={`${match.ambiguityGroupSize} Ambiguous Candidates`}
                          tone="rose"
                        />
                      )}
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-slate-900">
                      {match.foundSummary?.title || match.lostSummary?.title || 'Candidate Match'}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Found near {match.foundSummary?.locationLabel || 'Campus'} · Lost near{' '}
                      {match.lostSummary?.locationLabel || 'Campus'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isVerified ? (
                      <Link href="/recovery" className="btn-primary text-xs">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Proceed to Recovery
                      </Link>
                    ) : (
                      <Link href={`/verification/${match._id}`} className="btn-primary text-xs">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Start Ownership Verification
                      </Link>
                    )}
                    {match.status !== 'DISMISSED' && !isVerified && (
                      <button
                        type="button"
                        disabled={busyId === match._id}
                        onClick={() => handleDismiss(match._id)}
                        className="btn-secondary text-xs"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Not Mine
                      </button>
                    )}
                  </div>
                </div>

                {/* 4 Score Axes */}
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">Attributes</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {Math.round(match.scores.attributeScore * 100)}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">Text Semantic</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {Math.round(match.scores.textSemanticScore * 100)}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">Visual Cue</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {Math.round(match.scores.imageVisualScore * 100)}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[11px] font-medium text-slate-500">Time &amp; Zone</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {Math.round(match.scores.spatioTemporalScore * 100)}%
                    </p>
                  </div>
                </div>

                {match.explanation.length > 0 && (
                  <ul className="mt-4 space-y-1 text-xs text-slate-600">
                    {match.explanation.map((line, i) => (
                      <li key={i}>• {line}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </AppLayout>
  );
}
