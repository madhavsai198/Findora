import { Link } from 'react-router-dom';
import {
  ShieldPlus,
  SearchX,
  PackageCheck,
  Radar,
  Eye,
  Lock,
  BrainCircuit,
  BellRing,
  Handshake,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { campus, activeEvents } = useAuth();
  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
                <BrainCircuit className="h-3.5 w-3.5" />
                {campus.name} Campus &amp; Multi-Event Lost &amp; Found Platform
              </div>

              <div className="space-y-3">
                <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl leading-[1.12]">
                  Every Lost Item Has a Way Back.
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                  FINDORA at {campus.fullName} replaces static bulletin boards with a unified AI Detective engine—supporting campus-wide incidents and multiple live campus events simultaneously.
                </p>
              </div>
              {activeEvents.length > 0 && (
                <p className="text-xs font-medium text-indigo-700">
                  {activeEvents.length} active campus event{activeEvents.length === 1 ? '' : 's'} currently accepting reports alongside campus-wide submissions.
                </p>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  to="/register-item"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 transition-colors"
                >
                  <ShieldPlus className="h-4 w-4" />
                  Register an Item
                </Link>
                <Link
                  to="/report-lost"
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
                >
                  <SearchX className="h-4 w-4" />
                  Report Lost Item
                </Link>
                <Link
                  to="/report-found"
                  className="inline-flex items-center gap-2 rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900 hover:bg-teal-100 transition-colors"
                >
                  <PackageCheck className="h-4 w-4" />
                  Report Found Item
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                  Works in any reporting order
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                  Never image-only verification
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                  Private clues stay hidden
                </span>
              </div>
            </div>

            {/* Architecture Summary Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                      Unified Investigation Engine
                    </p>
                    <p className="text-sm font-bold text-slate-900">Central AI Orchestrator</p>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                    6 Specialized Agents
                  </span>
                </div>

                <ul className="space-y-3 text-xs">
                  <li className="flex items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                    <Radar className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                    <div>
                      <p className="font-semibold text-slate-900">Intake &amp; Vision Agents</p>
                      <p className="text-slate-600">
                        Extract structured brands, colors, OCR marks, and flag sensitive PII in photos.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                    <BrainCircuit className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                    <div>
                      <p className="font-semibold text-slate-900">Matching &amp; Monitoring Agents</p>
                      <p className="text-slate-600">
                        Rank top candidates with explainable signals and watch asynchronously across time.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                    <div>
                      <p className="font-semibold text-slate-900">Verification &amp; Recovery Agents</p>
                      <p className="text-slate-600">
                        Prove ownership with hidden-clue challenges and coordinate safe campus desk handoffs.
                      </p>
                    </div>
                  </li>
                </ul>

                <Link
                  to="/dashboard"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                >
                  Inspect Detective Workspace
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">How It Works</p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Three Entry Paths, One Continuous Investigation
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Whether an item was pre-registered, reported lost before being found, or found before the owner realized it was missing, every submission feeds the same orchestrator.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-100">
              <ShieldPlus className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">1. Register Belongings</h3>
            <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-600">
              Store laptops, headphones, IDs, or backpacks in your private vault with reference photos and hidden proof clues before anything happens.
            </p>
            <Link to="/register-item" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
              Register an item <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-800 ring-1 ring-amber-200">
              <SearchX className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">2. Report Lost (Anytime)</h3>
            <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-600">
              Promote a registered item with one click or report a never-registered belonging with last-seen location, timeframe, and private proof hints.
            </p>
            <Link to="/report-lost" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline">
              Report lost item <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200">
              <PackageCheck className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">3. Report Found Items</h3>
            <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-600">
              Submit photographs, discovery location, and custody details. Keep unique interior observations private so only the true owner can verify them.
            </p>
            <Link to="/report-found" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
              Report found item <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* AI-Powered Matching Section */}
      <section id="ai-matching" className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                Explainable AI Matching
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Multi-Signal Matching Across Every Reporting Order
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Instead of brittle keyword search, FINDORA combines structured attributes, semantic description similarity, visual embeddings, and campus location-time windows—and continuously re-checks open cases as new reports arrive.
              </p>
            </div>

            <div className="lg:col-span-7 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <Eye className="h-5 w-5 text-indigo-700" />
                <h3 className="mt-2.5 text-sm font-bold text-slate-900">Multimodal Clue Extraction</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Intake and Vision agents run concurrently to extract brand, model, colors, surface wear, and OCR labels from photographs.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <Clock className="h-5 w-5 text-indigo-700" />
                <h3 className="mt-2.5 text-sm font-bold text-slate-900">Reverse-Order Aware</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Whether a found item arrives before or after a lost report, soft spatio-temporal windows keep valid candidates visible.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <BellRing className="h-5 w-5 text-indigo-700" />
                <h3 className="mt-2.5 text-sm font-bold text-slate-900">Always-On Monitoring</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Open cases stay under watch; when a matching item enters later, the Monitoring Agent alerts stakeholders in real time.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <Radar className="h-5 w-5 text-indigo-700" />
                <h3 className="mt-2.5 text-sm font-bold text-slate-900">Ambiguity Disambiguation</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  When multiple similar backpacks or chargers exist, ranked candidates are shown transparently without auto-awarding ownership.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust & Safety Section */}
      <section id="trust-safety" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-700">
              <ShieldCheck className="h-4 w-4" />
              Trust &amp; Safety Architecture
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
              Verification Before Contact. Privacy at Every Step.
            </h2>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            <div className="space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <Lock className="h-4.5 w-4.5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Never Image-Only Verification</h3>
              <p className="text-xs leading-relaxed text-slate-600">
                A lookalike photograph only surfaces a possible match. Ownership requires answering dynamic challenges grounded in hidden details (serial fragments, bag contents, or private marks).
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <ShieldCheck className="h-4.5 w-4.5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Hidden Ground-Truth Isolation</h3>
              <p className="text-xs leading-relaxed text-slate-600">
                Finder-only private notes and owner serial hashes are never exposed in public feeds or candidate match cards, preventing bad actors from guessing answers.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <Handshake className="h-4.5 w-4.5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Safe Campus Handoff Codes</h3>
              <p className="text-xs leading-relaxed text-slate-600">
                After verification passes, the Recovery Agent recommends staffed campus desks, masked relay chat, and a one-time handoff confirmation code.
              </p>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
