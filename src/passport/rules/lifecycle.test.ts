import { describe, expect, it } from "vitest";

import {
  competencyDefinitions,
  PUBLISHED_DIGESTS,
  qualificationDefinitions,
  sealDefinitions,
  stampDefinitions,
  type QualificationDefinition,
} from "../definitions";
import { canonicalDefinition, canTransition, currentDefinitions, definitionDigest, transition } from "./lifecycle";

/** The publication lifecycle and version digests (issue 118; P6-05-09; decision issue 365, item 6). */

const q = (version: number, status: QualificationDefinition["status"]): QualificationDefinition => ({
  id: "Q",
  version,
  status,
  title: `Q v${version}`,
  requirement: { type: "unavailable", id: "Q/u", reason: "test" },
  draftReasons: [],
});

describe("the lifecycle", () => {
  it("moves draft → review → published → retired, and a review can go back to draft", () => {
    expect(transition(transition(transition(q(1, "draft"), "review"), "published"), "retired").status).toBe("retired");
    expect(canTransition("review", "draft")).toBe(true);
  });

  it("refuses every other move: a published version can't be edited back into a draft", () => {
    expect(() => transition(q(1, "draft"), "published")).toThrow();
    expect(() => transition(q(1, "published"), "draft")).toThrow();
    expect(() => transition(q(1, "published"), "review")).toThrow();
    expect(() => transition(q(1, "retired"), "published")).toThrow();
  });

  it("makes the published version current, else the newest not retired", () => {
    expect(currentDefinitions([q(1, "published"), q(2, "draft")]).map((d) => d.version)).toEqual([1]);
    expect(currentDefinitions([q(1, "retired"), q(2, "published")]).map((d) => d.version)).toEqual([2]);
    expect(currentDefinitions([q(1, "retired"), q(2, "review")]).map((d) => d.version)).toEqual([2]);
    expect(currentDefinitions([q(1, "retired"), q(2, "retired")]).map((d) => d.version)).toEqual([2]);
  });
});

describe("version digests", () => {
  it("are SHA-256 over canonical JSON: sorted keys, no whitespace", async () => {
    const definition = q(1, "draft");
    expect(canonicalDefinition(definition)).toBe(
      '{"id":"Q","requirement":{"id":"Q/u","reason":"test","type":"unavailable"},"title":"Q v1","version":1}',
    );
    // An independent check of the hash itself.
    const { createHash } = await import("node:crypto");
    expect(await definitionDigest(definition)).toBe(createHash("sha256").update(canonicalDefinition(definition)).digest("hex"));
  });

  it("ignore lifecycle fields and key order, and change with anything else", async () => {
    const digest = await definitionDigest(q(1, "draft"));
    expect(await definitionDigest({ ...q(1, "published"), draftReasons: ["why"] })).toBe(digest);
    const reordered = Object.fromEntries(Object.entries(q(1, "draft")).reverse()) as QualificationDefinition;
    expect(await definitionDigest(reordered)).toBe(digest);
    expect(await definitionDigest(q(2, "draft"))).not.toBe(digest);
    expect(await definitionDigest({ ...q(1, "draft"), title: "Other" })).not.toBe(digest);
  });
});

describe("published definitions never change", () => {
  const all = [...competencyDefinitions, ...qualificationDefinitions, ...stampDefinitions, ...sealDefinitions];

  it("every published or retired version matches its recorded digest", async () => {
    for (const definition of all.filter((each) => each.status === "published" || each.status === "retired")) {
      const key = `${definition.id}@${definition.version}`;
      expect(PUBLISHED_DIGESTS[key], `${key} has no recorded digest`).toBeDefined();
      expect(await definitionDigest(definition), `${key} changed after publication`).toBe(PUBLISHED_DIGESTS[key]);
    }
  });

  it("every recorded digest still has its definition", () => {
    const keys = new Set(all.map((definition) => `${definition.id}@${definition.version}`));
    for (const key of Object.keys(PUBLISHED_DIGESTS)) expect(keys.has(key), key).toBe(true);
  });

  it("nothing is published before the owner signs off (decision issue 372, item 7)", () => {
    expect(all.filter((definition) => definition.status === "published")).toEqual([]);
  });
});
