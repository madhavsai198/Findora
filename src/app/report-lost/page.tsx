'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { FormField, INPUT_CLASS } from '@/components/FormField';
import { ImageUploader, type SelectedImageFile } from '@/components/ImageUploader';
import { ApiRequestError, itemsApi, reportsApi } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { ITEM_CATEGORY_OPTIONS, type ItemCategory, type RegisteredItem } from '@/types/findora';

export default function ReportLostPage() {
  return (
    <ProtectedRoute>
      <ReportLostContent />
    </ProtectedRoute>
  );
}

function ReportLostContent() {
  const router = useRouter();
  const { activeEvents } = useAuth();

  const [belongings, setBelongings] = useState<RegisteredItem[]>([]);
  const [selectedBelongingId, setSelectedBelongingId] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory>('ELECTRONICS');
  const [brand, setBrand] = useState('');
  const [primaryColor, setPrimaryColor] = useState('');
  const [lastSeenLocation, setLastSeenLocation] = useState('');
  const [campusZone, setCampusZone] = useState('');
  const [eventId, setEventId] = useState('');
  const [eventTimeStart, setEventTimeStart] = useState(
    () => new Date(Date.now() - 3600000).toISOString().slice(0, 16)
  );
  const [description, setDescription] = useState('');
  const [distinctiveFeatures, setDistinctiveFeatures] = useState('');
  const [privateProofNote, setPrivateProofNote] = useState('');
  const [images, setImages] = useState<SelectedImageFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  useEffect(() => {
    itemsApi
      .listRegistered()
      .then(setBelongings)
      .catch(() => {});
  }, []);

  const handleSelectBelonging = (id: string) => {
    setSelectedBelongingId(id);
    const match = belongings.find((b) => b._id === id);
    if (match) {
      setTitle(match.title);
      setCategory(match.category);
      setBrand(match.brand || '');
      setPrimaryColor(match.primaryColor || '');
      setLastSeenLocation(match.campusLocation || '');
      setDescription(match.description);
      setDistinctiveFeatures(match.distinctiveFeatures || '');
      setEventId(match.eventId || '');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResultMsg(null);

    if (title.trim().length < 3 || description.trim().length < 10 || !lastSeenLocation.trim()) {
      setError('Please provide item title, last-seen location, and a 10+ character description.');
      return;
    }

    const fd = new FormData();
    if (selectedBelongingId) fd.append('belongingId', selectedBelongingId);
    fd.append('title', title.trim());
    fd.append('category', category);
    fd.append('brand', brand.trim());
    fd.append('primaryColor', primaryColor.trim() || 'Unspecified');
    fd.append('lastSeenLocation', lastSeenLocation.trim());
    fd.append('campusZone', campusZone.trim());
    if (eventId) fd.append('eventId', eventId);
    fd.append('eventTimeStart', new Date(eventTimeStart).toISOString());
    fd.append('description', description.trim());
    fd.append(
      'distinctiveFeatures',
      distinctiveFeatures.trim() || 'Personal identifying characteristics provided privately'
    );
    if (privateProofNote.trim()) fd.append('privateProofNote', privateProofNote.trim());
    images.forEach((img) => fd.append('images', img.file));

    setSubmitting(true);
    try {
      const res = await reportsApi.createLostReport(fd);
      setResultMsg(
        `Lost report created (${res.aiStatus}). ${res.matchedCount || 0} candidate match(es) detected. Redirecting...`
      );
      setTimeout(() => router.push('/investigations'), 1200);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to submit lost report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout
      title="Report a Lost Item"
      subtitle="Submit a lost item report and automatically trigger AI matching against found intake."
    >
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        {error && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {resultMsg && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{resultMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {belongings.length > 0 && (
            <FormField label="Prefill from Belongings Vault (Optional)" htmlFor="lost-belonging">
              <select
                id="lost-belonging"
                className={INPUT_CLASS}
                value={selectedBelongingId}
                onChange={(e) => handleSelectBelonging(e.target.value)}
              >
                <option value="">-- Enter item details manually --</option>
                {belongings.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.title} ({b.category})
                  </option>
                ))}
              </select>
            </FormField>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Item Title" htmlFor="lost-title" required>
              <input
                id="lost-title"
                className={INPUT_CLASS}
                placeholder="Sony WH-1000XM5 Headphones"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </FormField>

            <FormField label="Category" htmlFor="lost-cat" required>
              <select
                id="lost-cat"
                className={INPUT_CLASS}
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
              >
                {ITEM_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Brand" htmlFor="lost-brand">
              <input
                id="lost-brand"
                className={INPUT_CLASS}
                placeholder="Sony / Apple / Dell"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </FormField>

            <FormField label="Primary Color" htmlFor="lost-color" required>
              <input
                id="lost-color"
                className={INPUT_CLASS}
                placeholder="Black / Silver"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
              />
            </FormField>

            <FormField label="Last-Seen Location" htmlFor="lost-loc" required>
              <input
                id="lost-loc"
                className={INPUT_CLASS}
                placeholder="Central Library 2nd Floor"
                value={lastSeenLocation}
                onChange={(e) => setLastSeenLocation(e.target.value)}
              />
            </FormField>

            <FormField label="Campus Zone Code (Optional)" htmlFor="lost-zone">
              <input
                id="lost-zone"
                className={INPUT_CLASS}
                placeholder="LIB / BLOCK-A / AUDI"
                value={campusZone}
                onChange={(e) => setCampusZone(e.target.value)}
              />
            </FormField>

            <FormField label="Approximate Lost Date & Time" htmlFor="lost-time" required>
              <input
                id="lost-time"
                type="datetime-local"
                className={INPUT_CLASS}
                value={eventTimeStart}
                onChange={(e) => setEventTimeStart(e.target.value)}
              />
            </FormField>

            <FormField label="Campus / Event Scope" htmlFor="lost-event">
              <select
                id="lost-event"
                className={INPUT_CLASS}
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
              >
                <option value="">Campus-Wide</option>
                {activeEvents.map((ev) => (
                  <option key={ev._id} value={ev._id}>
                    {ev.name} ({ev.code})
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="Description" htmlFor="lost-desc" required>
            <textarea
              id="lost-desc"
              rows={3}
              className={INPUT_CLASS}
              placeholder="Include carry case, attachments, stickers, or where you sat..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormField>

          <FormField label="Distinctive Features" htmlFor="lost-features" required>
            <input
              id="lost-features"
              className={INPUT_CLASS}
              placeholder="Scuff mark on right earcup, orange cable inside case"
              value={distinctiveFeatures}
              onChange={(e) => setDistinctiveFeatures(e.target.value)}
            />
          </FormField>

          <FormField
            label="Private Ownership Proof Note"
            htmlFor="lost-proof"
            hint="Optional hidden clue verified only against finder proof during claim checks"
          >
            <input
              id="lost-proof"
              className={INPUT_CLASS}
              placeholder="Exact contents or engraving only you would know"
              value={privateProofNote}
              onChange={(e) => setPrivateProofNote(e.target.value)}
            />
          </FormField>

          <ImageUploader
            label="Reference Photo (Optional)"
            files={images}
            onChange={setImages}
          />

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button type="submit" disabled={submitting} className="btn-primary text-sm">
              <Sparkles className="h-4 w-4" />
              {submitting ? 'Submitting & Analyzing...' : 'Submit Lost Report & Run AI Match'}
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
