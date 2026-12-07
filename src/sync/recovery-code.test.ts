import { describe, expect, it } from "vitest";

import { formatCode, lastGroup, learnerIdFor, newSecret, parseCode } from "./recovery-code";

describe("recovery code", () => {
  it("is 26 base32 characters, shown in groups of five with a last group of six", () => {
    const secret = newSecret();
    expect(secret).toMatch(/^[A-Z2-7]{26}$/);
    expect(formatCode(secret)).toMatch(/^[A-Z2-7]{5}(-[A-Z2-7]{5}){3}-[A-Z2-7]{6}$/);
    expect(lastGroup(secret)).toBe(formatCode(secret).split("-").at(-1));
  });

  it("uses every character with equal weight (each byte masked to 5 bits)", () => {
    const counter = new Uint8Array(26);
    let next = 0;
    const secret = newSecret((bytes) => {
      bytes.set(counter.map(() => next++ * 8));
      return bytes;
    });
    // Byte n*8 & 31: 0, 8, 16, 24, 0, ... → A, I, Q, Y, A, ...
    expect(secret.slice(0, 5)).toBe("AIQYA");
  });

  it("reads codes as typed: case, spaces, dashes and look-alike digits don't matter", () => {
    const secret = "OIBCDEFGHJKLMNOPQRSTUVWXYZ";
    expect(parseCode(formatCode(secret))).toBe(secret);
    expect(parseCode(" oibcd efghj-klmno pqrst uvwxyz ")).toBe(secret);
    expect(parseCode("01BCD-EFGHJ-KLMNO-PQRST-UVWXYZ")).toBe(secret);
    expect(parseCode("ABC")).toBeNull();
    expect(parseCode(`${secret}A`)).toBeNull();
    expect(parseCode("9".repeat(26))).toBeNull();
  });

  it("derives the same learner ID from the same code, a UUID, unlike the secret", async () => {
    const a = await learnerIdFor("AAAAABBBBBCCCCCDDDDDEEEEEE");
    expect(a).toBe(await learnerIdFor("AAAAABBBBBCCCCCDDDDDEEEEEE"));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await learnerIdFor("AAAAABBBBBCCCCCDDDDDEEEEEF")).not.toBe(a);
  });
});
