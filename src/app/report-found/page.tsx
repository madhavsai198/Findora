'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Lock, Sparkles } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { FormField, INPUT_CLASS } from '@/components/FormField';
import { ImageUploader, type SelectedImageFile } from '@/components/ImageUploader';
import { ApiRequestError, reportsApi } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { ITEM_CATEGORY_OPTIONS, type CustodyType, type ItemCategory } from '@/types/findora';

export default function ReportFoundPage() {
  return (
    <ProtectedRoute>
      <ReportFoundContent />
    </ProtectedRoute>
  );
}

function ReportFoundContent() {
  const router = useRouter();
  const { activeEvents, safeHandoffLocations } = useAuth();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory>('ELECTRONICS');
  const [brand, setBrand] = useState('');
  const [primaryColor, setPrimaryColor] = useState('');
  const [foundLocation, setFoundLocation] = useState('');
  const [campusZone, setCampusZone] = useState('');
  const [eventId, setEventId] = useState('');
  const [eventTimeStart, setEventTimeStart] = useState(() => new Date().toISOString().slice(0, 16));
  const [custodyType, setCustodyType] = useState<CustodyType>('WITH_FINDER');
  const [custodyLocation, setCustodyLocation] = useState('');
  const [description, setDescription] = useState('');
  const [additionalObservations, setAdditionalObservations] = useState('');
  const [finderPrivateClue, setFinderPrivateClue] = useState('');
  const [images, setImages] = useState<SelectedImageFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResultMsg(null);

    if (title.trim().length < 3 || description.trim().length < 10 || !foundLocation.trim()) {
      setError('Provide item label, found location, and at least 10 characters of description.');
      return;
    }

    const fd = new FormData();
    fd.append('title', title.trim());
    fd.append('category', category);
    fd.append('brand', brand.trim());
    fd.append('primaryColor', primaryColor.trim());
    fd.append('foundLocation', foundLocation.trim());
    fd.append('campusZone', campusZone.trim());
    if (eventId) fd.append('eventId', eventId);
    fd.append('eventTimeStart', new Date(eventTimeStart).toISOString());
    fd.append('custodyType', custodyType);
    fd.append('custodyLocation', custodyLocation.trim());
    fd.append('description', description.trim());
    if (additionalObservations.trim()) {
      fd.append('additionalObservations', additionalObservations.trim());
    }
    if (finderPrivateClue.trim()) fd.append('finderPrivateClue', finderPrivateClue.trim());
    images.forEach((img) => fd.append('images', img.file));

    setSubmitting(true);
    try {
      const res = await reportsApi.createFoundReport(fd);
      setResultMsg(
        `Found report submitted (${res.aiStatus}). ${res.matchedCount || 0} candidate match(es) linked. Redirecting...`
      );
      setTimeout(() => router.push('/my-reports'), 1200);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to submit found report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout
      title="Report a Found Item"
      subtitle="Log discovered belongings and protect genuine owners with a hidden verification clue."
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Found Item Label" htmlFor="found-title" required>
              <input
                id="found-title"
                className={INPUT_CLASS}
                placeholder="Black Wireless Headphones"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </FormField>

            <FormField label="Category" htmlFor="found-cat" required>
              <select
                id="found-cat"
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

            <FormField label="Visible Brand (If Known)" htmlFor="found-brand">
              <input
                id="found-brand"
                className={INPUT_CLASS}
                placeholder="Sony / HP / Unbranded"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </FormField>

            <FormField label="Primary Color" htmlFor="found-color">
              <input
                id="found-color"
                className={INPUT_CLASS}
                placeholder="Black / Silver"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
              />
            </FormField>

            <FormField label="Where Was It Found?" htmlFor="found-loc" required>
              <input
                id="found-loc"
                className={INPUT_CLASS}
                placeholder="Auditorium Row D / Library Reading Desk"
                value={foundLocation}
                onChange={(e) => setFoundLocation(e.target.value)}
              />
            </FormField>

            <FormField label="Zone Code (Optional)" htmlFor="found-zone">
              <input
                id="found-zone"
                className={INPUT_CLASS}
                placeholder="LIB / AUDI"
                value={campusZone}
                onChange={(e) => setCampusZone(e.target.value)}
              />
            </FormField>

            <FormField label="Found Date & Time" htmlFor="found-time" required>
              <input
                id="found-time"
                type="datetime-local"
                className={INPUT_CLASS}
                value={eventTimeStart}
                onChange={(e) => setEventTimeStart(e.target.value)}
              />
            </FormField>

            <FormField label="Campus / Event Scope" htmlFor="found-event">
              <select
                id="found-event"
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

            <FormField label="Current Item Custody" htmlFor="found-custody" required>
              <select
                id="found-custody"
                className={INPUT_CLASS}
                value={custodyType}
                onChange={(e) => setCustodyType(e.target.value as CustodyType)}
              >
                <option value="WITH_FINDER">Safely kept with finder</option>
                <option value="CAMPUS_SECURITY">Handed to Campus Security Desk</option>
                <option value="HELP_DESK">Handed to Event / Campus Help Desk</option>
              </select>
            </FormField>

            <FormField
              label="Custody Desk / Room"
              htmlFor="found-custody-loc"
              hint={
                safeHandoffLocations.length > 0
                  ? `Suggested: ${safeHandoffLocations[0].name}`
                  : undefined
              }
            >
              <input
                id="found-custody-loc"
                className={INPUT_CLASS}
                placeholder="Main Gate Security Desk"
                value={custodyLocation}
                onChange={(e) => setCustodyLocation(e.target.value)}
              />
            </FormField>
          </div>

          <FormField label="Public Description" htmlFor="found-desc" required>
            <textarea
              id="found-desc"
              rows={3}
              className={INPUT_CLASS}
              placeholder="Describe general appearance without revealing secret proof details..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormField>

          <FormField label="Additional Observations" htmlFor="found-obs">
            <input
              id="found-obs"
              className={INPUT_CLASS}
              placeholder="Condition notes or accessories found alongside"
              value={additionalObservations}
              onChange={(e) => setAdditionalObservations(e.target.value)}
            />
          </FormField>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
            <FormField
              label="Finder Private Verification Clue (Hidden from Public Browse)"
              htmlFor="found-clue"
              hint="Describe a detail inside a pocket, keychain text, lockscreen photo, or tiny sticker only the real owner knows."
            >
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-amber-700" />
                <input
                  id="found-clue"
                  className={`${INPUT_CLASS} pl-10`}
                  placeholder="Has 'M.S.' initials inside zip pocket + orange lanyard"
                  value={finderPrivateClue}
                  onChange={(e) => setFinderPrivateClue(e.target.value)}
                />
              </div>
            </FormField>
          </div>

          <ImageUploader
            label="Upload Found Item Photographs (Optional)"
            helperText="Avoid photographing full student ID numbers or bank cards clearly if avoidable."
            files={images}
            onChange={setImages}
          />

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button type="submit" disabled={submitting} className="btn-primary text-sm">
              <Sparkles className="h-4 w-4" />
              {submitting ? 'Submitting Found Intake...' : 'Submit Found Report'}
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
