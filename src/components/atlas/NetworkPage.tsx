import { useId } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { destinationPath, destinationsById, DIRECTORY_PATH, territoryTitle } from "../../atlas/destinations";
import {
  directRelationships,
  isDirectional,
  isRelationship,
  KIND_LABEL,
  layoutNetwork,
  MAX_EDGES,
  MAX_NODES,
  networkView,
  networkViewBox,
  networkPath,
  nodeTitle,
  RELATIONSHIP_LABELS,
  RELATIONSHIP_NAMES,
  type Depth,
} from "../../atlas/network";
import { atlasIndex, conceptDefinitions } from "../../content/atlas";
import { RELATIONSHIPS, type AtlasEdge, type Relationship } from "../../content/atlas/schemas";
import { territories } from "../../content/atlas/territories";
import { concepts } from "../../content/concepts";
import { Breadcrumb } from "../ui/Breadcrumb";
import { PageMain } from "../ui/layout";
import { TextLink } from "../ui/lists";
import { useDocumentTitle } from "../ui/use-document-title";

/** Pattern and colour per relationship: never colour alone (freeze; WCAG 1.4.1). */
const EDGE_STYLE: Record<Relationship, { stroke: string; fill: string; dash?: string }> = {
  "recommended-prerequisite": { stroke: "stroke-ff-accent", fill: "fill-ff-accent" },
  extends: { stroke: "stroke-ff-heading", fill: "fill-ff-heading", dash: "10 4" },
  "applied-in": { stroke: "stroke-ff-muted", fill: "fill-ff-muted", dash: "2 4" },
  mitigates: { stroke: "stroke-ff-success", fill: "fill-ff-success", dash: "8 3 2 3" },
  related: { stroke: "stroke-ff-warning", fill: "fill-ff-warning", dash: "5 5" },
  contrasts: { stroke: "stroke-ff-danger", fill: "fill-ff-danger", dash: "1 5" },
};

const NODE_RADIUS = { focus: 12, other: 7 };

/**
 * The Engineering Network (7.5, issue 111; `/atlas/network?focus=&depth=&relationship=`).
 * The drawing is a picture of the relationship list below it, which carries
 * the same information as text, with links. Focus changes only when the
 * learner picks a node; nothing navigates on its own.
 */
