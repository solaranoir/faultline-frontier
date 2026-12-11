import { DiagramFigure } from "./DiagramFigure";
import {
  EDGE_STYLE,
  edgeLabel,
  edgeLabelWidth,
  LABEL_FONT,
  NODE_HEIGHT,
  NODE_WIDTH,
  type EdgeKind,
  type Point,
  type SchematicNode,
  type SchematicSpec,
  readableMinWidth,
} from "./schematic-types";

const FONT = 13;

/**
 * State machines, decision trees and topology diagrams from one spec (#85):
 * shaped nodes, labelled edges routed straight or through corner points, and
 * optional labelled boundaries. Colours come from semantic tokens, so both
 * themes work.
 */
export function Schematic({ spec }: { spec: SchematicSpec }) {
  const nodes = new Map(spec.nodes.map((node) => [node.id, node]));
  return (
    <DiagramFigure title={spec.title} description={spec.description}>
      {({ titleId, descriptionId, markerPrefix }) => (
        <svg
          viewBox={`0 0 ${spec.width} ${spec.height}`}
          role="img"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          className="block h-auto w-full text-ff-text"
          style={{ minWidth: readableMinWidth(spec.width) }}
        >
          <Markers prefix={markerPrefix} />
          {spec.boundaries?.map((boundary) => (
            <g key={boundary.label}>
              <rect
                x={boundary.x}
                y={boundary.y}
                width={boundary.width}
                height={boundary.height}
                rx={10}
                className="fill-none stroke-ff-border"
                strokeDasharray="6 4"
                strokeWidth={1.5}
              />
              <text x={boundary.x + 10} y={boundary.y + 16} fontSize={LABEL_FONT} className="fill-ff-muted">
                {boundary.label}
              </text>
            </g>
          ))}
          {spec.edges.map((edge, index) => {
            const from = nodes.get(edge.from);
            const to = nodes.get(edge.to);
            if (!from || !to) return null;
            const points = route(from, to, edge.via ?? []);
            const style = EDGE_STYLE[edge.kind];
            const [lx, ly] = edge.labelAt ?? labelPoint(points);
            return (
              <g key={`${edge.from}-${edge.to}-${index}`} data-edge-kind={edge.kind}>
                <polyline
                  points={points.map(([x, y]) => `${x},${y}`).join(" ")}
                  fill="none"
                  strokeWidth={2}
                  strokeDasharray={style.dash}
                  className={style.className}
                  markerEnd={`url(#${markerPrefix}-${edge.kind})`}
                />
                <EdgeLabel x={lx} y={ly} text={edgeLabel(edge)} />
              </g>
            );
          })}
          {spec.nodes.map((node) => (
            <NodeShape key={node.id} node={node} />
          ))}
        </svg>
      )}
    </DiagramFigure>
  );
}

export function Markers({ prefix }: { prefix: string }) {
  return (
    <defs>
      {(Object.keys(EDGE_STYLE) as EdgeKind[]).map((kind) => (
        <marker
          key={kind}
          id={`${prefix}-${kind}`}
          viewBox="0 0 10 10"
          refX={9}
          refY={5}
          markerWidth={8}
          markerHeight={8}
          orient="auto-start-reverse"
        >
          <path d="M0 0L10 5L0 10Z" className={EDGE_STYLE[kind].markerClassName} />
        </marker>
      ))}
    </defs>
  );
}

export function EdgeLabel({ x, y, text }: { x: number; y: number; text: string }) {
  const width = edgeLabelWidth(text);
  return (
    <g>
      <rect x={x - width / 2} y={y - LABEL_FONT} width={width} height={LABEL_FONT + 6} rx={3} className="fill-ff-surface" />
      <text x={x} y={y} textAnchor="middle" fontSize={LABEL_FONT} className="fill-ff-text">
        {text}
      </text>
    </g>
  );
}

const half = (node: SchematicNode) => [(node.width ?? NODE_WIDTH) / 2, NODE_HEIGHT / 2] as const;

