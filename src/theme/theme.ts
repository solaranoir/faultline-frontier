/**
 * Theme preference: High Noon (light) and Midnight Watch (dark).
 *
 * Rule (docs/adr/0004-themes.md): a saved explicit choice wins; otherwise
 * follow the OS (`prefers-color-scheme`); with no OS preference, Midnight
 * Watch. The inline script in index.html applies the same rule before first
 * paint; keep the two in step.
 */

export const THEMES = ["high-noon", "midnight"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_LABELS: Record<Theme, string> = {
  "high-noon": "High Noon",
  midnight: "Midnight Watch",
};

/** Its own key, separate from learner progress. */
export const THEME_STORAGE_KEY = "faultline-frontier:theme";

const LIGHT_QUERY = "(prefers-color-scheme: light)";

export function isTheme(value: unknown): value is Theme {
  return THEMES.includes(value as Theme);
}

export function loadSavedTheme(): Theme | null {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(saved) ? saved : null;
  } catch {
    return null;
  }
}

/** Returns false when storage is unavailable (private mode, quota). */
export function saveTheme(theme: Theme): boolean {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    return true;
  } catch {
    return false;
  }
}

function lightQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function"
    ? window.matchMedia(LIGHT_QUERY)
    : null;
}

export function getSystemTheme(): Theme {
  return lightQuery()?.matches ? "high-noon" : "midnight";
}

/** Calls back when the OS colour scheme changes. Returns an unsubscribe. */
export function onSystemThemeChange(callback: (theme: Theme) => void): () => void {
  const query = lightQuery();
  if (!query) return () => {};
  const listener = () => callback(query.matches ? "high-noon" : "midnight");
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export function resolveTheme(): Theme {
  return loadSavedTheme() ?? getSystemTheme();
}

/** Sets <html data-theme> and keeps the browser chrome colour in step. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;

  const background = getComputedStyle(root)
    .getPropertyValue("--color-ff-background")
    .trim();
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor && background) themeColor.setAttribute("content", background);
}
