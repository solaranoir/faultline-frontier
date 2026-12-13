# 7.4 fault registry and system models (#103)

#103 is built in the gate's order (`phase4-gate.md`). **The first part** (#309) covers what the Phantom POST slice (Gate C) needs:
- the fault registry, lifecycle, target isolation and overlap rules (P4-03-01 to -04);
- the service failure, latency and response-loss model (P4-03-05/06);
- the atomic idempotency model (P4-03-08).

**The second part** adds the circuit breaker (Gate D). Later parts add task cancellation, retry capacity and the poison queue (Gate E); and the incident dependency (Gate F).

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
