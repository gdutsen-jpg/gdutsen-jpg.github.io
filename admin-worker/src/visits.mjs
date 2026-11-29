const encoder = new TextEncoder();
const unavailable = { error: 'Visit statistics are temporarily unavailable.' };

function normalizedIp(value) {
  if (typeof value !== 'string') return null;
  const address = value.trim();
  if (!address || address.length > 45 || !/^[0-9a-f:.]+$/i.test(address)) return null;
  if (address.includes(':')) {
    try {
      return new URL(`http://[${address}]/`).hostname.slice(1, -1);
    } catch {
      return null;
    }
  }
  const pieces = address.split('.');
  if (pieces.length !== 4 || pieces.some((piece) => !/^\d{1,3}$/.test(piece) || Number(piece) > 255)) return null;
  return pieces.map(Number).join('.');
}

async function visitorIdentity(secret, ip) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(`gomoku-album-visitor-v1\0${ip}`));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function visitSecret(env) {
  const secret = env.VISIT_KEY ?? env.SESSION_KEY;
  return typeof secret === 'string' && secret.length >= 32 && env.VISITS ? secret : null;
}

async function counterData(env, path, secret, ip) {
  const identity = await visitorIdentity(secret, ip);
  const response = await env.VISITS.getByName('album').fetch(`https://counter.internal${path}`, {
    method: 'POST',
    body: identity,
  });
  return response.ok ? response.json() : null;
}

export async function handleVisit(request, env) {
  const responseHeaders = { 'Cache-Control': 'no-store', Vary: 'Origin' };
  const reply = (body, status = 200, extra = {}) => Response.json(body, {
    status,
    headers: { ...responseHeaders, ...extra },
  });
  const origins = typeof env.VISIT_ORIGINS === 'string' ? env.VISIT_ORIGINS.split(',').map((value) => value.trim()).filter(Boolean) : [];
  if (!origins.length) return reply(unavailable, 503);

  const origin = request.headers.get('Origin');
  if (!origin || origin === 'null' || !origins.includes(origin)) return reply({ error: 'Origin not allowed.' }, 403);
  responseHeaders['Access-Control-Allow-Origin'] = origin;
  if (request.method !== 'POST') return reply({ error: 'Use POST for visits.' }, 405, { Allow: 'POST' });

  const secret = visitSecret(env);
  if (!secret) return reply(unavailable, 503);
  const ip = normalizedIp(request.headers.get('CF-Connecting-IP'));
  if (!ip) return reply(unavailable, 400);

  try {
    const stats = await counterData(env, '/record', secret, ip);
    if (!Number.isSafeInteger(stats?.visits) || !Number.isSafeInteger(stats?.uniqueIps) ||
        stats.uniqueIps < 1 || stats.uniqueIps > stats.visits) return reply(unavailable, 503);
    return reply({ visits: stats.visits, uniqueIps: stats.uniqueIps });
  } catch {
    return reply(unavailable, 503);
  }
}

export async function handleVisitLookup(input, env) {
  const ip = normalizedIp(input.ip);
  if (!ip) return Response.json({ error: '请输入有效的 IPv4 或 IPv6 地址。' }, { status: 422 });
  const secret = visitSecret(env);
  if (!secret) return Response.json(unavailable, { status: 503 });

  try {
    const data = await counterData(env, '/lookup', secret, ip);
    if (Number.isSafeInteger(data?.visits) && data.visits >= 0) return Response.json({ visits: data.visits });
  } catch {
    // Keep storage errors and visitor identities out of the response.
  }
  return Response.json(unavailable, { status: 503 });
}

export class VisitCounter {
  constructor(state) {
    this.storage = state.storage;
    this.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS visitor_ids (
        id TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 64),
        visits INTEGER NOT NULL DEFAULT 1 CHECK (visits > 0)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS visit_totals (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        visits INTEGER NOT NULL DEFAULT 0,
        unique_ips INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO visit_totals (id) VALUES (1) ON CONFLICT(id) DO NOTHING;
    `);
  }

  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (request.method !== 'POST' || (pathname !== '/record' && pathname !== '/lookup')) {
      return new Response(null, { status: 404 });
    }
    const visitorId = await request.text();
    if (!/^[a-f0-9]{64}$/.test(visitorId)) return new Response(null, { status: 400 });

    const { storage } = this;
    if (pathname === '/lookup') {
      const [match] = storage.sql.exec('SELECT visits FROM visitor_ids WHERE id = ?', visitorId).toArray();
      return Response.json({ visits: match?.visits ?? 0 });
    }
    const totals = storage.transactionSync(() => {
      const visitor = storage.sql.exec(`
        INSERT INTO visitor_ids (id) VALUES (?)
        ON CONFLICT(id) DO UPDATE SET visits = visitor_ids.visits + 1
        RETURNING visits
      `, visitorId).one();
      return storage.sql.exec(`
        UPDATE visit_totals SET visits = visits + 1, unique_ips = unique_ips + ?
        WHERE id = 1 RETURNING visits, unique_ips AS uniqueIps
      `, Number(visitor.visits === 1)).one();
    });
    return Response.json(totals);
  }
}
