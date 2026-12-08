'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { EmptyState } from '@/components/EmptyState';
import { StatusBadge } from '@/components/StatusBadge';
import { notificationsApi } from '@/api';
import type { AppNotification } from '@/types/findora';

export default function NotificationsPage() {
  return (
    <ProtectedRoute>
      <NotificationsContent />
    </ProtectedRoute>
  );
}

function NotificationsContent() {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const data = await notificationsApi.list();
      setItems(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, []);

  const handleMarkRead = async (id: string) => {
    await notificationsApi.markRead(id);
    setItems((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
  };

  const handleMarkAllRead = async () => {
    await notificationsApi.markAllRead();
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <AppLayout
      title="Notifications & Activity"
      subtitle="Stay updated on match discoveries, ownership checks, and safe handoff scheduling."
      actions={
        items.some((n) => !n.read) ? (
          <button type="button" onClick={handleMarkAllRead} className="btn-secondary text-xs">
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </button>
        ) : undefined
      }
    >
      {!loading && items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Alerts for AI match candidates, verification verdicts, and handoff updates appear here."
          actionLabel="Open Workspace"
          actionTo="/dashboard"
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n._id}
              className={`flex flex-col justify-between gap-3 rounded-2xl border p-5 sm:flex-row sm:items-center ${
                n.read ? 'border-slate-200 bg-white' : 'border-indigo-200 bg-indigo-50/40'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge label={n.type} tone={n.read ? 'neutral' : 'indigo'} />
                  {!n.read && <StatusBadge label="Unread" tone="amber" dot />}
                </div>
                <p className="mt-2 text-sm font-bold text-slate-900">{n.title}</p>
                <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {n.linkTo && (
                  <Link href={n.linkTo} className="btn-secondary text-xs">
                    Open
                  </Link>
                )}
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(n._id)}
                    className="btn-primary text-xs"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
