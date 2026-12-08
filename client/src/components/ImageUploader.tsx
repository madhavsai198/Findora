import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ImagePlus, ShieldAlert, Trash2, AlertCircle } from 'lucide-react';
import { cn } from '../utils/cn';

export interface SelectedImageFile {
  id: string;
  file: File;
  previewUrl: string;
}

interface ImageUploaderProps {
  label: string;
  helperText?: string;
  files: SelectedImageFile[];
  onChange: (files: SelectedImageFile[]) => void;
  maxFiles?: number;
  maxSizeMb?: number;
  required?: boolean;
  error?: string;
}

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function ImageUploader({
  label,
  helperText,
  files,
  onChange,
  maxFiles = 5,
  maxSizeMb = 5,
  required = false,
  error,
}: ImageUploaderProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const filesRef = useRef(files);
  filesRef.current = files;

  useEffect(() => {
    return () => {
      filesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const processFileList = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    setUploadError(null);

    const nextFiles = [...files];
    const errors: string[] = [];

    for (const file of Array.from(incoming)) {
      if (nextFiles.length >= maxFiles) {
        errors.push(`Maximum ${maxFiles} photographs allowed per submission.`);
        break;
      }
      if (!ALLOWED_TYPES.includes(file.type)) {
        errors.push(`"${file.name}" skipped — only JPG, PNG, or WebP images are allowed.`);
        continue;
      }
      if (file.size > maxSizeMb * 1024 * 1024) {
        errors.push(`"${file.name}" exceeds the ${maxSizeMb} MB per-image limit.`);
        continue;
      }

      nextFiles.push({
        id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (errors.length > 0) {
      setUploadError(errors[0]);
    }
    onChange(nextFiles);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    processFileList(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    processFileList(e.dataTransfer.files);
  };

  const handleRemove = (id: string) => {
    const target = files.find((f) => f.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    setUploadError(null);
    onChange(files.filter((f) => f.id !== id));
  };

  const displayedError = error || uploadError;

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="block text-sm font-medium text-slate-800">
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
        <span className="text-xs font-medium text-slate-500">
          {files.length} / {maxFiles} photos (max {maxSizeMb} MB each)
        </span>
      </div>

      {helperText && <p className="mt-1 text-xs text-slate-500">{helperText}</p>}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={cn(
          'mt-2 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors',
          dragActive
            ? 'border-indigo-500 bg-indigo-50/70'
            : displayedError
              ? 'border-rose-300 bg-rose-50/40'
              : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
        )}
      >
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={handleInputChange}
          className="sr-only"
        />
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200">
          <ImagePlus className="h-5 w-5" />
        </div>
        <p className="mt-2.5 text-xs font-medium text-slate-700">
          Drag and drop photographs here, or{' '}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={files.length >= maxFiles}
            className="font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-800 disabled:text-slate-400 cursor-pointer"
          >
            browse files
          </button>
        </p>
        <p className="mt-1 text-[11px] text-slate-500">JPG, PNG, or WebP up to {maxSizeMb} MB</p>
      </div>

      <div className="mt-2 flex items-start gap-2 rounded-lg bg-slate-100/80 px-3 py-2 text-[11px] text-slate-600">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
        <span>
          Privacy notice: Avoid uploading full credit card numbers or uncovered ID barcodes. When backend upload is active, EXIF GPS metadata is stripped and Vision PII flags auto-blur sensitive cards.
        </span>
      </div>

      {displayedError && (
        <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {displayedError}
        </p>
      )}

      {files.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {files.map((item, idx) => (
            <li
              key={item.id}
              className="group relative overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
            >
              <div className="aspect-square w-full overflow-hidden bg-slate-100">
                <img
                  src={item.previewUrl}
                  alt={`Selected preview ${idx + 1}: ${item.file.name}`}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                <span className="truncate text-[11px] text-slate-600" title={item.file.name}>
                  {item.file.name}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemove(item.id)}
                  aria-label={`Remove ${item.file.name}`}
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
