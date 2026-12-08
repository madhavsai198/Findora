export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') || '/api/v1';

export class ApiRequestError extends Error {
  status: number;
  code: string;
  isOffline: boolean;
  details?: unknown;

  constructor(
    message: string,
    options: { status?: number; code?: string; isOffline?: boolean; details?: unknown } = {}
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = options.status ?? 0;
    this.code = options.code ?? 'API_ERROR';
    this.isOffline = options.isOffline ?? false;
    this.details = options.details;
  }
}

const TOKEN_STORAGE_KEY = 'findora_auth_token';

export function getStoredAuthToken(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  isFormData?: boolean;
  timeoutMs?: number;
  onProgress?: (percent: number) => void;
}

function uploadWithProgress<T>(
  url: string,
  method: string,
  formData: FormData,
  token: string | null,
  headers: Record<string, string>,
  timeoutMs: number,
  onProgress: (percent: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.timeout = timeoutMs;

    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    Object.entries(headers).forEach(([key, val]) => {
      if (key.toLowerCase() !== 'content-type') {
        xhr.setRequestHeader(key, val);
      }
    });

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      onProgress(100);
      let payload: Record<string, any> | null = null;
      try {
        payload = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        payload = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve((payload?.data ?? payload) as T);
      } else {
        reject(
          new ApiRequestError(
            payload?.error?.message || `Request failed with status ${xhr.status}`,
            {
              status: xhr.status,
              code: payload?.error?.code || 'HTTP_ERROR',
              details: payload?.error?.details,
            }
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiRequestError('Backend API is not reachable. Check server status and network.', {
          status: 0,
          code: 'BACKEND_NOT_CONNECTED',
          isOffline: true,
        })
      );
    };

    xhr.ontimeout = () => {
      reject(
        new ApiRequestError('Backend service request timed out while uploading files.', {
          status: 0,
          code: 'BACKEND_NOT_CONNECTED',
          isOffline: true,
        })
      );
    };

    xhr.send(formData);
  });
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, isFormData = false, timeoutMs = 12000, onProgress, headers = {}, ...rest } = options;
  const token = getStoredAuthToken();

  if (isFormData && onProgress && typeof XMLHttpRequest !== 'undefined') {
    return uploadWithProgress<T>(
      `${API_BASE_URL}${path}`,
      rest.method || 'POST',
      body as FormData,
      token,
      headers as Record<string, string>,
      timeoutMs,
      onProgress
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  const requestHeaders: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(headers as Record<string, string>),
  };

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: requestHeaders,
      body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    clearTimeout(timeout);

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : null;

    if (!response.ok) {
      throw new ApiRequestError(
        payload?.error?.message || `Request failed with status ${response.status}`,
        {
          status: response.status,
          code: payload?.error?.code || 'HTTP_ERROR',
          details: payload?.error?.details,
        }
      );
    }

    return (payload?.data ?? payload) as T;
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof ApiRequestError) {
      throw err;
    }

    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    throw new ApiRequestError(
      isAbort
        ? 'API request timed out. Please try again.'
        : 'API server is unreachable. Check your deployment or network connection.',
      {
        status: 0,
        code: 'BACKEND_NOT_CONNECTED',
        isOffline: true,
      }
    );
  }
}
