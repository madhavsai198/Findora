import { useEffect, useState, type FormEvent } from 'react';
import { Handshake, ShieldCheck, KeyRound, Send, Loader2, MapPin } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { INPUT_CLASS } from '../components/FormField';
import { recoveryApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type { RecoverySession } from '../types/findora';

export function RecoveryStatusPage() {
  const { backendStatus, isAuthenticated, campus, safeHandoffLocations } = useAuth();
  const [sessions, setSessions] = useState<RecoverySession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messageInputs, setMessageInputs] = useState<Record<string, string>>({});
  const [codeInputs, setCodeInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (backendStatus !== 'online' || !isAuthenticated) {
      setSessions([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    recoveryApi
      .listSessions()
      .then((data) => {
        if (!cancelled) setSessions(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiRequestError ? err.message : 'Could not load recovery sessions.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [backendStatus, isAuthenticated]);

  const handleSendMessage = async (e: FormEvent, sessionId: string) => {
    e.preventDefault();
    const body = (messageInputs[sessionId] || '').trim();
    if (!body) return;

    try {
      const updated = await recoveryApi.sendMessage(sessionId, body);
      setSessions((prev) => prev.map((s) => (s._id === sessionId ? updated : s)));
      setMessageInputs((prev) => ({ ...prev, [sessionId]: '' }));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to send relay message.');
    }
  };

  const handleConfirmCode = async (e: FormEvent, sessionId: string) => {
    e.preventDefault();
    const code = (codeInputs[sessionId] || '').trim();
    if (!code) return;

    try {
      const updated = await recoveryApi.confirmHandoff(sessionId, code);
      setSessions((prev) => prev.map((s) => (s._id === sessionId ? updated : s)));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Invalid handoff code.');
    }
  };

  return (
    <AppLayout
      title="Recovery Status & Safe Handoff"
      subtitle="Coordinate verified item returns via staffed campus desks, masked relay chat, and one-time confirmation codes"
    >
      <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 flex items-start gap-3 text-xs text-teal-900">
        <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-teal-700" />
        <div>
          <p className="font-bold">Recovery Gate Policy</p>
          <p className="mt-0.5 text-teal-800">
            Recovery sessions are created only after the Verification Agent marks an ownership claim as <strong>VERIFIED</strong>. Raw phone numbers and emails remain hidden throughout handoff.
          </p>
          {safeHandoffLocations.length > 0 && (
            <p className="mt-1.5 text-[11px] font-medium text-teal-900">
              Configured {campus.name} Safe Handoff Desks:{' '}
              {safeHandoffLocations.map((l) => l.name).join(' • ')}
            </p>
          )}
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
          Loading active recovery sessions…
        </div>
      )}

      {!loading && sessions.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="No active recovery sessions"
          description="Once an ownership verification challenge passes, the Recovery Agent opens a safe handoff session here with campus security desk recommendations and a one-time FND-XXXX confirmation code."
          actionLabel="View Match Investigation"
          actionTo="/investigations"
        />
      ) : (
        <div className="space-y-6">
          {sessions.map((session) => (
            <section
              key={session._id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      label={session.status}
                      tone={session.status === 'COMPLETED' ? 'emerald' : 'indigo'}
                    />
                    <span className="text-xs text-slate-500">{session.handoffMethod.replaceAll('_', ' ')}</span>
                  </div>
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-700">
                    <MapPin className="h-3.5 w-3.5 text-teal-700" />
                    Suggested zones: {session.suggestedLocations.join(' • ')}
                  </p>
                </div>

                {session.handoffCodeDisplay && (
                  <div className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-teal-700">
                      Owner Handoff Code
                    </p>
                    <p className="font-mono text-sm font-bold text-teal-950">
                      {session.handoffCodeDisplay}
                    </p>
                  </div>
                )}
              </div>

              {/* Masked Relay Chat */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2 max-h-60 overflow-y-auto">
                {session.messages.map((msg, idx) => (
                  <div key={idx} className="rounded-lg bg-white p-2.5 text-xs border border-slate-200/80">
                    <span className="font-semibold text-indigo-700">{msg.senderRole}: </span>
                    <span className="text-slate-800">{msg.body}</span>
                  </div>
                ))}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <form onSubmit={(e) => void handleSendMessage(e, session._id)} className="flex gap-2">
                  <input
                    type="text"
                    aria-label="Send masked handoff message"
                    placeholder="Send masked relay message…"
                    value={messageInputs[session._id] || ''}
                    onChange={(e) =>
                      setMessageInputs((prev) => ({ ...prev, [session._id]: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-800 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </button>
                </form>

                <form onSubmit={(e) => void handleConfirmCode(e, session._id)} className="flex gap-2">
                  <input
                    type="text"
                    aria-label="Enter handoff confirmation code"
                    placeholder="Enter FND-XXXX to complete handoff…"
                    value={codeInputs[session._id] || ''}
                    onChange={(e) =>
                      setCodeInputs((prev) => ({ ...prev, [session._id]: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Confirm
                  </button>
                </form>
              </div>
            </section>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
