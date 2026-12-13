# 7.4 engine core and Web Worker (#102)

Gate B for sub-phase 7.4. It extends the engine that ADR 0002 shipped (`src/engine/`), as the gate decided (`phase4-gate.md`). It does not replace it. All five existing labs give the same trace hash, event count and samples as before; this was checked against the previous engine, including a run with a mid-run settings change.

## What changed

| Task | Where | What |
|---|---|---|
| P4-02-01 Virtual clock | `scheduler.ts` | Integer virtual milliseconds. This was already in place and is unchanged. |
| P4-02-02 Stable event queue | `scheduler.ts` | **A binary heap** replaces the sorted array, which made every insert and removal O(n). The order (time, priority, sequence) is total, so the heap pops exactly what a stable sort would. |
| P4-02-03 Priority tie rules | `PRIORITY` in `scheduler.ts` | Fault transition 0, response 10, timeout 20, dispatch 30, engine bookkeeping 90. A response at the exact deadline beats its timeout. Retroactive events are rejected: anything in the past, or at the current instant with an earlier priority. The five older models keep their own numbers. |
| P4-02-04 Deterministic IDs | `scheduler.ts` | `e<sequence>`, in scheduling order. **New:** `cancel(id)` cancels a stale timeout by its token. Cancelled events don't count as pending or processed. |
| P4-02-05/06 Seeded, independent streams | `random.ts` | Unchanged (`fnv1a-mulberry32/1`). A property test now shows that draws from other streams never shift a stream. |
| P4-02-07 Model reducer interface | `model.ts` | `schedule` returns the event id, and `cancel(id)` is new. Otherwise unchanged. |
| P4-02-08 Run lifecycle | `run.ts`, `worker/host.ts` | Core run states: ready, running, completed, cancelled, budget-exhausted, error. The host adds idle and paused, giving the full ENGINE.md lifecycle. `in-progress` is renamed `running`. Saved lab runs only ever held completed, budget-exhausted or error, so no stored data changes. |
| P4-02-09 Step | `run.ts`, host | `step` processes exactly one event. The page's "Step 1 s" is `run` to now + 1 s. |
| P4-02-10 Worker protocol | `worker/protocol.ts`, `host.ts`, `controller.ts`, `transport.ts`, `engine.worker.ts` | See below. |
| P4-02-11 Batch yielding | host | 2,000 events per batch, then a snapshot, then a yield, so pause and cancel get in. |
| P4-02-12 Cancel and reset generation | host, controller | `cancel` is final. `reset` terminates the worker and starts a new generation, and anything from the old one is dropped. |
| P4-02-13 Budgets | `scheduler.ts`, `run.ts`, controller | See below. |
| P4-02-14 Golden trace | `__fixtures__/golden-trace.json` | The Overloaded Outpost lab with a change at 10 s: the trace hash, event count, first 40 events, the 20 events around the change, and the final metrics. |

## Worker protocol

- **Commands:** `initialize`, `run` (to `untilMs` or the end, then pause), `pause`, `step`, `inject`, `inspect`, `cancel` and `export`. Every command carries `runGeneration` and `commandId`. They are Zod-validated and strict, so unknown fields are rejected.
- **Inject:** for now, `inject` carries only control changes (`{ kind: "controls" }`). Fault injection is added by #103.
- **Reset:** handled by the controller. It terminates the engine and bumps the generation.
- **Exactly once:** the host answers every command exactly once, `ok` with the event ordinal it applied at, or a rejection with a reason: `malformed`, `stale-generation`, `illegal` or `invalid`. Rejected commands change nothing. The controller resolves each command once and counts any unmatched acknowledgement; the tests require that count to stay 0.
- **Event boundaries:** a command is handled between tasks, and a batch never stops mid-event, so commands always apply at an event boundary. They are recorded with `atMs` and `ordinal` as before, and a test replays them in the core at the same ordinals to get an identical record.
- **Transports:** one controller with two transports.
  - In the browser, the lab runs in a **Web Worker** (`engine.worker.ts`, a 132 kB chunk).
  - Tests, and browsers without workers, use the same host in-process. Messages there go through `structuredClone`, as they would across a worker.
- **Watchdog:** after 5 s of silence while the engine owes an answer, the controller terminates it. This is recorded as an external stop (`externalStop: "watchdog"`), not model output. The run isn't saved, and the controller needs a reset before it accepts more commands.

## Budgets

