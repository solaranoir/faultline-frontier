# 7.4 fault registry and system models (#103)

#103 is built in the gate's order (`phase4-gate.md`). **The first part** (#309) covers what the Phantom POST slice (Gate C) needs:
- the fault registry, lifecycle, target isolation and overlap rules (P4-03-01 to -04);
- the service failure, latency and response-loss model (P4-03-05/06);
- the atomic idempotency model (P4-03-08).

**The second part** (#310) adds the circuit breaker (Gate D). **The third part** (#311) adds task cancellation, retry capacity and the poison queue (Gate E). **The fourth part** adds the incident dependency (Gate F), which completes the models #103 lists.

These are **teaching models, not production implementations.** A model reviewer approves the assumptions below before the lab UI uses them (#103's acceptance criteria).

## Faults

A fault is data: `{ id, type, target, atMs, durationMs | null, params }`. It's never code.

- **Declaration:** a model declares the targets it has and the fault types it understands. For each type it gives the targets the type can go on, the parameters (ranges or choices, with defaults), the overlap rule, and the mutability: whether a lab can schedule it before the run, and whether it can be injected while running.
- **Validation** (`src/engine/faults.ts`): the engine rejects, with a reason a learner can read:
  - unknown types, and types the lab doesn't offer;
  - targets the type can't take;
  - bad ids and duplicate ids;
  - starts in the past or after the run;
  - non-positive durations;
  - out-of-range or unknown parameters;
  - overlaps a "reject" type forbids;
  - the wrong mutability.

  The worker protocol carries faults as strict Zod-validated data, in the run config for scheduled faults and as `inject` for runtime ones.
- **Lifecycle:** configured → scheduled → active → resolved. Activation and resolution are engine events at priority 0, so a fault takes effect before anything else at its instant. A fault with no duration lasts to the end of the run.
  - A **runtime fault starting now** applies at the current event boundary.
  - Every runtime fault is recorded as a command with `atMs` and `ordinal`. Replaying the commands gives an identical record (tested).
- **Isolation:**
  - A model asks for `faults(target)` and sees only that target's active faults.
  - Chances are **keyed draws** (`keyedDraw(seed, stream, key)`), one per call, so a fault that changes how many draws happen elsewhere never changes another call's luck.
  - The property test runs 60 seeds, each with 1–4 random faults on Alpha, and requires every Bravo call to have the same outcome as with no faults.
- **Runs without faults are unchanged.** The five existing labs and the golden trace give the same hashes as before.

## Service failure, latency and response loss (`service-call@1`, shared `serviceCall`)

**`serviceCall` decides one call's fate** from the faults on its target and its own keyed draws. Its assumptions:
- Latency is the base time scaled by ±25% jitter, plus any latency faults.
- An **outage rejects at once**: a fast rejection after 1 ms, not a slow failure.
- Errors and response loss are independent chances. A **lost response means the work happened** and only the answer vanished; it's never treated as "nothing happened".

| Fault type | Parameter | Overlap |
|---|---|---|
| `latency` | `extraMs`: 50–5,000 ms, default 500 | adds up |
| `errors` | `percent`: 5–100%, default 50 | independent: 1 − Π(1 − p) |
| `response-loss` | `percent`: 5–100%, default 100 | independent: 1 − Π(1 − p) |
| `outage` | none | any active outage rejects every call; more add nothing |

All four can be scheduled and injected at runtime.

**`service-call@1`:** a client sends a steady stream of requests, and each one calls two independent services, **Alpha** and **Bravo** (the targets).
- A call is **rejected** at once if its service is out or already has `capacity` calls in progress.
- A response at the exact deadline beats the timeout. A test recomputes each call's latency to find the calls that land exactly on the deadline, and requires them to succeed.
- A lost response frees the service's slot, but the caller waits until its timeout.

| Event | Priority | Effect |
|---|---|---|
| `request` | dispatch (30) | one call per service, each with a response and a timeout; the next request in 1000/rate ms |
| `response` | response (10) | frees the slot; unless lost, settles a waiting call as succeeded or failed and cancels its timeout |
| `timeout` | timeout (20) | a still-waiting call times out |

- **Initial state:** no calls, both services idle, the first request at 0 ms.
- **Controls:** rate 1–20 req/s (default 5); service time 20–500 ms (100); client timeout 100–2,000 ms (400); capacity 1–20 (5).
- **Metrics, per service:**
  - succeeded, failed, rejected, timed out and in flight are each counted separately, in calls;
  - the **success rate** is succeeded ÷ settled calls, with in-flight calls excluded, and shows **no data** until a call settles.

## Atomic idempotency (`phantom-post@1`)

This is for the pilot `phantom-post` on the lesson `duplicate-writes` (Phantom Flats). A field station POSTs an observation every 2 s. The database commits, the response may be lost, and the client times out and retries with the **same idempotency key**.

**Assumptions:**
- One key per logical operation, made before the first attempt and reused on every retry, as in the lesson's `submit`.
- **Protection** has three settings:
  - **none:** every attempt that reaches the database inserts a row.
  - **check-then-insert:** the API looks for the key when the attempt arrives, and inserts at commit time if it saw nothing. Two attempts in flight together therefore both insert. This is the lesson's race, and it appears once commits outlast the client timeout.
  - **unique key:** insert-or-return-original happens atomically at commit, like a unique constraint. A duplicate attempt gets the original row.
- **Atomic uniqueness and response loss are modelled separately.** A lost response never undoes a commit. The model makes **no exactly-once delivery claim**; it only bounds committed rows per key.
- **Abandoned attempts:** the client abandons an attempt at its timeout, and a later response to that attempt is ignored.
- **Definite errors** (failed or rejected) are retried within the same budget. Running out of retries after a timeout is "gave up, outcome unknown".
- **Workload:** operations start on a fixed schedule, and every chance is keyed by operation and attempt, so a baseline run and a faulted run stay comparable.

| Event | Priority | Effect |
|---|---|---|
| `operation` | dispatch | a new key; the first attempt and its timeout; the next operation in 2 s |
| `arrive` | dispatch | the attempt reaches the API. Check-then-insert reads here. A store outage answers "rejected" at once. Otherwise the commit is scheduled after the store's time. |
| `commit` | dispatch | the database commits (or fails and rolls back) under the protection setting; the answer goes out unless lost |
| `response` | response | for the client's current attempt only: success, or an error that's retried or ends the operation |
| `timeout` | timeout | the current attempt is abandoned; retry within the budget, or give up |

- **Targets and faults:**
  - `request-path` (latency);
  - `store` (latency, errors, outage);
  - `response-path` (latency, response loss).
- **Initial state:** no rows and no operations; the first operation at 0 ms.
- **Controls:**
  - protection: none, check-then-insert or unique key (default none);
  - retries 0–3 (2);
  - client timeout 200–3,000 ms (800);
  - commit time 20–1,000 ms (120);
  - baseline response loss 0–50% (20).

  The network takes 30 ms ±25% each way.
- **Metrics:**
  - counts of operations, rows committed, duplicate rows, operations answered, gave up, failed, retries, lost responses, original outcomes returned, attempts in flight, and attempts timed out;
  - **duplicate rows** are rows beyond one per operation;
  - **committed but never confirmed** counts operations whose client gave up although a row exists;
  - **answers naming a different row** counts answers that told the client about a row other than its operation's first.

**What the kit asks for, and the test that shows it:**

| Kit requirement | Test |
|---|---|
| Commit, then lose the first response | A 100% response-loss fault on `response-path` for the first 0.5 s. |
| Protection off | One duplicate row, and a mismatched answer. |
| Protection on (unique key) | No duplicate rows; the original row is returned; no mismatched answers. |
| At most one committed record per logical operation | `duplicateRows` = 0. Property test: 40 seeds under slow-store, lossy-response and flaky-store faults with three retries, and every operation has exactly one row. |
| A protected retry returns the original outcome | `mismatchedReplays` = 0 and `replayed` > 0. |
| The lesson's race | Check-then-insert has no duplicates while the store is fast, and duplicates once a latency fault makes commits outlast the timeout. The unique key has none in both cases. |

## Circuit breaker (`half-open-stampede@1`, part 2)

This is for the pilot `half-open-stampede` on the lesson `recovery-stampede` (Breaker Ridge). Callers reach a dependency through a breaker. The dependency has an outage, comes back **cold**, and recovery becomes a workload of its own. Its assumptions were approved on 2026-12-13 (see "Model review, part 2" below).

**Assumptions:**
- **Breaker:**
  - CLOSED opens after `failureThreshold` consecutive failures.
  - OPEN rejects at once, without calling the dependency, for `cooldownMs`, then goes HALF_OPEN.
  - A failed probe reopens it at once. It closes only after `successesToClose` successful probes.
  - Results that arrive while OPEN are counted but don't move the breaker.
  - Each half-open period has an epoch, so a late probe from an earlier period never counts toward a later one.
- **Half-open policy:**
  - **naive** lets every caller through: every half-open call is a probe, as in the lesson's `NaiveBreaker`.
  - **bounded** admits at most `probeLimit` probes in flight and rejects everyone else at once. They fail fast and are never queued, as the lesson's warning says.
- **Dependency:**
  - 100 ms ±25% per call, and a full capacity of 20 concurrent calls.
  - After an outage or a crash it comes back **cold**: 2 concurrent calls, plus one for each success, up to 20.
  - A call that finds it at capacity fails at once and **knocks it over**. It's down for 1.5 s, every call in flight fails, and it comes back cold.
  - An outage fault loses the calls in flight when it starts.
- **Callers** arrive on a fixed schedule and don't retry, so any stampede comes from the breaker's admission policy alone.

| Event | Priority | Effect |
|---|---|---|
| `arrive` | dispatch | the breaker admits (closed, or a free probe slot) or rejects at once; the next caller |
| `callDone` | response | the dependency answers: a success warms it; the breaker counts the result |
| `halfOpen` | timeout | the cooldown ends: OPEN → HALF_OPEN. A stale cooldown is cancelled by its token. |
| `restarted` | fault | a crashed dependency is back, cold |

- **Target and faults:** `dependency` (outage, latency, errors).
- **Initial state:** CLOSED, the dependency up at full capacity, the first caller at 0 ms.
- **Controls:**
  - callers 10–100/s (default 50);
  - calls that fail anyway 0–20% (1);
  - failures in a row to open 1–10 (5);
  - cooldown 0.5–10 s (2 s);
  - half-open policy naive or bounded (naive);
  - probe limit 1–5 (1);
  - successes to close 1–10 (5).
- **Metrics:**
  - breaker state (0 closed, 1 half-open, 2 open);
  - calls succeeded, failed, and rejected by the breaker, kept apart;
  - probes, the most probes at once, failed probes, reopens and closes;
  - closed too early (zero by design, kept as evidence);
  - dependency crashes and current capacity;
  - the success rate: succeeded ÷ all callers, rejected included, with no data before the first answer.

**What the kit asks for, and the test that shows it.** All rows use a 7-second outage from 5 s.

| Kit requirement | Test |
|---|---|
| Naive recovery (counterexample) | It stampedes the cold dependency and never recovers: no closes, more than five crashes. |
| Bounded probes (passing) | One probe at a time with five successes recovers: it closes once, never crashes, and ends warm. |
| Closing too early | One success to close makes the breaker flap: several closes and crashes. |
| Concurrent probes never exceed the limit; a failed probe reopens; closes only after the configured successes | A property test over 40 random seeds, settings and faults. The most probes at once ≤ the limit, reopens = failed probes, and closed-too-early = 0. |

Every transition has its own unit test in `src/engine/models/half-open-stampede.test.ts`.

## Structured cancellation (`posse-stays-together@1`, part 3)

This is for the pilot `posse-stays-together` on the lesson `taskgroup` (The Forge, #241). A parent starts four riders, and rider 1 fails partway. It's a teaching model of asyncio's cancellation rules, not Python execution. Its assumptions were approved on 2026-12-13 (see "Model review, part 3" below).

**Assumptions:**
- Each rider works in steps. Between steps is an `await`, its only cancellation point. A cancellation is a request delivered at the next `await`, never in the middle of a step.
- **independent** (`create_task` with `gather`): the first failure reaches the parent at once, and the parent leaves the scope while the other riders keep running, unwatched.
- **structured** (`TaskGroup`): the first failure requests cancellation of every unfinished rider. The scope waits until each has finished, cleanup included, then raises one ExceptionGroup with every failure. Cancelled riders aren't failures, and nothing is rolled back.
- A cancelled rider runs its `finally` cleanup for `cleanupMs`, then ends cancelled.
- If rider 4 catches CancelledError, it ignores the request and works to its natural end. The group still waits for it.
- A failure during cleanup isn't modelled: cleanup always finishes.

| Event | Priority | Effect |
|---|---|---|
| `start` | dispatch | the four riders start; rider 1's failure is scheduled |
| `step` | dispatch | a step ends at an `await`: take a pending cancellation, finish, or step again |
| `fail` | fault | a rider raises: the scope reacts per its policy |
| `cleanupDone` | dispatch | a cancelled rider's `finally` has finished (dispatch, so a zero-length cleanup lands at the same instant) |

- **Targets and faults:** `rider-1` … `rider-4`, with `raise` (the rider fails at once) and `stall` (a longer stretch without an `await`, so a cancellation waits longer to land).
- **Controls:** independent or structured (independent); work per rider 1–10 s (6 s); time between awaits 0.1–2 s (0.5 s); rider 1 fails at 0.5–9.5 s (1.5 s); cleanup 0–2 s (0.3 s); rider 4 catches CancelledError, no or yes (no).
- **Metrics:** riders still active; scope exited and when; riders still active when it exited; work done after it exited; riders completed, failed and cancelled; cleanups started and finished; cancellations ignored.

| Kit requirement | Test |
|---|---|
| Independent tasks (counterexample) | The scope exits at 1.5 s with three riders still running; over 10 s of work happens after it. |
| Structured scope (passing) | No rider is active when it exits, and all three cleanups finish. |
| No active child after the scope exits; cleanup finishes | A property test over 40 random seeds, settings and stalls. |

## Retry capacity (`retry-stampede@1`, part 3)

This is for the pilot `retry-stampede` on the lesson `retries-and-shutdown` (Breaker Ridge, #241). Clients call a service that has a fixed number of workers and a bounded queue, and retry what fails. Its assumptions were approved on 2026-12-13.

**Assumptions:**
- **Capacity:** `workers` attempts in service at once, each taking the service time (±25%), and up to `queueLimit` more waiting in a FIFO queue. An attempt that finds the queue full is rejected at once (a 503).
- **Timeout:** the client stops waiting at `timeoutMs` and may retry. The abandoned attempt stays queued or in service and still uses a worker; that time is counted as wasted work.
- **Outage:** new attempts are rejected at once. When it starts, every queued and in-service attempt fails at the same moment, which is how real failures line clients up.
- **Retry delay** after attempt n is the lesson's `retry_delay`: immediate (0 ms); exponential, min(30 s, 0.5 s × 2^(n−1)); or full jitter, a random point between 0 and that cap.
- A request makes at most 1 + `retryLimit` attempts, then gives up.
- **Load** is counted in fixed 100 ms windows of attempts arriving at the service, from 0 ms.
- **No universal claim for jitter.** In the fixture, plain exponential backoff has a slightly lower peak than full jitter, because requests already arrive spread out. Both peaks are well under immediate retry's.

| Event | Priority | Effect |
|---|---|---|
| `arrival` | dispatch | a new request: its first attempt, then the next request |
| `retry` | dispatch | the request's next attempt |
| `serviceDone` | response | a worker finishes: the client gets the answer unless it gave up on that attempt; the next queued attempt starts |
| `rejected` | response | a rejected attempt's answer reaches the client |
| `timeout` | timeout | the client abandons its current attempt: retry or give up |

- **Target and faults:** `service` (outage, latency, errors).
- **Controls:** retry delay immediate, exponential or jitter (immediate); retries per request 0–5 (3); requests 10–200/s (80); workers 1–20 (10); service time 20–500 ms (100 ms); queue limit 0–200 (50); client timeout 0.2–5 s (1 s).
- **Metrics:** requests, succeeded and gave up; attempts and attempts per request; the most attempts by one request; peak load per 100 ms and when; attempts timed out, rejected and failed, kept apart; wasted work; queue depth; busy workers.
- At the busiest settings a run can reach the engine's 25,000-event budget before 20 s. The run stops explicitly, as the engine design requires; the defaults finish well inside it.

| Kit requirement | Test |
|---|---|
| Immediate retries (counterexample) | A brownout then a 1 s outage: the peak is at the outage and more than 1.5× backoff's; over twice as many requests give up. |
| Bounded exponential backoff with jitter (passing) | A lower peak than immediate retry, across five seeds. |
| Attempts per request ≤ 1 + retry limit | A property test over 40 random seeds, settings and faults, which also checks that no request is lost and the workers and queue stay within their limits. |

## Poison queue (`poisoned-dispatch@1`, part 3)

This is for the pilot `poisoned-dispatch` on the lesson `poison-messages-and-shedding` (Signal Basin, #241). Observations arrive on an ordered, partitioned queue, and some are malformed and fail every time. Its assumptions were approved on 2026-12-13.

**Assumptions:**
- Each partition is consumed in order by one worker. A message stays at the head of its partition until it is acknowledged, so a message that keeps failing blocks everything behind it.
- A malformed message fails validation (10 ms) every time: a permanent failure. A valid one is written to the store; store errors and outages are transient failures.
- **Policies:**
  - **naive:** retry the head message after 100 ms, forever.
  - **bounded:** up to 1 + `retryBudget` attempts, then quarantine, without telling permanent from transient. A store outage can therefore quarantine good messages.
  - **classify** (the lesson's `handle`): validate first. A permanent failure is quarantined at once. A transient one gets 1 + `retryBudget` attempts, then is left unacknowledged and redelivered 1 s later.
- Acknowledge only after the outcome is durable: processed in the store, or written to quarantine with its reason. A failed quarantine write is retried, and the message stays pending.
- Nothing is dropped: produced = processed + quarantined + pending, always.

| Event | Priority | Effect |
|---|---|---|
| `produce` | dispatch | a new message joins partition id mod N; the next message |
| `attemptDone` | response | a processing attempt ends: acknowledge, or apply the policy |
| `quarantineDone` | response | the quarantine write ends: acknowledge, or retry it |
| `resume` | dispatch | a paused partition tries its head message again |

- **Targets and faults:** `producer` (`malformed`: a burst of bad messages), `store` (outage, latency, errors), `quarantine` (outage, errors).
- **Controls:** policy naive, bounded or classify (naive); retries per message 0–5 (3); partitions 1–8 (4); malformed 0–20% (2%); messages 5–100/s (20); processing time 10–500 ms (50 ms).
- **Metrics:** produced, processed, quarantined, valid messages quarantined; pending and valid pending; the oldest pending message's age; blocked partitions; attempts on malformed messages, and the most on one; transient failures; redeliveries.

| Kit requirement | Test |
|---|---|
| A malformed message blocks a naive worker (counterexample) | All four partitions blocked, over 400 valid messages waiting, over 100 attempts on one bad message. |
| Bounded retry and quarantine (passing) | Classify: one attempt per bad message, no good message quarantined, at most one valid message pending. A store outage shows bounded retry quarantining good messages and classify not. |
| Valid messages finish under adequate capacity; poison attempts bounded | A property test over 40 random seeds, settings and faults: nothing lost, attempts ≤ the bound, and, wherever each worker is at most half busy, every valid message from before 20 s finished by 30 s. |
| A retry budget still costs capacity | One partition at 25 messages/s with 6 attempts per bad message starves valid messages; classify on the same load doesn't. |

## Incident dependency (`silent-outpost@1`, part 4)

This is for the pilot `silent-outpost` on the lesson `green-dashboard` (The Last Outpost). The dashboard's average is green while users feel a slow tail. One dependency is slow for a few calls; the learner inspects traces to find it, then applies a predefined mitigation. Its assumptions were approved on 2026-12-13 (see "Model review, part 4" below).

**Assumptions:**
- Each request runs the API's own work (10 ms), then calls auth (5 ms), catalog (20 ms) and ledger (15 ms) in turn, each ±25%. Its latency is the sum.
- Capacity is ample, with no queueing, so the tail comes only from the dependencies.
- **The hidden cause** is a scenario fault, `slow-tail`, scheduled by the lab: a share of calls to one dependency take much longer.
  - It's marked `concealed` (a new optional field on `FaultTypeSpec`): the learner view must not list or name it before the reveal. An export may include it.
  - It's scheduled only, so a learner can't inject it at runtime.
  - No metric names it. The per-span breakdown of the slowest recent request appears only once the learner inspects traces.
- **Objectives** (scenario-defined): a request is good if it succeeded within 300 ms, and the objective is 99% good with p99 ≤ 300 ms.
- **Burn rate** = the bad share ÷ the 1% budget, over a short (5 s) and a long (30 s) window, in fixed 1 s buckets.
- **Percentiles** are nearest-rank (the value at rank ⌈p/100 × n⌉) over requests finished in the last 10 s. For the lesson's hundred requests that gives p95 = 80 ms, where interpolation gives about 101 ms; the lesson asks you to say which method you use.
- **Mitigations:**
  - more API workers: no effect, since capacity was never the problem;
  - timeout and fallback on one dependency: a call taking over 100 ms is cut off there and answered from the fallback (degraded, but a success). A fast error still fails.
- **The post-mitigation window** starts when the mitigation last changed and runs to the end. The objectives are judged over every request that started in it.

| Event | Priority | Effect |
|---|---|---|
| `arrival` | dispatch | a request starts its API work; the next request |
| `spanDone` | response | one span ends: call the next dependency, fail the request on an error, or finish it |

- **Targets and faults:** `auth`, `catalog`, `ledger`, with `slow-tail` (concealed, scheduled only) and `errors`.
- **Initial state:** no requests; the first arrives at 0 ms.
- **Controls:** requests 10–200/s (50); inspect the dashboard, or the dashboard and traces (dashboard); mitigation none, more workers, or timeout and fallback (none); the dependency for the fallback (auth).
- **Metrics:**
  - requests finished; mean, p50, p95 and p99 latency; the share over 300 ms; good requests;
  - burn rate over 5 s and 30 s; failed requests; requests answered from the fallback;
  - the slowest trace's spans (API, auth, catalog, ledger), shown only when inspecting traces;
  - when the mitigation was applied; p99 and good share since then; objectives met since then.
- A 60 s run at the default rate finishes inside the engine's event budget. At 200 requests/s a run that long reaches the budget and stops explicitly.

**What the kit asks for, and the test that shows it.** All rows use the default scenario: ledger slow on 3% of calls by 800 ms, with the mitigation at 20 s of a 60 s run.

| Kit requirement | Test |
|---|---|
| A hidden slow dependency causes tail latency | The mean and p95 stay under 100 ms while p99 is over 300 ms and the long burn rate is over 1×. Inspecting traces shows ledger's span over 300 ms. |
| Mitigation that misses (counterexample) | More workers, or a fallback on catalog: the objectives are still missed after the mitigation. |
| The right mitigation (passing) | A fallback on ledger: p99 ≤ 300 ms and at least 99% good over the whole window after it. |
| Objectives met over the full post-mitigation window; the cause stays hidden | A property test over 30 random seeds, culprits and tail sizes: only a fallback on the culprit meets the objectives, and the dashboard view never shows spans. |
| Horizon and budget | A 60 s default run completes inside the budget. |

## Tests

- `src/engine/faults.test.ts`: registry validation (every rejection), mutability, overlap rejection, the lifecycle and its event priorities, runtime injection and replay, target scoping, `onFault`, and the overlap rules.
- `src/engine/models/service-call.test.ts`: every transition through a hand-driven context, the exact-deadline tie, and the isolation property test.
- `src/engine/models/phantom-post.test.ts`: every transition, including the race and abandoned attempts, the kit's experiment as a counterexample and a passing case, the protection comparison, the property test, and determinism.
- `src/engine/worker/worker.test.ts`: faults through the protocol, both scheduled and runtime, with invalid, malformed and not-offered faults rejected and not applied.

## Model review

**Approved as written by the owner on 2026-12-13 (#309).** The assumptions approved:
1. The response-loss semantics: the work happened, and only the answer is lost.
2. Abandoned attempts ignore late responses.
3. Definite errors are retried within the same budget as timeouts.
4. Check-then-insert reads on arrival and inserts at commit.
5. The default numbers: an operation every 2 s, 800 ms timeout, 120 ms commit, 20% baseline loss, 30 ms network. The kit says numeric defaults and exact SLOs need model review before release.

## Model review, part 2

**Approved as written by the owner on 2026-12-13 (#310).** The assumptions approved for `half-open-stampede@1`:
1. The dependency comes back cold (2 calls, plus one per success, up to 20), and an overload knocks it over for 1.5 s.
2. Bounded half-open rejects the callers beyond the probe limit at once, rather than queueing them.
3. Results that arrive while OPEN don't move the breaker.
4. Callers don't retry in this model.
5. The default numbers: 50 callers/s, 1% background failures, 5 failures to open, a 2 s cooldown, 1 probe, 5 successes to close.

## Model review, part 3

**Approved as written by the owner on 2026-12-13 (#311).** The assumptions approved for `posse-stays-together@1`, `retry-stampede@1` and `poisoned-dispatch@1`:
1. **Posse:** cancellation lands only at an `await` between steps; a failure during cleanup isn't modelled; only rider 4 can be set to catch CancelledError.
2. **Retry:** an abandoned attempt still uses its worker; an outage fails everything queued and in service at the same moment; load is counted in fixed 100 ms windows.
3. **Retry:** the three delay policies follow the lesson's `retry_delay` (0.5 s base, doubling, 30 s cap, full jitter), and the fixture makes no claim that jitter always wins.
4. **Poison:** one in-order worker per partition; "bounded" quarantines without classifying, so it can quarantine good messages in an outage; "classify" redelivers a transient failure after 1 s rather than quarantining it.
5. The default numbers in each model's Controls list above.

## Model review, part 4

**Approved as written by the owner on 2026-12-13 (#318).** The assumptions approved:
1. Dependencies are called in turn, and capacity is ample, so the tail comes only from the slow dependency.
2. The hidden cause is a concealed, scheduled-only fault. The learner view must hide it until the reveal (enforced in the lab screens), and an export may show it.
3. The objectives: 99% of requests good (succeeded within 300 ms), and p99 ≤ 300 ms, judged over every request started after the mitigation.
4. Nearest-rank percentiles over the last 10 s; burn rate over 5 s and 30 s in 1 s buckets.
5. The two mitigations: more workers (no effect), and a 100 ms timeout with a fallback that counts as a degraded success.
6. The default numbers: 50 requests/s, and the scenario's 3% of ledger calls slowed by 800 ms.
