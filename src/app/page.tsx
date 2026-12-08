'use client';

import Link from 'next/link';
import {
  ArrowRight,
  BrainCircuit,
  Calendar,
  CheckCircle2,
  EyeOff,
  Lock,
  MapPin,
  Radar,
  ScanSearch,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PublicLayout } from '@/components/PublicLayout';
import { useAuth } from '@/context/AuthContext';

export default function LandingPage() {
  const { campus, activeEvents, isAuthenticated } = useAuth();

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50/70 via-white to-white pt-14 pb-20 sm:pt-20 sm:pb-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                {campus.name} · AI-Verified Campus Recovery
              </div>

              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]">
                Recover lost belongings safely—without exposing what makes them yours.
              </h1>

              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
                Built for <strong className="font-semibold text-slate-900">{campus.fullName}</strong>.
                Register valuables before they go missing, report lost or found items across campus or
                live events, and let our multimodal AI match and verify ownership before any handoff.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={isAuthenticated ? '/report-lost' : '/register'}
                  className="btn-primary px-5 py-3 text-sm"
                >
                  {isAuthenticated ? 'Report Lost Item' : 'Get Started Free'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={isAuthenticated ? '/report-found' : '/login'}
                  className="btn-secondary px-5 py-3 text-sm"
                >
                  {isAuthenticated ? 'Report Found Item' : 'Sign In'}
                </Link>
                <Link
                  href="/how-it-works"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-indigo-600 hover:text-indigo-700"
                >
                  How verification works
                </Link>
              </div>

              <div className="mt-8 grid grid-cols-3 gap-4 border-t border-slate-200/80 pt-6 sm:max-w-lg">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Privacy Gate
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">Hidden Clues</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Matching Engine
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">Multimodal AI</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Return Protocol
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">Safe Handoff Code</p>
                </div>
              </div>
            </div>

            {/* Central AI Orchestrator Showcase Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-indigo-100/60">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
                      <BrainCircuit className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        Agentic Recovery Pipeline
                      </p>
                      <p className="text-xs text-slate-500">Live Privacy &amp; Matching Flow</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    Active
                  </span>
                </div>

                <div className="mt-5 space-y-3.5">
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-indigo-600">
                        1 · Visual &amp; Semantic Intake
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">Gemini Vision</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Extracts category, brand, color, condition, and shields private proof clues
                      from public listings.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-indigo-600">
                        2 · Candidate Match Scoring
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">4-Axis Ranker</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Combines attributes, semantic description, photo cues, and campus location +
                      time decay.
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-emerald-700">
                        3 · Ownership Challenge Gate
                      </span>
                      <span className="font-mono text-[11px] text-emerald-700">Zero Blind Claims</span>
                    </div>
                    <p className="mt-1 text-xs text-emerald-900/80">
                      Claimants must verify private details (never image-only) before handoff desk
                      pickup unlocks.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Active Events Bar */}
          {activeEvents.length > 0 && (
            <div className="mt-14 rounded-2xl border border-indigo-200/70 bg-indigo-50/50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Active Campus Events ({activeEvents.length})
                  </h2>
                </div>
                <span className="text-xs text-slate-500">
                  Tag your report to an active event or choose Campus-Wide
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {activeEvents.slice(0, 3).map((ev) => (
                  <div
                    key={ev._id}
                    className="rounded-xl border border-white bg-white/90 px-4 py-3 shadow-xs"
                  >
                    <p className="text-sm font-semibold text-slate-900">{ev.name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {ev.venue} · {ev.code}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Feature Pillars */}
      <section className="border-t border-slate-200 bg-slate-50/60 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Designed for Campus Trust
            </p>
            <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
              Four safeguards that stop false claims
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <ScanSearch className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">Pre-Loss Registry</h3>
              <p className="mt-2 text-sm text-slate-600">
                Save serial details, markings, and private proof photos for laptops, IDs, and
                essentials ahead of time.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Radar className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">AI Candidate Matching</h3>
              <p className="mt-2 text-sm text-slate-600">
                Automatic cross-matching between lost reports, registered belongings, and found
                intake across zones.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <EyeOff className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">Redacted Public Browse</h3>
              <p className="mt-2 text-sm text-slate-600">
                Finder secret clues and sensitive close-up photos stay hidden until ownership
                verification clears.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">Verified Handoff</h3>
              <p className="mt-2 text-sm text-slate-600">
                Schedule pickup at Campus Security or Help Desks with one-time handoff confirmation
                codes.
              </p>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Ready to protect your campus belongings?
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Join students and staff at {campus.name} using FINDORA for zero-guesswork
                  recovery.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/register" className="btn-primary text-sm">
                <CheckCircle2 className="h-4 w-4" />
                Create Account
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
