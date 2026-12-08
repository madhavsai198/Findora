import Link from 'next/link';
import { ArrowLeft, SearchX } from 'lucide-react';
import { PublicLayout } from '@/components/PublicLayout';

export default function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <SearchX className="h-7 w-7" />
        </div>
        <h1 className="mt-5 text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The page or report link you requested does not exist or may have moved.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link href="/" className="btn-primary text-sm">
            <ArrowLeft className="h-4 w-4" />
            Return Home
          </Link>
          <Link href="/dashboard" className="btn-secondary text-sm">
            Open Workspace
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
