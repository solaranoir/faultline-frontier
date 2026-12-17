import { DiagramFigure } from "./DiagramFigure";
import { EdgeLabel, Markers } from "./Schematic";
import { EDGE_STYLE, edgeLabel, edgeLabelWidth, readableMinWidth, type SequenceSpec } from "./schematic-types";

const COLUMN = 200;
const MARGIN = 100;
const HEAD = 56;
const ROW = 46;

/**
 * A sequence diagram (#85): participants across the top, lifelines down, and
 * numbered messages in order. Spacing is uniform because a sequence diagram
 * shows order, not elapsed time. A message to the same participant draws a
 * small loop, which opens to the left on the rightmost participant.
 */
export function SequenceDiagram({ spec }: { spec: SequenceSpec }) {
  const column = new Map(spec.participants.map((participant, index) => [participant.id, MARGIN + index * COLUMN]));
  const lastColumn = MARGIN + (spec.participants.length - 1) * COLUMN;
  const width = lastColumn + MARGIN;
  const height = HEAD + 24 + spec.messages.length * ROW + 16;
  return (
    <DiagramFigure title={spec.title} description={spec.description}>
      {({ titleId, descriptionId, markerPrefix }) => (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          className="block h-auto w-full text-ff-text"
          style={{ minWidth: readableMinWidth(width) }}
        >
          <Markers prefix={markerPrefix} />
          {spec.participants.map((participant) => {
            const x = column.get(participant.id)!;
            return (
              <g key={participant.id} data-participant={participant.id}>
                <rect x={x - 70} y={8} width={140} height={36} rx={6} className="fill-ff-elevated stroke-ff-border" strokeWidth={1.5} />
                <text x={x} y={31} textAnchor="middle" fontSize={13} className="fill-ff-text">
                  {participant.label}
                </text>
                <line x1={x} y1={44} x2={x} y2={height - 8} className="stroke-ff-border" strokeWidth={1.5} strokeDasharray="4 4" />
              </g>
            );
          })}
          {spec.messages.map((message, index) => {
            const y = HEAD + 24 + index * ROW;
            const x1 = column.get(message.from);
            const x2 = column.get(message.to);
            if (x1 === undefined || x2 === undefined) return null;
            const style = EDGE_STYLE[message.kind];
            const text = `${index + 1}. ${edgeLabel(message)}`;
            // A loop on the rightmost participant opens to the left, so its label stays inside the diagram.
            const side = x1 === lastColumn ? -1 : 1;
            const path =
              x1 === x2
                ? `M${x1} ${y - 8}h${30 * side}v16h${-28 * side}`
                : `M${x1 + Math.sign(x2 - x1) * 2} ${y}H${x2 - Math.sign(x2 - x1) * 3}`;
            const labelX = x1 === x2 ? x1 + side * (36 + edgeLabelWidth(text) / 2) : (x1 + x2) / 2;
            return (
              <g key={index} data-edge-kind={message.kind}>
                <path
                  d={path}
                  fill="none"
                  strokeWidth={2}
                  strokeDasharray={style.dash}
                  className={style.className}
                  markerEnd={`url(#${markerPrefix}-${message.kind})`}
                />
                <EdgeLabel x={labelX} y={y - 8} text={text} />
              </g>
            );
          })}
        </svg>
      )}
    </DiagramFigure>
  );
}
