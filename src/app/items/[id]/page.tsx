'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowLeft, Calendar, EyeOff, MapPin, ShieldAlert } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { StatusBadge } from '@/components/StatusBadge';
import { itemsApi, reportsApi } from '@/api';
import type { ItemReport, RegisteredItem } from '@/types/findora';

function ItemDetailsInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const id = params?.id || '';
  const kind = searchParams.get('kind');

  const [belonging, setBelonging] = useState<RegisteredItem | null>(null);
  const [report, setReport] = useState<ItemReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);

    const load = async () => {
      try {
        if (kind === 'belonging') {
          const item = await itemsApi.getRegisteredById(id);
          if (active) setBelonging(item);
        } else {
          const preferred = kind === 'lost' || kind === 'found' ? kind : undefined;
          const rep = await reportsApi.getReportById(id, preferred);
          if (active) setReport(rep);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Item record not found.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [id, kind]);

  const title = belonging?.title || report?.title || 'Item Record';
  const category = belonging?.category || report?.category || 'OTHER';
  const status = belonging?.status || report?.status || 'OPEN';
  const images = belonging?.images || report?.images || [];
  const description = belonging?.description || report?.description || '';

  return (
    <AppLayout
      title={loading ? 'Loading Item...' : title}
      subtitle="Protected item overview and metadata."
      actions={
        <Link href="/my-reports" className="btn-secondary text-xs">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Reports
        </Link>
      }
    >
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              {report && (
                <StatusBadge
                  label={report.reportType}
                  tone={report.reportType === 'LOST' ? 'amber' : 'teal'}
                />
              )}
              <StatusBadge label={category} tone="indigo" />
              <StatusBadge label={status} tone="neutral" />
            </div>

            <h2 className="mt-4 text-xl font-bold text-slate-900">{title}</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
              {description}
            </p>

            {(belonging?.distinctiveFeatures || report?.distinctiveFeatures) && (
              <div className="mt-5 rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Distinctive Features
                </p>
                <p className="mt-1 text-sm text-slate-800">
                  {belonging?.distinctiveFeatures || report?.distinctiveFeatures}
                </p>
              </div>
            )}

            {images.length > 0 ? (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {images.map((img, idx) => (
                  <div
                    key={`${img.url}-${idx}`}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <img
                      src={img.url}
                      alt={`${title} image ${idx + 1}`}
                      className="h-36 w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-6 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                <EyeOff className="h-4 w-4 text-slate-400" />
                No public photographs available or visuals are shielded pending ownership checks.
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Record Metadata</h3>
              <p className="flex items-center gap-2 text-xs text-slate-600">
                <MapPin className="h-4 w-4 text-slate-400" />
                {belonging?.campusLocation || report?.location.label || 'Campus'}
              </p>
              {report && (
                <p className="flex items-center gap-2 text-xs text-slate-600">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  {new Date(report.eventTimeStart).toLocaleString()}
                </p>
              )}
              {(belonging?.brand || report?.brand) && (
                <p className="text-xs text-slate-600">
                  <span className="font-semibold">Brand:</span> {belonging?.brand || report?.brand}
                </p>
              )}
              {(belonging?.primaryColor || report?.primaryColor) && (
                <p className="text-xs text-slate-600">
                  <span className="font-semibold">Color:</span>{' '}
                  {belonging?.primaryColor || report?.primaryColor}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 text-xs text-indigo-900">
              <div className="flex items-center gap-2 font-bold">
                <ShieldAlert className="h-4 w-4 text-indigo-600" />
                Next Step
              </div>
              <p className="mt-1.5 leading-relaxed">
                Check your Match Investigations workspace to review AI candidate scores or initiate
                ownership verification.
              </p>
              <Link href="/investigations" className="btn-primary mt-3 w-full text-xs">
                Open Investigations
              </Link>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

export default function ItemDetailsPage() {
  return (
    <ProtectedRoute>
      <Suspense
        fallback={
          <AppLayout title="Loading Item..." subtitle="Fetching record details">
            <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          </AppLayout>
        }
      >
        <ItemDetailsInner />
      </Suspense>
    </ProtectedRoute>
  );
}
