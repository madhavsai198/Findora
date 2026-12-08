import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PackageCheck, Lock, Loader2, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { FormField, INPUT_CLASS } from '../components/FormField';
import { ImageUploader, type SelectedImageFile } from '../components/ImageUploader';
import { ITEM_CATEGORY_OPTIONS, type CustodyType, type ItemCategory } from '../types/findora';
import { reportsApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';

export function ReportFoundPage() {
  const { campus, activeEvents, safeHandoffLocations } = useAuth();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory | ''>('');
  const [eventId, setEventId] = useState('');
  const [description, setDescription] = useState('');
  const [foundLocation, setFoundLocation] = useState('');
  const [foundDateTime, setFoundDateTime] = useState('');
  const [additionalObservations, setAdditionalObservations] = useState('');
  const [custodyType, setCustodyType] = useState<CustodyType>('WITH_FINDER');
  const [custodyLocation, setCustodyLocation] = useState('');
  const [finderPrivateClue, setFinderPrivateClue] = useState('');
  const [images, setImages] = useState<SelectedImageFile[]>([]);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [investigationId, setInvestigationId] = useState<string | null>(null);

  const validate = () => {
    const next: Record<string, string> = {};
    if (title.trim().length < 3) {
      next.title = 'Please provide an item name or concise summary (min 3 characters).';
    }
    if (!category) next.category = 'Please select an estimated category.';
    if (description.trim().length < 15) {
      next.description = 'Please describe the found item (at least 15 characters).';
    }
    if (!foundLocation.trim()) next.foundLocation = 'Found location is required.';
    if (!foundDateTime) next.foundDateTime = 'Found date and time are required.';
    if (images.length === 0) {
      next.images = 'Please attach at least 1 photograph of the found item for Vision analysis.';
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
    formData.append('description', description.trim());
    formData.append('foundLocation', foundLocation.trim());
    if (eventId) formData.append('eventId', eventId);
    formData.append('eventTimeStart', new Date(foundDateTime).toISOString());
    formData.append('additionalObservations', additionalObservations.trim());
    formData.append('custodyType', custodyType);
    formData.append('custodyLocation', custodyLocation.trim());
    formData.append('finderPrivateClue', finderPrivateClue.trim());
    images.forEach((img) => formData.append('images', img.file));

    setSubmitting(true);
    setUploadProgress(images.length > 0 ? 5 : 0);
    try {
      const res = await reportsApi.createFoundReport(formData, (pct) => setUploadProgress(pct));
      setInvestigationId(res.report._id);
      if (res.aiStatus === 'AI_RETRY_PENDING') {
        setSubmitNotice(
          `Found report saved to Supabase. ${res.aiError || 'AI investigation can be retried from My Reports.'}`
        );
      } else {
        const matchNote =
          res.matchedCount && res.matchedCount > 0
            ? ` Matched against ${res.matchedCount} open lost report(s) for verification.`
            : ' Kept open and available for future matching.';
        setSubmitNotice(
          `Found report saved (${res.aiStatus}${res.degradedMode ? ', fallback mode' : ''}).${matchNote}`
        );
      }
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Failed to submit found report.');
      }
    } finally {
      setSubmitting(false);
      setUploadProgress(0);
    }
  };

  return (
    <AppLayout
      title="Report a Found Item"
      subtitle="Submit photographs and discovery context — private observations stay hidden from claimants"
    >
      <div className="mx-auto max-w-3xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6 sm:p-8"
        >
          <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200">
              <PackageCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Found Item Intake</h2>
              <p className="text-xs text-slate-500">
                Help return an item safely. Even if the owner has not reported it lost yet, FINDORA indexes it for future matches.
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              id="found-title"
              label="Item name or short label"
              required
              error={errors.title}
            >
              <input
                id="found-title"
                type="text"
                placeholder="e.g., Black Over-Ear Headphones in Gray Case"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField
              id="found-category"
              label="Estimated category"
              required
              error={errors.category}
            >
              <select
                id="found-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className={INPUT_CLASS}
              >
                <option value="">Select category…</option>
                {ITEM_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="found-location" label="Found location" required error={errors.foundLocation}>
              <input
                id="found-location"
                type="text"
                placeholder="e.g., Central Library, 2nd Floor Quiet Zone"
                value={foundLocation}
                onChange={(e) => setFoundLocation(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField id="found-datetime" label="Found date & time" required error={errors.foundDateTime}>
              <input
                id="found-datetime"
                type="datetime-local"
                value={foundDateTime}
                onChange={(e) => setFoundDateTime(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <FormField
            id="found-event"
            label="Event association (optional)"
            hint="Choose an active event if found at one, or leave as campus-wide."
          >
            <select
              id="found-event"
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

          <FormField id="found-desc" label="Description" required error={errors.description}>
            <textarea
              id="found-desc"
              rows={3}
              placeholder="Describe visible exterior appearance, brand/color if apparent, and condition…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField
            id="found-observations"
            label="Additional observations"
            hint="General discovery context (e.g., left on study table near window)."
          >
            <textarea
              id="found-observations"
              rows={2}
              placeholder="Any helpful non-sensitive context about where or how it was found…"
              value={additionalObservations}
              onChange={(e) => setAdditionalObservations(e.target.value)}
              className={INPUT_CLASS}
            />
          </FormField>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField id="found-custody" label="Current custody status">
              <select
                id="found-custody"
                value={custodyType}
                onChange={(e) => setCustodyType(e.target.value as CustodyType)}
                className={INPUT_CLASS}
              >
                <option value="WITH_FINDER">With me (Finder holds safely)</option>
                <option value="CAMPUS_SECURITY">Handed to Campus Security Desk</option>
                <option value="HELP_DESK">Handed to Building Help Desk / Reception</option>
              </select>
            </FormField>

            <FormField
              id="found-custody-loc"
              label="Security / desk location (if dropped off)"
            >
              <input
                id="found-custody-loc"
                type="text"
                list="configured-handoff-desks"
                placeholder={
                  safeHandoffLocations[0]?.name
                    ? `e.g., ${safeHandoffLocations[0].name}`
                    : 'Enter desk or drop-off location'
                }
                value={custodyLocation}
                onChange={(e) => setCustodyLocation(e.target.value)}
                className={INPUT_CLASS}
              />
              <datalist id="configured-handoff-desks">
                {safeHandoffLocations.map((loc) => (
                  <option key={loc._id} value={loc.name} />
                ))}
              </datalist>
            </FormField>
          </div>

          <ImageUploader
            label="Item photographs"
            required
            helperText="Upload exterior photos only. Keep interior contents or serial tags out of public photos so the Verification Agent can use them as proof questions."
            files={images}
            onChange={setImages}
            maxFiles={5}
            maxSizeMb={5}
            error={errors.images}
          />

          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-900">
                  Finder-Only Private Verification Clue (Hidden From Claimants)
                </h3>
                <p className="mt-0.5 text-xs text-teal-800">
                  Note an interior item, lockscreen wallpaper, or hidden sticker. FINDORA never shows this text publicly—the Verification Agent asks claimants to name it.
                </p>
              </div>
            </div>
            <FormField id="found-private-clue" label="Private hidden observation (recommended)">
              <input
                id="found-private-clue"
                type="text"
                placeholder="e.g., Contains a purple microfiber cloth and braided USB-C cable"
                value={finderPrivateClue}
                onChange={(e) => setFinderPrivateClue(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          {submitting && uploadProgress > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-600">
                <span>Uploading photos & running AI vision analysis…</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-teal-600 transition-all duration-200"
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
                    View Investigation Timeline →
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
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Submit Found Report
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
