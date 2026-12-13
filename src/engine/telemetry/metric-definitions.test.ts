import { describe, expect, it } from "vitest";

import { registeredModels } from "../registry";

describe("metric definitions (ticket 104, P4-05-03)", () => {
  it("every share or rate says what it is out of", () => {
    const missing = registeredModels().flatMap((model) =>
      model.metrics.filter((metric) => metric.unit === "%" && !metric.denominator?.trim()).map((metric) => `${model.id}.${metric.id}`),
    );
    expect(missing).toEqual([]);
  });

  it("every metric has a unit field and a description", () => {
    for (const model of registeredModels()) {
      for (const metric of model.metrics) {
        expect(typeof metric.unit, `${model.id}.${metric.id}`).toBe("string");
        expect(metric.description.trim(), `${model.id}.${metric.id}`).not.toBe("");
      }
    }
  });
});
