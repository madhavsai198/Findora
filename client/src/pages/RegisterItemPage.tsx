import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ShieldPlus, Lock, Loader2, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { AppLayout } from '../components/AppLayout';
import { FormField, INPUT_CLASS } from '../components/FormField';
import { ImageUploader, type SelectedImageFile } from '../components/ImageUploader';
import { ITEM_CATEGORY_OPTIONS, type ItemCategory } from '../types/findora';
import { itemsApi, ApiRequestError } from '../api';
import { useAuth } from '../context/AuthContext';

export function RegisterItemPage() {
  const { campus, activeEvents } = useAuth();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory | ''>('');
  const [eventId, setEventId] = useState('');
  const [brand, setBrand] = useState('');
  const [primaryColor, setPrimaryColor] = useState('');
  const [description, setDescription] = useState('');
  const [distinctiveFeatures, setDistinctiveFeatures] = useState('');
  const [campusLocation, setCampusLocation] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [privateSerialLast4, setPrivateSerialLast4] = useState('');
  const [privateProofMark, setPrivateProofMark] = useState('');
  const [images, setImages] = useState<SelectedImageFile[]>([]);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [createdInvestigationId, setCreatedInvestigationId] = useState<string | null>(null);

  const validate = () => {
    const next: Record<string, string> = {};
    if (title.trim().length < 3) next.title = 'Item name must be at least 3 characters.';
    if (!category) next.category = 'Please select an item category.';
    if (description.trim().length < 15) {
      next.description = 'Please enter a clear description (at least 15 characters).';
    }
    if (!primaryColor.trim()) next.primaryColor = 'Primary color helps narrow visual matching.';
    if (!distinctiveFeatures.trim()) {
      next.distinctiveFeatures = 'Describe at least one distinctive feature or accessory.';
    }
    if (!campusLocation.trim()) {
      next.campusLocation = 'Specify the usual campus location or home zone.';
    }
    if (privateSerialLast4.trim() && !/^[A-Za-z0-9]{3,8}$/.test(privateSerialLast4.trim())) {
      next.privateSerialLast4 = 'Enter 3–8 alphanumeric characters for the partial serial/ID.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitNotice(null);
    setCreatedInvestigationId(null);
    if (!validate()) return;

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('category', category);
    formData.append('brand', brand.trim());
    formData.append('primaryColor', primaryColor.trim());
    formData.append('description', description.trim());
    formData.append('distinctiveFeatures', distinctiveFeatures.trim());
    formData.append('campusLocation', campusLocation.trim());
    formData.append('additionalInfo', additionalInfo.trim());
    if (eventId) formData.append('eventId', eventId);
    formData.append('privateSerialLast4', privateSerialLast4.trim());
    formData.append('privateProofMark', privateProofMark.trim());
    images.forEach((img) => formData.append('images', img.file));

    setSubmitting(true);
    setUploadProgress(images.length > 0 ? 5 : 0);
    try {
      const res = await itemsApi.registerItem(formData, (pct) => setUploadProgress(pct));
      setCreatedInvestigationId(res.belonging._id);
      setSubmitNotice('Belonging registered and saved to Supabase Vault.');
    } catch (err) {
      if (err instanceof ApiRequestError && err.isOffline) {
        setSubmitError(err.message);
      } else if (err instanceof ApiRequestError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Failed to submit registered item.');
      }
    } finally {
      setSubmitting(false);
      setUploadProgress(0);
    }
  };

  return (
    <AppLayout
      title="Register a Belonging"
      subtitle="Pre-register valuable items before they are lost so private proof clues are locked in"
    >
      <div className="mx-auto max-w-3xl">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6 sm:p-8"
        >
          <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-100">
              <ShieldPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Item Profile Details</h2>
              <p className="text-xs text-slate-500">
                Registered items remain private to your account unless you mark them lost later.
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField id="reg-item-title" label="Item name" required error={errors.title}>
              <input
                id="reg-item-title"
                type="text"
                placeholder="e.g., Sony WH-1000XM5 Headphones"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField id="reg-item-category" label="Category" required error={errors.category}>
              <select
                id="reg-item-category"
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

            <FormField id="reg-item-brand" label="Brand" hint="Leave blank if unbranded">
              <input
                id="reg-item-brand"
                type="text"
                placeholder="e.g., Sony, Apple, Herschel"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField id="reg-item-color" label="Color" required error={errors.primaryColor}>
              <input
                id="reg-item-color"
                type="text"
                placeholder="e.g., Matte Black with Gray Case"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>
          </div>

          <FormField id="reg-item-desc" label="Description" required error={errors.description}>
            <textarea
              id="reg-item-desc"
              rows={3}
              placeholder="Describe size, model details, case/cover, and general condition…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField
            id="reg-item-features"
            label="Distinctive features"
            required
            hint="Scratches, stickers, keychains, engravings, or custom accessories."
            error={errors.distinctiveFeatures}
          >
            <input
              id="reg-item-features"
              type="text"
              placeholder="e.g., Small scuff on right hinge, braided USB-C cable in pouch"
              value={distinctiveFeatures}
              onChange={(e) => setDistinctiveFeatures(e.target.value)}
              className={INPUT_CLASS}
            />
          </FormField>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              id="reg-item-location"
              label="Event or campus location"
              required
              hint={`Typical ${campus.name} building, hostel, or venue where you carry this item.`}
              error={errors.campusLocation}
            >
              <input
                id="reg-item-location"
                type="text"
                placeholder="e.g., Academic Block / Central Desk"
                value={campusLocation}
                onChange={(e) => setCampusLocation(e.target.value)}
                className={INPUT_CLASS}
              />
            </FormField>

            <FormField
              id="reg-item-event"
              label="Associated event (optional)"
              hint="Leave as campus-wide unless registering for a specific campus event."
            >
              <select
                id="reg-item-event"
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Campus-wide at {campus.name} (No specific event)</option>
                {activeEvents.map((ev) => (
                  <option key={ev._id} value={ev._id}>
                    {ev.name} ({ev.code}) — {ev.venue}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField id="reg-item-extra" label="Additional information" hint="Optional context">
            <input
              id="reg-item-extra"
              type="text"
              placeholder="e.g., Purchased recently, kept inside padded sleeve"
              value={additionalInfo}
              onChange={(e) => setAdditionalInfo(e.target.value)}
              className={INPUT_CLASS}
            />
          </FormField>

          <ImageUploader
            label="Item photographs"
            helperText="Upload clear reference photos from multiple angles (stored securely for AI matching)."
            files={images}
            onChange={setImages}
            maxFiles={5}
            maxSizeMb={5}
          />

          {/* Private Verification Clues Section */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-4">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-900">
                  Private Ownership Proof Clues (Never Shown Publicly)
                </h3>
                <p className="mt-0.5 text-xs text-teal-800">
                  Only the AI Verification Agent uses these details to challenge claimants and confirm you are the rightful owner.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="reg-serial-last4"
                label="Last 4 digits of serial / ID (optional)"
                error={errors.privateSerialLast4}
              >
                <input
                  id="reg-serial-last4"
                  type="text"
                  placeholder="e.g., 8492"
                  value={privateSerialLast4}
                  onChange={(e) => setPrivateSerialLast4(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField
                id="reg-hidden-mark"
                label="Hidden interior mark / secret detail (optional)"
              >
                <input
                  id="reg-hidden-mark"
                  type="text"
                  placeholder="e.g., Blue guitar sticker inside left mesh pocket"
                  value={privateProofMark}
                  onChange={(e) => setPrivateProofMark(e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>
          </div>

          {submitting && uploadProgress > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-600">
                <span>Uploading photos & indexing item…</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-indigo-600 transition-all duration-200"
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
                createdInvestigationId
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-indigo-200 bg-indigo-50 text-indigo-900'
              }`}
            >
              {createdInvestigationId ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
              )}
              <div className="space-y-1">
                <p className="font-medium">{submitNotice}</p>
                {createdInvestigationId && (
                  <Link to="/investigations" className="inline-block font-semibold underline">
                    View Investigation Status →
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
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Register Item in Vault
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
