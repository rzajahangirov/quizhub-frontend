import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, describeError, parseQuizCode, passwordBytes, request } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('public inputs', () => {
  it('normalizes the share code and rejects unexpected characters', () => {
    expect(parseQuizCode(' ab12cd34 ')).toBe('AB12CD34');
    expect(parseQuizCode('../test!')).toBeNull();
    expect(parseQuizCode('ABCDEFG')).toBeNull();
  });

  it('checks BCrypt password length in UTF-8 bytes', () => {
    expect(passwordBytes('é'.repeat(37))).toBe(74);
  });
});

describe('API transport', () => {
  it('calls the relative API prefix with cookies and an explicit bearer header', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{"data":{"id":"quiz"}}'));
    vi.stubGlobal('fetch', fetch);
    await expect(request('/quizzes', {}, 'access')).resolves.toEqual({ id: 'quiz' });
    const [path, options] = fetch.mock.calls[0];
    expect(path).toBe('/api/v1/quizzes');
    // The default base is same-origin, where 'include' sends exactly the cookies 'same-origin' would.
    expect(options.credentials).toBe('include');
    expect(options.headers.get('Authorization')).toBe('Bearer access');
  });

  it('preserves errors and accepts a response without content', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response('{"code":"NOT_FOUND"}', { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 })));
    await expect(request('/play/AB12CD34')).rejects.toMatchObject({ status: 404, details: { code: 'NOT_FOUND' } });
    await expect(request('/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
    expect(describeError(new ApiError(404))).toContain('tapılmadı');
  });
});
