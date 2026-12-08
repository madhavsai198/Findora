import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { StatusBadge } from '../components/StatusBadge';
import { FormField, INPUT_CLASS } from '../components/FormField';
import { investigationsApi, verificationsApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type { CandidateMatch, VerificationSession } from '../types/findora';

export function OwnershipVerificationPage() {
  const { matchId } = useParams<{ matchId: string }>();
  const { backendStatus, isAuthenticated } = useAuth();

  const [match, setMatch] = useState<CandidateMatch | null>(null);
  const [session, setSession] = useState<VerificationSession | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondaryProof, setSecondaryProof] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!matchId || backendStatus !== 'online' || !isAuthenticated) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([investigationsApi.getMatch(matchId), verificationsApi.initiate(matchId)])
      .then(([matchData, verifData]) => {
        if (cancelled) return;
        setMatch(matchData);
        setSession(verifData);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiRequestError
              ? err.message
              : 'Unable to open ownership verification session.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [matchId, backendStatus, isAuthenticated]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setError(null);
    setNotice(null);

    const formatted = session.challenges.map((c) => ({
      challengeId: c.challengeId,
      answer: (answers[c.challengeId] || '').trim(),
    }));
    if (formatted.some((a) => !a.answer)) {
      setError('Answer all verification challenge questions before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await verificationsApi.submitAnswers(
        session._id,
        formatted,
        secondaryProof.trim() || undefined
      );
      setSession(updated);
      if (updated.verdict === 'VERIFIED') {
        setNotice('Ownership verified! You can now schedule a Safe Return Handoff.');
      } else if (updated.verdict === 'NEEDS_HUMAN_REVIEW') {
        setNotice(
          'Your answers have been queued for an administrator review. Check Notifications or this page for the final decision.'
        );
      } else if (updated.verdict === 'REJECTED') {
        setNotice('Verification was rejected due to mismatched ownership clues.');
      }
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Verification submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout
      title="Ownership Verification"
      subtitle="Prove ownership using non-visual clues before safe handoff coordinates are unlocked"
      actions={
        <Link to="/investigations" className="btn-secondary px-3 py-1.5 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Matches
        </Link>
      }
    >
      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Preparing confidential ownership challenges…
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            session?.verdict === 'VERIFIED'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-indigo-200 bg-indigo-50 text-indigo-900'
          }`}
        >
          <span className="font-medium">{notice}</span>
          {session?.verdict === 'VERIFIED' && (
            <Link to="/recovery" className="btn-primary px-3 py-1.5 text-xs shrink-0">
              Schedule Handoff
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      )}

      {match && session && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Candidate Match
                </span>
                <StatusBadge
                  label={`${Math.round(match.scores.overall * 100)}% Signal`}
                  tone="indigo"
                />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                {match.foundSummary?.title || 'Found Item Candidate'}
              </h2>
              <p className="text-xs text-slate-600">
                Location: {match.foundSummary?.locationLabel || 'Campus'}
              </p>
              <ul className="space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                {match.explanation.map((line, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </section>

            <div className="flex items-start gap-2.5 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-teal-900">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <span>
                Image similarity never approves a claim on its own. Your answers are checked
                against protected serials, interior notes, and finder clues.
              </span>
            </div>
          </div>

          <section className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <ShieldCheck className="h-5 w-5 text-indigo-700" />
                  Verification Attempt #{session.attemptNumber}
                </h2>
                <p className="text-xs text-slate-500">
                  Answer accurately using specific private details known only to the true owner.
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
              />
            </div>

            {session.verdict === 'VERIFIED' ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-3">
                <p className="text-sm font-bold text-emerald-900">
                  Ownership Confirmed! Safe Return Unlocked.
                </p>
                <p className="text-xs text-emerald-800">
                  Proceed to the Item Return Status page to pick an admin-approved handoff desk and
                  verify the 6-digit handoff code during collection.
                </p>
                <Link to="/recovery" className="btn-primary inline-flex px-4 py-2 text-xs">
                  Go to Item Return Status
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {session.challenges.map((ch, idx) => (
                  <FormField
                    key={ch.challengeId}
                    id={`verif-${ch.challengeId}`}
                    label={`Challenge ${idx + 1}: ${ch.question}`}
                    required
                  >
                    <input
                      id={`verif-${ch.challengeId}`}
                      type="text"
                      value={answers[ch.challengeId] || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [ch.challengeId]: e.target.value }))
                      }
                      placeholder="Describe specific hidden markings, interior items, or identifiers…"
                      className={INPUT_CLASS}
                    />
                  </FormField>
                ))}

                <FormField
                  id="verif-secondary"
                  label="Secondary supporting proof (optional)"
                  hint="Partial invoice/receipt reference, serial suffix, or engraved initials"
                >
                  <input
                    id="verif-secondary"
                    type="text"
                    value={secondaryProof}
                    onChange={(e) => setSecondaryProof(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </FormField>

                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    Maximum 3 verification attempts per candidate match. Ambiguous answers escalate
                    to moderator review.
                  </span>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button type="submit" disabled={submitting} className="btn-primary px-5 py-2.5 text-xs">
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Submit Verification Answers
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </AppLayout>
  );
}
