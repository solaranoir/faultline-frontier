import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { conceptMap } from "../../content/concept-map";
import { concepts } from "../../content/concepts";
import { expeditionTests } from "../../content/expeditions/concepts";
import { routes } from "../../content/atlas/routes";
import { TERRITORY_IDS, territoriesById } from "../../content/atlas/territories";
import { labsByLesson } from "../../content/labs";
import { learningPath } from "../../content/registry";
import {
  competencyDefinitions,
  LEVELS,
  qualificationDefinitions,
  sealDefinitions,
  stampDefinitions,
  type EvidenceRule,
  type Rule,
} from ".";

/**
 * The reviewed inventory (7.6, issue 116): every definition points only at
 * evidence that exists, never at an optional warm-up, and never asks for more
 * than the content can supply. Unavailable levels say why.
 */

const modules = new Map(learningPath.map((m) => [m.lesson.slug, m]));

/** Every item key the concept map knows, with its concepts. Warm-up tests are kept apart. */
const itemConcepts = new Map<string, readonly string[]>();
const warmups = new Set<string>();
for (const [slug, map] of Object.entries(conceptMap)) {
  const optional = Boolean(
    (modules.get(slug)?.challenge as { optional?: boolean } | undefined)
      ?.optional,
  );
  for (const [id, ids] of Object.entries(map.quiz))
    itemConcepts.set(`${slug}/quiz/${id}`, ids);
  for (const [id, ids] of Object.entries(map.tests)) {
    itemConcepts.set(`${slug}/test/${id}`, ids);
    if (optional) warmups.add(`${slug}/test/${id}`);
  }
  for (const [id, ids] of Object.entries(map.goals))
    itemConcepts.set(`${slug}/goal/${id}`, ids);
}
for (const [slug, tests] of Object.entries(expeditionTests)) {
  for (const [id, test] of Object.entries(tests))
    itemConcepts.set(`${slug}/expedition/${id}`, test.concepts);
}

const activity = (key: string) => key.slice(0, key.lastIndexOf("/"));

function walk(
  rule: Rule,
  visit: (rule: Rule, depth: number) => void,
  depth = 1,
): void {
  visit(rule, depth);
  if (rule.type === "all" || rule.type === "any" || rule.type === "at-least") {
    for (const child of rule.children) walk(child, visit, depth + 1);
  }
}

const allRules = [
  ...competencyDefinitions.flatMap((d) =>
    LEVELS.map((level) => d.levels[level]),
  ),
  ...qualificationDefinitions.map((q) => q.requirement),
  ...stampDefinitions.map((s) => s.requirement),
  ...sealDefinitions.map((s) => s.requirement),
];

function leaves(rule: Rule): Rule[] {
  const found: Rule[] = [];
  walk(rule, (r) => found.push(r));
  return found;
}

/** The items an evidence leaf may count, as the content stands. */
function resolves(rule: EvidenceRule): boolean[] {
  return rule.items.map((item) => {
    switch (rule.match) {
      case "lesson-completed":
        return modules.has(item);
      case "item-correct":
        return itemConcepts.has(item) && !warmups.has(item);
      case "lab-run-all-goals":
      case "controlled-comparison":
        return Boolean(labsByLesson[item]);
      case "quiz-passed":
        return Boolean(modules.get(item)?.quiz);
      case "challenge-accepted": {
        const challenge = modules.get(item)?.challenge as
          { optional?: boolean } | undefined;
        return Boolean(challenge) && !challenge?.optional;
      }
      case "lab-assertions-held": {
        const [slug, id] = item.split("/");
        return Boolean(labsByLesson[slug]?.assertions.some((a) => a.id === id));
      }
    }
  });
}

