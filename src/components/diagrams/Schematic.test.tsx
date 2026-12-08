import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { lessonDiagrams } from "../../content/diagrams";
import { Schematic } from "./Schematic";
import { edgeLabel, validateSchematic, validateSequence, type SchematicSpec } from "./schematic-types";
import { SequenceDiagram } from "./SequenceDiagram";

const breaker = lessonDiagrams["breaker-states"];
const phantom = lessonDiagrams["phantom-post"];
if (breaker.kind !== "schematic" || phantom.kind !== "sequence") throw new Error("fixture kinds changed");

describe("lesson diagrams", () => {
  it.each(Object.entries(lessonDiagrams))("%s is valid and records its review", (_, diagram) => {
    const problems = diagram.kind === "schematic" ? validateSchematic(diagram.spec) : validateSequence(diagram.spec);
    expect(problems).toEqual([]);
    expect(diagram.reviewedAgainst.length).toBeGreaterThan(0);
  });
});

describe("Schematic", () => {
  it("has a visible title that names the SVG, and a prose description", () => {
    render(<Schematic spec={breaker.spec} />);
    const svg = screen.getByRole("img", { name: "Circuit breaker states" });
    expect(screen.getByText("Circuit breaker states", { selector: "figcaption" })).toBeVisible();
    expect(svg).toHaveAccessibleDescription(breaker.spec.description);
  });

  it("labels every edge, and failure edges differ by pattern as well as colour", () => {
    const { container } = render(<Schematic spec={breaker.spec} />);
    for (const edge of breaker.spec.edges) expect(within(container).getByText(edge.label)).toBeInTheDocument();
    const failure = container.querySelector('[data-edge-kind="failure"] polyline')!;
    const normal = container.querySelector('[data-edge-kind="normal"] polyline')!;
    expect(failure.getAttribute("stroke-dasharray")).toBeTruthy();
    expect(normal.getAttribute("stroke-dasharray")).toBeNull();
  });

  it("keeps marker ids unique when two diagrams share a page", () => {
    const { container } = render(
      <>
        <Schematic spec={breaker.spec} />
        <Schematic spec={breaker.spec} />
      </>
    );
    const ids = [...container.querySelectorAll("marker")].map((marker) => marker.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const line of container.querySelectorAll("polyline")) {
      const ref = line.getAttribute("marker-end")!.match(/#([^)]+)/)![1];
      expect(ids).toContain(ref);
    }
  });

  it("says 'inactive' in words on inactive edges", () => {
    expect(edgeLabel({ label: "Fallback route", kind: "inactive" })).toBe("Fallback route (inactive)");
    expect(edgeLabel({ label: "Inactive replica link", kind: "inactive" })).toBe("Inactive replica link");
  });

  it("uses semantic token classes, never raw colours", () => {
    const { container } = render(<Schematic spec={breaker.spec} />);
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{6}\b/i);
  });
});

describe("validateSchematic", () => {
  const base: SchematicSpec = { title: "t", description: "d", width: 10, height: 10, nodes: [], edges: [] };
  it("finds duplicate ids, dangling edges and missing labels", () => {
    const problems = validateSchematic({
      ...base,
      nodes: [
        { id: "a", label: "A", kind: "service", x: 0, y: 0 },
        { id: "a", label: "A2", kind: "service", x: 0, y: 0 },
      ],
      edges: [{ from: "a", to: "b", label: " ", kind: "normal" }],
    });
    expect(problems).toEqual(['duplicate node id "a"', 'edge 0 references unknown node "b"', "edge 0 has no label"]);
  });
});

describe("SequenceDiagram", () => {
  it("numbers messages in order and names the diagram", () => {
    const { container } = render(<SequenceDiagram spec={phantom.spec} />);
    expect(screen.getByRole("img", { name: phantom.spec.title })).toBeInTheDocument();
    phantom.spec.messages.forEach((message, index) => {
      expect(within(container).getByText(`${index + 1}. ${message.label}`)).toBeInTheDocument();
    });
    expect(container.querySelectorAll('[data-edge-kind="retry"] path')[0].getAttribute("stroke-dasharray")).toBeTruthy();
  });
});
