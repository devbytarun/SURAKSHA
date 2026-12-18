export const TOKEN_STORAGE_KEY = 'suraksha_auth_token';
const DEFAULT_TIMEOUT_MS = 15000;

const RAW_API_BASE_URL: string =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL) ||
  '';

const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, '');

export function canUseBackendApi(): boolean {
  return typeof window !== 'undefined' && typeof fetch === 'function';
}

export function getAuthToken(): string | null {
  if (!canUseBackendApi()) return null;
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  if (!canUseBackendApi()) return;
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface ApiRequestOptions extends RequestInit {
  skipAuth?: boolean;
  timeoutMs?: number;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const {
    skipAuth = false,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    headers: customHeaders,
    signal: externalSignal,
    ...rest
  } = options;
  const headers = new Headers(customHeaders);

  if (rest.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!skipAuth) {
    const token = getAuthToken();
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  try {
    const url = `${API_BASE_URL}${path}`;
    const response = await fetch(url, {
      ...rest,
      headers,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : await response.text().catch(() => null);

    if (!response.ok) {
      const message =
        data && typeof data === 'object' && ('error' in data || 'message' in data)
          ? String(
              (data as Record<string, unknown>).error ||
                (data as Record<string, unknown>).message
            )
          : typeof data === 'string' && data.trim()
          ? data
          : `HTTP ${response.status}`;
      throw new ApiError(response.status, message);
    }

    return data as T;
  } catch (err) {
    if (timedOut) {
      throw new ApiError(408, 'Request timed out. Verify network connectivity or use offline mode.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', forwardAbort);
    }
  }
}
import { localStorage } from './workspaceStorage.ts';
