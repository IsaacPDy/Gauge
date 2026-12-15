import type { GaugeItem } from "./gauges";

/** Usage at or above this share of a limit puts it in the warning strip. */
export const BANNER_PERCENT = 90;

export type GaugeBanner = { gauge: GaugeItem; tone: "warn" | "crit"; reason: "reached" | "near" | "forecast" };

/**
 * The one limit the warning strip should name, or null when nothing needs it: the most-used
 * limit at 90%+, otherwise the first gauge expected to cross its limit this forecast horizon.
 */
export function gaugeBanner(gauges: GaugeItem[]): GaugeBanner | null {
  const worst = [...gauges].sort((a, b) => b.percent - a.percent)[0];
  if (worst && worst.percent >= 100) return { gauge: worst, tone: "crit", reason: "reached" };
  if (worst && worst.percent >= BANNER_PERCENT) return { gauge: worst, tone: "warn", reason: "near" };
  const forecast = gauges.find((g) => g.crossingAt);
  return forecast ? { gauge: forecast, tone: "warn", reason: "forecast" } : null;
}
