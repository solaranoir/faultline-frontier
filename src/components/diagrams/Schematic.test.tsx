import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { lessonDiagrams } from "../../content/diagrams";
import { Schematic } from "./Schematic";
import { Ring } from "./Ring";
import { edgeLabel, validateRing, validateSchematic, validateSequence, validateTimeline, type SchematicSpec } from "./schematic-types";
import { Timeline } from "./Timeline";
import { SequenceDiagram } from "./SequenceDiagram";

const breaker = lessonDiagrams["breaker-states"];
const phantom = lessonDiagrams["phantom-post"];
if (breaker.kind !== "schematic" || phantom.kind !== "sequence") throw new Error("fixture kinds changed");

describe("lesson diagrams", () => {
  it.each(Object.entries(lessonDiagrams))("%s is valid and records its review", (_, diagram) => {
    const problems =
      diagram.kind === "schematic"
        ? validateSchematic(diagram.spec)
        : diagram.kind === "sequence"
          ? validateSequence(diagram.spec)
          : diagram.kind === "timeline"
            ? validateTimeline(diagram.spec)
            : validateRing(diagram.spec);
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

  const sequences = Object.entries(lessonDiagrams).flatMap(([id, diagram]) =>
    diagram.kind === "sequence" ? [{ id, spec: diagram.spec }] : []
  );

  it.each(sequences)("$id keeps every message label inside the diagram", ({ spec }) => {
    const { container } = render(<SequenceDiagram spec={spec} />);
    const width = Number(container.querySelector("svg")!.getAttribute("viewBox")!.split(" ")[2]);
    for (const rect of container.querySelectorAll("[data-edge-kind] rect")) {
      const x = Number(rect.getAttribute("x"));
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + Number(rect.getAttribute("width"))).toBeLessThanOrEqual(width);
    }
  });

  it("opens a self-message loop to the left on the rightmost participant", () => {
    const spec = lessonDiagrams["taskgroup-failure"];
    if (spec.kind !== "sequence") throw new Error("expected a sequence");
    const { container } = render(<SequenceDiagram spec={spec.spec} />);
    const finallyStep = spec.spec.messages.findIndex((message) => message.from === "b" && message.to === "b");
    const loop = container.querySelectorAll("[data-edge-kind] path")[finallyStep];
    expect(loop.getAttribute("d")).toContain("h-30");
  });
});

describe("Timeline", () => {
  const lease = lessonDiagrams["expiring-lease"];
  if (lease.kind !== "timeline") throw new Error("fixture kind changed");

  it("draws events and observations as different shapes, with a legend in words", () => {
    const { container } = render(<Timeline spec={lease.spec} />);
    expect(screen.getByRole("img", { name: lease.spec.title })).toHaveAccessibleDescription(lease.spec.description);
    const events = container.querySelectorAll('[data-mark-kind="event"] circle');
    const observations = container.querySelectorAll('[data-mark-kind="observation"] polygon');
    expect(events).toHaveLength(lease.spec.marks.filter((mark) => mark.kind === "event").length);
    expect(observations).toHaveLength(lease.spec.marks.filter((mark) => mark.kind === "observation").length);
    expect(within(container).getByText("Event: it happened")).toBeInTheDocument();
    expect(within(container).getByText(/^Observation:/)).toBeInTheDocument();
  });

  it("numbers the moments in order", () => {
    const { container } = render(<Timeline spec={lease.spec} />);
    lease.spec.moments.forEach((moment, index) => {
      expect(within(container).getByText(`${index + 1}. ${moment}`)).toBeInTheDocument();
    });
  });

  it("rejects marks outside the moments, unknown lanes and shared cells", () => {
    expect(
      validateTimeline({
        title: "t",
        description: "d",
        lanes: [{ id: "a", label: "A" }],
        moments: ["one"],
        marks: [
          { lane: "a", at: 0, label: "x", kind: "event" },
          { lane: "a", at: 0, label: "y", kind: "event" },
          { lane: "b", at: 1, label: "z", kind: "observation" },
        ],
      })
    ).toEqual(["two marks share a@0", 'mark 2 references unknown lane "b"', "mark 2 is outside the moments"]);
  });
});

describe("Ring", () => {
  const ring = lessonDiagrams["hash-ring-join"];
  if (ring.kind !== "ring") throw new Error("fixture kind changed");

  it("names the diagram, marks the joining node and the moved arc without relying on colour", () => {
    const { container } = render(<Ring spec={ring.spec} />);
    expect(screen.getByRole("img", { name: ring.spec.title })).toHaveAccessibleDescription(ring.spec.description);
    const joining = container.querySelector('[data-joining="true"] circle')!;
    expect(joining.getAttribute("stroke-dasharray")).toBeTruthy();
    const moved = container.querySelector('[data-arc-kind="moved"] path')!;
    expect(moved.getAttribute("stroke-dasharray")).toBeTruthy();
    expect(within(container).getByText("Move to n5")).toBeInTheDocument();
    expect(within(container).getByText("clockwise")).toBeInTheDocument();
  });

  it("rejects duplicate ids, angles off the circle and unlabelled arcs", () => {
    expect(
      validateRing({
        title: "t",
        description: "d",
        nodes: [
          { id: "a", label: "a", angle: 0 },
          { id: "a", label: "b", angle: 400 },
        ],
        arcs: [{ from: 0, to: 0, label: "", kind: "owned" }],
      })
    ).toEqual(["duplicate node id", 'node "a" angle outside 0–360', "arc 0 has no label", "arc 0 is empty"]);
  });
});
