'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertCircle, CheckCircle2, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { FormField, INPUT_CLASS } from '@/components/FormField';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiRequestError, investigationsApi, verificationsApi } from '@/api';
import type { CandidateMatch, VerificationSession } from '@/types/findora';

export default function OwnershipVerificationPage() {
  return (
    <ProtectedRoute>
      <VerificationContent />
    </ProtectedRoute>
  );
}

function VerificationContent() {
  const params = useParams<{ matchId: string }>();
  const matchId = params?.matchId || '';

  const [match, setMatch] = useState<CandidateMatch | null>(null);
  const [session, setSession] = useState<VerificationSession | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondaryProofNote, setSecondaryProofNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!matchId) return;
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([investigationsApi.getMatch(matchId), verificationsApi.initiate(matchId)])
      .then(([mRes, vRes]) => {
        if (!active) return;
        setMatch(mRes);
        setSession(vRes);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to start ownership verification.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [matchId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setError(null);

    const payload = session.challenges.map((ch) => ({
      challengeId: ch.challengeId,
      answer: (answers[ch.challengeId] || '').trim(),
    }));

    if (payload.some((p) => !p.answer)) {
      setError('Please answer every verification question before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await verificationsApi.submitAnswers(
        session._id,
        payload,
        secondaryProofNote.trim() || undefined
      );
      setSession(updated);
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : 'Could not evaluate your verification responses.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout
      title="Ownership Verification Challenge"
      subtitle="Answer hidden-detail prompts to prove genuine ownership before safe handoff unlocks."
    >
      {error && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : (
        session && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {match?.foundSummary?.title || 'Candidate Item'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Attempt #{session.attemptNumber} · Never-Image-Only Check:{' '}
                    {session.neverImageOnlyChecked ? 'Enforced' : 'Pending'}
                  </p>
                </div>
                <StatusBadge
                  label={session.verdict}
                  tone={
                    session.verdict === 'VERIFIED'
                      ? 'emerald'
                      : session.verdict === 'REJECTED'
                        ? 'rose'
                        : 'amber'
                  }
                  dot
                />
              </div>

              {session.verdict === 'VERIFIED' && (
                <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    Ownership Verified — Safe Recovery Unlocked
                  </div>
                  <p className="mt-1 text-xs text-emerald-800">
                    Schedule pickup at a safe campus handoff desk and receive your one-time handoff
                    code.
                  </p>
                  <Link href="/recovery" className="btn-primary mt-3 text-xs">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Coordinate Handoff
                  </Link>
                </div>
              )}

              {session.verdict === 'NEEDS_HUMAN_REVIEW' && (
                <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  <div className="flex items-center gap-2 font-bold">
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                    Routed to Campus Moderator Review
                  </div>
                  <p className="mt-1">
                    Your responses matched partially or require human moderator cross-checking
                    before release.
                  </p>
                </div>
              )}

              {(session.verdict === 'PENDING_ANSWERS' || session.verdict === 'REJECTED') && (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    <Lock className="h-4 w-4 shrink-0 text-indigo-600" />
                    Image similarity alone is never enough to release an item.
                  </div>

                  {session.challenges.map((ch, idx) => (
                    <FormField
                      key={ch.challengeId}
                      label={`Question ${idx + 1}: ${ch.question}`}
                      htmlFor={`ans-${ch.challengeId}`}
                      required
                    >
                      <input
                        id={`ans-${ch.challengeId}`}
                        className={INPUT_CLASS}
                        placeholder="Enter specific ownership detail..."
                        value={answers[ch.challengeId] || ''}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [ch.challengeId]: e.target.value }))
                        }
                      />
                    </FormField>
                  ))}

                  <FormField
                    label="Secondary Proof Note (Optional)"
                    htmlFor="sec-proof"
                    hint="Purchase date, custom wallpaper description, or accessory marks"
                  >
                    <textarea
                      id="sec-proof"
                      rows={2}
                      className={INPUT_CLASS}
                      value={secondaryProofNote}
                      onChange={(e) => setSecondaryProofNote(e.target.value)}
                    />
                  </FormField>

                  <div className="flex justify-end pt-2">
                    <button type="submit" disabled={submitting} className="btn-primary text-sm">
                      {submitting ? 'Evaluating Ownership...' : 'Submit Verification Answers'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )
      )}
    </AppLayout>
  );
}
