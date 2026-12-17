import { describe, expect, it } from "vitest";

import { getLab } from "../../content/labs";
import type { RunRecord } from "../run";
import { workloadHash } from "./workload";

const lab = getLab("recovery-stampede")!;
const naive = lab.scenarios.find((s) => s.id === "naive-recovery")!;
const bounded = lab.scenarios.find((s) => s.id === "bounded-probes")!;
const baseline = lab.scenarios.find((s) => s.id === "baseline")!;
const run = (faults: RunRecord["faults"], commands: RunRecord["commands"] = []) => ({ durationMs: lab.durationMs, faults, commands });

describe("workloadHash (decision issue 372, item 4)", () => {
  it("is the same for the same faults, whatever the settings or fault ids", () => {
    expect(workloadHash(run(naive.faults))).toBe(workloadHash(run(bounded.faults)));
    expect(workloadHash(run(naive.faults))).toBe(workloadHash(run(naive.faults.map((f) => ({ ...f, id: "renamed" })))));
    expect(workloadHash(run(naive.faults, [{ atMs: 1, ordinal: 3, controls: { probeLimit: 2 } }]))).toBe(workloadHash(run(naive.faults)));
  });

  it("differs when the faults differ: an outage isn't the healthy baseline", () => {
    expect(baseline.faults).toHaveLength(0);
    expect(workloadHash(run(naive.faults))).not.toBe(workloadHash(run(baseline.faults)));
    const later = naive.faults.map((f) => ({ ...f, atMs: f.atMs + 1 }));
    expect(workloadHash(run(later))).not.toBe(workloadHash(run(naive.faults)));
  });

  it("counts an injected fault the same as a scheduled one", () => {
    const [outage] = naive.faults;
    expect(workloadHash(run([], [{ atMs: 0, ordinal: 0, fault: outage }]))).toBe(workloadHash(run([outage])));
  });

  it("is 8 hex digits", () => {
    expect(workloadHash(run(naive.faults))).toMatch(/^[0-9a-f]{8}$/);
  });
});
