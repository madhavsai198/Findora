import { cn } from '../utils/cn';

export type BadgeTone =
  | 'neutral'
  | 'indigo'
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky';

const TONE_STYLES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  teal: 'bg-teal-50 text-teal-700 border-teal-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  sky: 'bg-sky-50 text-sky-700 border-sky-200',
};

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}

export function StatusBadge({ label, tone = 'neutral', dot = false, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        TONE_STYLES[tone],
        className
      )}
    >
      {dot && (
        <span
          className={cn('h-1.5 w-1.5 rounded-full', {
            'bg-slate-500': tone === 'neutral',
            'bg-indigo-600': tone === 'indigo',
            'bg-teal-600': tone === 'teal',
            'bg-emerald-600': tone === 'emerald',
            'bg-amber-600': tone === 'amber',
            'bg-rose-600': tone === 'rose',
            'bg-sky-600': tone === 'sky',
          })}
        />
      )}
      {label}
    </span>
  );
}
