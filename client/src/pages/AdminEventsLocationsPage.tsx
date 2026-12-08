import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarPlus,
  MapPinPlus,
  Power,
  Pencil,
  Trash2,
  Loader2,
  Building2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import { FormField, INPUT_CLASS } from '../components/FormField';
import { adminApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type {
  AdminEventActivity,
  CampusInfo,
  PlatformEvent,
  SafeHandoffLocation,
} from '../types/findora';

export function AdminEventsLocationsPage() {
  const { backendStatus, isAuthenticated, refreshCampusConfig } = useAuth();
  const [events, setEvents] = useState<PlatformEvent[]>([]);
  const [locations, setLocations] = useState<SafeHandoffLocation[]>([]);
  const [campuses, setCampuses] = useState<CampusInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Event form state
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evName, setEvName] = useState('');
  const [evCode, setEvCode] = useState('');
  const [evVenue, setEvVenue] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);

  // Location form state
  const [editingLocId, setEditingLocId] = useState<string | null>(null);
  const [locName, setLocName] = useState('');
  const [locZone, setLocZone] = useState('');
  const [locBuilding, setLocBuilding] = useState('');
  const [locInstructions, setLocInstructions] = useState('');
  const [locEventId, setLocEventId] = useState('');
  const [locIsHandoff, setLocIsHandoff] = useState(true);
  const [savingLoc, setSavingLoc] = useState(false);

  // Event-specific activity drawer
  const [selectedActivity, setSelectedActivity] = useState<AdminEventActivity | null>(null);
  const [loadingActivity, setLoadingActivity] = useState(false);

  const SUGGESTED_DESK_TEMPLATES = [
    { name: 'Main Gate Security Desk', zoneCode: 'GATE-SEC', building: 'Main Gate Block' },
    { name: 'Central Library Reception', zoneCode: 'LIB-DESK', building: 'Central Library' },
    { name: 'Student Helpdesk', zoneCode: 'STU-DESK', building: 'Student Center' },
  ];

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [evList, locList, campusList] = await Promise.all([
        adminApi.listEvents(),
        adminApi.listLocations(),
        adminApi.listCampuses(),
      ]);
      setEvents(evList);
      setLocations(locList);
      setCampuses(campusList);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to load admin configuration.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (backendStatus === 'online' && isAuthenticated) {
      void loadAll();
    }
  }, [backendStatus, isAuthenticated]);

  const resetEventForm = () => {
    setEditingEventId(null);
    setEvName('');
    setEvCode('');
    setEvVenue('');
    setEvStart('');
    setEvEnd('');
    setEvDesc('');
  };

  const handleSaveEvent = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (!evName.trim() || !evCode.trim() || !evVenue.trim() || !evStart || !evEnd) {
      setError('Please fill event name, code, venue, start time, and end time.');
      return;
    }

    setSavingEvent(true);
    try {
      if (editingEventId) {
        const updated = await adminApi.updateEvent(editingEventId, {
          name: evName.trim(),
          code: evCode.trim().toUpperCase(),
          venue: evVenue.trim(),
          description: evDesc.trim(),
          startTime: new Date(evStart).toISOString(),
          endTime: new Date(evEnd).toISOString(),
        });
        setEvents((prev) => prev.map((item) => (item._id === updated._id ? updated : item)));
        setFeedback(`Updated event "${updated.name}".`);
      } else {
        const created = await adminApi.createEvent({
          name: evName.trim(),
          code: evCode.trim().toUpperCase(),
          venue: evVenue.trim(),
          description: evDesc.trim(),
          startTime: new Date(evStart).toISOString(),
          endTime: new Date(evEnd).toISOString(),
          active: true,
        });
        setEvents((prev) => [created, ...prev]);
        setFeedback(`Created active event "${created.name}".`);
      }
      resetEventForm();
      await refreshCampusConfig();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to save event.');
    } finally {
      setSavingEvent(false);
    }
  };

  const handleToggleEvent = async (ev: PlatformEvent) => {
    setError(null);
    setFeedback(null);
    try {
      const updated = await adminApi.toggleEventStatus(ev._id, !ev.active);
      setEvents((prev) => prev.map((item) => (item._id === updated._id ? updated : item)));
      setFeedback(`Event "${updated.name}" is now ${updated.active ? 'ACTIVE' : 'INACTIVE'}.`);
      await refreshCampusConfig();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to update event status.');
    }
  };

  const handleLoadEventActivity = async (ev: PlatformEvent) => {
    setLoadingActivity(true);
    setError(null);
    try {
      const data = await adminApi.getEventActivity(ev._id);
      setSelectedActivity(data);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to fetch event activity.');
    } finally {
      setLoadingActivity(false);
    }
  };

  const startEditEvent = (ev: PlatformEvent) => {
    setEditingEventId(ev._id);
    setEvName(ev.name);
    setEvCode(ev.code);
    setEvVenue(ev.venue);
    setEvDesc(ev.description || '');
    setEvStart(ev.startTime.slice(0, 16));
    setEvEnd(ev.endTime.slice(0, 16));
  };

  const resetLocForm = () => {
    setEditingLocId(null);
    setLocName('');
    setLocZone('');
    setLocBuilding('');
    setLocInstructions('');
    setLocEventId('');
    setLocIsHandoff(true);
  };

  const handleSaveLocation = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (!locName.trim() || !locZone.trim()) {
      setError('Location name and zone code are required.');
      return;
    }

    setSavingLoc(true);
    try {
      if (editingLocId) {
        const updated = await adminApi.updateLocation(editingLocId, {
          name: locName.trim(),
          zoneCode: locZone.trim().toUpperCase(),
          building: locBuilding.trim(),
          instructions: locInstructions.trim(),
          isSafeHandoffDesk: locIsHandoff,
          eventId: locEventId || null,
        });
        setLocations((prev) => prev.map((l) => (l._id === updated._id ? updated : l)));
        setFeedback(`Updated location "${updated.name}".`);
      } else {
        const created = await adminApi.createLocation({
          name: locName.trim(),
          zoneCode: locZone.trim().toUpperCase(),
          building: locBuilding.trim(),
          instructions: locInstructions.trim(),
          isSafeHandoffDesk: locIsHandoff,
          active: true,
          eventId: locEventId || null,
        });
        setLocations((prev) => [created, ...prev]);
        setFeedback(`Added location "${created.name}".`);
      }
      resetLocForm();
      await refreshCampusConfig();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to save location.');
    } finally {
      setSavingLoc(false);
    }
  };

  const handleToggleLocationActive = async (loc: SafeHandoffLocation) => {
    try {
      const updated = await adminApi.updateLocation(loc._id, { active: !loc.active });
      setLocations((prev) => prev.map((l) => (l._id === updated._id ? updated : l)));
      await refreshCampusConfig();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to toggle location.');
    }
  };

  const handleDeleteLocation = async (id: string) => {
    try {
      await adminApi.deleteLocation(id);
      setLocations((prev) => prev.filter((l) => l._id !== id));
      await refreshCampusConfig();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to delete location.');
    }
  };

  return (
    <AppLayout
      title="Events, Safe Handoff Desks & Campus Config"
      subtitle="Manage multiple simultaneous events, configurable safe handoff locations, and college deployment settings"
    >
      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Loading events and locations…
        </div>
      )}

      {/* Multi-College Campus Deployment Info */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <Building2 className="h-4.5 w-4.5 text-indigo-700" />
          <h2 className="text-sm font-bold text-slate-900">Configured Campus Deployments</h2>
        </div>
        <div className="flex flex-wrap gap-3">
          {campuses.length === 0 ? (
            <StatusBadge label="Active Default: NIAT (Configurable via campuses table & env)" tone="indigo" />
          ) : (
            campuses.map((c) => (
              <div key={c.code} className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                <span className="font-bold text-slate-900">{c.name}</span>{' '}
                <span className="font-mono text-[11px] text-slate-500">({c.code})</span>
                {c.isDefault && <StatusBadge label="Default" tone="emerald" className="ml-2" />}
              </div>
            ))
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Events Manager */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <CalendarPlus className="h-4.5 w-4.5 text-indigo-700" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {editingEventId ? 'Edit Event' : 'Create Event'}
              </h2>
              <p className="text-xs text-slate-500">
                Support multiple simultaneous campus events without code changes
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveEvent} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="ev-name" label="Event name" required>
                <input
                  id="ev-name"
                  type="text"
                  placeholder="Enter event name"
                  value={evName}
                  onChange={(e) => setEvName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField id="ev-code" label="Short code" required>
                <input
                  id="ev-code"
                  type="text"
                  placeholder="e.g., EVT-01"
                  value={evCode}
                  onChange={(e) => setEvCode(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>

            <FormField id="ev-venue" label="Venue" required>
              <input
                id="ev-venue"
                type="text"
                placeholder="e.g., Main Auditorium"
                value={evVenue}
                onChange={(e) => setEvVenue(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="ev-start" label="Start date & time" required>
                <input
                  id="ev-start"
                  type="datetime-local"
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField id="ev-end" label="End date & time" required>
                <input
                  id="ev-end"
                  type="datetime-local"
                  value={evEnd}
                  onChange={(e) => setEvEnd(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>

            <FormField id="ev-desc" label="Description (optional)">
              <input
                id="ev-desc"
                type="text"
                placeholder="Brief details for reporters"
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-1">
              {editingEventId && (
                <button
                  type="button"
                  onClick={resetEventForm}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={savingEvent}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60 cursor-pointer"
              >
                {savingEvent && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editingEventId ? 'Save Event Changes' : 'Create Event'}
              </button>
            </div>
          </form>

          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Configured Events ({events.length})
            </h3>
            {events.length === 0 ? (
              <EmptyState
                icon={CalendarPlus}
                title="No events configured yet"
                description="Create events above. Campus-wide reports always remain available even when zero events are active."
              />
            ) : (
              <ul className="space-y-2">
                {events.map((ev) => (
                  <li key={ev._id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">{ev.name}</span>
                        <StatusBadge
                          label={ev.active ? 'Active' : 'Inactive'}
                          tone={ev.active ? 'emerald' : 'neutral'}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {ev.code} • {ev.venue}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleLoadEventActivity(ev)}
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                      >
                        Activity
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditEvent(ev)}
                        aria-label={`Edit ${ev.name}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleEvent(ev)}
                        aria-label={ev.active ? `Deactivate ${ev.name}` : `Activate ${ev.name}`}
                        className="rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Power className="h-3.5 w-3.5" />
                        {ev.active ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {(loadingActivity || selectedActivity) && (
            <div className="border-t border-slate-100 pt-4 space-y-2">
              {loadingActivity ? (
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-700" />
                  Loading event activity…
                </div>
              ) : (
                selectedActivity && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        Event Activity: {selectedActivity.event.name} ({selectedActivity.event.code})
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedActivity(null)}
                        className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="rounded-lg bg-white p-2 border border-indigo-100">
                        <span className="text-[10px] text-slate-500">Lost</span>
                        <p className="font-bold text-slate-900">{selectedActivity.summary.lostCount}</p>
                      </div>
                      <div className="rounded-lg bg-white p-2 border border-indigo-100">
                        <span className="text-[10px] text-slate-500">Found</span>
                        <p className="font-bold text-slate-900">{selectedActivity.summary.foundCount}</p>
                      </div>
                      <div className="rounded-lg bg-white p-2 border border-indigo-100">
                        <span className="text-[10px] text-slate-500">Matches</span>
                        <p className="font-bold text-slate-900">{selectedActivity.summary.matchCount}</p>
                      </div>
                      <div className="rounded-lg bg-white p-2 border border-indigo-100">
                        <span className="text-[10px] text-slate-500">Verified</span>
                        <p className="font-bold text-emerald-700">
                          {selectedActivity.summary.verifiedMatchCount}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </section>

        {/* Safe Handoff Locations Manager */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <MapPinPlus className="h-4.5 w-4.5 text-teal-700" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {editingLocId ? 'Edit Safe Handoff Location' : 'Add Safe Handoff / Campus Location'}
              </h2>
              <p className="text-xs text-slate-500">
                Configure campus security desks and event drop-off counters
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <p className="text-[11px] font-medium text-slate-600">
              Optional Quick-Fill Templates (not officially approved until you submit &amp; save below):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_DESK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.zoneCode}
                  type="button"
                  onClick={() => {
                    setEditingLocId(null);
                    setLocName(tpl.name);
                    setLocZone(tpl.zoneCode);
                    setLocBuilding(tpl.building);
                    setLocIsHandoff(true);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:border-indigo-300 cursor-pointer"
                >
                  + Prefill {tpl.name}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSaveLocation} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="loc-name" label="Location / desk name" required>
                <input
                  id="loc-name"
                  type="text"
                  placeholder="e.g., Central Reception Desk"
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField id="loc-zone" label="Zone code" required>
                <input
                  id="loc-zone"
                  type="text"
                  placeholder="e.g., ADMIN-BLOCK"
                  value={locZone}
                  onChange={(e) => setLocZone(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="loc-building" label="Building / floor">
                <input
                  id="loc-building"
                  type="text"
                  placeholder="e.g., Ground Floor"
                  value={locBuilding}
                  onChange={(e) => setLocBuilding(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
              <FormField id="loc-event" label="Scope (optional event)">
                <select
                  id="loc-event"
                  value={locEventId}
                  onChange={(e) => setLocEventId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Campus-Wide Safe Location</option>
                  {events.map((ev) => (
                    <option key={ev._id} value={ev._id}>
                      Event: {ev.name}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <FormField id="loc-inst" label="Handoff instructions">
              <input
                id="loc-inst"
                type="text"
                placeholder="e.g., Present student ID and FINDORA handoff code"
                value={locInstructions}
                onChange={(e) => setLocInstructions(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={locIsHandoff}
                onChange={(e) => setLocIsHandoff(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700"
              />
              Mark as an approved Safe Handoff Desk for Recovery Agent
            </label>

            <div className="flex justify-end gap-2 pt-1">
              {editingLocId && (
                <button
                  type="button"
                  onClick={resetLocForm}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={savingLoc}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {savingLoc && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editingLocId ? 'Save Location' : 'Add Location'}
              </button>
            </div>
          </form>

          <div className="border-t border-slate-100 pt-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Configured Locations ({locations.length})
            </h3>
            {locations.length === 0 ? (
              <EmptyState
                icon={MapPinPlus}
                title="No locations configured yet"
                description="Add campus security desks or event helpdesks so Recovery & Found Reports suggest real verified drop-off locations."
              />
            ) : (
              <ul className="space-y-2">
                {locations.map((loc) => (
                  <li key={loc._id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate">{loc.name}</span>
                        {loc.isSafeHandoffDesk && <StatusBadge label="Safe Desk" tone="teal" />}
                        <StatusBadge
                          label={loc.active ? 'Active' : 'Inactive'}
                          tone={loc.active ? 'emerald' : 'neutral'}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {loc.zoneCode} {loc.building ? `• ${loc.building}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingLocId(loc._id);
                          setLocName(loc.name);
                          setLocZone(loc.zoneCode);
                          setLocBuilding(loc.building || '');
                          setLocInstructions(loc.instructions || '');
                          setLocIsHandoff(Boolean(loc.isSafeHandoffDesk));
                          setLocEventId(loc.eventId || '');
                        }}
                        aria-label={`Edit ${loc.name}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleLocationActive(loc)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {loc.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteLocation(loc._id)}
                        aria-label={`Delete ${loc.name}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
