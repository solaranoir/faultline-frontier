import { findCycle } from "./graph";
import { RouteSchema, type AtlasEdge, type AtlasNode, type AtlasRoute } from "./schemas";

/**
 * The five Atlas Routes (#244), reconciled from the 7.5 kit's candidates
 * (docs/design/phase5/expeditions/candidates.json; kept as five in #348,
 * decision 5). Lesson ids became slugs, the kit's placeholder rationales were
 * written, and three routes were reordered so that no stop comes before one
 * of its own prerequisites in the same route. Required missions are what a
 * route's progress counts; supplementary labs never count.
 *
 * Still candidates: the owner reviews membership, order and wording before
 * the atlas publishes them (P5-03-09).
 */
export const routes: readonly AtlasRoute[] = [
  {
    id: "surviving-the-cascade",
    title: "Surviving the Cascade",
    objective: "Contain cascading failures.",
    rationale:
      "Follows one failure as it spreads: callers stop calling a failing dependency, decide what still works without it, keep retries from becoming a storm, and read the damage in the right metrics.",
    required: [
      { lessonSlug: "circuit-breaker-recovery", rationale: "Stop calling a dependency that is failing, and let it recover safely." },
      { lessonSlug: "graceful-degradation", rationale: "Decide what the service still does while the dependency is down." },
      { lessonSlug: "retries-and-shutdown", rationale: "Keep retries from turning one failure into a storm." },
      { lessonSlug: "green-dashboard", rationale: "See the cascade in tail latency and burn rate, where an average hides it." },
    ],
    supplementaryLabs: [
      { labId: "half-open-stampede", rationale: "Watch recovery probes overload a dependency that has just come back, then compare fixes." },
    ],
  },
  {
    id: "integrity-trail",
    title: "The Integrity Trail",
    objective: "Protect effects under ambiguous outcomes.",
    rationale:
      "At every stop the caller can't tell whether an effect happened. The work is making sure it happens exactly once anyway.",
    required: [
      { lessonSlug: "duplicate-writes", rationale: "A timeout can hide a commit; idempotency keys and constraints stop the second write." },
      { lessonSlug: "outbox-and-replay-safety", rationale: "Publish only what committed, and make replayed messages harmless." },
      { lessonSlug: "missing-dispatch", rationale: "Apply a strictly ordered stream once and in order, even when copies arrive late and the process restarts." },
      { lessonSlug: "yesterdays-orders", rationale: "Keep a cached answer the answer that was stored: no caller can change it for everyone else." },
      { lessonSlug: "retries-and-shutdown", rationale: "Idempotency keys that expire, and retries that arrive during shutdown." },
      { lessonSlug: "phantom-commit", rationale: "Treat a timeout as an unknown outcome and find out what really happened." },
    ],
    supplementaryLabs: [
      { labId: "phantom-post", rationale: "Lose the first response yourself and see which defences stop the duplicate." },
    ],
  },
  {
    id: "concurrent-frontier",
    title: "The Concurrent Frontier",
    objective: "Coordinate task lifecycles and cancellation.",
    rationale:
      "From one blocking call to a whole service shutting down: how concurrent tasks start, finish, time out and are cancelled together.",
    required: [
      { lessonSlug: "to-thread", rationale: "Keep blocking calls off the event loop, and learn what cancellation can't stop." },
      { lessonSlug: "taskgroup", rationale: "Start, fail and clean up related tasks as one unit." },
      { lessonSlug: "deadlines-and-concurrency", rationale: "Combine deadlines, concurrency limits and partial results in one client." },
      { lessonSlug: "stale-marshal", rationale: "Find the races between tasks that share state." },
      { lessonSlug: "retries-and-shutdown", rationale: "Shut down gracefully without losing work in flight." },
    ],
    supplementaryLabs: [
      { labId: "posse-stays-together", rationale: "See a task group cancel its siblings when one task fails." },
    ],
  },
  {
    id: "signals-in-the-dark",
    title: "Signals in the Dark",
    objective: "Diagnose failures using evidence.",
    rationale:
      "Builds the evidence a diagnosis needs: context that follows a request, traces across service boundaries and queues, an honest line between what happened and what is known, alerts on error-budget burn, and metrics that show the tail.",
    required: [
      { lessonSlug: "context-vars", rationale: "Carry a trace id through concurrent code." },
      { lessonSlug: "distributed-tracing", rationale: "Follow one request across services with spans and propagated trace context." },
      { lessonSlug: "queue-tracing", rationale: "Keep the trace when the work crosses a queue." },
      { lessonSlug: "what-happened-vs-known", rationale: "Separate what happened from what a service can know about it." },
      { lessonSlug: "error-budgets", rationale: "Alert on how fast the error budget burns, not on monthly averages." },
      { lessonSlug: "green-dashboard", rationale: "Diagnose an incident that a green dashboard hides." },
    ],
    supplementaryLabs: [{ labId: "silent-outpost", rationale: "Work the Incident Drill from symptoms to cause." }],
  },
  {
    id: "reliability-engineers-trail",
    title: "The Reliability Engineer’s Trail",
    objective: "Test assumptions and compare mitigations.",
    rationale: "Each stop pairs a failure with a way to measure whether a fix really works.",
    required: [
      { lessonSlug: "duplicate-writes", rationale: "Prove that a retry can't double a write." },
      { lessonSlug: "crowded-claim", rationale: "Model the ceiling before adding workers, and measure what salting a hot key really buys." },
      { lessonSlug: "mutant-in-the-machine", rationale: "Check that the tests would notice a fault, one deliberate mutant at a time." },
      { lessonSlug: "testing-assumptions", rationale: "Prove a suite against ten defective rate limiters." },
      { lessonSlug: "controlling-downstream-work", rationale: "Compare retry budgets, request coalescing and adaptive limits." },
      { lessonSlug: "recovery-stampede", rationale: "Measure recovery as a workload of its own." },
      { lessonSlug: "green-dashboard", rationale: "Check the result with metrics that don't hide the tail." },
    ],
    supplementaryLabs: [
      { labId: "phantom-post", rationale: "Compare defences against a lost response under the same seeded faults." },
    ],
  },
].map((route) => RouteSchema.parse(route));

