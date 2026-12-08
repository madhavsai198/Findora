'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, EyeOff, MapPin, Search, SearchX } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { EmptyState } from '@/components/EmptyState';
import { StatusBadge } from '@/components/StatusBadge';
import { INPUT_CLASS } from '@/components/FormField';
import { reportsApi } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { ITEM_CATEGORY_OPTIONS, type ItemReport } from '@/types/findora';

export default function FoundItemsPage() {
  return (
    <ProtectedRoute>
      <FoundItemsContent />
    </ProtectedRoute>
  );
}

function FoundItemsContent() {
  const { activeEvents } = useAuth();
  const [items, setItems] = useState<ItemReport[]>([]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [eventId, setEventId] = useState('');
  const [loading, setLoading] = useState(true);

  const loadItems = async () => {
    setLoading(true);
    try {
      const data = await reportsApi.browseFoundReports({
        q: q.trim() || undefined,
        category: category || undefined,
        eventId: eventId || undefined,
      });
      setItems(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadItems();
  }, [category, eventId]);

  return (
    <AppLayout
      title="Browse Found Items"
      subtitle="Finder secret clues and unverified photos remain hidden until ownership checks pass."
      actions={
        <Link href="/report-lost" className="btn-primary text-xs">
          Missing Something? Report Lost
        </Link>
      }
    >
      <div className="mb-4 flex items-center gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-900">
        <EyeOff className="h-4 w-4 shrink-0 text-indigo-600" />
        Privacy shield active: public found listings hide finder proof clues and sensitive visuals.
      </div>

      <div className="mb-6 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
          <input
            className={`${INPUT_CLASS} pl-10`}
            placeholder="Search found item title, brand, location..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadItems();
            }}
          />
        </div>
        <select
          className={INPUT_CLASS}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All Categories</option>
          {ITEM_CATEGORY_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            className={INPUT_CLASS}
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
          >
            <option value="">All Scopes</option>
            {activeEvents.map((ev) => (
              <option key={ev._id} value={ev._id}>
                {ev.name}
              </option>
            ))}
          </select>
          <button type="button" onClick={loadItems} className="btn-secondary shrink-0 text-xs">
            Search
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No found items match your query"
          description="File a lost item report so our AI monitors incoming found reports for you."
          actionLabel="Report Lost Item"
          actionTo="/report-lost"
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Link
              key={item._id}
              href={`/items/${item._id}?kind=found`}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  {item.category}
                </span>
                <StatusBadge label={item.status} tone="teal" />
              </div>
              <h3 className="mt-3 text-base font-bold text-slate-900 group-hover:text-indigo-700">
                {item.title}
              </h3>
              <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.description}</p>
              <div className="mt-4 space-y-1 text-xs text-slate-500">
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {item.location.label}
                </p>
                <p className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {new Date(item.eventTimeStart).toLocaleDateString()}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
