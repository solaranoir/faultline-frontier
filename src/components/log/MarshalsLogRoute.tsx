import { lazy, Suspense, useEffect, useState } from "react";

/**
 * The Marshal's Log stays out of the main bundle (ADR 0004 §8) but is
 * fetched once the app is idle, and rendered directly once it has loaded.
 * A visit before then shows a short fallback; React keeps a fallback up for
 * about 300 ms, which is why it shouldn't be the usual path (issue 172).
 */
type LogModule = typeof import("./MarshalsLogPage");

let loaded: LogModule | null = null;
let loading: Promise<LogModule> | null = null;

function load(): Promise<LogModule> {
  loading ??= import("./MarshalsLogPage").then((module) => (loaded = module));
  return loading;
}

const LazyLog = lazy(() => load().then((module) => ({ default: module.MarshalsLogPage })));

/** Fetch the log's code in the background, after the first page has settled. */
// eslint-disable-next-line react-refresh/only-export-components
export function usePrefetchMarshalsLog() {
  useEffect(() => {
    const idle = (globalThis as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    if (idle) {
      idle(() => void load());
      return;
    }
    const timer = setTimeout(() => void load(), 1500);
    return () => clearTimeout(timer);
  }, []);
}

export function MarshalsLogRoute() {
  const [module] = useState(() => loaded);
  if (module) return <module.MarshalsLogPage />;
  return (
    <Suspense fallback={<p className="mx-auto max-w-4xl px-4 py-10">Opening the Marshal's Log…</p>}>
      <LazyLog />
    </Suspense>
  );
}
