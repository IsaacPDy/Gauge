import { z } from "zod";
import type { UsdPhpRate } from "./currency";

/** ECB reference rates via Frankfurter, published once per working day. */
const SOURCE_URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=PHP";
export const FALLBACK_PHP_PER_USD = 64;
const FALLBACK: UsdPhpRate = { rate: FALLBACK_PHP_PER_USD, date: null, live: false };
const LIVE_TTL_MS = 6 * 60 * 60 * 1000;
const RETRY_AFTER_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 3000;

const Body = z.object({ date: z.string(), rates: z.object({ PHP: z.number().positive() }) });
export const CachedRateSchema = z.object({
  rate: z.object({ rate: z.number().positive(), date: z.string(), live: z.literal(true) }),
  checkedAt: z.number(),
});

export type CachedRate = z.infer<typeof CachedRateSchema>;

type RateSourceOptions = {
  read: () => Promise<CachedRate | undefined>;
  write: (entry: CachedRate) => Promise<void>;
  schedule: (task: () => Promise<void>) => void;
  fetchRate?: typeof fetch;
  clock?: () => number;
};

/** Serve the last successful rate while a stale or missing rate refreshes after the response. */
export function createRateSource({ read, write, schedule, fetchRate = fetch, clock = Date.now }: RateSourceOptions) {
  let latest: CachedRate | undefined;
  let nextCheckAt = -Infinity;
  let checking: Promise<void> | undefined;
  let refreshing = false;

  async function refresh() {
    try {
      const response = await fetchRate(SOURCE_URL, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = Body.parse(await response.json());
      latest = { rate: { rate: body.rates.PHP, date: body.date, live: true }, checkedAt: clock() };
      nextCheckAt = latest.checkedAt + LIVE_TTL_MS;
      await write(latest);
    } catch (error) {
      console.warn("[fx] Rate refresh failed:", error instanceof Error ? error.message : error);
    } finally {
      refreshing = false;
    }
  }

  async function checkCache() {
    try {
      const cached = await read();
      if (cached && (!latest || cached.checkedAt > latest.checkedAt)) latest = cached;
    } catch (error) {
      console.warn("[fx] Rate cache read failed:", error instanceof Error ? error.message : error);
    }
    const now = clock();
    const freshUntil = latest ? latest.checkedAt + LIVE_TTL_MS : -Infinity;
    if (freshUntil > now) {
      nextCheckAt = freshUntil;
      return;
    }
    nextCheckAt = now + RETRY_AFTER_MS;
    refreshing = true;
    schedule(refresh);
  }

  return async function getUsdPhpRate(): Promise<UsdPhpRate> {
    if (clock() >= nextCheckAt && !refreshing) {
      checking ??= checkCache().finally(() => { checking = undefined; });
      await checking;
    }
    return latest?.rate ?? FALLBACK;
  };
}
