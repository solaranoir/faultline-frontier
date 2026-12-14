import type { EdgeKind, NodeKind } from "../components/diagrams/schematic-types";
import type { AnyModel } from "./model";
import { LAB_LIMITS } from "./scheduler";

/**
 * A model's system as the lab workspace draws it (7.4, #87; CONTRACTS.md
 * "Topology: nodes, edges, selected snapshot → labels and accessible textual
 * state"). It uses the 7.3 schematic vocabulary (#85), so the workspace draws
 * it with the same primitives as the lesson diagrams.
 *
 * It is presentation only: a run never reads it. A node's state is shown as
 * text from the model's own metrics, and from the faults active on its target,
 * so nothing here invents a value.
 */
export type TopologyNode = {
  id: string;
  /** Use "\n" for a second line. */
  label: string;
  kind: NodeKind;
  /** Centre, in the topology's own coordinates. */
  x: number;
  y: number;
  width?: number;
  /** The fault target this node stands for, if faults can be placed on it. */
  target?: string;
  /** Metrics that describe this node's state, by the model's metric ids. */
  metrics?: string[];
};

export type TopologyEdge = {
  from: string;
  to: string;
  label: string;
  /** Normal or retry. An edge shows as failing only while a fault on its target is active. */
  kind: Extract<EdgeKind, "normal" | "retry">;
  /** The fault target this edge stands for, such as a network path. */
  target?: string;
  via?: readonly (readonly [number, number])[];
  labelAt?: readonly [number, number];
};

export type TopologySpec = {
  /** Prose description of the system, for the text alternative. */
  description: string;
  width: number;
  height: number;
  nodes: TopologyNode[];
  edges: TopologyEdge[];
};

/** Problems with a model's topology: empty when it is fine. */
export function validateTopology(model: AnyModel): string[] {
  const topology = model.topology;
  if (!topology) return [];
  const problems: string[] = [];
  const name = `${model.id}@${model.version}`;
  if (topology.nodes.length > LAB_LIMITS.maxNodes) {
    problems.push(`${name}: ${topology.nodes.length} nodes, more than ${LAB_LIMITS.maxNodes}`);
  }
  if (!topology.description.trim()) problems.push(`${name}: no description`);

  const targets = new Set((model.targets ?? []).map((target) => target.id));
  const metrics = new Set(model.metrics.map((metric) => metric.id));
  const ids = new Set<string>();
  for (const node of topology.nodes) {
    if (ids.has(node.id)) problems.push(`${name}: duplicate node "${node.id}"`);
    ids.add(node.id);
    if (node.target && !targets.has(node.target)) problems.push(`${name}: node "${node.id}" names unknown target "${node.target}"`);
    for (const metric of node.metrics ?? []) {
      if (!metrics.has(metric)) problems.push(`${name}: node "${node.id}" names unknown metric "${metric}"`);
    }
  }
  topology.edges.forEach((edge, index) => {
    for (const end of [edge.from, edge.to]) {
      if (!ids.has(end)) problems.push(`${name}: edge ${index} names unknown node "${end}"`);
    }
    if (!edge.label.trim()) problems.push(`${name}: edge ${index} has no label`);
    if (edge.target && !targets.has(edge.target)) problems.push(`${name}: edge ${index} names unknown target "${edge.target}"`);
  });
  return problems;
}
