'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Handshake, KeyRound, MessageSquare, Send } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { EmptyState } from '@/components/EmptyState';
import { FormField, INPUT_CLASS } from '@/components/FormField';
import { StatusBadge } from '@/components/StatusBadge';
import { investigationsApi, recoveryApi } from '@/api';
import { useAuth } from '@/context/AuthContext';
import type { CandidateMatch, RecoverySession } from '@/types/findora';

export default function RecoveryStatusPage() {
  return (
    <ProtectedRoute>
      <RecoveryContent />
    </ProtectedRoute>
  );
}

function RecoveryContent() {
  const { safeHandoffLocations } = useAuth();
  const [sessions, setSessions] = useState<RecoverySession[]>([]);
  const [verifiedMatches, setVerifiedMatches] = useState<CandidateMatch[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedMatchId, setSelectedMatchId] = useState('');
  const [handoffMethod, setHandoffMethod] = useState<
    'CAMPUS_SECURITY_DESK' | 'PUBLIC_MEETUP' | 'HELPDESK_PICKUP'
  >('CAMPUS_SECURITY_DESK');
  const [preferredLocation, setPreferredLocation] = useState('');
  const [scheduledStart, setScheduledStart] = useState(
    () => new Date(Date.now() + 7200000).toISOString().slice(0, 16)
  );
  const [messageDrafts, setMessageDrafts] = useState<Record<string, string>>({});
  const [codeDrafts, setCodeDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sessRes, matchRes] = await Promise.all([
        recoveryApi.listSessions(),
        investigationsApi.listMatches(),
      ]);
      setSessions(sessRes);
      const linkedIds = new Set(sessRes.map((s) => s.matchId));
      const ready = matchRes.filter((m) => m.status === 'VERIFIED' && !linkedIds.has(m._id));
      setVerifiedMatches(ready);
      if (ready.length > 0 && !selectedMatchId) setSelectedMatchId(ready[0]._id);
      if (!preferredLocation && safeHandoffLocations.length > 0) {
        setPreferredLocation(safeHandoffLocations[0].name);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [safeHandoffLocations.length]);

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedMatchId) return;
    setFeedback(null);
    await recoveryApi.setupSession(selectedMatchId, {
      handoffMethod,
      preferredLocation: preferredLocation.trim() || 'Main Gate Campus Security Desk',
      scheduledStart: new Date(scheduledStart).toISOString(),
    });
    setFeedback('Recovery session scheduled cleanly.');
    await loadData();
  };

  const handleSendMessage = async (sessionId: string) => {
    const body = (messageDrafts[sessionId] || '').trim();
    if (!body) return;
    await recoveryApi.sendMessage(sessionId, body);
    setMessageDrafts((prev) => ({ ...prev, [sessionId]: '' }));
    await loadData();
  };

  const handleConfirmCode = async (sessionId: string) => {
    const code = (codeDrafts[sessionId] || '').trim();
    if (!code) return;
    await recoveryApi.confirmHandoff(sessionId, code);
    setCodeDrafts((prev) => ({ ...prev, [sessionId]: '' }));
    setFeedback('Handoff confirmed! Item marked recovered.');
    await loadData();
  };

  return (
    <AppLayout
      title="Recovery & Safe Handoff"
      subtitle="Coordinate masked campus pickup schedules and verify one-time handoff codes."
    >
      {feedback && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      )}

      {verifiedMatches.length > 0 && (
        <form
          onSubmit={handleSetup}
          className="mb-8 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900">
            Schedule Handoff for Verified Match ({verifiedMatches.length} ready)
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Verified Match" htmlFor="rec-match">
              <select
                id="rec-match"
                className={INPUT_CLASS}
                value={selectedMatchId}
                onChange={(e) => setSelectedMatchId(e.target.value)}
              >
                {verifiedMatches.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.foundSummary?.title || m._id}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Handoff Method" htmlFor="rec-method">
              <select
                id="rec-method"
                className={INPUT_CLASS}
                value={handoffMethod}
                onChange={(e) =>
                  setHandoffMethod(
                    e.target.value as
                      | 'CAMPUS_SECURITY_DESK'
                      | 'PUBLIC_MEETUP'
                      | 'HELPDESK_PICKUP'
                  )
                }
              >
                <option value="CAMPUS_SECURITY_DESK">Campus Security Desk</option>
                <option value="HELPDESK_PICKUP">Help Desk Pickup</option>
                <option value="PUBLIC_MEETUP">Daytime Public Campus Meetup</option>
              </select>
            </FormField>

            <FormField label="Scheduled Pickup Time" htmlFor="rec-time">
              <input
                id="rec-time"
                type="datetime-local"
                className={INPUT_CLASS}
                value={scheduledStart}
                onChange={(e) => setScheduledStart(e.target.value)}
              />
            </FormField>
          </div>

          <FormField label="Preferred Safe Location" htmlFor="rec-loc">
            <input
              id="rec-loc"
              className={INPUT_CLASS}
              placeholder="Main Gate Campus Security Desk"
              value={preferredLocation}
              onChange={(e) => setPreferredLocation(e.target.value)}
            />
          </FormField>

          <button type="submit" className="btn-primary text-xs">
            Schedule Safe Handoff
          </button>
        </form>
      )}

      {!loading && sessions.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="No active recovery sessions"
          description="Once an ownership verification check passes, your safe handoff workspace appears here."
          actionLabel="View Match Investigations"
          actionTo="/investigations"
        />
      ) : (
        <div className="space-y-6">
          {sessions.map((session) => (
            <div
              key={session._id}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      label={session.status}
                      tone={session.status === 'COMPLETED' ? 'emerald' : 'indigo'}
                      dot
                    />
                    <span className="text-xs font-semibold text-slate-600">
                      {session.handoffMethod}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">
                    Suggested Desk: {session.suggestedLocations[0] || 'Campus Security Desk'}
                  </p>
                </div>

                {session.handoffCodeDisplay && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                      One-Time Handoff Code
                    </p>
                    <p className="font-mono text-lg font-extrabold tracking-widest text-indigo-900">
                      {session.handoffCodeDisplay}
                    </p>
                  </div>
                )}
              </div>

              {/* Masked Recovery Messages */}
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Masked Handoff Coordination Chat
                </p>
                <div className="mt-2 max-h-52 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">
                  {session.messages.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No messages yet. Coordinate pickup arrival cleanly here.
                    </p>
                  ) : (
                    session.messages.map((msg, i) => (
                      <div key={i} className="rounded-lg bg-white px-3 py-2 text-xs shadow-2xs">
                        <span className="font-bold text-indigo-700">{msg.senderRole}: </span>
                        <span className="text-slate-700">{msg.body}</span>
                      </div>
                    ))
                  )}
                </div>

                {session.status !== 'COMPLETED' && (
                  <div className="mt-3 flex gap-2">
                    <input
                      className={INPUT_CLASS}
                      placeholder="Send pickup arrival message..."
                      value={messageDrafts[session._id] || ''}
                      onChange={(e) =>
                        setMessageDrafts((prev) => ({ ...prev, [session._id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => handleSendMessage(session._id)}
                      className="btn-secondary shrink-0 text-xs"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </button>
                  </div>
                )}
              </div>

              {/* Confirm Handoff Code */}
              {session.status !== 'COMPLETED' && (
                <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                    <KeyRound className="h-4 w-4 text-emerald-700" />
                    Confirm physical handoff with 6-digit code:
                  </div>
                  <div className="flex flex-1 gap-2">
                    <input
                      className={INPUT_CLASS}
                      placeholder="Enter handoff code"
                      value={codeDrafts[session._id] || ''}
                      onChange={(e) =>
                        setCodeDrafts((prev) => ({ ...prev, [session._id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => handleConfirmCode(session._id)}
                      className="btn-primary shrink-0 text-xs"
                    >
                      Confirm Return
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
