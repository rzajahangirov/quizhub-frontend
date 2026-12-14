import { describe, expect, it, vi } from 'vitest';
import { relay } from '../../server/quizhub-staging-relay';

const origin = 'https://quizhub-fixture.vercel.app';
const secret = 'fixture-secret-not-for-deploy';
const settings = {
  VERCEL_ENV: 'preview', VERCEL_URL: new URL(origin).host, QUIZHUB_STAGING_RELAY_ENABLED: 'true',
  QUIZHUB_STAGING_GATEWAY_HEADER: 'X-QuizHub-Staging-Gateway', QUIZHUB_STAGING_GATEWAY_SECRET: secret,
};
const request = (path: string, init?: RequestInit) => new Request(origin + path, init);

describe('protected Preview relay', () => {
  it('forwards only app credentials and keeps the target, status and query parameters', async () => {
    const send = vi.fn<typeof fetch>(async () => Response.json({ code: 'ATTEMPT_EXPIRED' }, { status: 409, headers: {
      'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*', 'Retry-After': '3',
    }}));
    const reply = await relay(request('/api/v1/live/sessions/abc-123?wait=3&cursor=a%2Bb&wait=4', {
      headers: { Authorization: 'Bearer app-token', Cookie: 'vercel_session=x; quizhub_refresh=quiz-token',
        'X-QuizHub-Staging-Gateway': 'forged', 'X-Forwarded-For': '127.0.0.1', 'X-Original-URL': '/admin' },
    }), settings, send);
    const [target, init] = send.mock.calls[0];
    const headers = new Headers(init?.headers);
    expect(String(target)).toBe('https://quizhub-api.duckdns.org/api/v1/live/sessions/abc-123?wait=3&cursor=a%2Bb&wait=4');
    expect(headers.get('authorization')).toBe('Bearer app-token');
    expect(headers.get('cookie')).toBe('quizhub_refresh=quiz-token');
    expect(headers.get('x-quizhub-staging-gateway')).toBe(secret);
    expect(headers.has('x-forwarded-for')).toBe(false);
    expect(headers.has('x-original-url')).toBe(false);
    expect(init?.redirect).toBe('manual');
    expect(reply.status).toBe(409);
    expect(reply.headers.get('retry-after')).toBe('3');
    expect(reply.headers.get('cache-control')).toContain('no-store');
    expect(reply.headers.has('access-control-allow-origin')).toBe(false);
  });

  it('streams multipart data unchanged and forwards its exact trusted Origin', async () => {
    const form = new FormData();
    form.set('file', new File([new Uint8Array([0, 127, 255])], 'sample.webp', { type: 'image/webp' }));
    const input = request('/api/v1/media', { method: 'POST', headers: { Origin: origin }, body: form });
    const original = new Uint8Array(await input.clone().arrayBuffer());
    const send = vi.fn<typeof fetch>(async (_url, init) => {
      expect(new Headers(init?.headers).get('origin')).toBe(origin);
      expect(new Headers(init?.headers).get('content-type')).toBe(input.headers.get('content-type'));
      expect(new Uint8Array(await new Response(init?.body).arrayBuffer())).toEqual(original);
      return Response.json({ data: { id: 'fixture' } }, { status: 201 });
    });
    expect((await relay(input, settings, send)).status).toBe(201);
    expect(send).toHaveBeenCalledOnce();
  });

  it('preserves binary downloads and attaches no cacheable or hop-by-hop metadata', async () => {
    const bytes = new Uint8Array([37, 80, 68, 70, 0, 255]);
    const send = vi.fn<typeof fetch>(async () => new Response(bytes, { status: 206, headers: {
      'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename=quiz.pdf',
      'Content-Range': 'bytes 0-5/6', 'Content-Length': '6', 'Transfer-Encoding': 'chunked',
    }}));
    const reply = await relay(request('/api/v1/quizzes/id/results.pdf'), settings, send);
    expect(reply.status).toBe(206);
    expect(reply.headers.get('content-disposition')).toBe('attachment; filename=quiz.pdf');
    expect(reply.headers.get('content-range')).toBe('bytes 0-5/6');
    expect(reply.headers.has('content-length')).toBe(false);
    expect(reply.headers.has('transfer-encoding')).toBe(false);
    expect(new Uint8Array(await reply.arrayBuffer())).toEqual(bytes);
  });

  it('keeps each valid refresh cookie, including deletion, separate and intact', async () => {
    const cookie = 'quizhub_refresh=fixture; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Strict';
    const cleared = 'quizhub_refresh=; Path=/api/v1/auth; Max-Age=0; HttpOnly; Secure; SameSite=Strict';
    const headers = new Headers();
    headers.append('Set-Cookie', cookie);
    headers.append('Set-Cookie', cleared);
    headers.append('Set-Cookie', 'upstream_internal=discard');
    const reply = await relay(request('/api/v1/auth/logout', { method: 'POST', headers: { Origin: origin } }),
      settings, async () => new Response(null, { status: 204, headers }));
    expect(reply.status).toBe(204);
    expect(reply.headers.getSetCookie()).toEqual([cookie, cleared]);
  });

  it.each([
    'Domain = duckdns.org',
    'SameSite=None',
    'Path=/',
  ])('rejects refresh cookies with a conflicting %s attribute', async invalid => {
    const response = await relay(request('/api/v1/auth/login', { method: 'POST', headers: { Origin: origin } }),
      settings, async () => new Response('discarded', { headers: {
        'Set-Cookie': 'quizhub_refresh=fixture; Secure; HttpOnly; SameSite=Strict; Path=/api/v1/auth; ' + invalid,
      }}));
    expect(response.status).toBe(502);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('fails closed for an unapproved host, origin, environment, missing secret or smuggled path', async () => {
    const send = vi.fn<typeof fetch>();
    const blocked = [
      [request('/api/v1/auth/refresh', { method: 'POST' }), settings, 403],
      [request('/api/v1/auth/refresh', { method: 'POST', headers: { Origin: 'https://foreign.example' } }), settings, 403],
      [new Request('https://foreign.example/api/v1/discover/categories'), settings, 403],
      [request('/api/v1/%2f%2fforeign.example'), settings, 404],
      [request('/api/v1/%2e%2e/admin'), settings, 404],
      [request('/api/v1//health'), settings, 404],
      [request('/api/v1/discover/categories'), { ...settings, VERCEL_ENV: 'development' }, 503],
      [request('/api/v1/discover/categories'), { ...settings, QUIZHUB_STAGING_GATEWAY_SECRET: undefined }, 503],
    ] as const;
    for (const [input, config, status] of blocked) {
      expect((await relay(input, config, send)).status).toBe(status);
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('routes rewritten multi-segment paths and drops only the routing parameter', async () => {
    const send = vi.fn<typeof fetch>(async () => Response.json({ data: {} }));
    for (const path of [
      '/api/quizhub-relay?__quizhub_path=live/sessions/abc-123/state&wait=3',
      '/api/quizhub-relay?wait=3&__quizhub_path=live%2Fsessions%2Fabc-123%2Fstate',
      '/api/v1/live/sessions/abc-123/state?__quizhub_path=live/sessions/abc-123/state&wait=3',
    ]) {
      expect((await relay(request(path), settings, send)).status).toBe(200);
    }
    expect(send.mock.calls.map(([target]) => String(target))).toEqual(Array(3).fill(
      'https://quizhub-api.duckdns.org/api/v1/live/sessions/abc-123/state?wait=3'));
  });

  it('serves the production domain only in production, with the same safeguards', async () => {
    const production = 'https://quizhub-fixture-prod.vercel.app';
    const live = { ...settings, VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: new URL(production).host };
    const send = vi.fn<typeof fetch>(async () => Response.json({ data: {} }));
    const login = (site: string) => new Request(site + '/api/quizhub-relay?__quizhub_path=auth/login',
      { method: 'POST', headers: { Origin: site } });
    expect((await relay(login(production), live, send)).status).toBe(200);
    expect(String(send.mock.calls[0][0])).toBe('https://quizhub-api.duckdns.org/api/v1/auth/login');
    expect((await relay(login('https://quiz.example.az'), { ...live, QUIZHUB_RELAY_ORIGINS: 'https://quiz.example.az' }, send)).status).toBe(200);
    expect((await relay(login(production), { ...live, VERCEL_ENV: 'preview' }, send)).status).toBe(403);
    expect((await relay(login(production), { ...live, QUIZHUB_STAGING_RELAY_ENABLED: 'false' }, send)).status).toBe(503);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('rejects missing, repeated or smuggled routing parameters', async () => {
    const send = vi.fn<typeof fetch>();
    for (const path of [
      '/api/quizhub-relay',
      '/api/quizhub-relay?__quizhub_path=auth/login&__quizhub_path=admin/users',
      '/api/quizhub-relay?__quizhub_path=../admin',
      '/api/quizhub-relay?__quizhub_path=%2F%2Fforeign.example',
      '/api/quizhub-relay?__quizhub_path=',
    ]) {
      expect((await relay(request(path), settings, send)).status, path).toBe(404);
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('rejects large requests early unless the Vercel large-body option is explicitly enabled', async () => {
    const input = request('/api/v1/media', { method: 'POST', headers: { Origin: origin, 'Content-Length': '5000000' } });
    const send = vi.fn<typeof fetch>(async () => Response.json({ data: {} }, { status: 201 }));
    expect((await relay(input, settings, send)).status).toBe(413);
    expect(send).not.toHaveBeenCalled();
    expect((await relay(input, { ...settings, VERCEL_SUPPORT_LARGE_REQUEST_BODY: '1' }, send)).status).toBe(201);
  });

  it('enforces the upload limit for requests without Content-Length', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(4_600_000));
        controller.close();
      },
    });
    const init: RequestInit & { duplex: 'half' } = { method: 'POST', headers: { Origin: origin }, body, duplex: 'half' };
    const reply = await relay(request('/api/v1/media', init), settings, async (_url, options) => {
      await new Response(options?.body).arrayBuffer();
      return Response.json({ data: {} }, { status: 201 });
    });
    expect(reply.status).toBe(413);
  });

  it('streams large exports without buffering a full copy', async () => {
    let count = 0;
    const source = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (count++ === 6) controller.close();
        else controller.enqueue(new Uint8Array(1024 * 1024));
      },
    });
    const response = await relay(request('/api/v1/quizzes/id/results.xlsx'), settings,
      async () => new Response(source, { headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }}));
    expect(response.status).toBe(200);
    let length = 0;
    const reader = response.body!.getReader();
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
    }
    expect(length).toBe(6 * 1024 * 1024);
  });

  it('returns a safe gateway error without a secret or upstream exception text', async () => {
    const reply = await relay(request('/api/v1/discover/categories'), settings, async () => { throw new Error(secret); });
    expect(reply.status).toBe(502);
    expect(await reply.text()).not.toContain(secret);
  });
});
