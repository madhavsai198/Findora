'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Calendar, MapPin, PlusCircle, Trash2 } from 'lucide-react';
import { AdminRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { FormField, INPUT_CLASS } from '@/components/FormField';
import { StatusBadge } from '@/components/StatusBadge';
import { adminApi } from '@/api';
import { useAuth } from '@/context/AuthContext';
import type { CampusInfo, PlatformEvent, SafeHandoffLocation } from '@/types/findora';

export default function AdminEventsLocationsPage() {
  return (
    <AdminRoute>
      <AdminEventsLocationsContent />
    </AdminRoute>
  );
}

function AdminEventsLocationsContent() {
  const { refreshCampusConfig } = useAuth();
  const [events, setEvents] = useState<PlatformEvent[]>([]);
  const [locations, setLocations] = useState<SafeHandoffLocation[]>([]);
  const [campuses, setCampuses] = useState<CampusInfo[]>([]);

  const [evName, setEvName] = useState('');
  const [evCode, setEvCode] = useState('');
  const [evVenue, setEvVenue] = useState('');

  const [locName, setLocName] = useState('');
  const [locZone, setLocZone] = useState('');
  const [locBuilding, setLocBuilding] = useState('');

  const loadAll = async () => {
    const [evRes, locRes, camRes] = await Promise.all([
      adminApi.listEvents(),
      adminApi.listLocations(),
      adminApi.listCampuses(),
    ]);
    setEvents(evRes);
    setLocations(locRes);
    setCampuses(camRes);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!evName.trim() || !evCode.trim() || !evVenue.trim()) return;
    await adminApi.createEvent({
      name: evName.trim(),
      code: evCode.trim(),
      venue: evVenue.trim(),
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 86400000 * 3).toISOString(),
      active: true,
    });
    setEvName('');
    setEvCode('');
    setEvVenue('');
    await loadAll();
    await refreshCampusConfig();
  };

  const handleToggleEvent = async (ev: PlatformEvent) => {
    await adminApi.toggleEventStatus(ev._id, !ev.active);
    await loadAll();
    await refreshCampusConfig();
  };

  const handleCreateLocation = async (e: FormEvent) => {
    e.preventDefault();
    if (!locName.trim() || !locZone.trim()) return;
    await adminApi.createLocation({
      name: locName.trim(),
      zoneCode: locZone.trim(),
      building: locBuilding.trim() || 'Campus Core',
      isSafeHandoffDesk: true,
      active: true,
    });
    setLocName('');
    setLocZone('');
    setLocBuilding('');
    await loadAll();
    await refreshCampusConfig();
  };

  const handleDeleteLocation = async (id: string) => {
    await adminApi.deleteLocation(id);
    await loadAll();
    await refreshCampusConfig();
  };

  return (
    <AppLayout
      title="Campus Events & Safe Handoff Desks"
      subtitle="Manage dynamic campus events, zones, and safe handoff desks without redeploys."
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        {/* Events */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Calendar className="h-5 w-5 text-indigo-600" />
            Campus Events ({events.length})
          </div>

          <form onSubmit={handleCreateEvent} className="space-y-3 rounded-xl bg-slate-50 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Event Name" htmlFor="ev-name" required>
                <input
                  id="ev-name"
                  className={INPUT_CLASS}
                  placeholder="Hackathon Sprint"
                  value={evName}
                  onChange={(e) => setEvName(e.target.value)}
                />
              </FormField>
              <FormField label="Event Code" htmlFor="ev-code" required>
                <input
                  id="ev-code"
                  className={INPUT_CLASS}
                  placeholder="HACK26"
                  value={evCode}
                  onChange={(e) => setEvCode(e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Venue" htmlFor="ev-venue" required>
              <input
                id="ev-venue"
                className={INPUT_CLASS}
                placeholder="Main Auditorium & Labs"
                value={evVenue}
                onChange={(e) => setEvVenue(e.target.value)}
              />
            </FormField>
            <button type="submit" className="btn-primary text-xs">
              <PlusCircle className="h-3.5 w-3.5" />
              Create Event
            </button>
          </form>

          <div className="space-y-2.5">
            {events.map((ev) => (
              <div
                key={ev._id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3.5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-600">{ev.code}</span>
                    <StatusBadge
                      label={ev.active ? 'ACTIVE' : 'INACTIVE'}
                      tone={ev.active ? 'emerald' : 'neutral'}
                    />
                  </div>
                  <p className="mt-1 text-sm font-bold text-slate-900">{ev.name}</p>
                  <p className="text-xs text-slate-500">{ev.venue}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleEvent(ev)}
                  className="btn-secondary text-xs"
                >
                  {ev.active ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Safe Handoff Locations */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <MapPin className="h-5 w-5 text-indigo-600" />
            Safe Handoff Desks &amp; Zones ({locations.length})
          </div>

          <form onSubmit={handleCreateLocation} className="space-y-3 rounded-xl bg-slate-50 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Location Name" htmlFor="loc-name" required>
                <input
                  id="loc-name"
                  className={INPUT_CLASS}
                  placeholder="Main Gate Security Desk"
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                />
              </FormField>
              <FormField label="Zone Code" htmlFor="loc-zone" required>
                <input
                  id="loc-zone"
                  className={INPUT_CLASS}
                  placeholder="SEC-MAIN"
                  value={locZone}
                  onChange={(e) => setLocZone(e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Building" htmlFor="loc-bld">
              <input
                id="loc-bld"
                className={INPUT_CLASS}
                placeholder="Admin Block Ground Floor"
                value={locBuilding}
                onChange={(e) => setLocBuilding(e.target.value)}
              />
            </FormField>
            <button type="submit" className="btn-primary text-xs">
              <PlusCircle className="h-3.5 w-3.5" />
              Add Safe Desk
            </button>
          </form>

          <div className="space-y-2.5">
            {locations.map((loc) => (
              <div
                key={loc._id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3.5"
              >
                <div>
                  <span className="font-mono text-xs font-bold text-indigo-600">
                    {loc.zoneCode}
                  </span>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">{loc.name}</p>
                  <p className="text-xs text-slate-500">{loc.building || 'Campus Zone'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteLocation(loc._id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Configured Campuses */}
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Building2 className="h-5 w-5 text-indigo-600" />
          Configured Campuses ({campuses.length})
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {campuses.map((cam) => (
            <div key={cam.code} className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-indigo-600">{cam.code}</span>
                {cam.isDefault && <StatusBadge label="Default" tone="emerald" />}
              </div>
              <p className="mt-1.5 text-sm font-bold text-slate-900">{cam.name}</p>
              <p className="text-xs text-slate-500">{cam.fullName}</p>
            </div>
          ))}
        </div>
      </section>
    </AppLayout>
  );
}
