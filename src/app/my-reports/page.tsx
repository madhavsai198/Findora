'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookmarkCheck, ClipboardList, RefreshCw, Trash2, XCircle } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { StatusBadge } from '@/components/StatusBadge';
import { itemsApi, reportsApi } from '@/api';
import type { ItemReport, RegisteredItem } from '@/types/findora';

export default function MyReportsPage() {
  return (
    <ProtectedRoute>
      <MyReportsContent />
    </ProtectedRoute>
  );
}

function MyReportsContent() {
  const [belongings, setBelongings] = useState<RegisteredItem[]>([]);
  const [reports, setReports] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'belonging' | 'lost' | 'found';
    id: string;
    title: string;
  } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [bRes, rRes] = await Promise.all([itemsApi.listRegistered(), reportsApi.listReports()]);
      setBelongings(bRes);
      setReports(rRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleRetryAi = async (report: ItemReport) => {
    setBusyId(report._id);
    try {
      if (report.reportType === 'LOST') await reportsApi.retryLostAi(report._id);
      else await reportsApi.retryFoundAi(report._id);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelOrWithdraw = async (report: ItemReport) => {
    setBusyId(report._id);
    try {
      if (report.reportType === 'LOST') await reportsApi.cancelLostReport(report._id);
      else await reportsApi.withdrawFoundReport(report._id);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      if (deleteTarget.kind === 'belonging') await itemsApi.deleteBelonging(deleteTarget.id);
      else if (deleteTarget.kind === 'lost') await reportsApi.deleteLostReport(deleteTarget.id);
      else await reportsApi.deleteFoundReport(deleteTarget.id);
      setDeleteTarget(null);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppLayout
      title="My Reports & Registered Items"
      subtitle="Manage your Belongings Vault, track active reports, and retry AI scans."
      actions={
        <div className="flex gap-2">
          <Link href="/register-item" className="btn-secondary text-xs">
            Register Item
          </Link>
          <Link href="/report-lost" className="btn-primary text-xs">
            Report Lost
          </Link>
        </div>
      }
    >
      {/* Registered Belongings */}
      <section>
        <h2 className="text-base font-bold text-slate-900">Registered Belongings Vault</h2>
        <div className="mt-3">
          {!loading && belongings.length === 0 ? (
            <EmptyState
              icon={BookmarkCheck}
              title="No belongings registered yet"
              description="Pre-register high-value belongings to speed up lost reports and ownership proof."
              actionLabel="Register Valuable"
              actionTo="/register-item"
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {belongings.map((item) => (
                <div
                  key={item._id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-indigo-600">{item.category}</span>
                    <StatusBadge label={item.status} tone="indigo" />
                  </div>
                  <h3 className="mt-2 text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.description}</p>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <Link
                      href={`/items/${item._id}?kind=belonging`}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      Details →
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ kind: 'belonging', id: item._id, title: item.title })
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Lost & Found Reports */}
      <section className="mt-10">
        <h2 className="text-base font-bold text-slate-900">Submitted Lost &amp; Found Reports</h2>
        <div className="mt-3 space-y-3">
          {!loading && reports.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No reports filed yet"
              description="Submit a lost or found item report to initiate AI candidate matching."
              actionLabel="Report Lost Item"
              actionTo="/report-lost"
              secondaryLabel="Report Found Item"
              secondaryTo="/report-found"
            />
          ) : (
            reports.map((report) => {
              const isLost = report.reportType === 'LOST';
              const isClosed = [
                'CANCELLED',
                'WITHDRAWN',
                'CLOSED',
                'RECOVERED',
                'RESOLVED',
              ].includes(report.status);
              return (
                <div
                  key={report._id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        label={report.reportType}
                        tone={isLost ? 'amber' : 'teal'}
                      />
                      <StatusBadge label={report.status} tone="neutral" />
                      {report.eventSummary && (
                        <StatusBadge label={report.eventSummary.code} tone="indigo" />
                      )}
                    </div>
                    <Link
                      href={`/items/${report._id}?kind=${isLost ? 'lost' : 'found'}`}
                      className="mt-2 block text-base font-bold text-slate-900 hover:text-indigo-600"
                    >
                      {report.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {report.location.label} · {new Date(report.eventTimeStart).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === report._id}
                      onClick={() => handleRetryAi(report)}
                      className="btn-secondary text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Re-run AI
                    </button>
                    {!isClosed && (
                      <button
                        type="button"
                        disabled={busyId === report._id}
                        onClick={() => handleCancelOrWithdraw(report)}
                        className="btn-secondary text-xs"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {isLost ? 'Cancel' : 'Withdraw'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === report._id}
                      onClick={() =>
                        setDeleteTarget({
                          kind: isLost ? 'lost' : 'found',
                          id: report._id,
                          title: report.title,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete record permanently?"
        description={`Are you sure you want to delete "${deleteTarget?.title || ''}"? This removes any stored photos and cannot be undone.`}
        confirmLabel="Delete"
        busy={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
