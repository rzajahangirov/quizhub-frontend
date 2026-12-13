import { describe, expect, it } from 'vitest';
import vercelJson from '../../vercel.json?raw';
import { DEFAULT_API_BASE, resolveApiBase } from './apiBase';

describe('resolveApiBase', () => {
  it('defaults to the same-origin versioned prefix', () => {
    expect(resolveApiBase(undefined)).toBe('/api/v1');
    expect(resolveApiBase('  ')).toBe(DEFAULT_API_BASE);
  });

  it('keeps paths and same-site URLs, without trailing slashes', () => {
    expect(resolveApiBase('/api/v1/')).toBe('/api/v1');
    expect(resolveApiBase('https://api.quizhub.example/api/v1')).toBe('https://api.quizhub.example/api/v1');
  });

  it('rejects values that would build broken request URLs', () => {
    for (const value of ['api/v1', '//evil.example/api/v1', 'ftp://host/api', '/api/v1?x=1', 'https://host/api v1']) {
      expect(() => resolveApiBase(value), value).toThrow(/VITE_API_BASE_URL/);
    }
  });
});

type Rewrite = { source: string; destination: string };
const vercel = JSON.parse(vercelJson) as {
  rewrites: Rewrite[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
  git?: { deploymentEnabled?: Record<string, boolean> };
};

describe('vercel.json', () => {
  const [api, spa] = vercel.rewrites;

  it('forwards /api to the backend before the SPA fallback, keeping one /api prefix', () => {
    expect(vercel.rewrites).toHaveLength(2);
    expect(api.source).toBe('/api/:path*');
    expect(api.destination).toBe('https://quizhub-api.duckdns.org/api/:path*');
    expect(new URL(api.destination.replace(':path*', 'v1/auth/refresh')).pathname).toBe('/api/v1/auth/refresh');
  });

  it('never serves index.html for API paths', () => {
    expect(spa.destination).toBe('/index.html');
    const fallback = new RegExp('^' + spa.source + '$');
    for (const path of ['/api/v1/auth/refresh', '/api/v1/live/sessions/1/state', '/api/']) expect(fallback.test(path), path).toBe(false);
    for (const path of ['/', '/teacher/quizzes/1/edit', '/live/123456', '/play/ABCD1234', '/apiary']) expect(fallback.test(path), path).toBe(true);
  });

  it('keeps proxied API responses out of the CDN cache and production deploys manual', () => {
    const apiHeaders = vercel.headers.find(rule => rule.source === '/api/(.*)')?.headers ?? [];
    expect(apiHeaders).toContainEqual({ key: 'x-vercel-enable-rewrite-caching', value: '0' });
    expect(vercel.git?.deploymentEnabled?.main).toBe(false);
  });
});

describe('API URL configuration', () => {
  it('lives only in the API client modules', () => {
    const sources = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
    const offenders = Object.entries(sources)
      .filter(([file]) => !file.endsWith('.test.ts') && !file.endsWith('/lib/apiBase.ts') && !file.endsWith('/v2/mock.ts'))
      .filter(([, text]) => /['"`]\/api\/|duckdns|quizhub-api/.test(text))
      .map(([file]) => file);
    expect(offenders).toEqual([]);
  });
});
