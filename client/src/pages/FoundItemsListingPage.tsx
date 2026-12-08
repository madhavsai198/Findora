import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, PackageCheck, Filter, MapPin, Calendar, Lock, Loader2 } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import { reportsApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import { ITEM_CATEGORY_OPTIONS, type ItemReport } from '../types/findora';

export function FoundItemsListingPage() {
  const { backendStatus, isAuthenticated, campus, activeEvents } = useAuth();
  const [items, setItems] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [scope, setScope] = useState('');
  const [eventId, setEventId] = useState('');
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [location, setLocation] = useState('');

  const fetchItems = async () => {
    if (backendStatus !== 'online' || !isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const data = await reportsApi.browseFoundReports({
        q: q.trim() || undefined,
        category: category || undefined,
        scope: scope || undefined,
        eventId: eventId || undefined,
        color: color.trim() || undefined,
        brand: brand.trim() || undefined,
        location: location.trim() || undefined,
      });
      setItems(data);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to browse found items.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchItems();
  }, [backendStatus, isAuthenticated, category, scope, eventId]);

  return (
    <AppLayout
      title="Found Items Directory"
      subtitle="Sanitized found reports — hidden interior verification details stay redacted until you verify ownership"
      actions={
        <Link to="/report-lost" className="btn-primary px-3.5 py-2 text-xs">
          Missing an Item? Report Lost
        </Link>
      }
    >
      <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
        <span>
          Privacy protection active: sensitive photographs marked <code>VERIFIED_ONLY</code> and
          finder-private clues are hidden here. Submit a matching Lost Report to trigger AI
          matching &amp; ownership challenge questions.
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchItems();
        }}
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Keywords (e.g., keys, charger)…"
              aria-label="Search found items"
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
          >
            <option value="">All Categories</option>
            {ITEM_CATEGORY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={scope}
            onChange={(e) => {
              setScope(e.target.value);
              if (e.target.value === 'CAMPUS_WIDE') setEventId('');
            }}
            aria-label="Filter by report scope"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
          >
            <option value="">All Scopes ({campus.name} + Events)</option>
            <option value="CAMPUS_WIDE">{campus.name}-Wide Only</option>
            <option value="EVENT">Event-Specific Only</option>
          </select>

          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            disabled={scope === 'CAMPUS_WIDE'}
            aria-label="Filter by event"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 disabled:bg-slate-100"
          >
            <option value="">Any Active Event</option>
            {activeEvents.map((ev) => (
              <option key={ev._id} value={ev._id}>
                {ev.name} ({ev.code})
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <input
            type="text"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            placeholder="Color (e.g., Silver, Blue)"
            aria-label="Filter by color"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          />
          <input
            type="text"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="Brand (e.g., HP, Casio)"
            aria-label="Filter by brand"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          />
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Found near (e.g., Canteen)"
            aria-label="Filter by location"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          />
          <button type="submit" className="btn-secondary px-4 py-2 text-xs">
            <Filter className="h-3.5 w-3.5" />
            Apply Filters
          </button>
        </div>
      </form>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
          Searching found reports…
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={PackageCheck}
          title="No found items match those filters"
          description="Try clearing search filters or file a Lost Report so AI automatically monitors incoming found submissions."
          actionLabel="Report Lost Item"
          actionTo="/report-lost"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <article
              key={item._id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs gap-3"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge label="FOUND" tone="teal" />
                    <StatusBadge
                      label={item.eventSummary ? `Event: ${item.eventSummary.code}` : `${campus.name} Wide`}
                      tone="neutral"
                    />
                  </div>
                  <StatusBadge label={item.status} tone="indigo" />
                </div>

                {item.images?.[0]?.url && (
                  <div className="aspect-video overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                    <img
                      src={item.images[0].url}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}

                <Link
                  to={`/items/${item._id}?kind=found`}
                  className="block text-sm font-bold text-slate-900 hover:text-indigo-700"
                >
                  {item.title}
                </Link>
                <p className="text-xs text-slate-600 line-clamp-2">{item.description}</p>
                <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {item.location.label}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> {new Date(item.eventTimeStart).toLocaleDateString()}
                  </span>
                </div>
                {item.custodyLocation && (
                  <p className="text-[11px] font-medium text-teal-800">
                    Held at: {item.custodyLocation}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                <Link to={`/items/${item._id}?kind=found`} className="font-semibold text-indigo-700 hover:underline">
                  Inspect Report
                </Link>
                <Link to="/investigations" className="font-medium text-teal-700 hover:underline">
                  Check My Matches →
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
