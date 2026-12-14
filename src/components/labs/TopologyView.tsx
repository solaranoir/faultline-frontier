import type { FaultTypeSpec } from "../../engine/faults";
import type { MetricSpec, MetricValues } from "../../engine/model";
import type { TopologySpec } from "../../engine/topology";
import { Schematic } from "../diagrams/Schematic";
import type { SchematicSpec } from "../diagrams/schematic-types";
import { activeOn, type FaultRow } from "./lab-faults";
import { reading, SECTION_HEADING, seconds } from "./lab-format";

const plain = (label: string) => label.replace(/\n/g, " ");

/**
 * The lab's system (P4-04-04, P4-04-05): the model's topology drawn with the
 * 7.3 schematic primitives, and the same state as text. A part with an active
 * fault says so in words, on the diagram and in the table, and a faulted
 * path is drawn as a failure edge (line pattern, not colour alone).
 */
export function TopologyView({
  topology,
  metrics,
  metricSpecs,
  faults,
  faultTypes,
}: {
  topology: TopologySpec;
  metrics: MetricValues;
  metricSpecs: MetricSpec[];
  faults: FaultRow[];
  faultTypes: FaultTypeSpec[];
}) {
  const typeLabel = (id: string) => faultTypes.find((type) => type.id === id)?.label ?? id;
  const faultText = (rows: FaultRow[]) =>
    rows.map((row) => `${typeLabel(row.policy.type)} since ${seconds(row.policy.atMs)}`).join("; ");
  const specFor = (id: string) => metricSpecs.find((spec) => spec.id === id)!;

  const spec: SchematicSpec = {
    title: "System",
    description: topology.description,
    width: topology.width,
    height: topology.height,
    nodes: topology.nodes.map((node) => {
      const active = activeOn(faults, node.target);
      return {
        id: node.id,
        kind: node.kind,
        x: node.x,
        y: node.y,
        width: node.width,
        label: active.length > 0 ? `${plain(node.label)}\nFAULT: ${typeLabel(active[0].policy.type)}` : node.label,
      };
    }),
    edges: topology.edges.map((edge) => {
      const active = activeOn(faults, edge.target);
      return {
        from: edge.from,
        to: edge.to,
        via: edge.via,
        labelAt: edge.labelAt,
        kind: active.length > 0 ? "failure" : edge.kind,
        label: active.length > 0 ? `${edge.label} (fault)` : edge.label,
      };
    }),
  };
  const nodeLabel = (id: string) => plain(topology.nodes.find((node) => node.id === id)?.label ?? id);

  return (
    <section id="lab-topology" aria-labelledby="topology-heading" className="scroll-mt-24 space-y-3">
      <h2 id="topology-heading" className={SECTION_HEADING}>
        Topology
      </h2>
      <Schematic spec={spec} />
      <table className="w-full text-sm">
        <caption className="text-left text-caption font-semibold text-ff-heading">System state as text</caption>
        <thead>
          <tr className="border-b border-ff-border text-left">
            <th scope="col" className="py-1.5 pr-3">Part</th>
            <th scope="col" className="py-1.5">State</th>
          </tr>
        </thead>
        <tbody>
          {topology.nodes.map((node) => {
            const active = activeOn(faults, node.target);
            return (
              <tr key={node.id} className="border-b border-ff-border align-top">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                  {plain(node.label)}
                </th>
                <td className="py-1.5">
                  {(node.metrics ?? []).map((id) => (
                    <span key={id} className="block">
                      {specFor(id).label}: <span className="font-mono tabular-nums">{reading(specFor(id), metrics)}</span>
                    </span>
                  ))}
                  {active.length > 0 && <span className="block font-semibold">Fault active: {faultText(active)}</span>}
                  {(node.metrics ?? []).length === 0 && active.length === 0 && <span className="text-ff-muted">No readings for this part</span>}
                </td>
              </tr>
            );
          })}
          {topology.edges.map((edge, index) => {
            const active = activeOn(faults, edge.target);
            return (
              <tr key={`edge-${index}`} className="border-b border-ff-border align-top">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                  {nodeLabel(edge.from)} → {nodeLabel(edge.to)}
                </th>
                <td className="py-1.5">
                  {edge.label}
                  {edge.kind === "retry" && " (retry path)"}
                  {active.length > 0 && <span className="block font-semibold">Fault active: {faultText(active)}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
