'use client';

import { ShieldCheck, Search } from 'lucide-react';
import Link from 'next/link';

interface BrandLogoProps {
  to?: string;
  compact?: boolean;
  subtitle?: boolean;
}

export function BrandLogo({ to = '/', compact = false, subtitle = false }: BrandLogoProps) {
  return (
    <Link href={to} className="inline-flex items-center gap-2.5 group focus:outline-none">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-700 text-white shadow-sm ring-1 ring-indigo-800/20 transition-colors group-hover:bg-indigo-800">
        <Search className="h-4.5 w-4.5 stroke-[2.25]" />
        <ShieldCheck className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-teal-600 p-0.5 text-white ring-2 ring-white" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <span className="block text-base font-bold tracking-tight text-slate-900">
            FINDORA
          </span>
          {subtitle && (
            <span className="block text-[11px] font-medium text-slate-500">
              AI Lost &amp; Found Detective
            </span>
          )}
        </div>
      )}
    </Link>
  );
}
