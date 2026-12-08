import { Link } from 'react-router-dom';
import {
  ShieldPlus,
  SearchX,
  PackageCheck,
  Radar,
  Lock,
  HandHelping,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { useAuth } from '../context/AuthContext';

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: ShieldPlus,
    title: 'Optional Pre-Registration Vault',
    desc: 'Students and staff can register laptops, IDs, keys, or accessories ahead of time with partial serial digits and a private hidden mark.',
    tone: 'bg-indigo-50 text-indigo-700',
  },
  {
    step: '02',
    icon: SearchX,
    title: 'Report Lost or Found (Campus or Event)',
    desc: 'Submit a campus-wide report or tag an active campus event. Photos upload securely via the backend to Cloudinary and persist in Supabase.',
    tone: 'bg-amber-50 text-amber-700',
  },
  {
    step: '03',
    icon: Radar,
    title: 'AI Investigation & Candidate Ranking',
    desc: 'Findora extracts visual attributes, colors, brands, and spatial-temporal clues via Gemini Vision (with TF-IDF local fallback) to rank potential matches.',
    tone: 'bg-sky-50 text-sky-700',
  },
  {
    step: '04',
    icon: Lock,
    title: 'Non-Visual Ownership Verification',
    desc: 'Owners answer dynamic secret questions (interior items, serial suffix, hidden marks) that are never exposed in public listings.',
    tone: 'bg-teal-50 text-teal-700',
  },
  {
    step: '05',
    icon: HandHelping,
    title: 'Safe Campus Handoff & Code Confirm',
    desc: 'Once verified, coordinate pickup at an admin-approved security or helpdesk location and close the return with a one-time 6-digit handoff code.',
    tone: 'bg-emerald-50 text-emerald-700',
  },
];

export function HowItWorksPage() {
  const { campus } = useAuth();

  return (
    <PublicLayout>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20 space-y-12">
        <div className="max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
            <PackageCheck className="h-3.5 w-3.5" />
            End-to-End Recovery Protocol at {campus.name}
          </span>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            How Findora Investigates &amp; Verifies Belongings
          </h1>
          <p className="text-base leading-relaxed text-slate-600">
            Every stage separates candidate discovery from proof of ownership, ensuring fast AI
            triage without exposing sensitive item details to strangers.
          </p>
        </div>

        <div className="space-y-4">
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.step}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-4">
                  <span className="font-display text-2xl font-extrabold text-slate-300">
                    {item.step}
                  </span>
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
                    <Icon className="h-6 w-6" />
                  </div>
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-slate-900">{item.title}</h2>
                  <p className="text-sm leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              </article>
            );
          })}
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-6 sm:p-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <CheckCircle2 className="h-5 w-5 text-indigo-700" />
              Ready to report or register an item?
            </h2>
            <p className="text-sm text-slate-600">
              Sign in with your {campus.name} account to access lost/found reporting, live matches,
              and safe handoff coordination.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link to="/report-lost" className="btn-secondary px-4 py-2 text-xs">
              Report Lost Item
            </Link>
            <Link to="/report-found" className="btn-primary px-4 py-2 text-xs">
              Report Found Item
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
