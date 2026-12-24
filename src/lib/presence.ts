// Access Monitoring: handles POST /api/presence, sent by presence-client.ts, on Cloudflare Workers and Vercel.
// Needs ACCESS_MONITOR_KEY (secret); does nothing without it. Never import it in browser code.
export type PresenceEnv = { ACCESS_MONITOR_URL?: string; ACCESS_MONITOR_KEY?: string };

const WINDOW = 30 * 60_000;
const MAX_PER_ADDRESS = 300;
const recent = new Map<string, number[]>();

/** Enough for a whole office behind one address, but it cannot flood the dashboard. */
export function allowed(ip: string, now = Date.now()): boolean {
  const times = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW);
  if (times.length >= MAX_PER_ADDRESS) return false;
  if (recent.size >= 5_000) recent.clear();
  recent.set(ip, [...times, now]);
  return true;
}

const coordinate = (v: unknown) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const text = (v: unknown, max: number) => (typeof v === 'string' && v ? v.slice(0, max) : null);
const country = (v: unknown) => (typeof v === 'string' && /^[A-Z]{2}$/.test(v) ? v : null);
function decode(v: string | null) {
  try { return v && decodeURIComponent(v); } catch { return v; }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Only these four fields are taken from the browser; the place and device come from the request itself. */
export function buildPresence(req: Request, body: string) {
  if (body.length > 1_000) return null;
  const { id, deviceId, seq, state } = JSON.parse(body) as Record<string, unknown>;
  if (typeof id !== 'string' || !UUID.test(id) || typeof deviceId !== 'string' || !UUID.test(deviceId)) return null;
  if (!Number.isInteger(seq) || !['open', 'background', 'closed'].includes(state as string)) return null;
  const h = req.headers;
  const cf = (req as Request & { cf?: Record<string, unknown> }).cf;
  const place = cf
    ? { ip: h.get('cf-connecting-ip'), country: country(cf.country), region: text(cf.region, 100), city: text(cf.city, 200), latitude: coordinate(cf.latitude), longitude: coordinate(cf.longitude) }
    : {
        ip: h.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
        country: country(h.get('x-vercel-ip-country')),
        region: text(h.get('x-vercel-ip-country-region'), 100),
        city: text(decode(h.get('x-vercel-ip-city')), 200),
        latitude: coordinate(h.get('x-vercel-ip-latitude')),
        longitude: coordinate(h.get('x-vercel-ip-longitude')),
      };
  return { id, deviceId, seq, state, ...place, userAgent: text(h.get('user-agent'), 512) };
}

/** Always answers 204, and never throws, so monitoring can never break the app. */
export async function handlePresence(req: Request, env: PresenceEnv, later: (work: Promise<void>) => unknown = (work) => work): Promise<Response> {
  const done = new Response(null, { status: 204 });
  try {
    const origin = req.headers.get('origin');
    if (!env.ACCESS_MONITOR_KEY || !origin || new URL(origin).host !== (req.headers.get('host') ?? new URL(req.url).host)) return done;
    const presence = buildPresence(req, await req.text());
    if (!presence || !allowed(presence.ip ?? 'unknown')) return done;
    await later(send(presence, env));
  } catch {
    console.warn('[access-monitor] presence not reported');
  }
  return done;
}

async function send(presence: object, env: PresenceEnv): Promise<void> {
  try {
    const res = await fetch(`${env.ACCESS_MONITOR_URL || 'https://access-monitoring.vercel.app'}/api/presence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.ACCESS_MONITOR_KEY}` },
      body: JSON.stringify(presence),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) console.warn(`[access-monitor] presence refused: ${res.status}`);
  } catch {
    console.warn('[access-monitor] presence not delivered');
  }
}
