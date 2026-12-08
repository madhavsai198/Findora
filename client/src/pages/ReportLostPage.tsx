import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { SearchX, Lock, Loader2, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { FormField, INPUT_CLASS } from '../components/FormField';
import { ImageUploader, type SelectedImageFile } from '../components/ImageUploader';
import { ITEM_CATEGORY_OPTIONS, type ItemCategory } from '../types/findora';
import { reportsApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';

export function ReportLostPage() {
  const { campus, activeEvents } = useAuth();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory | ''>('');
  const [eventId, setEventId] = useState('');
  const [brand, setBrand] = useState('');
  const [primaryColor, setPrimaryColor] = useState('');
  const [description, setDescription] = useState('');
  const [lastSeenLocation, setLastSeenLocation] = useState('');
  const [lostDateTime, setLostDateTime] = useState('');
  const [distinctiveFeatures, setDistinctiveFeatures] = useState('');
  const [privateProofNote, setPrivateProofNote] = useState('');
  const [images, setImages] = useState<SelectedImageFile[]>([]);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [investigationId, setInvestigationId] = useState<string | null>(null);

  const validate = () => {
    const next: Record<string, string> = {};
    if (title.trim().length < 3) next.title = 'Item name must be at least 3 characters.';
    if (!category) next.category = 'Please select an item category.';
    if (description.trim().length < 15) {
      next.description = 'Please describe the lost item in at least 15 characters.';
    }
    if (!primaryColor.trim()) next.primaryColor = 'Color is required to assist matching.';
    if (!lastSeenLocation.trim()) next.lastSeenLocation = 'Please enter the last-seen location.';
    if (!lostDateTime) next.lostDateTime = 'Please provide an approximate lost date and time.';
    if (!distinctiveFeatures.trim()) {
      next.distinctiveFeatures = 'Describe distinctive features or marks to narrow candidate matches.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitNotice(null);
    setInvestigationId(null);
    if (!validate()) return;

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('category', category);
    formData.append('brand', brand.trim());
    formData.append('primaryColor', primaryColor.trim());
    formData.append('description', description.trim());
    formData.append('lastSeenLocation', lastSeenLocation.trim());
    if (eventId) formData.append('eventId', eventId);
    formData.append('eventTimeStart', new Date(lostDateTime).toISOString());
    formData.append('distinctiveFeatures', distinctiveFeatures.trim());
    formData.append('privateProofNote', privateProofNote.trim());
    images.forEach((img) => formData.append('images', img.file));

    setSubmitting(true);
    setUploadProgress(images.length > 0 ? 5 : 0);
    try {
      const res = await reportsApi.createLostReport(formData, (pct) => setUploadProgress(pct));
      setInvestigationId(res.report._id);
      if (res.aiStatus === 'AI_RETRY_PENDING') {
        setSubmitNotice(
          `Lost report saved to Supabase. ${res.aiError || 'AI investigation can be retried from My Reports.'}`
        );
      } else {
        const matchNote =
          res.matchedCount && res.matchedCount > 0
            ? ` Found ${res.matchedCount} potential match(es) — open Match Investigation to verify.`
            : ' No immediate matches found; report remains open for future found items.';
        setSubmitNotice(
          `Lost report saved (${res.aiStatus}${res.degradedMode ? ', fallback mode' : ''}).${matchNote}`
        );
      }
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Failed to submit lost report.');
      }
    } finally {
      setSubmitting(false);
      setUploadProgress(0);
    }
  };

  return (
    <AppLayout
      title="Report a Lost Item"
      subtitle="Works even if you never pre-registered the item — AI will search existing and future found reports"
    >
      <div className="mx-auto max-w-3xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6 sm:p-8"
        >
          <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800 ring-1 ring-amber-200">
              <SearchX className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Lost Item Investigation Intake</h2>
              <p className="text-xs text-slate-500">
                Provide accurate last-seen context. Our Matching Agent also checks found reports logged before you noticed the loss.
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField id="lost-title" label="Item name" required error={errors.title}>
              <input
                id="lost-title"
                type="text"
                placeholder="e.g., Navy Herschel Backpack"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField id="lost-category" label="Category" required error={errors.category}>
              <select
                id="lost-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className={INPUT_CLASS}
              >
                <option value="">Select a category…</option>
                {ITEM_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="lost-brand" label="Brand" hint="Optional if unknown">
              <input
                id="lost-brand"
                type="text"
                placeholder="e.g., Herschel, Dell, Hydro Flask"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField id="lost-color" label="Color" required error={errors.primaryColor}>
              <input
                id="lost-color"
                type="text"
                placeholder="e.g., Navy Blue with Brown Straps"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField id="lost-location" label="Last-seen location" required error={errors.lastSeenLocation}>
              <input
                id="lost-location"
                type="text"
                placeholder="e.g., Science Auditorium Room 204"
                value={lastSeenLocation}
                onChange={(e) => setLastSeenLocation(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField
              id="lost-datetime"
              label="Approximate lost date & time"
              required
              error={errors.lostDateTime}
            >
              <input
                id="lost-datetime"
                type="datetime-local"
                value={lostDateTime}
                onChange={(e) => setLostDateTime(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <FormField
            id="lost-event"
            label="Event association (optional)"
            hint="Select an event if this item went missing during an event, or keep campus-wide."
          >
            <select
              id="lost-event"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Campus-wide at {campus.name} (Not tied to an event)</option>
              {activeEvents.map((ev) => (
                <option key={ev._id} value={ev._id}>
                  {ev.name} ({ev.code}) — {ev.venue}
                </option>
              ))}
            </select>
          </FormField>

          <FormField id="lost-desc" label="Description" required error={errors.description}>
            <textarea
              id="lost-desc"
              rows={3}
              placeholder="Describe the item, size, materials, and what was inside or attached…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField
            id="lost-features"
            label="Distinctive features"
            required
            error={errors.distinctiveFeatures}
          >
            <input
              id="lost-features"
              type="text"
              placeholder="e.g., Brass keychain on front zipper, slight tear near bottom corner"
              value={distinctiveFeatures}
              onChange={(e) => setDistinctiveFeatures(e.target.value)}
              className={INPUT_CLASS}
            />
          </FormField>

          <ImageUploader
            label="Item photographs (if available)"
            helperText="Optional — old photos of the item or a similar reference photo improve Vision matching."
            files={images}
            onChange={setImages}
            maxFiles={5}
            maxSizeMb={5}
          />

          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-900">
                  Private Proof Detail (Kept Confidential)
                </h3>
                <p className="mt-0.5 text-xs text-teal-800">
                  Share an unpublicized detail (e.g., notebook name inside bag, lockscreen wallpaper, serial suffix) so only you can pass ownership verification.
                </p>
              </div>
            </div>
            <FormField id="lost-private-proof" label="Private verification clue (optional)">
              <input
                id="lost-private-proof"
                type="text"
                placeholder="e.g., Spiral math notebook with name 'Aarav' inside inner sleeve"
                value={privateProofNote}
                onChange={(e) => setPrivateProofNote(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          {submitting && uploadProgress > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-600">
                <span>Uploading photos & running AI investigation…</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-amber-600 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {submitError && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{submitError}</span>
            </div>
          )}

          {submitNotice && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-xl border p-3.5 text-xs ${
                investigationId
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-indigo-200 bg-indigo-50 text-indigo-900'
              }`}
            >
              {investigationId ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
              )}
              <div>
                <p className="font-medium">{submitNotice}</p>
                {investigationId && (
                  <Link to="/investigations" className="mt-1 inline-block font-semibold underline">
                    Track Live Investigation →
                  </Link>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Link
              to="/dashboard"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit Lost Report
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
