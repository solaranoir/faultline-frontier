# 7.3 diagram audit (P3-04-07)

The kit's `diagram-production.csv` lists 34 lessons. Three have reviewed seed diagrams (#248). This audit covers the other 31. For each lesson I read the prose and the simulation steps, then decided whether a diagram would teach something the text and simulation don't already show, and if so, which diagram type from the Schematic System.

The queue is **not a quota** (#85). "None" and "reuse" are deliberate answers.

Audited on 2026-12-07 against `phase_7/7.0` (`bf67a72`). **The owner agreed with the verdicts on 2026-12-08 (#250).**

## Summary

| Verdict | Count |
|---|---|
| New diagram, high value | 18 |
| New diagram, medium value | 6 |
| Reuse a reviewed diagram | 4 |
| None (simulation or prose already carries it, or it is a chart, not a schematic) | 3 |

A diagram is **high value** when the lesson's point is a structure or an ordering that prose describes poorly: who owns what, which step happens before which, or where a boundary sits.

## Per lesson

| Lesson | Verdict | Type | What it must show |
|---|---|---|---|
| `taskgroup` | High | Sequence | Task A fails, the group cancels B, B's `finally` runs, then `ExceptionGroup`. Cleanup finishes *before* the group raises. |
| `to-thread` | High | Resource | The event loop and the worker thread, and who owns each. Cancelling the awaiting handler does not stop the thread (inactive edge: "cancel does not reach the thread"). |
| `context-vars` | None | — | The simulation's per-task state already shows copy-on-create. A diagram would repeat it. |
| `distributed-systems-failure-recovery-01` | Reuse | — | The four incidents are each taught in depth elsewhere (lost update, backoff, idempotency, cancellation). Link to those diagrams rather than drawing a fifth. |
| `deadlines-and-concurrency` | High | Timeline | One request's 2,000 ms budget passing through three hops, with the remaining budget at each hop. Separate the moment the client gave up (event) from the moment the server noticed (observation). |
| `backpressure-and-failures` | Reuse + medium | State machine + topology | Reuse `breaker-states`. Optionally add a bounded queue topology: intake, a queue capped at 10, workers, and the "slow intake" edge. |
| `service-boundaries` | High | Sequence | Optimistic concurrency: A and B both read version 3; A's write succeeds (v4); B's gets 409 and re-reads. |
| `outbox-and-replay-safety` | High | Topology with boundary | A transaction boundary drawn around the database row and the outbox row; the publisher, broker and consumer outside it; dedup at the consumer. The boundary is the lesson. |
| `sagas-and-clock-skew` | High | State machine | Forward steps (reserve, charge, ship), the failure, and compensations in reverse order, each compensation idempotent. |
| `replication-and-quorums` | High | Topology | N = 3, W = 2, R = 2: two overlapping groups that always share a replica. Label the stale replica. |
| `data-distribution-and-repair` | High, **needs a decision** | Ring | A consistent-hash ring with a new node taking keys from one neighbour only. The Schematic has no ring layout: see #249. |
| `testing-assumptions` | Medium | Resource | One hot partition with idle workers beside it: why doubling workers changed nothing. Leave the migration part to `two-version-frontier`. |
| `poison-messages-and-shedding` | High | Decision tree | Every message ends in one controlled outcome: processed, retried within a bound, quarantined, or rejected with a status. |
| `retries-and-shutdown` | Medium | State machine | Graceful shutdown: accepting → draining → stopped, with what happens to new and in-flight requests in each state. Jitter is a distribution, so it belongs in a chart, not a schematic. |
| `tail-latency-and-isolation` | High | Resource | Bulkheads: two separate pools, so predictions queue among themselves and observations never wait on them. |
| `controlling-downstream-work` | High | Topology | Retry amplification: three layers, each retrying three times, so 27 calls reach the API; then a shared budget capping it at 3. |
| `recovery-stampede` | Reuse | — | `breaker-states` already says "limited probes". The stampede numbers belong in the simulation. |
| `last-item` | High | Sequence | Two processes, each with its own `asyncio.Lock`, both selling the kit; then one conditional `UPDATE` the database decides. |
| `expiring-claim` | High | Timeline | A's lease, A's pause, the expiry, B taking over with token 2, A waking and being rejected. Event (lease expired) vs observation (A still believes it owns the lease). |
| `what-happened-vs-known` | High | Timeline | The commit, the delivery and replication, and which component knows each fact at each point. This is the lesson the "event vs observation" rule was written for. |
| `vanishing-checkpoint` | Medium | Sequence | The safe ordering: the effect and the checkpoint in one transaction. The four simulation variants show the unsafe orderings already. |
| `cache-creek` | High | Topology | Where each bound sits: singleflight in front of the cache, a cap on cold fetches, the pool limit, and shedding at the edge. |
| `overloaded-outpost` | Medium | Topology | Admission control: arrival rate in, a bounded queue, the 503 edge, and the completion rate out. Shares primitives with `cache-creek`. |
| `noisy-neighbor` | Medium | Resource | Per-tenant queues feeding a deficit round-robin scheduler. |
| `adaptive-limits` | None | — | The limit moving over time is a chart. It belongs with the 7.4 lab views, not the Schematic. |
| `phantom-commit` | Reuse | — | `phantom-post` is the same exchange. The 409-on-reused-key case can be one extra message on it if review wants that. |
| `out-of-order` | High | Sequence | Events sent as v1, v2, v3 but arriving as v3, v1, v2: the naive consumer ends at v2 and the guarded one stays at v3. |
| `snapshot-smuggler` | Medium | Timeline | Subscribe first, then snapshot, with a change made during the snapshot. Show why a guarded write keeps v5. |
| `green-dashboard` | None | — | Percentiles and burn rates are charts, not schematics. |
| `two-version-frontier` | High | State machine | Expand → dual-write → backfill → switch → contract, with which versions can run in each phase. |
| `stale-marshal` | High | Sequence | A's lease with token 7, A's pause, B with token 8, A's late write rejected by the fence. |

High: 18. Medium: 6 (`testing-assumptions`, `retries-and-shutdown`, `vanishing-checkpoint`, `overloaded-outpost`, `noisy-neighbor`, `snapshot-smuggler`). The medium half of `backpressure-and-failures` is counted under Reuse.

## What the library needs

- **Timelines.** Five lessons need one: `deadlines-and-concurrency`, `expiring-claim`, `what-happened-vs-known`, `snapshot-smuggler`, and `out-of-order` at a stretch. The Schematic System's rule is that timelines distinguish event from observation. A `Timeline` component with two lanes, "what happened" and "what is known", would serve all five. It uses the existing primitives and adds no new mechanics, so I'd build it next.
- **Resource diagrams** can use `Schematic` with boundaries; nothing new is needed.
- **A ring layout** (`data-distribution-and-repair`) is the only shape the current primitives can't draw. Whether to add one is a decision: #249.

## Proposed order

1. `Timeline` component, then `what-happened-vs-known` and `expiring-claim`.
2. The boundary and ownership diagrams: `outbox-and-replay-safety`, `to-thread`, `tail-latency-and-isolation`, `cache-creek`.
3. The sequences: `stale-marshal`, `last-item`, `service-boundaries`, `taskgroup`, `out-of-order`.
4. The state machines: `sagas-and-clock-skew`, `two-version-frontier`.
5. The medium items, if review still wants them after seeing the high ones in place.

Each diagram still needs a technical review against its lesson before it ships, and placement waits on presentation metadata (#97, #238).

**Gap found on 2026-12-08:** steps 1 to 4 left out four of the 18 high items. Batch 5 adds three of them:
- `deadlines-and-concurrency`: the timeline `deadline-budget`;
- `replication-and-quorums`: the topology `quorum-overlap`;
- `poison-messages-and-shedding`: the decision tree `message-outcomes`.

The fourth, `controlling-downstream-work` (retry amplification), is held on a content question (#285). The prose names three services as the "three layers" that give 3 × 3 × 3 = 27 calls. The code reaches 27 by wrapping the gateway in two retry layers over two hops. A diagram would have to pick one of those readings.

**Resolved on 2026-12-11 (#285):** the owner chose three retrying layers. The prose now names the Edge Proxy, the API Gateway and the Propagation Service, each retrying 3 times, and the code uses one `with_retries` wrapper per layer. The 27-call and 3-call tests are unchanged. The diagram `retry-amplification` shows both cases side by side: 27 calls when every layer retries, and 3 when they share a budget of 2 retries. All 18 high-value diagrams are now built.

**Medium items deferred (2026-12-11, owner decision):** the six medium diagrams are not built in 7.3. Each of those lessons is waiting for its content refactor, which may change what the diagram should show, so the diagram is a note for that refactor instead:
- `testing-assumptions`: a resource diagram of one hot partition with idle workers beside it.
- `retries-and-shutdown`: a state machine for graceful shutdown (accepting, draining, stopped).
- `vanishing-checkpoint`: a sequence with the effect and the checkpoint in one transaction.
- `overloaded-outpost`: an admission-control topology (bounded queue, 503 edge).
- `noisy-neighbor`: per-tenant queues feeding a deficit round-robin scheduler.
- `snapshot-smuggler`: a timeline of subscribing first, then taking the snapshot.
