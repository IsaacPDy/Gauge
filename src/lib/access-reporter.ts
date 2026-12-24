// Access Monitoring reporter. Copy this file into a Next.js app and call reportAccess() on the server.
// Needs ACCESS_MONITOR_URL and ACCESS_MONITOR_KEY; does nothing without them. Never import it in
// client components. It never throws and never delays the response.
import { headers } from "next/headers";
import { after } from "next/server";

export type AccessEvent = {
  type: "login_success" | "login_failed" | "signup" | "active" | "visit";
  userId?: string | null;
  email?: string | null;
  name?: string | null;
  method?: "email" | "google" | "other";
};

const ACTIVE_WINDOW = 30 * 60_000;
const TIMEOUT = 2_000;
const recent = new Map<string, number>();

const enabled = () =>
  !!process.env.ACCESS_MONITOR_URL &&
  !!process.env.ACCESS_MONITOR_KEY &&
  (process.env.VERCEL_ENV === "production" || process.env.ACCESS_MONITOR_FORCE === "1");

function decode(value: string | null): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function coordinate(value: string | null): number | null {
  const n = value ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Someone may type a password into the email box, so only real addresses are sent. */
const validEmail = (v: string | null | undefined) => {
  const email = v?.trim().toLowerCase();
  return email && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
};

/** The random id presence-client.ts keeps in this browser. */
const deviceId = (h: Pick<Headers, "get">) => h.get("cookie")?.match(/(?:^|;\s*)am_device=([0-9a-f-]{36})(?:;|$)/)?.[1] ?? null;

export function buildEvent(event: AccessEvent, h: Pick<Headers, "get">) {
  return {
    id: crypto.randomUUID(),
    type: event.type,
    occurredAt: new Date().toISOString(),
    userId: event.userId ?? null,
    email: validEmail(event.email),
    name: event.name?.slice(0, 200) || null,
    method: event.method ?? null,
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    country: h.get("x-vercel-ip-country")?.match(/^[A-Z]{2}$/)?.[0] ?? null,
    region: h.get("x-vercel-ip-country-region")?.slice(0, 100) ?? null,
    city: decode(h.get("x-vercel-ip-city"))?.slice(0, 200) ?? null,
    latitude: coordinate(h.get("x-vercel-ip-latitude")),
    longitude: coordinate(h.get("x-vercel-ip-longitude")),
    userAgent: h.get("user-agent")?.slice(0, 512) ?? null,
    deviceId: deviceId(h),
  };
}

/** True when this user, address and browser already reported "active" from this server recently. */
export function throttled(key: string, now = Date.now()): boolean {
  const last = recent.get(key);
  if (last !== undefined && now - last < ACTIVE_WINDOW) return true;
  if (recent.size >= 5_000) recent.clear();
  recent.set(key, now);
  return false;
}

export async function deliver(payload: ReturnType<typeof buildEvent>): Promise<boolean> {
  try {
    const res = await fetch(`${process.env.ACCESS_MONITOR_URL}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.ACCESS_MONITOR_KEY}` },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!res.ok) console.warn(`[access-monitor] event refused: ${res.status}`);
    return res.ok;
  } catch {
    console.warn("[access-monitor] event not delivered");
    return false;
  }
}

export async function reportAccess(event: AccessEvent): Promise<void> {
  if (!enabled()) return;
  try {
    const payload = buildEvent(event, await headers());
    const key = `${payload.userId ?? payload.email}|${payload.ip}|${payload.userAgent}|${payload.deviceId}`;
    if (event.type === "active" && throttled(key)) return;
    after(async () => {
      if (!(await deliver(payload)) && event.type === "active") recent.delete(key);
    });
  } catch {
    console.warn("[access-monitor] event not reported");
  }
}
