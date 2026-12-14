import { resolveApiBase } from './apiBase';

/** Validated again by vite.config.ts, so a misconfigured value fails the build instead of the page. */
const API_BASE = resolveApiBase(import.meta.env.VITE_API_BASE_URL);

export type ApiFailure = {
  code?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
  traceId?: string;
};

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly details: ApiFailure = {}) {
    super(details.message || 'Sorğu tamamlanmadı.');
  }
}

const descriptions: Record<number, string> = {
  400: 'Məlumatları yoxlayıb yenidən cəhd edin.',
  401: 'Giriş məlumatları yanlışdır və ya sessiyanın vaxtı bitib.',
  403: 'Bu əməliyyat üçün icazəniz yoxdur.',
  404: 'Axtardığınız məlumat tapılmadı.',
  409: 'Məlumat dəyişib. Səhifəni yeniləyib təkrar cəhd edin.',
  422: 'Daxil etdiyiniz məlumat qaydalara uyğun deyil.',
  429: 'Çox sorğu göndərmisiniz. Bir az sonra yenidən cəhd edin.',
};

export function describeError(error: unknown, overrides: Record<number, string> = {}): string {
  if (error instanceof ApiError) {
    return overrides[error.status] || descriptions[error.status] || 'Server xətası baş verdi.';
  }
  return 'Bağlantı qurulmadı. İnterneti yoxlayıb yenidən cəhd edin.';
}

export function authorized(token: string): HeadersInit {
  return { Authorization: 'Bearer ' + token };
}

export function jsonRequest(method: string, payload: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
}

export async function rawRequest(path: string, options: RequestInit = {}, token?: string): Promise<Response> {
  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const response = import.meta.env.DEV && import.meta.env.VITE_PRODUCT_V2_MOCK === 'true'
    ? await (await import('../v2/mock')).mockRequest(path, { ...options, headers })
    // 'include' equals 'same-origin' for the proxied default and also carries the cookie to a same-site API host.
    : await fetch(API_BASE + path, { ...options, headers, credentials: 'include' });
  if (!response.ok) {
    let details: ApiFailure = {};
    try {
      details = (await response.json()) as ApiFailure;
    } catch {
      // A proxy or browser may return an error without a JSON body.
    }
    throw new ApiError(response.status, details);
  }
  return response;
}

export async function request<T>(path: string, options?: RequestInit, token?: string): Promise<T> {
  const response = await rawRequest(path, options, token);
  if (response.status === 204) return undefined as T;
  const payload = (await response.json()) as { data: T };
  return payload.data;
}

export function parseQuizCode(value: string): string | null {
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9]{8}$/.test(code) ? code : null;
}

export function passwordBytes(value: string): number {
  return new TextEncoder().encode(value).length;
}
