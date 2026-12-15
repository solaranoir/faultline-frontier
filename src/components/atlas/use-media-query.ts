import { useCallback, useSyncExternalStore } from "react";

/**
 * Whether a media query matches, kept current. False where matchMedia is
 * missing (tests, very old browsers), so those get the single-column layout.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const list = window.matchMedia(query);
      list.addEventListener?.("change", notify);
      return () => list.removeEventListener?.("change", notify);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => typeof window.matchMedia === "function" && window.matchMedia(query).matches,
    () => false
  );
}

/** From 1024px the inspector sits beside the list; below, details open inline (freeze 17). */
export const INSPECTOR_QUERY = "(min-width: 1024px)";

/** From 768px the map and the list show together; below, a switcher picks one (freeze 17). */
export const MAP_QUERY = "(min-width: 768px)";