describe("the competency definitions", () => {
  it("are the 24 concepts, with the same titles and domains, as version 1 drafts", () => {
    expect(competencyDefinitions.map((d) => [d.id, d.title, d.domain])).toEqual(
      concepts.map((c) => [c.id, c.title, c.territory]),
    );
    for (const d of competencyDefinitions) {
      expect(d.version).toBe(1);
      expect(d.status).toBe("draft");
    }
  });

  it("build each level only from that competency's own evidence, of the right kind", () => {
    const kinds = {
      introduced: ["lesson"],
      assessed: ["quiz"],
      applied: ["test", "goal", "expedition"],
      demonstrated: ["test", "goal", "expedition"],
    };
    for (const d of competencyDefinitions) {
      for (const level of LEVELS) {
        for (const rule of leaves(d.levels[level])) {
          expect(rule.type, `${d.id} ${level}`).not.toBe("competency");
          if (rule.type !== "evidence") continue;
          if (rule.match === "lesson-completed") {
            expect(level).toBe("introduced");
            continue;
          }
          expect(rule.match, rule.id).toBe("item-correct");
          for (const item of rule.items) {
            expect(itemConcepts.get(item), item).toContain(d.id);
            expect(kinds[level], item).toContain(item.split("/")[1]);
          }
        }
      }
    }
  });

  it("introduce through a lesson that teaches the competency, or assesses it when none is primary", () => {
    for (const d of competencyDefinitions) {
      const rule = d.levels.introduced as EvidenceRule;
      const primary = Object.entries(conceptMap)
        .filter(([, m]) => (m.lesson as readonly string[]).includes(d.id))
        .map(([slug]) => slug);
      const assessing = Object.entries(conceptMap)
        .filter(([, m]) =>
          Object.values(m.quiz).some((ids) =>
            (ids as readonly string[]).includes(d.id),
          ),
        )
        .map(([slug]) => slug);
      expect([...rule.items].sort(), d.id).toEqual(
        (primary.length > 0 ? primary : assessing).sort(),
      );
    }
  });

  it("mark Demonstrated unavailable exactly where practical work exists in fewer than two activities", () => {
    for (const d of competencyDefinitions) {
      const applied = d.levels.applied as EvidenceRule;
      const activities = new Set(applied.items.map(activity));
      const top = d.levels.demonstrated;
      if (activities.size >= 2) expect(top.type, d.id).toBe("evidence");
      else {
        expect(top.type, d.id).toBe("unavailable");
        expect(top.type === "unavailable" && top.reason, d.id).toContain(
          [...activities][0],
        );
      }
    }
    const unavailable = competencyDefinitions
      .filter((d) => d.levels.demonstrated.type === "unavailable")
      .map((d) => d.id);
    // Issue 287's labs gave C-BR-02, C-SB-01, C-FG-02 and C-XT-01 a second
    // practical activity, and issue 325's fault-injection lab did the same for
    // C-XT-03, so they can now be demonstrated. Issue 338's tracing challenge
    // gave C-LO-02 its second activity, and issue 337's clocks challenge gave
    // C-XT-05 its second, so every competency can now be demonstrated.
    expect(unavailable).toEqual([]);
  });

  it("list every non-warm-up practical item for the competency at Applied", () => {
    for (const d of competencyDefinitions) {
      const expected = [...itemConcepts]
        .filter(
          ([key, ids]) =>
            ids.includes(d.id) &&
            !warmups.has(key) &&
            key.split("/")[1] !== "quiz",
        )
        .map(([key]) => key)
        .sort();
      expect(
        [...(d.levels.applied as EvidenceRule).items].sort(),
        d.id,
      ).toEqual(expected);
    }
  });
});

describe("the qualification definitions", () => {
  const drafts = ["BR", "PF", "DC", "SB", "LO", "FG", "XT"].map((t) => {
    const text = readFileSync(
      `docs/design/phase6/qualifications/Q-${t}-001.md`,
      "utf8",
    );
    return {
      id: `Q-${t}-001`,
      title: text.split("\n")[0].split(" / ")[1].trim(),
      competencies: [...text.matchAll(/^- (C-[A-Z]{2}-\d{2}) /gm)].map(
        (m) => m[1],
      ),
    };
  });

  it("are the kit's seven drafts, each requiring every listed competency at Applied or above", () => {
    expect(qualificationDefinitions.map((q) => [q.id, q.title])).toEqual(
      drafts.map((d) => [d.id, d.title]),
    );
    for (const draft of drafts) {
      const q = qualificationDefinitions.find((x) => x.id === draft.id)!;
      const required = leaves(q.requirement).filter(
        (r) => r.type === "competency",
      );
      expect(
        required.map((r) => r.type === "competency" && r.competency).sort(),
      ).toEqual([...draft.competencies].sort());
      for (const r of required)
        expect(
          r.type === "competency" &&
            ["applied", "demonstrated"].includes(r.level),
        ).toBe(true);
      expect(q.requirement.type, q.id).toBe("all");
    }
  });

  it("stay drafts, each saying why", () => {
    for (const q of qualificationDefinitions) {
      expect(q.status, q.id).toBe("draft");
      expect(q.draftReasons.length, q.id).toBeGreaterThan(0);
    }
  });
});

