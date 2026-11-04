"use client";

import { Moon, Sun } from "lucide-react";
import { THEME_COOKIE, type Theme } from "@/lib/theme";

function currentTheme(): Theme {
  const saved = document.documentElement.dataset.theme;
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * Flips between light and dark. The choice is saved in a cookie that the root layout
 * reads, so the next page load renders in the right theme without a flash.
 * Both icons are rendered and CSS shows the one for the active theme, so the server
 * markup never has to guess the OS preference.
 */
export function ThemeToggle() {
  const toggle = () => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    // Keep the mobile browser chrome in step until the next full load re-renders the viewport tags.
    const color = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      meta.removeAttribute("media");
      meta.content = color;
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className="theme-toggle inline-flex size-10 items-center justify-center rounded-md md:size-8 text-muted hover:bg-surface-2 hover:text-text"
      aria-label="Toggle light and dark mode"
      title="Toggle light and dark mode"
    >
      <Sun className="theme-toggle-sun size-4" aria-hidden />
      <Moon className="theme-toggle-moon size-4" aria-hidden />
    </button>
  );
}
