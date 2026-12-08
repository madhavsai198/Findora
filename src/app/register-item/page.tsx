'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { FormField, INPUT_CLASS } from '@/components/FormField';
import { ImageUploader, type SelectedImageFile } from '@/components/ImageUploader';
import { ApiRequestError, itemsApi } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { ITEM_CATEGORY_OPTIONS, type ItemCategory } from '@/types/findora';

export default function RegisterItemPage() {
  return (
    <ProtectedRoute>
      <RegisterItemContent />
    </ProtectedRoute>
  );
}

function RegisterItemContent() {
  const router = useRouter();
  const { activeEvents } = useAuth();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory>('ELECTRONICS');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [primaryColor, setPrimaryColor] = useState('');
  const [campusLocation, setCampusLocation] = useState('');
  const [eventId, setEventId] = useState('');
  const [description, setDescription] = useState('');
  const [distinctiveFeatures, setDistinctiveFeatures] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [privateSerialLast4, setPrivateSerialLast4] = useState('');
  const [privateProofMark, setPrivateProofMark] = useState('');
  const [images, setImages] = useState<SelectedImageFile[]>([]);
  const [progress, setProgress] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (title.trim().length < 3 || description.trim().length < 10) {
      setError('Provide an item title (3+ chars) and clear description (10+ chars).');
      return;
    }

    const fd = new FormData();
    fd.append('title', title.trim());
    fd.append('category', category);
    fd.append('brand', brand.trim());
    fd.append('model', model.trim());
    fd.append('primaryColor', primaryColor.trim() || 'Unspecified');
    fd.append('campusLocation', campusLocation.trim() || 'Campus Main Block');
    if (eventId) fd.append('eventId', eventId);
    fd.append('description', description.trim());
    fd.append(
      'distinctiveFeatures',
      distinctiveFeatures.trim() || 'Standard wear and personal markings'
    );
    if (additionalInfo.trim()) fd.append('additionalInfo', additionalInfo.trim());
    if (privateSerialLast4.trim()) fd.append('privateSerialLast4', privateSerialLast4.trim());
    if (privateProofMark.trim()) fd.append('privateProofMark', privateProofMark.trim());

    images.forEach((img) => {
      fd.append('images', img.file);
    });

    setSubmitting(true);
    try {
      const res = await itemsApi.registerItem(fd, setProgress);
      setSuccess(
        `"${res.belonging.title}" added to your Belongings Vault (${res.aiStatus}). Redirecting...`
      );
      setTimeout(() => router.push('/my-reports'), 1200);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Failed to register belonging.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout
      title="Register Personal Belonging"
      subtitle="Pre-register high-value belongings with private ownership proof before they ever go missing."
    >
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        {error && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Item Title" htmlFor="reg-item-title" required>
              <input
                id="reg-item-title"
                className={INPUT_CLASS}
                placeholder="MacBook Air 13 M3"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </FormField>

            <FormField label="Category" htmlFor="reg-item-cat" required>
              <select
                id="reg-item-cat"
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

            <FormField label="Brand" htmlFor="reg-item-brand">
              <input
                id="reg-item-brand"
                className={INPUT_CLASS}
                placeholder="Apple / Sony / Wildcraft"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </FormField>

            <FormField label="Model" htmlFor="reg-item-model">
              <input
                id="reg-item-model"
                className={INPUT_CLASS}
                placeholder="A2681 / WH-1000XM5"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            </FormField>

            <FormField label="Primary Color" htmlFor="reg-item-color" required>
              <input
                id="reg-item-color"
                className={INPUT_CLASS}
                placeholder="Midnight Blue / Matte Black"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
              />
            </FormField>

            <FormField label="Usual Campus Location" htmlFor="reg-item-loc" required>
              <input
                id="reg-item-loc"
                className={INPUT_CLASS}
                placeholder="Innovation Lab 2 / Hostel B"
                value={campusLocation}
                onChange={(e) => setCampusLocation(e.target.value)}
              />
            </FormField>
          </div>

          {activeEvents.length > 0 && (
            <FormField label="Event Scope (Optional)" htmlFor="reg-item-event">
              <select
                id="reg-item-event"
                className={INPUT_CLASS}
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
              >
                <option value="">Campus-Wide (General Belonging)</option>
                {activeEvents.map((ev) => (
                  <option key={ev._id} value={ev._id}>
                    {ev.name} ({ev.code})
                  </option>
                ))}
              </select>
            </FormField>
          )}

          <FormField label="Detailed Description" htmlFor="reg-item-desc" required>
            <textarea
              id="reg-item-desc"
              rows={3}
              className={INPUT_CLASS}
              placeholder="Describe casing, sleeve, accessories, stickers, or screen protector details..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormField>

          <FormField label="Distinctive Features" htmlFor="reg-item-features" required>
            <input
              id="reg-item-features"
              className={INPUT_CLASS}
              placeholder="Small scratch near hinge, hexagon sticker on lid"
              value={distinctiveFeatures}
              onChange={(e) => setDistinctiveFeatures(e.target.value)}
            />
          </FormField>

          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-4 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-800">
              <Lock className="h-3.5 w-3.5" />
              Private Verification Vault (Never Shown Publicly)
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label="Serial Last 4-8 Chars"
                htmlFor="reg-item-serial"
                hint="Alphanumeric, 3–8 characters"
              >
                <input
                  id="reg-item-serial"
                  className={INPUT_CLASS}
                  placeholder="X94Q"
                  value={privateSerialLast4}
                  onChange={(e) => setPrivateSerialLast4(e.target.value)}
                />
              </FormField>

              <FormField label="Private Proof Note" htmlFor="reg-item-proof">
                <input
                  id="reg-item-proof"
                  className={INPUT_CLASS}
                  placeholder="Wallpaper image / engraving / emergency contact card"
                  value={privateProofMark}
                  onChange={(e) => setPrivateProofMark(e.target.value)}
                />
              </FormField>
            </div>
          </div>

          <FormField label="Additional Info" htmlFor="reg-item-extra">
            <input
              id="reg-item-extra"
              className={INPUT_CLASS}
              placeholder="Optional storage note"
              value={additionalInfo}
              onChange={(e) => setAdditionalInfo(e.target.value)}
            />
          </FormField>

          <ImageUploader
            label="Reference Photographs (Optional)"
            helperText="Up to 5 images (JPG, PNG, WebP). Photos help multimodal matching."
            files={images}
            onChange={setImages}
          />

          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Private fields remain encrypted in your vault
            </div>
            <button type="submit" disabled={submitting} className="btn-primary text-sm">
              {submitting
                ? `Saving${progress > 0 ? ` (${progress}%)` : '...'}`
                : 'Save to Belongings Vault'}
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
