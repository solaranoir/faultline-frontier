import { describe, expect, it } from "vitest";

import type { AnyModel } from "./model";
import { getModel, registeredModels } from "./registry";
import { SimulationRun } from "./run";
import { LAB_LIMITS } from "./scheduler";
import { validateTopology } from "./topology";

describe("model topologies (#87)", () => {
  it("every declared topology is valid against its own model", () => {
    for (const model of registeredModels()) {
      expect(validateTopology(model), `${model.id}@${model.version}`).toEqual([]);
    }
  });

  it("the five existing labs and Phantom POST declare one", () => {
    for (const [id, version] of [
      ["overloaded-outpost", 1],
      ["expiring-lease", 1],
      ["checkpoint-paradox", 1],
      ["cache-creek", 1],
      ["last-item", 1],
      ["phantom-post", 1],
    ] as const) {
      expect(getModel(id, version).topology, id).toBeDefined();
    }
  });

  it("reports unknown nodes, targets and metrics, and too many nodes", () => {
    const base = getModel("phantom-post", 1);
    const broken: AnyModel = {
      ...base,
      topology: {
        description: "",
        width: 100,
        height: 100,
        nodes: [
          ...Array.from({ length: LAB_LIMITS.maxNodes }, (_, i) => ({ id: `n${i}`, label: "N", kind: "service" as const, x: 0, y: 0 })),
          { id: "n0", label: "Dup", kind: "service", x: 0, y: 0, target: "nowhere", metrics: ["nothing"] },
        ],
        edges: [{ from: "n0", to: "ghost", label: " ", kind: "normal", target: "nowhere" }],
      },
    };
    const problems = validateTopology(broken).join("\n");
    expect(problems).toMatch(/31 nodes, more than 30/);
    expect(problems).toMatch(/no description/);
    expect(problems).toMatch(/duplicate node "n0"/);
    expect(problems).toMatch(/unknown target "nowhere"/);
    expect(problems).toMatch(/unknown metric "nothing"/);
    expect(problems).toMatch(/unknown node "ghost"/);
    expect(problems).toMatch(/edge 0 has no label/);
  });

  it("is presentation only: a run gives the same trace with or without it", () => {
    const model = getModel("overloaded-outpost", 1);
    const options = { seed: 40, durationMs: 10_000 };
    const withTopology = new SimulationRun(model, options);
    withTopology.advanceTo(10_000);
    const without = new SimulationRun({ ...model, topology: undefined }, options);
    without.advanceTo(10_000);
    expect(without.record().traceHash).toBe(withTopology.record().traceHash);
  });
});

describe("controls that apply on restart (#87)", () => {
  const base = getModel("overloaded-outpost", 1);
  const model: AnyModel = {
    ...base,
    controls: base.controls.map((spec) => (spec.id === "workers" ? { ...spec, applies: "restart" as const } : spec)),
  };

  it("are accepted as initial values", () => {
    const run = new SimulationRun(model, { seed: 1, durationMs: 5_000, controls: { workers: 8 } });
    expect(run.record().initialControls.workers).toBe(8);
  });

  it("are rejected mid-run by the engine, not only the UI, and nothing changes", () => {
    const run = new SimulationRun(model, { seed: 1, durationMs: 5_000 });
    run.advanceTo(1_000);
    expect(() => run.setControls({ workers: 9 })).toThrow(/workers can only change on a restart/);
    expect(run.record().commands).toEqual([]);
  });

  it("don't block live changes to other controls when left as they are", () => {
    const run = new SimulationRun(model, { seed: 1, durationMs: 5_000 });
    run.advanceTo(1_000);
    run.setControls({ requestRate: 20, workers: base.controls.find((s) => s.id === "workers")!.default });
    expect(run.record().commands).toHaveLength(1);
  });
});
