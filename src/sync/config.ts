/**
 * Where the learner log API is, if this deployment offers sync: the web
 * container's runtime config (deploy/web) first, then VITE_LOG_URL. With
 * neither, sync isn't offered and the app is local only.
 */
export function logUrlFromEnv(
  runtime: unknown = (globalThis as { __FAULTLINE_CONFIG__?: unknown }).__FAULTLINE_CONFIG__,
  built: string | undefined = import.meta.env.VITE_LOG_URL
): string | null {
  const fromRuntime =
    typeof runtime === "object" && runtime !== null ? (runtime as Record<string, unknown>).logUrl : undefined;
  for (const url of [fromRuntime, built]) {
    if (typeof url === "string" && /^https?:\/\/[^\s]+$/.test(url)) return url;
  }
  return null;
}
