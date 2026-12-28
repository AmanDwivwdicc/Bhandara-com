import type { ApiErrorDetail, PaginationMeta } from '@/types/api';

export const API_BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api').replace(/\/+$/, '');

/** Every state-changing request must carry this header; the API rejects requests without it (CSRF guard). */
export const CSRF_HEADER = { 'X-Requested-With': 'bhandara-web' } as const;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorDetail[] | Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: ApiErrorDetail[] | Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Field errors from a VALIDATION_ERROR response, keyed by field name. */
  get fieldErrors(): Record<string, string> {
    const result: Record<string, string> = {};
    if (Array.isArray(this.details)) {
      for (const detail of this.details) {
        if (detail && typeof detail.field === 'string' && !result[detail.field]) {
          result[detail.field] = detail.message;
        }
      }
    }
    return result;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: PaginationMeta & { radiusKm?: number };
}

export type QueryValue = string | number | boolean | null | undefined;

export function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<ApiEnvelope<T>> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (method !== 'GET') {
    Object.assign(headers, CSRF_HEADER);
  }

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body,
      credentials: 'include',
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Could not reach the Bhandara.com server. Please check your internet connection and try again.',
    );
  }

  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  const envelope = payload as Partial<ApiEnvelope<T>> & {
    error?: { code?: string; message?: string; details?: ApiErrorDetail[] | Record<string, unknown> };
  } | null;

  if (!response.ok || !envelope || envelope.success === false) {
    const error = envelope?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'REQUEST_FAILED',
      error?.message ?? `Request failed with status ${response.status}.`,
      error?.details,
    );
  }

  return envelope as ApiEnvelope<T>;
}

export const api = {
  get<T>(path: string, signal?: AbortSignal): Promise<ApiEnvelope<T>> {
    return request<T>(path, { method: 'GET', signal });
  },
  post<T>(path: string, body?: unknown): Promise<ApiEnvelope<T>> {
    return request<T>(path, { method: 'POST', body: body ?? {} });
  },
  put<T>(path: string, body?: unknown): Promise<ApiEnvelope<T>> {
    return request<T>(path, { method: 'PUT', body: body ?? {} });
  },
  patch<T>(path: string, body?: unknown): Promise<ApiEnvelope<T>> {
    return request<T>(path, { method: 'PATCH', body: body ?? {} });
  },
  delete<T>(path: string, body?: unknown): Promise<ApiEnvelope<T>> {
    return request<T>(path, { method: 'DELETE', ...(body !== undefined ? { body } : {}) });
  },
  postForm<T>(path: string, formData: FormData): Promise<ApiEnvelope<T>> {
    return request<T>(path, { method: 'POST', formData });
  },
  patchForm<T>(path: string, formData: FormData): Promise<ApiEnvelope<T>> {
    return request<T>(path, { method: 'PATCH', formData });
  },
};
