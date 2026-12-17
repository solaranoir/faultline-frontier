// Published definition digests (7.6, issue 118; DESIGN-FREEZE 20).
// A published version never changes: publishing adds its digest here, and
// `lifecycle.test.ts` fails if a published or retired definition no longer
// matches. Entries are never removed. Nothing is published yet: publication
// waits on the owner's sign-off (decision issue 372, item 7).

/** `definitionId@version` → SHA-256 digest of its canonical JSON. */
export const PUBLISHED_DIGESTS: Readonly<Record<string, string>> = {};
