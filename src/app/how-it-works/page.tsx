'use client';

import Link from 'next/link';
import {
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  ClipboardList,
  Handshake,
  SearchCheck,
  ShieldAlert,
} from 'lucide-react';
import { PublicLayout } from '@/components/PublicLayout';

const STEPS = [
  {
    step: '01',
    icon: BookmarkCheck,
    title: 'Register Valuables Before They Are Lost',
    description:
      'Add laptops, student IDs, keys, and accessories in your Belongings Vault along with distinctive marks and private proof notes.',
  },
  {
    step: '02',
    icon: ClipboardList,
    title: 'Report Lost or Found Items in Seconds',
    description:
      'Submit structured details, campus zone or active event tag, and optional images. Finders also supply a private clue kept hidden from public browse.',
  },
  {
    step: '03',
    icon: SearchCheck,
    title: 'AI Scores & Surfaces Candidate Matches',
    description:
      'FINDORA analyzes category, brand, color, semantic context, visual features, and spatio-temporal proximity to rank potential matches.',
  },
  {
    step: '04',
    icon: ShieldAlert,
    title: 'Pass Ownership Challenge Verification',
    description:
      'Claimants answer targeted ownership prompts tested against hidden clues. Image similarity alone can never auto-approve a claim.',
  },
  {
    step: '05',
    icon: Handshake,
    title: 'Safe Campus Handoff with One-Time Code',
    description:
      'Once verified, owner and finder coordinate through masked recovery chat and confirm return using a unique handoff code at a safe desk.',
  },
];

export default function HowItWorksPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            5-Stage Recovery Lifecycle
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            How FINDORA verifies ownership before handoff
          </h1>
          <p className="mt-3 text-base text-slate-600">
            Every step balances fast campus recovery with strict safeguards against false claims
            and accidental PII leaks.
          </p>
        </div>

        <div className="mt-10 space-y-4">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-start"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Icon className="h-6 w-6" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-600">
                      STEP {item.step}
                    </span>
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">{item.title}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            Ready to file a report or register your essentials?
          </div>
          <div className="flex items-center gap-3">
            <Link href="/register" className="btn-primary text-sm">
              Create Account
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/login" className="btn-secondary text-sm">
              Sign In
            </Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