/** Where the line from the node's centre toward `toward` leaves its box. */
function exitPoint(node: SchematicNode, toward: Point): Point {
  const [hw, hh] = half(node);
  const dx = toward[0] - node.x;
  const dy = toward[1] - node.y;
  if (dx === 0 && dy === 0) return [node.x, node.y];
  // A decision is a diamond: leave from its edge, not its bounding box.
  const t =
    node.kind === "decision"
      ? 1 / (Math.abs(dx) / hw + Math.abs(dy) / (hh + 6))
      : Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  return [node.x + dx * t, node.y + dy * t];
}

function route(from: SchematicNode, to: SchematicNode, via: readonly Point[]): Point[] {
  const first = via[0] ?? [to.x, to.y];
  const last = via[via.length - 1] ?? [from.x, from.y];
  return [exitPoint(from, first), ...via, exitPoint(to, last)];
}

/** The midpoint of the route's middle segment, lifted above the line. */
function labelPoint(points: readonly Point[]): Point {
  const index = Math.floor((points.length - 1) / 2);
  const [a, b] = [points[index], points[index + 1]];
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 7];
}

function NodeShape({ node }: { node: SchematicNode }) {
  const [hw, hh] = half(node);
  const { x, y } = node;
  const box = "fill-ff-elevated stroke-ff-border";
  const lines = node.label.split("\n");
  const shape = (() => {
    switch (node.kind) {
      case "database":
        return (
          <g className={box} strokeWidth={1.5}>
            <path d={`M${x - hw} ${y - hh + 6}v${2 * hh - 12}a${hw} 6 0 0 0 ${2 * hw} 0v${-(2 * hh - 12)}`} />
            <ellipse cx={x} cy={y - hh + 6} rx={hw} ry={6} />
          </g>
        );
      case "queue":
        return (
          <g className={box} strokeWidth={1.5}>
            <rect x={x - hw} y={y - hh} width={2 * hw} height={2 * hh} rx={4} />
            <path d={`M${x + hw - 12} ${y - hh}v${2 * hh}M${x + hw - 22} ${y - hh}v${2 * hh}`} fill="none" />
          </g>
        );
      case "worker":
        return (
          <polygon
            className={box}
            strokeWidth={1.5}
            points={`${x - hw + 10},${y - hh} ${x + hw - 10},${y - hh} ${x + hw},${y} ${x + hw - 10},${y + hh} ${x - hw + 10},${y + hh} ${x - hw},${y}`}
          />
        );
      case "cache":
        return (
          <g className={box} strokeWidth={1.5}>
            <rect x={x - hw} y={y - hh} width={2 * hw} height={2 * hh} rx={6} />
            <rect x={x - hw + 4} y={y - hh + 4} width={2 * hw - 8} height={2 * hh - 8} rx={4} fill="none" />
          </g>
        );
      case "client":
        return (
          <g className={box} strokeWidth={1.5}>
            <rect x={x - hw} y={y - hh} width={2 * hw} height={2 * hh} rx={6} />
            <path d={`M${x - hw} ${y - hh + 9}h${2 * hw}`} fill="none" />
          </g>
        );
      case "breaker":
        return (
          <g className={box} strokeWidth={1.5}>
            <rect x={x - hw} y={y - hh} width={2 * hw} height={2 * hh} rx={6} />
            <path d={`M${x - hw + 8} ${y + hh - 10}h8l10 -8M${x - hw + 30} ${y + hh - 10}h8`} fill="none" />
          </g>
        );
      case "state":
        return <rect className={box} strokeWidth={1.5} x={x - hw} y={y - hh} width={2 * hw} height={2 * hh} rx={hh} />;
      case "decision":
        return (
          <polygon
            className={box}
            strokeWidth={1.5}
            points={`${x},${y - hh - 6} ${x + hw},${y} ${x},${y + hh + 6} ${x - hw},${y}`}
          />
        );
      case "outcome":
        return <rect className={box} strokeWidth={2.5} x={x - hw} y={y - hh} width={2 * hw} height={2 * hh} rx={6} />;
      default:
        return <rect className={box} strokeWidth={1.5} x={x - hw} y={y - hh} width={2 * hw} height={2 * hh} rx={6} />;
    }
  })();
  return (
    <g data-node-kind={node.kind}>
      {shape}
      <text x={x} textAnchor="middle" fontSize={FONT} className="fill-ff-text">
        {lines.map((line, index) => (
          <tspan key={index} x={x} y={y + 4 + (index - (lines.length - 1) / 2) * (FONT + 2)}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}
