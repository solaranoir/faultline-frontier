/// <reference types="node" />
// Node is needed only here, to syntax-check the Python snippets.
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

import { REFERENCE_SECTIONS, ReferenceEntrySchema } from "../schemas/reference";
import { referenceEntries } from "./reference";
import { learningModules } from "./registry";

function hasPython(): boolean {
  try {
    execFileSync("python3", ["--version"]);
    return true;
  } catch {
    return false;
  }
}

describe("field reference", () => {
  it("every entry matches the schema", () => {
    for (const entry of referenceEntries) {
      expect(() => ReferenceEntrySchema.parse(entry), entry.id).not.toThrow();
    }
  });

  it("ids are unique", () => {
    const ids = referenceEntries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every section has entries", () => {
    for (const section of REFERENCE_SECTIONS) {
      expect(
        referenceEntries.filter((e) => e.section === section.id).length,
        section.title
      ).toBeGreaterThanOrEqual(4);
    }
  });

  it("links only to lessons that exist, without repeats", () => {
    for (const entry of referenceEntries) {
      expect(new Set(entry.lessons).size, entry.id).toBe(entry.lessons.length);
      for (const slug of entry.lessons) {
        expect(learningModules[slug], `${entry.id} → ${slug}`).toBeDefined();
      }
    }
  });

  it.skipIf(!hasPython())("every Python snippet parses", () => {
    const snippets = referenceEntries
      .filter((e) => e.language === "python")
      .map((e) => [e.id, e.code]);
    const script =
      "import ast, json, sys\n" +
      "bad = []\n" +
      "for name, code in json.load(sys.stdin):\n" +
      "    try:\n" +
      "        ast.parse(code)\n" +
      "    except SyntaxError as error:\n" +
      "        bad.append(f'{name}: {error}')\n" +
      "print(json.dumps(bad))\n";
    const output = execFileSync("python3", ["-I", "-c", script], {
      input: JSON.stringify(snippets),
    });
    expect(JSON.parse(output.toString())).toEqual([]);
  });
});