/**
 * Checks routes against the graph: unique ids; every required stop is a
 * mission and every lab a shipped lab; at least two territories; and no stop
 * before one of its own prerequisites (direct or indirect) in the same route.
 */
export function validateRoutes(
  list: readonly AtlasRoute[],
  graph: { nodes: readonly AtlasNode[]; edges: readonly AtlasEdge[] }
): string[] {
  const errors: string[] = [];
  const missions = new Map<string, AtlasNode & { kind: "mission" }>();
  const labs = new Set<string>();
  for (const node of graph.nodes) {
    if (node.kind === "mission") missions.set(node.lessonSlug, node);
    if (node.kind === "lab") labs.add(node.labId);
  }
  const prerequisitesOf = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (edge.relationship !== "recommended-prerequisite") continue;
    const to = edge.to.replace(/^mission:/, "");
    prerequisitesOf.set(to, [...(prerequisitesOf.get(to) ?? []), edge.from.replace(/^mission:/, "")]);
  }
  if (findCycle(prerequisitesOf)) return ["prerequisite cycle; route order can't be checked"];
  const ancestors = (slug: string): Set<string> => {
    const seen = new Set<string>();
    const stack = [...(prerequisitesOf.get(slug) ?? [])];
    while (stack.length > 0) {
      const next = stack.pop()!;
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(...(prerequisitesOf.get(next) ?? []));
    }
    return seen;
  };

  const ids = new Set<string>();
  for (const route of list) {
    const parsed = RouteSchema.safeParse(route);
    if (!parsed.success) {
      errors.push(`route ${route.id}: invalid shape`);
      continue;
    }
    if (ids.has(route.id)) errors.push(`duplicate route ${route.id}`);
    ids.add(route.id);

    const territories = new Set<string>();
    route.required.forEach(({ lessonSlug }, index) => {
      const mission = missions.get(lessonSlug);
      if (!mission) {
        errors.push(`route ${route.id}: ${lessonSlug} is not a mission`);
        return;
      }
      territories.add(mission.territoryId);
      const before = ancestors(lessonSlug);
      for (const later of route.required.slice(index + 1)) {
        if (before.has(later.lessonSlug)) {
          errors.push(`route ${route.id}: ${lessonSlug} comes before its prerequisite ${later.lessonSlug}`);
        }
      }
    });
    if (territories.size < 2) errors.push(`route ${route.id} stays in one territory`);
    for (const { labId } of route.supplementaryLabs) {
      if (!labs.has(labId)) errors.push(`route ${route.id}: lab ${labId} isn't a shipped lab`);
    }
  }
  return errors;
}
