/**
 * Default API prefix. Builds call their own origin, and the host (a Vercel rewrite, nginx or the
 * Vite proxy) forwards /api to the backend, so the SameSite=Strict refresh cookie stays first-party.
 */
export const DEFAULT_API_BASE = '/api/v1';

/**
 * Validates VITE_API_BASE_URL and removes trailing slashes. Request paths such as '/auth/login'
 * are appended to the result, so the value must already end with the version prefix.
 * An absolute URL works only for an API on the same site as the app; a cross-site API loses the
 * refresh cookie and therefore session restoration.
 */
export function resolveApiBase(value: string | undefined): string {
  const base = (value ?? '').trim().replace(/\/+$/, '');
  if (base === '') return DEFAULT_API_BASE;
  if (/^\/(?!\/)[^?#]*$/.test(base) || /^https?:\/\/[^/?#\s]+(\/[^?#\s]*)?$/i.test(base)) return base;
  throw new Error(`VITE_API_BASE_URL must be a path such as ${DEFAULT_API_BASE} or an http(s) URL, got "${value}"`);
}
