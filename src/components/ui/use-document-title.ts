import { useEffect } from "react";

export const SITE_NAME = "Faultline Frontier";
export const NOT_FOUND_TITLE = "Page not found";

/** "Circuit Breaker Recovery · Faultline Frontier", or just the site name. */
export function pageTitle(page?: string): string {
  return page ? `${page} · ${SITE_NAME}` : SITE_NAME;
}

export function useDocumentTitle(page?: string) {
  useEffect(() => {
    document.title = pageTitle(page);
  }, [page]);
}
