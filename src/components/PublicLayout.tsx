'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, ArrowRight } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { BackendStatusBanner } from './BackendStatusBanner';
import { useAuth } from '@/context/AuthContext';

export function PublicLayout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const pathname = usePathname();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo to="/" subtitle />

          <nav
            aria-label="Public Navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <Link
              href="/about"
              className={
                pathname === '/about'
                  ? 'text-indigo-700 font-semibold'
                  : 'hover:text-slate-900 transition-colors'
              }
            >
              About Findora
            </Link>
            <Link
              href="/how-it-works"
              className={
                pathname === '/how-it-works'
                  ? 'text-indigo-700 font-semibold'
                  : 'hover:text-slate-900 transition-colors'
              }
            >
              How It Works
            </Link>
            <Link href="/#ai-matching" className="hover:text-slate-900 transition-colors">
              AI Matching
            </Link>
            <Link
              href="/dashboard"
              className={
                pathname === '/dashboard'
                  ? 'text-indigo-700 font-semibold'
                  : 'hover:text-slate-900 transition-colors'
              }
            >
              Workspace
            </Link>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <BackendStatusBanner compact />
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 transition-colors"
              >
                Open Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Log in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-800 transition-colors"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 space-y-3 md:hidden">
            <div className="flex flex-col gap-2 text-sm font-medium text-slate-700">
              <Link
                href="/about"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-slate-50"
              >
                About Findora
              </Link>
              <Link
                href="/how-it-works"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-slate-50"
              >
                How It Works
              </Link>
              <Link
                href="/#ai-matching"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-slate-50"
              >
                AI Matching
              </Link>
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 text-indigo-700 hover:bg-indigo-50"
              >
                Open Workspace Preview
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-center text-xs font-semibold text-slate-700"
              >
                Log in
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileOpen(false)}
                className="flex-1 rounded-lg bg-indigo-700 px-3 py-2 text-center text-xs font-semibold text-white"
              >
                Create Account
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <BrandLogo to="/" subtitle />
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                Every Lost Item Has a Way Back. Privacy-first, AI-powered Lost &amp; Found investigation platform for campuses and events.
              </p>
            </div>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Workflows
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li><Link href="/register-item" className="hover:text-indigo-700">Register a Belonging</Link></li>
                <li><Link href="/report-lost" className="hover:text-indigo-700">Report a Lost Item</Link></li>
                <li><Link href="/report-found" className="hover:text-indigo-700">Report a Found Item</Link></li>
                <li><Link href="/investigations" className="hover:text-indigo-700">Match Investigation</Link></li>
              </ul>
            </div>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Workspace
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li><Link href="/dashboard" className="hover:text-indigo-700">User Dashboard</Link></li>
                <li><Link href="/my-reports" className="hover:text-indigo-700">My Reports</Link></li>
                <li><Link href="/recovery" className="hover:text-indigo-700">Recovery Status</Link></li>
                <li><Link href="/admin" className="hover:text-indigo-700">Admin Moderation UI</Link></li>
              </ul>
            </div>
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Account &amp; Safety
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li><Link href="/login" className="hover:text-indigo-700">Sign In</Link></li>
                <li><Link href="/register" className="hover:text-indigo-700">Create Account</Link></li>
                <li><Link href="/forgot-password" className="hover:text-indigo-700">Reset Password</Link></li>
                <li><Link href="/profile" className="hover:text-indigo-700">Profile &amp; Settings</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-8 border-t border-slate-100 pt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-500">
            <p>© {new Date().getFullYear()} FINDORA – AI-Powered Lost &amp; Found Detective</p>
            <p>Human-Verified Ownership • Next.js Full-Stack + Supabase + Gemini</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
