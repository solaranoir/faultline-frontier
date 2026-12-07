import type { Expedition } from "../../schemas/expedition";

/**
 * Expeditions are loaded with their page (a lazy chunk), never in the main
 * bundle. Code that must stay in the main bundle (the runner config) looks them
 * up here; the chunk registers them when it loads.
 */
const registered = new Map<string, Expedition>();

export function registerExpeditions(expeditions: readonly Expedition[]): void {
  for (const expedition of expeditions) registered.set(expedition.id, expedition);
}

export function getExpeditionLazily(id: string): Expedition | undefined {
  return registered.get(id);
}
