export const THEME_COOKIE = "cw_theme";

export type Theme = "light" | "dark";

/** The saved theme, or null when none is saved and the OS preference decides. */
export function parseTheme(value: string | undefined | null): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}
