import { Link } from 'react-router-dom';
import { ShieldCheck, Cpu, CalendarRange, MapPin, Lock, ArrowRight, Building2 } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { useAuth } from '../context/AuthContext';

export function AboutPage() {
  const { campus } = useAuth();

  return (
    <PublicLayout>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20 space-y-12">
        <div className="max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">
            <Building2 className="h-3.5 w-3.5" />
            Initial Deployment: {campus.fullName}
          </span>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            About Findora — AI Lost &amp; Found Detective
          </h1>
          <p className="text-base leading-relaxed text-slate-600">
            Findora is a general-purpose, privacy-first Lost &amp; Found recovery platform built to
            reunite owners with misplaced belongings across everyday campus life and concurrent
            campus events without ever hardcoding a single hackathon or festival.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <CalendarRange className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">Dual Operating Modes</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every lost or found report works either as a general <strong>{campus.name}-Wide</strong>{' '}
              report or attached to an active admin-managed campus event simultaneously.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Cpu className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">Shared AI Investigation Engine</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              FastAPI + Google Gemini Vision extract colors, brands, and visible features while local
              heuristic matching guarantees resilient fallback operation if cloud AI is unavailable.
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">Zero Image-Only Claims</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              AI candidate matches are never treated as proof of ownership. Claimants must pass
              non-visual challenge questions or admin review before safe handoff begins.
            </p>
          </article>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs grid gap-6 md:grid-cols-2 items-center">
          <div className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">Built to Scale Across Campuses</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Multi-campus metadata (`campuses`), dynamic safe handoff locations (`event_locations`),
              and admin-controlled cross-event matching allow Findora to launch at {campus.fullName}{' '}
              today and expand to partner colleges without rewriting core application workflows.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/how-it-works" className="btn-secondary px-4 py-2 text-xs">
                <ShieldCheck className="h-4 w-4 text-indigo-700" />
                See Verification Workflow
              </Link>
              <Link to="/register" className="btn-primary px-4 py-2 text-xs">
                Create Free Account
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-3 text-xs text-slate-700">
            <p className="font-bold uppercase tracking-wider text-slate-500">Architecture Guarantees</p>
            <ul className="space-y-2">
              <li className="flex items-start gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-teal-600 mt-0.5" />
                <span>Admin-configured safe handoff desks with unapproved suggestions separated until confirmed.</span>
              </li>
              <li className="flex items-start gap-2">
                <Lock className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5" />
                <span>Finder-only hidden clues and serial hashes stay server-side in Supabase PostgreSQL.</span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                <span>Immutable audit logs record moderator decisions, role updates, and handoff confirmations.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
