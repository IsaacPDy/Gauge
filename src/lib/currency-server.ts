import "server-only";
import { getCache } from "@vercel/functions";
import { cache } from "react";
import { after } from "next/server";
import { cookies } from "next/headers";
import { CURRENCY_COOKIE, type Display, type DisplayCurrency, displayFor, parseDisplayCurrency, type UsdPhpRate } from "./currency";
import { CachedRateSchema, createRateSource } from "./fx";

const FX_CACHE_KEY = "limit-gauge:fx:usd-php:v1";
const getUsdPhpRate = createRateSource({
  async read() {
    if (process.env.VERCEL !== "1") return undefined;
    return CachedRateSchema.safeParse(await getCache().get(FX_CACHE_KEY)).data;
  },
  async write(entry) {
    if (process.env.VERCEL === "1") await getCache().set(FX_CACHE_KEY, entry, { name: "USD to PHP exchange rate" });
  },
  schedule: after,
});

export async function getDisplayCurrency(): Promise<DisplayCurrency> {
  return parseDisplayCurrency((await cookies()).get(CURRENCY_COOKIE)?.value);
}

/** The viewer's chosen currency and the rate it is shown at. */
export const getDisplay = cache(async (): Promise<{ display: Display; usdPhp: UsdPhpRate }> => {
  const [currency, usdPhp] = await Promise.all([getDisplayCurrency(), getUsdPhpRate()]);
  return { display: displayFor(currency, usdPhp), usdPhp };
});
