import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Radar,
  ShieldCheck,
  Lock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  ImageOff,
  ArrowRight,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { StatusBadge, type BadgeTone } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import { FormField, INPUT_CLASS } from '../components/FormField';
import { investigationsApi, verificationsApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type { CandidateMatch, VerificationSession } from '../types/findora';

function getMatchStatusBadge(match: CandidateMatch): { label: string; tone: BadgeTone } {
  if (match.status === 'VERIFIED' || match.verificationStatus === 'VERIFIED') {
    return { label: 'Verified Ownership Claim', tone: 'emerald' };
  }
  if (match.status === 'CLAIM_INITIATED' || match.verificationStatus === 'PENDING_ANSWERS') {
    return { label: 'Possible Match — Verifying', tone: 'amber' };
  }
  if (match.status === 'DISMISSED' || match.status === 'REJECTED') {
    return { label: match.status === 'REJECTED' ? 'Verification Rejected' : 'Dismissed', tone: 'rose' };
  }
  return { label: 'Possible Match — Unverified', tone: 'indigo' };
}

export function MatchInvestigationPage() {
  const { backendStatus, isAuthenticated } = useAuth();
  const [matches, setMatches] = useState<CandidateMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeVerification, setActiveVerification] = useState<VerificationSession | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondaryProof, setSecondaryProof] = useState('');
  const [verifyingAction, setVerifyingAction] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (backendStatus !== 'online' || !isAuthenticated) {
      setMatches([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    investigationsApi
      .listMatches()
      .then((data) => {
        if (!cancelled) setMatches(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiRequestError ? err.message : 'Unable to fetch candidate matches.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [backendStatus, isAuthenticated]);

  const handleStartVerification = async (matchId: string) => {
    setActionFeedback(null);
    setVerifyingAction(true);
    try {
      const session = await verificationsApi.initiate(matchId);
      setActiveVerification(session);
      setAnswers({});
    } catch (err) {
      setActionFeedback(err instanceof ApiRequestError ? err.message : 'Could not initiate verification.');
    } finally {
      setVerifyingAction(false);
    }
  };

  const handleDismissMatch = async (matchId: string) => {
    setActionFeedback(null);
    try {
      await investigationsApi.dismissMatch(matchId);
      setMatches((prev) =>
        prev.map((m) => (m._id === matchId ? { ...m, status: 'DISMISSED' } : m))
      );
    } catch (err) {
      setActionFeedback(err instanceof ApiRequestError ? err.message : 'Unable to dismiss match.');
    }
  };

  const handleSubmitVerification = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeVerification) return;

    const formatted = activeVerification.challenges.map((c) => ({
      challengeId: c.challengeId,
      answer: (answers[c.challengeId] || '').trim(),
    }));
    if (formatted.some((a) => !a.answer)) {
      setActionFeedback('Please answer all ownership verification questions before submitting.');
      return;
    }

    setVerifyingAction(true);
    setActionFeedback(null);
    try {
      const updated = await verificationsApi.submitAnswers(
        activeVerification._id,
        formatted,
        secondaryProof.trim() || undefined
      );
      setActiveVerification(updated);
    } catch (err) {
      setActionFeedback(err instanceof ApiRequestError ? err.message : 'Verification submission failed.');
    } finally {
      setVerifyingAction(false);
    }
  };

  return (
    <AppLayout
      title="AI Match Investigation"
      subtitle="Inspect candidate matches, signal breakdowns, and multi-factor ownership verification"
    >
      {/* Clear Policy Banner: Possible Match vs Verified Ownership Claim */}
      <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl bg-indigo-50/70 p-3.5 border border-indigo-100">
            <Radar className="mt-0.5 h-4.5 w-4.5 shrink-0 text-indigo-700" />
            <div>
              <p className="text-xs font-bold text-indigo-950">Possible Match (Unverified)</p>
              <p className="mt-0.5 text-[11px] text-indigo-800 leading-relaxed">
                Generated by the Matching Agent from attribute, text, visual, and location-time signals. No contact info or custody claim is granted at this stage.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-emerald-50/70 p-3.5 border border-emerald-100">
            <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-700" />
            <div>
              <p className="text-xs font-bold text-emerald-950">Verified Ownership Claim</p>
              <p className="mt-0.5 text-[11px] text-emerald-800 leading-relaxed">
                Unlocked only after passing the Verification Agent&apos;s private-detail challenge. Ownership is never auto-claimed from photos alone.
              </p>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {actionFeedback && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {actionFeedback}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Fetching active investigation matches…
        </div>
      )}

      {!loading && matches.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
          <EmptyState
            icon={Radar}
            title="No possible matches to investigate yet"
            description="Candidate matches surfaced by the Python AI Matching Agent appear here automatically when lost and found reports align. No simulated match percentages are fabricated."
            actionLabel="Report a Lost Item"
            actionTo="/report-lost"
            secondaryLabel="Report a Found Item"
            secondaryTo="/report-found"
          />

          {/* Transparent Architecture Preview of Investigation Card Structure */}
          <div className="border-t border-slate-100 pt-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              How Each Real Candidate Match Will Be Evaluated
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">1. Multi-Signal Breakdown</p>
                <p className="mt-1 text-slate-600">
                  Shows separate Attribute, Text Semantic, Image Visual, and Spatio-Temporal scores.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">2. Explainable Reasons</p>
                <p className="mt-1 text-slate-600">
                  Lists concrete matching clues (e.g., brand, OCR label, proximity) with ambiguity count.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">3. Non-Visual Challenge</p>
                <p className="mt-1 text-slate-600">
                  Verification Agent asks 2–4 questions from hidden finder/owner clues—never image-only.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="font-semibold text-slate-900">4. Safe Recovery Unlock</p>
                <p className="mt-1 text-slate-600">
                  Only VERIFIED claims unlock campus desk scheduling and one-time handoff codes.
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {matches.map((match) => {
            const badge = getMatchStatusBadge(match);
            const isVerified =
              match.status === 'VERIFIED' || match.verificationStatus === 'VERIFIED';

            return (
              <article
                key={match._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge label={badge.label} tone={badge.tone} dot />
                      {match.ambiguityGroupSize > 1 && (
                        <StatusBadge
                          label={`${match.ambiguityGroupSize} similar candidates`}
                          tone="amber"
                        />
                      )}
                    </div>
                    <h2 className="mt-2 text-base font-bold text-slate-900">
                      {match.foundSummary?.title || `Candidate Found Item #${match.foundReportId.slice(-6)}`}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {match.foundSummary?.locationLabel || 'Campus location'} • Overall Similarity:{' '}
                      <span className="font-semibold text-slate-800">
                        {Math.round(match.scores.overall * 100)}%
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isVerified ? (
                      <Link
                        to="/recovery"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        Proceed to Recovery
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleStartVerification(match._id)}
                          disabled={verifyingAction || match.status === 'DISMISSED'}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Quick Verify
                        </button>
                        <Link
                          to={`/verification/${match._id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                        >
                          Full Claim Page
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleDismissMatch(match._id)}
                          disabled={match.status === 'DISMISSED'}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Not My Item
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid gap-5 md:grid-cols-12">
                  {/* Photographs */}
                  <div className="md:col-span-4">
                    {match.foundSummary?.images && match.foundSummary.images.length > 0 ? (
                      <div className="grid grid-cols-2 gap-2">
                        {match.foundSummary.images.slice(0, 2).map((img, i) => (
                          <div
                            key={img.publicId || i}
                            className="aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                          >
                            <img
                              src={img.url}
                              alt={`Found item preview ${i + 1}`}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex aspect-video flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                        <ImageOff className="h-5 w-5" />
                        <span className="mt-1 text-[11px]">No public thumbnail</span>
                      </div>
                    )}
                  </div>

                  {/* Explanation & Matching Signals */}
                  <div className="md:col-span-8 space-y-4">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Match Explanation
                      </h3>
                      <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                        {match.explanation.map((reason, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Relevant Matching Signals
                      </h3>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                        <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200">
                          <span className="text-[11px] text-slate-500">Attributes</span>
                          <p className="font-bold text-slate-900">
                            {Math.round(match.scores.attributeScore * 100)}%
                          </p>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200">
                          <span className="text-[11px] text-slate-500">Text Semantic</span>
                          <p className="font-bold text-slate-900">
                            {Math.round(match.scores.textSemanticScore * 100)}%
                          </p>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200">
                          <span className="text-[11px] text-slate-500">Visual</span>
                          <p className="font-bold text-slate-900">
                            {Math.round(match.scores.imageVisualScore * 100)}%
                          </p>
                        </div>
                        <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200">
                          <span className="text-[11px] text-slate-500">Location &amp; Time</span>
                          <p className="font-bold text-slate-900">
                            {Math.round(match.scores.spatioTemporalScore * 100)}%
                          </p>
                        </div>
                      </div>
                    </div>

                    {(match.lostSummary || match.foundSummary) && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5">
                        <p className="font-semibold text-slate-700">Comparison &amp; Differences</p>
                        <div className="grid gap-2 sm:grid-cols-2 text-slate-600">
                          <div>
                            <span className="font-medium text-slate-800">Lost Report:</span>{' '}
                            {match.lostSummary?.locationLabel || 'Campus'} (
                            {match.lostSummary?.lostAt
                              ? new Date(match.lostSummary.lostAt).toLocaleDateString()
                              : 'recent'}
                            )
                          </div>
                          <div>
                            <span className="font-medium text-slate-800">Found Report:</span>{' '}
                            {match.foundSummary?.locationLabel || 'Campus'} (
                            {match.foundSummary?.foundAt
                              ? new Date(match.foundSummary.foundAt).toLocaleDateString()
                              : 'recent'}
                            )
                          </div>
                        </div>
                        {match.scores.imageVisualScore < 0.45 && (
                          <p className="text-[11px] text-amber-800">
                            Note: Visual similarity is modest ({Math.round(match.scores.imageVisualScore * 100)}%) — verify angle/lighting differences with private clues before claiming.
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 border border-slate-200/80">
                      <span>
                        <strong>Next step:</strong>{' '}
                        {isVerified
                          ? 'Ownership verified — coordinate safe handoff in Recovery Status.'
                          : 'Initiate verification to answer private proof questions before any contact is shared.'}
                      </span>
                      <Link to={`/items/${match.foundReportId}?kind=found`} className="font-semibold text-indigo-700 hover:underline shrink-0 ml-2">
                        Item Details
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Active Verification Challenge Drawer / Card */}
      {activeVerification && (
        <section className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Ownership Verification Challenge</h2>
              <p className="text-xs text-slate-500">
                Attempt #{activeVerification.attemptNumber} • Private answers are graded against hidden owner/finder proof.
              </p>
            </div>
            <StatusBadge
              label={activeVerification.verdict}
              tone={
                activeVerification.verdict === 'VERIFIED'
                  ? 'emerald'
                  : activeVerification.verdict === 'REJECTED'
                    ? 'rose'
                    : 'amber'
              }
            />
          </div>

          <form onSubmit={handleSubmitVerification} className="space-y-4">
            {activeVerification.challenges.map((ch, idx) => (
              <FormField key={ch.challengeId} id={`chal-${ch.challengeId}`} label={`Question ${idx + 1}: ${ch.question}`} required>
                <input
                  id={`chal-${ch.challengeId}`}
                  type="text"
                  value={answers[ch.challengeId] || ''}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [ch.challengeId]: e.target.value }))
                  }
                  placeholder="Enter your answer based on your personal knowledge of the item…"
                  className={INPUT_CLASS}
                />
              </FormField>
            ))}

            <FormField
              id="secondary-proof"
              label="Additional supporting proof (optional)"
              hint="e.g., partial receipt number, device Bluetooth name, or engraved initials"
            >
              <input
                id="secondary-proof"
                type="text"
                value={secondaryProof}
                onChange={(e) => setSecondaryProof(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>Maximum 3 verification attempts are permitted per match before moderator review.</span>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveVerification(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={verifyingAction}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60 cursor-pointer"
              >
                {verifyingAction && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Submit Answers for Verification
              </button>
            </div>
          </form>
        </section>
      )}
    </AppLayout>
  );
}