export default function NetworkPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const focusParam = params.get("focus") ?? "";
  const depth: Depth = params.get("depth") === "2" ? 2 : 1;
  const relationshipParam = params.get("relationship") ?? "";
  const relationship = isRelationship(relationshipParam) ? relationshipParam : undefined;
  const focusNode = atlasIndex.nodesById.get(focusParam);
  useDocumentTitle(focusNode ? `${nodeTitle(focusNode)} · Engineering Network` : "Engineering Network");
  const filterId = useId();

  const view = focusNode ? networkView(atlasIndex, focusNode.id, { depth, relationship }) : undefined;
  const title = (id: string) => {
    const node = atlasIndex.nodesById.get(id);
    return node ? nodeTitle(node) : id;
  };

  return (
    <PageMain width="wide" className="space-y-8">
      <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: "Atlas", to: "/atlas" }, { label: "Engineering Network" }]} />

      <header className="space-y-2">
        <h1 className="font-display text-lesson-title font-bold text-ff-heading">Engineering Network</h1>
        <p className="max-w-3xl text-body text-ff-muted">
          How concepts, missions and labs connect. Pick anything to put it at the centre; every connection is also
          listed as text below the drawing.
        </p>
      </header>

      {focusParam && !focusNode && (
        <p role="status" className="rounded-panel border border-ff-border bg-ff-surface p-4 text-body">
          That starting point isn't in the network. Choose one below, or{" "}
          <TextLink to={DIRECTORY_PATH}>browse the Frontier Directory</TextLink>.
        </p>
      )}

      {!focusNode || !view ? (
        <StartingPoints />
      ) : (
        <>
          <FocusSummary id={focusNode.id} />

          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <nav aria-label="Depth" className="space-y-1">
              <p className="text-caption font-semibold">Depth</p>
              <ul className="flex gap-2">
                {([1, 2] as const).map((d) => (
                  <li key={d}>
                    <Link
                      to={networkPath(focusNode.id, d, relationship)}
                      aria-current={d === depth ? "true" : undefined}
                      className={`inline-flex min-h-11 items-center rounded-control border px-4 no-underline ${
                        d === depth ? "border-ff-accent bg-ff-selected text-ff-text" : "border-ff-border text-ff-accent hover:border-ff-accent"
                      }`}
                    >
                      {d === 1 ? "One hop" : "Two hops"}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="min-w-0 space-y-1">
              <label htmlFor={filterId} className="block text-caption font-semibold">
                Relationship
              </label>
              <select
                id={filterId}
                value={relationship ?? ""}
                onChange={(event) => navigate(networkPath(focusNode.id, depth, isRelationship(event.target.value) ? event.target.value : undefined), { preventScrollReset: true })}
                className="min-h-11 w-full min-w-0 rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control"
              >
                <option value="">All relationships</option>
                {RELATIONSHIPS.map((r) => (
                  <option key={r} value={r}>
                    {RELATIONSHIP_NAMES[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <figure className="space-y-3">
            <NetworkDrawing view={view} title={title} onFocus={(id) => navigate(networkPath(id, depth, relationship))} />
            <figcaption className="text-center text-caption text-ff-muted">
              {view.rings.flat().length} {view.rings.flat().length === 1 ? "node" : "nodes"} and {view.edges.length}{" "}
              {view.edges.length === 1 ? "connection" : "connections"} around {title(focusNode.id)}. Select a node to
              centre it; the list below has the same connections.
            </figcaption>
          </figure>

          <Legend />

          {view.truncated && (
            <p role="note" className="rounded-panel border border-ff-border bg-ff-surface p-4 text-body">
              This view is limited to {MAX_NODES} nodes and {MAX_EDGES} connections, so {view.truncated.nodes}{" "}
              {view.truncated.nodes === 1 ? "node" : "nodes"} and {view.truncated.edges}{" "}
              {view.truncated.edges === 1 ? "connection" : "connections"} aren't drawn. Every direct connection of{" "}
              {title(focusNode.id)} is listed below.
            </p>
          )}

          <RelationshipList heading="Connections in this view" edges={view.edges} focus={focusNode.id} depth={depth} relationship={relationship} title={title} />
          {view.truncated && (
            <RelationshipList
              heading={`Every direct connection of ${title(focusNode.id)}`}
              edges={directRelationships(atlasIndex, focusNode.id, relationship)}
              focus={focusNode.id}
              depth={depth}
              relationship={relationship}
              title={title}
            />
          )}
        </>
      )}
    </PageMain>
  );
}

function FocusSummary({ id }: { id: string }) {
  const node = atlasIndex.nodesById.get(id)!;
  const destination = destinationsById.get(id);
  const definition = node.kind === "concept" && Object.hasOwn(conceptDefinitions, node.conceptId) ? conceptDefinitions[node.conceptId as keyof typeof conceptDefinitions] : undefined;
  const territory = node.territoryId ? territoryTitle(node.territoryId) : "Cross-territory";
  return (
    <section aria-label="Centre of the network" className="space-y-2 rounded-panel border border-ff-border bg-ff-surface p-4 sm:p-6">
      <p className="font-mono text-meta uppercase text-ff-muted">
        {KIND_LABEL[node.kind]} · {territory}
      </p>
      <h2 className="font-display text-card font-bold text-ff-heading">{nodeTitle(node)}</h2>
      {definition && <p className="text-body">{definition}</p>}
      {destination && (
        <p className="flex flex-wrap gap-x-4">
          <TextLink to={destinationPath(destination)} className="inline-flex min-h-11 items-center">
            Briefing on the atlas
          </TextLink>
          <TextLink to={destination.href} className="inline-flex min-h-11 items-center">
            {destination.kind === "mission" ? "Open the mission" : "Open the lab"}
          </TextLink>
        </p>
      )}
    </section>
  );
}

/** With no focus: every concept, by territory, as a starting point. */
function StartingPoints() {
  const groups = [
    ...territories.map((t) => ({ id: t.id as string, title: t.title, items: concepts.filter((c) => c.territory === t.id) })),
    { id: "cross-territory", title: "Across the Frontier", items: concepts.filter((c) => c.territory === "cross-territory") },
  ].filter((group) => group.items.length > 0);
  return (
    <section aria-labelledby="starting-points" className="space-y-4">
      <h2 id="starting-points" className="font-display text-section font-bold text-ff-heading">
        Choose a starting concept
      </h2>
      <p className="text-body text-ff-muted">Or open any mission or lab's briefing on the atlas and follow its link here.</p>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((group) => (
          <section key={group.id} aria-label={group.title} className="space-y-2">
            <h3 className="font-semibold text-ff-heading">{group.title}</h3>
            <ul className="space-y-1">
              {group.items.map((concept) => (
                <li key={concept.id}>
                  <TextLink to={networkPath(`concept:${concept.id}`)} className="inline-flex min-h-11 items-center">
                    {concept.title}
                  </TextLink>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}

function NetworkDrawing({ view, title, onFocus }: { view: NonNullable<ReturnType<typeof networkView>>; title: (id: string) => string; onFocus: (id: string) => void }) {
  const nodes = layoutNetwork(view, title);
  const at = new Map(nodes.map((n) => [n.id, n]));
  const radius = (id: string) => (id === view.focus ? NODE_RADIUS.focus : NODE_RADIUS.other) + 2;
  const markerId = useId().replace(/:/g, "");

  return (
    <svg
      viewBox={networkViewBox(nodes).join(" ")}
      aria-hidden="true"
      className="mx-auto block w-full max-w-[44rem] rounded-panel border border-ff-border bg-ff-surface"
    >
      <defs>
        {RELATIONSHIPS.filter(isDirectional).map((r) => (
          <marker key={r} id={`${markerId}-${r}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" className={EDGE_STYLE[r].fill} />
          </marker>
        ))}
      </defs>

      <g>
        {view.edges.map((edge) => {
          const a = at.get(edge.from);
          const b = at.get(edge.to);
          if (!a || !b) return null;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const length = Math.hypot(dx, dy) || 1;
          const [x1, y1] = [a.x + (dx / length) * radius(edge.from), a.y + (dy / length) * radius(edge.from)];
          const [x2, y2] = [b.x - (dx / length) * radius(edge.to), b.y - (dy / length) * radius(edge.to)];
          const style = EDGE_STYLE[edge.relationship];
          const labelled = edge.from === view.focus || edge.to === view.focus;
          return (
            <g key={edge.id}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                className={style.stroke}
                strokeWidth={labelled ? 2 : 1.25}
                strokeDasharray={style.dash}
                markerEnd={isDirectional(edge.relationship) ? `url(#${markerId}-${edge.relationship})` : undefined}
              />
              {labelled && view.edges.length <= 24 && (
                <text
                  x={(x1 + x2) / 2}
                  y={(y1 + y2) / 2}
                  textAnchor="middle"
                  className="fill-ff-text stroke-ff-surface text-[9px]"
                  strokeWidth={3}
                  paintOrder="stroke"
                >
                  {RELATIONSHIP_NAMES[edge.relationship]}
                </text>
              )}
            </g>
          );
        })}
      </g>

      <g>
        {nodes.map((node) => {
          const kind = atlasIndex.nodesById.get(node.id)?.kind;
          const isFocus = node.id === view.focus;
          const r = isFocus ? NODE_RADIUS.focus : NODE_RADIUS.other;
          const shapeClass = isFocus ? "fill-ff-accent stroke-ff-background" : kind === "concept" ? "fill-ff-surface stroke-ff-heading" : "fill-ff-text stroke-ff-background";
          return (
            <g key={node.id} onClick={isFocus ? undefined : () => onFocus(node.id)} className={isFocus ? "" : "cursor-pointer"}>
              {kind === "lab" ? (
                <rect x={node.x - r * 0.8} y={node.y - r * 0.8} width={r * 1.6} height={r * 1.6} transform={`rotate(45 ${node.x} ${node.y})`} className={shapeClass} strokeWidth={2} />
              ) : (
                <circle cx={node.x} cy={node.y} r={r} className={shapeClass} strokeWidth={2} />
              )}
              <text textAnchor={node.label.anchor} className={`fill-ff-text stroke-ff-surface text-[10px] ${isFocus ? "font-bold" : ""}`} strokeWidth={3} paintOrder="stroke">
                {node.label.lines.map((line, i) => (
                  <tspan key={i} x={node.label.x} y={node.label.y + i * 12}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function Legend() {
  return (
    <section aria-labelledby="legend-heading" className="space-y-2">
      <h2 id="legend-heading" className="font-semibold text-ff-heading">
        Key
      </h2>
      <ul className="grid gap-2 text-caption sm:grid-cols-2 lg:grid-cols-3">
        {RELATIONSHIPS.map((r) => (
          <li key={r} className="flex items-center gap-2">
            <svg viewBox="0 0 48 10" className="h-3 w-12 shrink-0" aria-hidden="true">
              <line x1="1" y1="5" x2={isDirectional(r) ? 40 : 47} y2="5" className={EDGE_STYLE[r].stroke} strokeWidth="2" strokeDasharray={EDGE_STYLE[r].dash} />
              {isDirectional(r) && <path d="M39 1L47 5L39 9z" className={EDGE_STYLE[r].fill} />}
            </svg>
            <span>
              {RELATIONSHIP_NAMES[r]}
              {isDirectional(r) ? " (arrow shows direction)" : " (no direction)"}
            </span>
          </li>
        ))}
        <li className="flex items-center gap-2">
          <svg viewBox="0 0 48 16" className="h-4 w-12 shrink-0" aria-hidden="true">
            <circle cx="8" cy="8" r="6" className="fill-ff-surface stroke-ff-heading" strokeWidth="2" />
            <circle cx="24" cy="8" r="6" className="fill-ff-text stroke-ff-background" strokeWidth="2" />
            <rect x="35" y="3" width="9" height="9" transform="rotate(45 39.5 7.5)" className="fill-ff-text stroke-ff-background" strokeWidth="2" />
          </svg>
          <span>Concept, mission, lab</span>
        </li>
      </ul>
    </section>
  );
}

type RelationshipListProps = {
  heading: string;
  edges: readonly AtlasEdge[];
  focus: string;
  depth: Depth;
  relationship?: Relationship;
  title: (id: string) => string;
};

/** The drawing as text: direction, explanation and where each end leads (P5-06-07). */
function RelationshipList({ heading, edges, focus, depth, relationship, title }: RelationshipListProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="font-display text-section font-bold text-ff-heading">
        {heading}
      </h2>
      {edges.length === 0 ? (
        <p className="text-body text-ff-muted">No connections{relationship ? ` of this kind` : ""}.</p>
      ) : (
        <ul className="space-y-3">
          {edges.map((edge) => (
            <li key={edge.id} className="min-w-0 space-y-1 rounded-panel border border-ff-border bg-ff-surface p-4 [overflow-wrap:anywhere]">
              <p className="text-body">
                <NodeLink id={edge.from} focus={focus} depth={depth} relationship={relationship} title={title} />{" "}
                <span className="font-mono text-meta uppercase text-ff-muted">
                  {RELATIONSHIP_LABELS[edge.relationship]}
                  {isDirectional(edge.relationship) ? " →" : " ↔"}
                </span>{" "}
                <NodeLink id={edge.to} focus={focus} depth={depth} relationship={relationship} title={title} />
              </p>
              <p className="text-caption text-ff-muted">{edge.explanation}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NodeLink({ id, focus, depth, relationship, title }: { id: string; focus: string; depth: Depth; relationship?: Relationship; title: (id: string) => string }) {
  const kind = atlasIndex.nodesById.get(id)?.kind;
  const label = `${title(id)}${kind ? ` (${KIND_LABEL[kind].toLowerCase()})` : ""}`;
  if (id === focus) return <strong className="font-semibold">{label}</strong>;
  return (
    <TextLink to={networkPath(id, depth, relationship)}>
      {label}
    </TextLink>
  );
}
