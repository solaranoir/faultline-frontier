/**
 * The engine's version, stamped on every exported lab record (ticket 105).
 * Bump it when a change would make an old record re-execute differently;
 * the golden trace (engine-core.test.ts) is the check. Records from another
 * engine version are rejected, never migrated.
 */
export const ENGINE_VERSION = "7.4.0";
