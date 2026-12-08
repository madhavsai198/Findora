'use client';

import Link from 'next/link';
import { ArrowRight, Building2, EyeOff, Scale, ShieldCheck, Sparkles } from 'lucide-react';
import { PublicLayout } from '@/components/PublicLayout';
import { useAuth } from '@/context/AuthContext';

export default function AboutPage() {
  const { campus } = useAuth();

  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <Building2 className="h-3.5 w-3.5" />
            {campus.fullName}
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Why campus lost-and-found needs verification-first AI
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Traditional notice boards and chat groups broadcast descriptions and photos of lost
            valuables to everyone—making it easy for anyone to guess details and claim items that
            do not belong to them. FINDORA reverses that model.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <EyeOff className="h-6 w-6 text-indigo-600" />
            <h2 className="mt-4 text-base font-bold text-slate-900">Privacy by Default</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Finder private clues and verification photos marked protected are automatically
              redacted from public browse feeds and unverified API responses.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <Sparkles className="h-6 w-6 text-indigo-600" />
            <h2 className="mt-4 text-base font-bold text-slate-900">Resilient AI Pipeline</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Powered by multimodal Gemini analysis with a deterministic TF-IDF and spatio-temporal
              fallback, so campus intake never blocks even when external APIs throttle.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <Scale className="h-6 w-6 text-emerald-600" />
            <h2 className="mt-4 text-base font-bold text-slate-900">Auditable Governance</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Ambiguous matches and disputed claims route to campus moderators with full audit logs,
              never relying solely on an unverified photo match.
            </p>
          </div>
        </div>

        <div className="mt-10 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-indigo-900">
                <ShieldCheck className="h-4 w-4 text-indigo-600" />
                Multi-Event &amp; Campus-Wide Architecture
              </div>
              <p className="mt-1 text-sm text-indigo-900/80">
                Designed at {campus.name} to support daily campus zones, hackathons, fests, and
                dedicated safe handoff desks from one unified workspace.
              </p>
            </div>
            <Link href="/register" className="btn-primary shrink-0 text-sm">
              Join FINDORA
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
