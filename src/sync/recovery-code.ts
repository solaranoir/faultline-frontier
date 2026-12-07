/**
 * The learner key (ADR 0004 §3). The secret is 26 random base32 characters
 * (130 bits), shown once as a recovery code. The learner ID is derived from
 * the secret, so the code alone restores history on a new device; the server
 * stores the ID and a SHA-256 of the secret, never the secret.
 */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const SECRET_LENGTH = 26;
const SECRET = /^[A-Z2-7]{26}$/;

type Random = (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>;
const cryptoRandom: Random = (bytes) => crypto.getRandomValues(bytes);

/** 256 is a multiple of 32, so masking each byte to 5 bits is unbiased. */
export function newSecret(random: Random = cryptoRandom): string {
  return Array.from(random(new Uint8Array(SECRET_LENGTH)), (byte) => ALPHABET[byte & 31]).join("");
}

/** Groups of five for reading aloud or copying by hand; the last group has six. */
export function formatCode(secret: string): string {
  const groups = secret.slice(0, 20).match(/.{5}/g) ?? [];
  return [...groups, secret.slice(20)].join("-");
}

/** The group the learner types back to confirm they saved the code. */
export const lastGroup = (secret: string) => secret.slice(20);

/**
 * Reads a code as typed: case, spaces and dashes don't matter, and the digits
 * people confuse with letters (0, 1, 8) read as O, I and B. Null if it isn't a code.
 */
export function parseCode(input: string): string | null {
  const secret = input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/0/g, "O")
    .replace(/1/g, "I")
    .replace(/8/g, "B");
  return SECRET.test(secret) ? secret : null;
}

/** A UUID (version 8, "custom") from SHA-256 of the secret, domain-separated. */
export async function learnerIdFor(secret: string): Promise<string> {
  const input = new TextEncoder().encode(`faultline-frontier learner id\n${secret}`);
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", input)).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
