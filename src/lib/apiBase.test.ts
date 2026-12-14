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
  buildCommand: string;
  rewrites: Rewrite[];
  git?: { deploymentEnabled?: Record<string, boolean> };
};

describe('vercel.json', () => {
  it('never serves index.html for API paths', () => {
    const fallback = vercel.rewrites.find(rule => rule.destination === '/index.html');
    expect(fallback).toBeDefined();
    const pattern = new RegExp('^' + fallback!.source + '$');
    for (const path of ['/api', '/api/', '/api/v1/auth/refresh', '/api/v1/live/sessions/1/state']) expect(pattern.test(path), path).toBe(false);
    for (const path of ['/', '/teacher/quizzes/1/edit', '/live/123456', '/play/ABCD1234', '/apiary']) expect(pattern.test(path), path).toBe(true);
  });

  it('routes every /api/v1 path through the relay function before the SPA fallback', () => {
    expect(vercel.rewrites[0]).toEqual({ source: '/api/v1/:path*', destination: '/api/quizhub-relay?__quizhub_path=:path*' });
    expect(vercel.rewrites.at(-1)?.destination).toBe('/index.html');
    // A [...path] file only matches one segment outside Next.js, so the relay lives at a fixed path.
    expect(Object.keys(import.meta.glob('/api/**/*.ts'))).toEqual(['/api/quizhub-relay.ts']);
  });

  it('sends no API request straight to the protected backend', () => {
    // The staging API answers 403 without the gateway credential, which only the server-side relay adds.
    expect(vercel.rewrites.filter(rule => /^https?:/.test(rule.destination))).toEqual([]);
  });

  it('builds without fixtures, deploys main to production and keeps the relay branch manual', () => {
    expect(vercel.buildCommand).toContain('VITE_PRODUCT_V2_MOCK=false');
    // Pushing main deploys production automatically; the protected-relay branch is only deployed on purpose.
    expect(vercel.git?.deploymentEnabled?.main).toBe(true);
    expect(vercel.git?.deploymentEnabled?.['feature/cicd-production-pipeline']).toBe(false);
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
