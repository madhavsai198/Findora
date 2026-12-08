import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Lock, MapPin, Calendar, Loader2, Package, Pencil, CheckCircle2 } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import { FormField, INPUT_CLASS } from '../components/FormField';
import { itemsApi, reportsApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';
import type { ItemReport, RegisteredItem } from '../types/findora';

export function ItemDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const kind = searchParams.get('kind');
  const { backendStatus, user } = useAuth();

  const [report, setReport] = useState<ItemReport | null>(null);
  const [belonging, setBelonging] = useState<RegisteredItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editColor, setEditColor] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editFeatures, setEditFeatures] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!id || backendStatus !== 'online') {
      setReport(null);
      setBelonging(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const fetchDetail = async () => {
      if (kind === 'belonging') {
        const b = await itemsApi.getRegisteredById(id);
        if (!cancelled) setBelonging(b);
      } else if (kind === 'lost') {
        const r = await reportsApi.getLostReportById(id);
        if (!cancelled) setReport(r);
      } else if (kind === 'found') {
        const r = await reportsApi.getFoundReportById(id);
        if (!cancelled) setReport(r);
      } else {
        try {
          const r = await reportsApi.getReportById(id);
          if (!cancelled) setReport(r);
        } catch {
          const b = await itemsApi.getRegisteredById(id);
          if (!cancelled) setBelonging(b);
        }
      }
    };

    fetchDetail()
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiRequestError ? err.message : 'Could not load item details.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, kind, backendStatus]);

  const activeItem = report || belonging;
  const isOwnerOrReporter =
    Boolean(user && activeItem) &&
    ((report && report.reporterId === user?.id) ||
      (belonging && belonging.ownerId === user?.id) ||
      user?.role === 'ADMIN');

  const openEditForm = () => {
    if (!report) return;
    setEditTitle(report.title || '');
    setEditDescription(report.description || '');
    setEditBrand(report.brand || '');
    setEditColor(report.primaryColor || '');
    setEditLocation(report.location?.label || '');
    setEditFeatures(report.distinctiveFeatures || '');
    setSaveMessage(null);
    setEditing(true);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!report) return;
    setSaving(true);
    setError(null);
    try {
      const payload =
        report.reportType === 'LOST'
          ? {
              title: editTitle.trim(),
              description: editDescription.trim(),
              brand: editBrand.trim(),
              primaryColor: editColor.trim(),
              lastSeenLocation: editLocation.trim(),
              distinctiveFeatures: editFeatures.trim(),
            }
          : {
              title: editTitle.trim(),
              description: editDescription.trim(),
              brand: editBrand.trim(),
              primaryColor: editColor.trim(),
              foundLocation: editLocation.trim(),
              additionalObservations: editFeatures.trim(),
            };

      const updated =
        report.reportType === 'LOST'
          ? await reportsApi.updateLostReport(report._id, payload)
          : await reportsApi.updateFoundReport(report._id, payload);
      setReport(updated);
      setEditing(false);
      setSaveMessage('Report details updated successfully.');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Failed to update report.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout
      title="Item Details"
      subtitle={id ? `Reference ID: ${id}` : 'Inspect report metadata and verification boundaries'}
      actions={
        <Link
          to="/my-reports"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Reports
        </Link>
      }
    >
      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
          Loading item details…
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {saveMessage && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {saveMessage}
        </div>
      )}

      {!loading && !activeItem ? (
        <EmptyState
          icon={Package}
          title="Item record unavailable"
          description="Item details are fetched from Supabase via authenticated endpoints. Private ownership proof answers are strictly protected."
          actionLabel="Go to My Reports"
          actionTo="/my-reports"
          secondaryLabel="Open Match Investigation"
          secondaryTo="/investigations"
        />
      ) : (
        activeItem && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={report ? report.reportType : 'REGISTERED VAULT'}
                    tone={report ? (report.reportType === 'LOST' ? 'amber' : 'teal') : 'sky'}
                  />
                  <StatusBadge label={activeItem.status} tone="indigo" />
                  {activeItem.eventSummary && (
                    <StatusBadge label={`Event: ${activeItem.eventSummary.code}`} tone="neutral" />
                  )}
                </div>
                <h2 className="mt-2 text-xl font-bold text-slate-900">{activeItem.title}</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Category: {activeItem.category}
                  {activeItem.brand ? ` • Brand: ${activeItem.brand}` : ''}
                  {activeItem.primaryColor ? ` • Color: ${activeItem.primaryColor}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {report && isOwnerOrReporter && !editing && (
                  <button
                    type="button"
                    onClick={openEditForm}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Report
                  </button>
                )}
                <Link
                  to="/investigations"
                  className="rounded-xl bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800"
                >
                  View Match Investigation
                </Link>
              </div>
            </div>

            {editing && report && (
              <form
                onSubmit={handleSaveEdit}
                className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 space-y-4"
              >
                <h3 className="text-sm font-bold text-slate-900">Edit Report Details</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="edit-title" label="Item title" required>
                    <input
                      id="edit-title"
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className={INPUT_CLASS}
                      required
                    />
                  </FormField>
                  <FormField id="edit-location" label="Location" required>
                    <input
                      id="edit-location"
                      type="text"
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      className={INPUT_CLASS}
                      required
                    />
                  </FormField>
                  <FormField id="edit-brand" label="Brand">
                    <input
                      id="edit-brand"
                      type="text"
                      value={editBrand}
                      onChange={(e) => setEditBrand(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                  <FormField id="edit-color" label="Primary color">
                    <input
                      id="edit-color"
                      type="text"
                      value={editColor}
                      onChange={(e) => setEditColor(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </FormField>
                </div>
                <FormField id="edit-description" label="Description" required>
                  <textarea
                    id="edit-description"
                    rows={3}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className={INPUT_CLASS}
                    required
                  />
                </FormField>
                <FormField id="edit-features" label="Distinctive features">
                  <input
                    id="edit-features"
                    type="text"
                    value={editFeatures}
                    onChange={(e) => setEditFeatures(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </FormField>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="btn-secondary px-3.5 py-2 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-primary px-4 py-2 text-xs"
                  >
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Description
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">{activeItem.description}</p>
                </div>

                {activeItem.distinctiveFeatures && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Distinctive Features
                    </h3>
                    <p className="mt-1 text-sm text-slate-700">{activeItem.distinctiveFeatures}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <span className="flex items-center gap-1 text-slate-500">
                      <MapPin className="h-3.5 w-3.5" /> Location
                    </span>
                    <p className="mt-1 font-semibold text-slate-900">
                      {report ? report.location.label : belonging?.campusLocation || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <span className="flex items-center gap-1 text-slate-500">
                      <Calendar className="h-3.5 w-3.5" /> Timestamp
                    </span>
                    <p className="mt-1 font-semibold text-slate-900">
                      {new Date(report ? report.eventTimeStart : activeItem.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                {activeItem.images.length > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    {activeItem.images.map((img, i) => (
                      <div key={img.publicId || i} className="aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                        <img src={img.url} alt={`${activeItem.title} photo ${i + 1}`} className="h-full w-full object-cover" />
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                  <div>
                    <p className="font-semibold">Private Ownership Proof Protected</p>
                    <p className="mt-0.5 text-teal-800">
                      Serial hashes, hidden sticker notes, and finder-only interior clues are never exposed publicly.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      )}
    </AppLayout>
  );
}
