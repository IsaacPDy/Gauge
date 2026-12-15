import { describe, expect, it, vi } from "vitest";
import { convertUsd, type Display, displayFor, formatCost, formatUsdAs, parseDisplayCurrency, USD_DISPLAY } from "@/lib/currency";
import { formatPerUser } from "@/lib/engine/simulate/format";
import { createRateSource, FALLBACK_PHP_PER_USD, type CachedRate } from "@/lib/fx";

const PESO: Display = { currency: "PHP", rate: 60 };

describe("parseDisplayCurrency", () => {
  it("accepts the supported currencies", () => {
    expect(parseDisplayCurrency("PHP")).toBe("PHP");
    expect(parseDisplayCurrency("USD")).toBe("USD");
  });

  it("falls back to USD for anything else", () => {
    expect(parseDisplayCurrency(undefined)).toBe("USD");
    expect(parseDisplayCurrency("EUR")).toBe("USD");
    expect(parseDisplayCurrency("php")).toBe("USD");
  });
});

describe("displayFor", () => {
  it("uses the peso rate only for PHP", () => {
    const r = { rate: 63.5, date: "2026-10-27", live: true };
    expect(displayFor("PHP", r)).toEqual({ currency: "PHP", rate: 63.5 });
    expect(displayFor("USD", r)).toEqual(USD_DISPLAY);
  });
});

describe("convertUsd", () => {
  it("leaves USD unchanged", () => {
    expect(convertUsd(12.5, USD_DISPLAY)).toBe(12.5);
  });

  it("converts at the display rate", () => {
    expect(convertUsd(2, PESO)).toBe(120);
  });
});

describe("formatUsdAs", () => {
  it("formats dollars", () => {
    expect(formatUsdAs(1234.5, USD_DISPLAY)).toBe("$1,234.50");
  });

  it("formats converted pesos", () => {
    expect(formatUsdAs(10, PESO)).toBe("₱600.00");
  });
});

describe("formatCost", () => {
  it("converts USD amounts to the display currency", () => {
    expect(formatCost(1, "USD", PESO)).toBe("₱60.00");
  });

  it("shows other source currencies as stored, since there is no rate for them", () => {
    expect(formatCost(5, "EUR", PESO)).toBe("€5.00");
  });
});

describe("formatPerUser in pesos", () => {
  it("converts and keeps 3 significant digits for small amounts", () => {
    expect(formatPerUser(0.001, PESO)).toBe("₱0.06");
    expect(formatPerUser(0.0001234, PESO)).toBe("₱0.0074");
  });

  it("uses centavos for ₱1 and above", () => {
    expect(formatPerUser(1, PESO)).toBe("₱60.00");
  });
});

describe("createRateSource", () => {
  const rate = { rate: 63.5, date: "2026-10-27", live: true as const };
  const fallback = { rate: FALLBACK_PHP_PER_USD, date: null, live: false };
  const success = () => Promise.resolve(new Response(JSON.stringify({ date: rate.date, rates: { PHP: rate.rate } })));

  function setup(initial?: CachedRate, fetchRate = vi.fn(success)) {
    let cached = initial;
    let now = 0;
    const pending: (() => Promise<void>)[] = [];
    const deps = {
      read: vi.fn(async () => cached),
      write: vi.fn(async (entry: CachedRate) => { cached = entry; }),
      fetchRate,
      clock: () => now,
      schedule: (task: () => Promise<void>) => { pending.push(task); },
    };
    return {
      deps,
      get: createRateSource(deps),
      advance: (minutes: number) => { now += minutes * 60 * 1000; },
      runRefresh: async () => { await Promise.all(pending.splice(0).map((task) => task())); },
    };
  }

  it("returns the fallback immediately and queues one background request for concurrent readers", async () => {
    const { get, deps, runRefresh } = setup();
    expect(await Promise.all([get(), get(), get()])).toEqual([fallback, fallback, fallback]);
    expect(deps.fetchRate).not.toHaveBeenCalled();
    await runRefresh();
    expect(deps.fetchRate).toHaveBeenCalledTimes(1);
    expect(await get()).toEqual(rate);
    expect(await createRateSource(deps)()).toEqual(rate);
  });

  it("serves a stale shared rate while refreshing and retains it on an outage", async () => {
    const fetchRate = vi.fn(() => Promise.resolve(new Response("offline", { status: 503 })));
    const { get, runRefresh, advance, deps } = setup({ rate, checkedAt: 0 }, fetchRate);
    advance(359);
    expect(await get()).toEqual(rate);
    await runRefresh();
    expect(fetchRate).not.toHaveBeenCalled();
    advance(2);
    expect(await get()).toEqual(rate);
    expect(fetchRate).not.toHaveBeenCalled();
    await runRefresh();
    expect(fetchRate).toHaveBeenCalledTimes(1);
    expect(deps.write).not.toHaveBeenCalled();
    expect(await get()).toEqual(rate);
    await runRefresh();
    expect(fetchRate).toHaveBeenCalledTimes(1);
    advance(11);
    expect(await get()).toEqual(rate);
    await runRefresh();
    expect(fetchRate).toHaveBeenCalledTimes(2);
  });

  it("does not store a malformed response", async () => {
    const { get, deps, runRefresh } = setup(undefined, vi.fn(() => Promise.resolve(new Response(JSON.stringify({ rates: { PHP: -1 } })))));
    expect(await get()).toEqual(fallback);
    await runRefresh();
    expect(deps.write).not.toHaveBeenCalled();
    expect(await get()).toEqual(fallback);
  });
});
