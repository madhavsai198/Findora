'use client';

import { useEffect, useState } from 'react';
import { AdminRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { StatusBadge } from '@/components/StatusBadge';
import { INPUT_CLASS } from '@/components/FormField';
import { adminApi } from '@/api';
import { useAuth } from '@/context/AuthContext';
import type { ItemReport } from '@/types/findora';

export default function AdminReportsAnalyticsPage() {
  return (
    <AdminRoute>
      <AdminReportsContent />
    </AdminRoute>
  );
}

function AdminReportsContent() {
  const { activeEvents } = useAuth();
  const [reports, setReports] = useState<ItemReport[]>([]);
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'LOST' | 'FOUND'>('ALL');
  const [eventFilter, setEventFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadReports = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getReports(typeFilter, {
        eventId: eventFilter || undefined,
      });
      setReports(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReports();
  }, [typeFilter, eventFilter]);

  const handleClose = async (report: ItemReport, nextStatus: string) => {
    await adminApi.updateReportStatus(
      report.reportType === 'LOST' ? 'lost' : 'found',
      report._id,
      nextStatus
    );
    await loadReports();
  };

  return (
    <AppLayout
      title="Reports & Event Analytics"
      subtitle="Filter all lost & found campus reports across events and update operational status."
    >
      <div className="mb-6 flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <select
          className={`${INPUT_CLASS} w-44`}
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'LOST' | 'FOUND')}
        >
          <option value="ALL">All Types</option>
          <option value="LOST">LOST Only</option>
          <option value="FOUND">FOUND Only</option>
        </select>

        <select
          className={`${INPUT_CLASS} w-64`}
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
        >
          <option value="">All Scopes / Events</option>
          {activeEvents.map((ev) => (
            <option key={ev._id} value={ev._id}>
              {ev.name} ({ev.code})
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ) : reports.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No reports matching the selected filter.
          </div>
        ) : (
          reports.map((rep) => (
            <div
              key={rep._id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={rep.reportType}
                    tone={rep.reportType === 'LOST' ? 'amber' : 'teal'}
                  />
                  <StatusBadge label={rep.status} tone="neutral" />
                  <StatusBadge label={rep.category} tone="indigo" />
                </div>
                <p className="mt-2 text-base font-bold text-slate-900">{rep.title}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {rep.location.label} · {new Date(rep.eventTimeStart).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {rep.status !== 'CLOSED' && (
                  <button
                    type="button"
                    onClick={() => handleClose(rep, 'CLOSED')}
                    className="btn-secondary text-xs"
                  >
                    Mark Closed
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </AppLayout>
  );
}
