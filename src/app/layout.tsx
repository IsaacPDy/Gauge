import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { PresenceReporter } from "@/components/presence-reporter";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Limit Gauge", template: "%s · Limit Gauge" },
  description: "Monitor cloud usage, quotas and projected overages across providers.",
  // Home-screen installs open full screen, without the browser toolbar. Next emits only the
  // generic mobile-web-app-capable tag; iOS Safari still keys off the apple- prefixed one.
  appleWebApp: { capable: true, title: "Limit Gauge", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes" },
};

const THEME_COLOR = { light: "#e9e8e4", dark: "#000000" } as const;

async function savedTheme() {
  return parseTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export async function generateViewport(): Promise<Viewport> {
  const theme = await savedTheme();
  if (theme) return { themeColor: THEME_COLOR[theme], viewportFit: "cover" };
  return {
    viewportFit: "cover",
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
      { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
    ],
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // With no saved choice the attribute is left off and the OS preference decides (see globals.css).
  const theme = await savedTheme();
  return (
    <html lang="en" data-theme={theme ?? undefined}>
      <body className="min-h-dvh font-sans text-sm antialiased"><PresenceReporter />{children}</body>
    </html>
  );
}
