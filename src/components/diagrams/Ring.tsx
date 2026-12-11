import { DiagramFigure } from "./DiagramFigure";
import { Markers } from "./Schematic";
import { readableMinWidth, type RingSpec } from "./schematic-types";

const CX = 245;
const CY = 215;
const R = 140;
const FONT = 12;

/** A point on a circle of radius `r`, at `angle` degrees clockwise from the top. */
const at = (angle: number, r = R): readonly [number, number] => {
  const radians = (angle * Math.PI) / 180;
  return [CX + r * Math.sin(radians), CY - r * Math.cos(radians)];
};

const sweep = (from: number, to: number) => (((to - from) % 360) + 360) % 360;

function arcPath(from: number, to: number, r = R) {
  const [x1, y1] = at(from, r);
  const [x2, y2] = at(to, r);
  return `M${x1} ${y1}A${r} ${r} 0 ${sweep(from, to) > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}

/**
 * A hash ring (issue 249): nodes on a circle, arcs labelled with who owns them, a
 * clockwise arrow, and notes beside it. A joining node is hollow and dashed,
 * and a moved arc is thick and dashed with its label in words, so nothing
 * depends on colour.
 */
export function Ring({ spec }: { spec: RingSpec }) {
  const width = spec.notes?.length ? 720 : 490;
  return (
    <DiagramFigure title={spec.title} description={spec.description}>
      {({ titleId, descriptionId, markerPrefix }) => (
        <svg
          viewBox={`0 0 ${width} 430`}
          role="img"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          className="block h-auto w-full text-ff-text"
          style={{ minWidth: readableMinWidth(width) }}
        >
          <Markers prefix={markerPrefix} />
          <circle cx={CX} cy={CY} r={R} fill="none" className="stroke-ff-border" strokeWidth={2} />
          <path
            d={arcPath(235, 265, R + 26)}
            fill="none"
            className="stroke-ff-muted"
            strokeWidth={1.5}
            markerEnd={`url(#${markerPrefix}-inactive)`}
          />
          <text x={at(250, R + 44)[0]} y={at(250, R + 44)[1] + 4} textAnchor="end" fontSize={11} className="fill-ff-muted">
            clockwise
          </text>
          {spec.arcs.map((arc, index) => {
            const mid = arc.from + sweep(arc.from, arc.to) / 2;
            const [lx, ly] = at(mid, R - 42);
            const moved = arc.kind === "moved";
            return (
              <g key={index} data-arc-kind={arc.kind}>
                <path
                  d={arcPath(arc.from, arc.to)}
                  fill="none"
                  strokeWidth={moved ? 10 : 4}
                  strokeDasharray={moved ? "10 5" : undefined}
                  className={moved ? "stroke-ff-accent" : "stroke-ff-muted"}
                />
                {arc.label.split("\n").map((line, lineIndex, lines) => (
                  <text
                    key={lineIndex}
                    x={lx}
                    y={ly + 4 + (lineIndex - (lines.length - 1) / 2) * (FONT + 2)}
                    textAnchor="middle"
                    fontSize={FONT - 1}
                    fontWeight={moved ? 700 : 400}
                    className={moved ? "fill-ff-text" : "fill-ff-muted"}
                  >
                    {line}
                  </text>
                ))}
              </g>
            );
          })}
          {spec.nodes.map((node) => {
            const [x, y] = at(node.angle);
            const [lx, ly] = at(node.angle, R + 26);
            const anchor = Math.abs(lx - CX) < 12 ? "middle" : lx > CX ? "start" : "end";
            return (
              <g key={node.id} data-node={node.id} data-joining={node.joining ? "true" : undefined}>
                <circle
                  cx={x}
                  cy={y}
                  r={9}
                  strokeWidth={2}
                  strokeDasharray={node.joining ? "3 2" : undefined}
                  className={node.joining ? "fill-ff-surface stroke-ff-accent" : "fill-ff-text stroke-ff-text"}
                />
                <text x={lx} y={ly + 4} textAnchor={anchor} fontSize={FONT} fontWeight={600} className="fill-ff-text">
                  {node.label}
                </text>
              </g>
            );
          })}
          {spec.notes?.map((note, index) => (
            <text key={index} x={490} y={150 + index * 22} fontSize={FONT} className="fill-ff-text">
              {note}
            </text>
          ))}
        </svg>
      )}
    </DiagramFigure>
  );
}
