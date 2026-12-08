import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { notificationsApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type { AppNotification } from '../types/findora';

export function NotificationsPage() {
  const { backendStatus, isAuthenticated } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (backendStatus !== 'online' || !isAuthenticated) {
      setItems([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    notificationsApi
      .list()
      .then((data) => {
        if (!cancelled) setItems(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiRequestError ? err.message : 'Unable to load notifications.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [backendStatus, isAuthenticated]);

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to update notifications.');
    }
  };

  return (
    <AppLayout
      title="Notifications"
      subtitle="Real-time alerts from Socket.IO and the Monitoring Agent"
      actions={
        items.length > 0 ? (
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </button>
        ) : undefined
      }
    >
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Loading notifications…
        </div>
      )}

      {!loading && items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="When the Monitoring Agent finds a new candidate match, a verification challenge is ready, or a handoff code is confirmed, real-time notifications appear here."
          actionLabel="Go to Dashboard"
          actionTo="/dashboard"
        />
      ) : (
        <ul className="space-y-3">
          {items.map((n) => (
            <li
              key={n._id}
              className={`rounded-2xl border p-4 shadow-xs ${
                n.read ? 'border-slate-200 bg-white' : 'border-indigo-200 bg-indigo-50/40'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusBadge label={n.type.replaceAll('_', ' ')} tone={n.read ? 'neutral' : 'indigo'} />
                    {!n.read && <span className="text-[11px] font-semibold text-indigo-700">New</span>}
                  </div>
                  <p className="mt-2 text-sm font-bold text-slate-900">{n.title}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                </div>
                <span className="text-[11px] text-slate-500 whitespace-nowrap">
                  {new Date(n.createdAt).toLocaleString()}
                </span>
              </div>
              {n.linkTo && (
                <Link to={n.linkTo} className="mt-2 inline-block text-xs font-semibold text-indigo-700 hover:underline">
                  Inspect Case →
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </AppLayout>
  );
}
