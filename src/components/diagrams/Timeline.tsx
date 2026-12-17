import { DiagramFigure } from "./DiagramFigure";
import { readableMinWidth, type TimelineSpec } from "./schematic-types";

const LANE_LABEL = 120;
const COLUMN = 150;
const HEADER = 40;
const ROW = 66;
const FONT = 11;

/**
 * A timeline (#85): one lane per component, moments in order across the top.
 * An event (something that happened) is a filled circle; an observation (what
 * a component knows or believes) is a hollow diamond. The legend names both,
 * so shape and words carry the meaning, never colour.
 */
export function Timeline({ spec }: { spec: TimelineSpec }) {
  const width = LANE_LABEL + spec.moments.length * COLUMN + 10;
  const height = HEADER + spec.lanes.length * ROW + 34;
  const laneY = new Map(spec.lanes.map((lane, index) => [lane.id, HEADER + index * ROW + ROW / 2]));
  const columnX = (at: number) => LANE_LABEL + at * COLUMN + 18;
  return (
    <DiagramFigure title={spec.title} description={spec.description}>
      {({ titleId, descriptionId }) => (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          className="block h-auto w-full text-ff-text"
          style={{ minWidth: readableMinWidth(width, 560) }}
        >
          {spec.moments.map((moment, index) => (
            <g key={index}>
              <text x={columnX(index) - 8} y={22} fontSize={FONT} fontWeight={600} className="fill-ff-muted">
                {`${index + 1}. ${moment}`}
              </text>
              {index > 0 && (
                <line x1={columnX(index) - 14} y1={HEADER - 6} x2={columnX(index) - 14} y2={height - 34} className="stroke-ff-border" strokeDasharray="2 4" />
              )}
            </g>
          ))}
          {spec.lanes.map((lane) => {
            const y = laneY.get(lane.id)!;
            return (
              <g key={lane.id} data-lane={lane.id}>
                <text x={8} y={y + 4} fontSize={12} fontWeight={600} className="fill-ff-text">
                  {lane.label}
                </text>
                <line x1={LANE_LABEL - 6} y1={y} x2={width - 6} y2={y} className="stroke-ff-border" strokeWidth={1.5} />
              </g>
            );
          })}
          {spec.marks.map((mark, index) => {
            const y = laneY.get(mark.lane);
            if (y === undefined) return null;
            const x = columnX(mark.at);
            const lines = mark.label.split("\n");
            return (
              <g key={index} data-mark-kind={mark.kind}>
                {mark.kind === "event" ? (
                  <circle cx={x} cy={y} r={6} className="fill-ff-text stroke-ff-text" />
                ) : (
                  <polygon points={`${x},${y - 7} ${x + 7},${y} ${x},${y + 7} ${x - 7},${y}`} className="fill-ff-surface stroke-ff-text" strokeWidth={1.5} />
                )}
                <text x={x + 10} fontSize={FONT} className={mark.kind === "event" ? "fill-ff-text" : "fill-ff-muted"} fontStyle={mark.kind === "event" ? undefined : "italic"}>
                  {lines.map((line, lineIndex) => (
                    <tspan key={lineIndex} x={x + 10} y={y - 9 - (lines.length - 1 - lineIndex) * (FONT + 3)}>
                      {line}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}
          <g transform={`translate(${LANE_LABEL}, ${height - 14})`}>
            <circle cx={0} cy={-4} r={5} className="fill-ff-text" />
            <text x={10} y={0} fontSize={FONT} className="fill-ff-text">
              Event: it happened
            </text>
            <polygon points="140,-10 146,-4 140,2 134,-4" className="fill-ff-surface stroke-ff-text" strokeWidth={1.5} />
            <text x={152} y={0} fontSize={FONT} fontStyle="italic" className="fill-ff-muted">
              Observation: what a component knows or believes
            </text>
          </g>
        </svg>
      )}
    </DiagramFigure>
  );
}