| Budget | Limit | Enforced |
|---|---|---|
| Processed events | 25,000 | Run: `budget-exhausted` |
| Pending events | 10,000 | Run: `budget-exhausted` |
| Virtual time | 600,000 ms | Run: `budget-exhausted` |
| Retained state | 32 MiB | Run: serialized samples and commands, counted as they're added. Not a JS heap guarantee. |
| Active runs | 1 | Host: one run per generation, and a second `initialize` is refused |
| Nodes | 30 | `LAB_LIMITS`. Enforced by topology (#103, #87). |
| Import size | 10 MB | `LAB_LIMITS`. Enforced by records (#105). |
| Comparison records | 2 | `LAB_LIMITS`. Enforced by records (#105). |

Each run budget stops the run explicitly. When it does, nothing is left running and no batch stays queued. A test checks this for each budget, in the core and through the host. The run config may tighten budgets for tests but can never loosen them.

## Measurements

The engine benchmark is opt-in:

```bash
ENGINE_BENCH=1 npx playwright test e2e/engine-benchmark.spec.ts --project=desktop
```

It skips each lab to its end through the real Web Worker, unthrottled and with the CPU throttled 4×. On an Apple M1 laptop, 2026-12-11:

| Lab | Events | 1× CPU, best | 4× CPU, best |
|---|---|---|---|
| Overloaded Outpost | 7,215 | 57 ms | 86 ms |
| Cache Creek | 7,948 | 63 ms | 94 ms |
| Checkpoint Paradox | 3,010 | 63 ms | 90 ms |
| Last Item | 395 | 63 ms | 92 ms |
| Expiring Lease | 361 | 61 ms | 91 ms |

**How to read these:**
- Each time includes the click and the check that the page shows "Finished". That's a floor of about 60 ms whatever the lab, so these are upper bounds on engine time.
- The page's JS heap stayed between 9 and 12 MiB.
- A run that exhausts the full 25,000-event budget takes about 15 ms in the core (Node, same machine), and retains 21 KB against the 32 MiB budget.

**On a real phone (iPhone 15, Safari, 2026-12-13):** Cache Creek, the largest lab, ran in the Web Worker. Skip to end took 38, 40 and 41 ms over three runs (best 38 ms, middle 40 ms). It processed 7,948 events, the same count as on desktop Chromium, so Safari's JavaScript engine gave the same run. These times are faster than the desktop rows above, because the in-page "Skip time" leaves out Playwright's click-and-check round trip.

To repeat the phone measurement, without cables or developer tools:

1. On the Mac, run `npm run build && npx vite preview --host`. Note the "Network" address it prints.
2. Join the phone to the same network, not a guest network, and turn off any VPN on it. Open the address with `http://` written out.
3. Open a lab (Cache Creek is the largest) and tap **Skip to end**. Then open **Run record**. It shows **Engine** (it should say "Web Worker"), **Events** and **Skip time**.
4. Tap **Restart with these settings** and repeat, three times in all. Record the best and middle times with the phone model.

The skip time is wall-clock time measured on the page, outside the engine. It never affects the run, its record or its trace.

## Tests

- `src/engine/engine-core.test.ts`:
  - the kit's starter smoke checks (tie fixture, stream independence);
  - priorities, retroactive rejection, ids and cancel by token;
  - a seeded property test of queue order, monotonic time and pending counts with cancellations (200 seeds, with the failing seed reported);
  - a stream-independence property test (100 seeds);
  - lifecycle and cancel;
  - each budget;
  - the golden trace.
- `src/engine/worker/worker.test.ts`:
  - exactly-once acknowledgement across a mixed command sequence;
  - malformed, stale, illegal and invalid commands rejected and not applied;
  - step, bounded batches, pause between batches, run-to-target, cancel, budget stops, terminate;
  - host versus core with commands at the same boundaries;
  - controller generation, duplicate acknowledgements, reset discarding late messages, the watchdog, fatal errors, and in-process versus core.
- `e2e/failure-range.spec.ts`: the lab runs in `engine.worker`, and its trace hash and event count equal the core's.

To regenerate the golden trace, run `UPDATE_GOLDEN_TRACE=1 npx vitest run src/engine/engine-core.test.ts`. Do this only for an intended engine change, with the owner's approval, as for the registry baseline.

## Left for later tickets

- **Fault injection commands and fault types:** #103.
- **Model-specific event schemas:** #103. The protocol's payloads stay generic until then.
- **Event log, traces and replay cursor:** #104. The run's `trace` exists only for tests and the golden fixture.
- **Import, export with re-execution, and comparison:** #105.
- **The 7.4 lab workspace:** #87. The current lab page now runs on the controller and keeps its look.
