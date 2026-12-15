import { describe, expect, it } from "vitest";
import { gaugeBanner } from "@/lib/data/gauge-banner";
import type { GaugeItem } from "@/lib/data/gauges";
import { gaugeColor, litSegments } from "@/components/gauge";

const g = (key: string, percent: number, crossingAt: string | null = null): GaugeItem => ({
  key,
  metricName: key,
  scopeName: "proj",
  unit: "bytes",
  limit: 100,
  current: percent,
  percent,
  projectedPercent: null,
  crossingAt,
  href: "/usage",
  isDemo: false,
  stale: false,
});

describe("gaugeBanner", () => {
  it("shows nothing when every limit is comfortable", () => {
    expect(gaugeBanner([g("a", 40), g("b", 89)])).toBeNull();
    expect(gaugeBanner([])).toBeNull();
  });

  it("names the most-used limit at 90% or more", () => {
    expect(gaugeBanner([g("a", 92), g("b", 95)])).toMatchObject({ gauge: { key: "b" }, tone: "warn", reason: "near" });
  });

  it("is critical once a limit is reached", () => {
    expect(gaugeBanner([g("a", 104), g("b", 95)])).toMatchObject({ gauge: { key: "a" }, tone: "crit", reason: "reached" });
  });

  it("falls back to a forecast crossing", () => {
    expect(gaugeBanner([g("a", 60), g("b", 50, "2026-12-22T00:00:00Z")])).toMatchObject({ gauge: { key: "b" }, reason: "forecast" });
  });
});

describe("gauge segments", () => {
  it("lights segments in proportion, at least one for any usage, capped at full", () => {
    expect(litSegments(null)).toBe(0);
    expect(litSegments(0)).toBe(0);
    expect(litSegments(0.5)).toBe(1);
    expect(litSegments(50)).toBe(7);
    expect(litSegments(250)).toBe(14);
  });

  it("uses the same bands as the usage bars", () => {
    expect(gaugeColor(10)).toBe("var(--ok)");
    expect(gaugeColor(50)).toBe("var(--info)");
    expect(gaugeColor(75)).toBe("var(--warn)");
    expect(gaugeColor(90)).toBe("var(--crit)");
  });
});
