import { RefreshCw, ServerOff, Wifi, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../api';

interface BackendStatusBannerProps {
  compact?: boolean;
}

export function BackendStatusBanner({ compact = false }: BackendStatusBannerProps) {
  const { backendStatus, checkBackendHealth, lastCheckedAt } = useAuth();

  if (backendStatus === 'online') {
    if (compact) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
          <Wifi className="h-3.5 w-3.5" />
          API Connected
        </span>
      );
    }
    return null;
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => void checkBackendHealth()}
        title={`Backend API (${API_BASE_URL}) is not connected yet. Click to retry.`}
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 transition-colors cursor-pointer"
      >
        {backendStatus === 'checking' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <ServerOff className="h-3.5 w-3.5" />
        )}
        <span>{backendStatus === 'checking' ? 'Checking API…' : 'Backend Pending (Step 3)'}</span>
      </button>
    );
  }

  return (
    <div
      role="status"
      className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900 shadow-xs"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <ServerOff className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold text-amber-950">
              Frontend UI Mode — Backend &amp; AI Services Not Connected Yet
            </p>
            <p className="mt-0.5 text-xs text-amber-800 leading-relaxed">
              API calls target <code className="rounded bg-amber-100 px-1 py-0.5">{API_BASE_URL}</code>.
              Forms, validation, image previews, and navigation work locally; database records, real-time Socket.IO events, and AI agent matches require Steps 3 &amp; 4. No fake records or simulated AI scores are shown.
              {lastCheckedAt ? ` (Last checked: ${lastCheckedAt})` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void checkBackendHealth()}
          disabled={backendStatus === 'checking'}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60 transition-colors cursor-pointer sm:self-center"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${backendStatus === 'checking' ? 'animate-spin' : ''}`} />
          Retry Connection
        </button>
      </div>
    </div>
  );
}
