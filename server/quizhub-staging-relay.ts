const API_ORIGIN = 'https://quizhub-api.duckdns.org';
const API_PATH = /^\/api\/v1\/(?:[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*)(?:\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*)*$/;
const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']);
const REFRESH_COOKIE = 'quizhub_refresh';
const HEADER_ALLOWLIST = ['accept', 'authorization', 'content-type', 'if-match', 'if-none-match', 'range'];
const RESPONSE_ALLOWLIST = ['content-type', 'content-disposition', 'content-range', 'accept-ranges',
  'etag', 'last-modified', 'retry-after', 'www-authenticate', 'allow'];
const REQUEST_LIMIT = 4_500_000;
const LARGE_REQUEST_LIMIT = 11 * 1024 * 1024;

type Settings = Readonly<Record<string, string | undefined>>;
type Fetch = typeof fetch;
type StreamRequestInit = RequestInit & { duplex?: 'half' };

function privateHeaders() {
  return new Headers({
    'Cache-Control': 'private, no-store, max-age=0',
    'CDN-Cache-Control': 'no-store',
    'Vercel-CDN-Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
}

function error(status: number, code: string, message: string, extra?: Record<string, string>) {
  const headers = privateHeaders();
  for (const [name, value] of Object.entries(extra ?? {})) headers.set(name, value);
  return Response.json({ code, message }, { status, headers });
}

function configuredOrigins(settings: Settings) {
  const explicit = (settings.QUIZHUB_PREVIEW_ORIGINS ?? '').split(',').map(origin => origin.trim()).filter(Boolean);
  const platformHost = settings.VERCEL_URL;
  if (platformHost && /^[a-z0-9][a-z0-9.-]*\.vercel\.app$/.test(platformHost)) explicit.push('https://' + platformHost);
  return new Set(explicit.filter(origin => {
    try {
      const url = new URL(origin);
      return url.protocol === 'https:' && !url.port && url.origin === origin;
    } catch {
      return false;
    }
  }));
}

function refreshCookie(cookieHeader: string | null) {
  const matches = cookieHeader?.split(';').map(cookie => cookie.trim()).filter(cookie =>
    cookie.startsWith(REFRESH_COOKIE + '=')) ?? [];
  return matches.length === 1 ? matches[0] : undefined;
}

function secureRefreshCookie(value: string) {
  const attributes = new Map<string, string>();
  for (const attribute of value.split(';').slice(1)) {
    const [key, raw = ''] = attribute.split('=', 2);
    const name = key.trim().toLowerCase();
    if (attributes.has(name)) return false;
    attributes.set(name, raw.trim());
  }
  return !attributes.has('domain') && attributes.get('secure') === '' && attributes.get('httponly') === ''
    && attributes.get('samesite')?.toLowerCase() === 'strict' && attributes.get('path') === '/api/v1/auth';
}

function payloadTooLarge() {
  return error(413, 'RELAY_PAYLOAD_TOO_LARGE', 'The request exceeds the Preview relay upload limit.');
}

export async function relay(request: Request, settings: Settings, send: Fetch = fetch): Promise<Response> {
  if (settings.VERCEL_ENV !== 'preview' || settings.QUIZHUB_STAGING_RELAY_ENABLED !== 'true') {
    return error(503, 'STAGING_RELAY_DISABLED', 'The staging relay is disabled.');
  }
  const gatewayHeader = settings.QUIZHUB_STAGING_GATEWAY_HEADER?.toLowerCase();
  const gatewaySecret = settings.QUIZHUB_STAGING_GATEWAY_SECRET;
  if (!gatewayHeader || !/^x-quizhub-[a-z0-9-]{1,50}$/.test(gatewayHeader)
      || !gatewaySecret || !/^[!-~]{16,512}$/.test(gatewaySecret)) {
    return error(503, 'STAGING_RELAY_NOT_CONFIGURED', 'The staging relay gateway is unavailable.');
  }

  const inbound = new URL(request.url);
  if (inbound.pathname.length > 1024 || !API_PATH.test(inbound.pathname)) {
    return error(404, 'RELAY_ROUTE_NOT_FOUND', 'The requested API route is unavailable.');
  }
  const callerOrigin = request.headers.get('origin');
  const safeMethod = request.method === 'GET' || request.method === 'HEAD';
  if (!configuredOrigins(settings).has(inbound.origin)
      || (callerOrigin !== null && callerOrigin !== inbound.origin) || (!safeMethod && callerOrigin === null)) {
    return error(403, 'UNTRUSTED_ORIGIN', 'The request origin is not allowed for this Preview.');
  }
  if (!METHODS.has(request.method)) {
    return error(405, 'RELAY_METHOD_NOT_ALLOWED', 'The requested method is unavailable.',
      { Allow: Array.from(METHODS).join(', ') });
  }
  const requestLimit = settings.VERCEL_SUPPORT_LARGE_REQUEST_BODY === '1' ? LARGE_REQUEST_LIMIT : REQUEST_LIMIT;
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > requestLimit)) return payloadTooLarge();

  const upstream = new URL(API_ORIGIN);
  upstream.pathname = inbound.pathname;
  upstream.search = inbound.search;
  const headers = new Headers({ 'Accept-Encoding': 'identity' });
  for (const header of HEADER_ALLOWLIST) {
    const value = request.headers.get(header);
    if (value !== null) headers.set(header, value);
  }
  if (callerOrigin !== null) headers.set('Origin', callerOrigin);
  const cookie = refreshCookie(request.headers.get('cookie'));
  if (cookie) headers.set('Cookie', cookie);
  headers.set(gatewayHeader, gatewaySecret);

  let overflow = false;
  let received = 0;
  const body = safeMethod ? null : request.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > requestLimit) {
        overflow = true;
        controller.error(new Error('Preview relay upload limit exceeded'));
      } else {
        controller.enqueue(chunk);
      }
    },
  }));
  const options: StreamRequestInit = {
    method: request.method, headers, redirect: 'manual', cache: 'no-store',
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
    ...(body ? { body, duplex: 'half' } : {}),
  };

  try {
    const response = await send(upstream, options);
    const passed = privateHeaders();
    for (const header of RESPONSE_ALLOWLIST) {
      const value = response.headers.get(header);
      if (value !== null) passed.set(header, value);
    }
    for (const cookie of response.headers.getSetCookie()) {
      if (!cookie.startsWith(REFRESH_COOKIE + '=')) continue;
      if (!secureRefreshCookie(cookie)) {
        await response.body?.cancel();
        return error(502, 'UNSAFE_STAGING_COOKIE', 'The staging API returned an invalid refresh cookie.');
      }
      passed.append('Set-Cookie', cookie);
    }
    return new Response(request.method === 'HEAD' ? null : response.body, {
      status: response.status, statusText: response.statusText, headers: passed,
    });
  } catch {
    if (overflow) return payloadTooLarge();
    if (options.signal?.reason?.name === 'TimeoutError') {
      return error(504, 'STAGING_UPSTREAM_TIMEOUT', 'The staging API did not respond in time.');
    }
    return error(502, 'STAGING_UPSTREAM_UNAVAILABLE', 'The staging API could not be reached.');
  }
}