describe("the territory stamps (decision issue 380, item 1)", () => {
  it("are one draft per territory, titled by the territory", () => {
    expect(stampDefinitions.map((s) => [s.territory, s.title])).toEqual(
      TERRITORY_IDS.map((id) => [id, territoriesById.get(id)!.title]),
    );
    for (const s of stampDefinitions) {
      expect(s.status, s.id).toBe("draft");
      expect(s.draftReasons.length, s.id).toBeGreaterThan(0);
    }
  });

  it("each require every competency of the territory, and only those, at Assessed", () => {
    for (const s of stampDefinitions) {
      const own = competencyDefinitions
        .filter((c) => c.domain === s.territory)
        .map((c) => c.id);
      expect(own.length, s.id).toBeGreaterThan(0);
      expect(s.requirement.type).toBe("all");
      const refs = leaves(s.requirement).filter((r) => r.type !== "all");
      expect(
        refs.map((r) => r.type === "competency" && [r.competency, r.level]),
      ).toEqual(own.map((id) => [id, "assessed"]));
    }
  });
});

describe("the route seals (decision issue 380, item 2)", () => {
  it("are one draft per Atlas Route, titled by the route", () => {
    expect(sealDefinitions.map((s) => [s.route, s.title])).toEqual(
      routes.map((r) => [r.id, r.title]),
    );
    for (const s of sealDefinitions) expect(s.status, s.id).toBe("draft");
  });

  it("each require every required lesson of the route, as it stands, completed and its quiz passed", () => {
    for (const s of sealDefinitions) {
      const required = routes
        .find((r) => r.id === s.route)!
        .required.map((stop) => stop.lessonSlug);
      const evidence = leaves(s.requirement).filter(
        (r): r is EvidenceRule => r.type === "evidence",
      );
      expect(
        evidence.map((r) => [r.match, r.items, r.atLeast, r.distinct]),
      ).toEqual([
        ["lesson-completed", required, required.length, "item"],
        ["quiz-passed", required, required.length, "item"],
      ]);
    }
  });
});

describe("every rule", () => {
  it("has a unique id, and stays within the kit's depth and size budgets", () => {
    const ids: string[] = [];
    let nodes = 0;
    for (const root of allRules) {
      walk(root, (rule, depth) => {
        ids.push(rule.id);
        nodes += 1;
        expect(depth).toBeLessThanOrEqual(12);
      });
    }
    expect(new Set(ids).size).toBe(ids.length);
    expect(nodes).toBeLessThanOrEqual(500 * allRules.length);
    for (const root of allRules)
      expect(leaves(root).length).toBeLessThanOrEqual(500);
  });

  it("points at evidence that exists, never a warm-up, and asks for no more than the content holds", () => {
    for (const root of allRules) {
      for (const rule of leaves(root)) {
        if (
          rule.type === "all" ||
          rule.type === "any" ||
          rule.type === "at-least"
        )
          expect(rule.children.length, rule.id).toBeGreaterThan(0);
        if (rule.type === "at-least")
          expect(rule.count, rule.id).toBeLessThanOrEqual(rule.children.length);
        if (rule.type !== "evidence") continue;
        resolves(rule).forEach((ok, i) =>
          expect(ok, `${rule.id}: ${rule.items[i]}`).toBe(true),
        );
        expect(new Set(rule.items).size, rule.id).toBe(rule.items.length);
        const supply =
          rule.distinct === "activity"
            ? new Set(rule.items.map(activity)).size
            : rule.items.length;
        expect(rule.atLeast, rule.id).toBeGreaterThanOrEqual(1);
        expect(rule.atLeast, rule.id).toBeLessThanOrEqual(supply);
      }
    }
  });

  it("names only real competencies, so the competency graph is acyclic (competencies depend on none)", () => {
    const known = new Set(concepts.map((c) => c.id));
    for (const root of allRules) {
      for (const rule of leaves(root))
        if (rule.type === "competency")
          expect(known.has(rule.competency), rule.id).toBe(true);
    }
  });
});
