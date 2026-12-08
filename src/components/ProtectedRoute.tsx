'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { AppLayout } from './AppLayout';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoadingAuth && !isAuthenticated) {
      router.replace(`/login?next=${encodeURIComponent(pathname || '/dashboard')}`);
    }
  }, [isAuthenticated, isLoadingAuth, pathname, router]);

  if (isLoadingAuth || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-700" />
        Verifying session…
      </div>
    );
  }

  return <>{children}</>;
}

export function AdminRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoadingAuth, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoadingAuth && !isAuthenticated) {
      router.replace(`/login?next=${encodeURIComponent(pathname || '/admin')}`);
    }
  }, [isAuthenticated, isLoadingAuth, pathname, router]);

  if (isLoadingAuth || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-700" />
        Verifying admin privileges…
      </div>
    );
  }

  if (user?.role !== 'ADMIN') {
    return (
      <AppLayout title="Access Restricted" subtitle="Administrator privileges required">
        <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">403 — Admin Access Required</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your account role is <strong>{user?.role || 'USER'}</strong>. Only users with the{' '}
            <strong>ADMIN</strong> role can access moderation and audit routes.
          </p>
          <Link
            href="/dashboard"
            className="inline-flex items-center rounded-xl bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800"
          >
            Return to Dashboard
          </Link>
        </div>
      </AppLayout>
    );
  }

  return <>{children}</>;
}
