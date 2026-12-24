import type { ReferenceEntry } from "../schemas/reference";

/**
 * Field Reference (#26): one-screen reminders of patterns the lessons teach.
 * Each entry links back to its lessons; reference.test.ts checks the links
 * and that every Python snippet parses.
 */
export const referenceEntries: ReferenceEntry[] = [
  // ── Concurrency & Async ────────────────────────────────────────────
  {
    id: "taskgroup",
    section: "concurrency",
    title: "Structured concurrency with TaskGroup",
    summary:
      "Tasks started in a TaskGroup finish before the block exits. If one fails, the group cancels its siblings and raises an ExceptionGroup.",
    language: "python",
    code: `async def load_dashboard(client):
    async with asyncio.TaskGroup() as tg:
        weather = tg.create_task(client.weather())
        alerts = tg.create_task(client.alerts())
    return weather.result(), alerts.result()`,
    testingTip:
      "Make one child fail and assert that the other was cancelled and its cleanup ran. Catch the failure with `except*`.",
    lessons: ["taskgroup", "exception-groups", "testing-assumptions"],
  },
  {
    id: "to-thread",
    section: "concurrency",
    title: "Move blocking calls off the event loop",
    summary:
      "A blocking call inside a coroutine stalls every other request. `asyncio.to_thread` runs it on a worker thread. Cancelling the await does not stop the thread.",
    language: "python",
    code: `async def handler(record_id):
    # copies the current contextvars into the thread
    return await asyncio.to_thread(legacy_lookup, record_id)`,
    testingTip:
      "Run a heartbeat task beside the handler and assert that its gaps stay small. A direct blocking call produces one long gap.",
    lessons: ["to-thread", "recovery-stampede", "snapshot-smuggler"],
  },
  {
    id: "semaphore-limit",
    section: "concurrency",
    title: "Bound in-flight work with a semaphore",
    summary:
      "`async with semaphore` limits how many calls run at once and gives the permit back on errors and cancellation. A manual `acquire()` without `release()` leaks the permit.",
    language: "python",
    code: `limit = asyncio.Semaphore(3)

async def fetch(record_id):
    async with limit:
        return await client.get(record_id)`,
    testingTip:
      "Record the highest number of concurrent calls and assert that it never goes above the limit, including when calls fail or are cancelled.",
    lessons: ["concurrency-limits", "deadlines-and-concurrency", "adaptive-limits", "overloaded-outpost"],
  },
  {
    id: "timeout-block",
    section: "concurrency",
    title: "Give a whole block one deadline",
    summary:
      "`asyncio.timeout` bounds every await inside a block, while `wait_for` bounds a single awaitable. Cleanup that ignores cancellation can still run past the deadline.",
    language: "python",
    code: `async def handle_request(services):
    async with asyncio.timeout(2.0):
        user = await services.user()
        orders = await services.orders(user)
    return orders`,
    testingTip:
      "Use slow fakes and assert that the block raises TimeoutError near the deadline, not after the sum of all the steps.",
    lessons: ["request-deadlines", "noisy-neighbor", "cache-creek"],
  },
  {
    id: "shield",
    section: "concurrency",
    title: "Protect a commit from caller cancellation",
    summary:
      "`asyncio.shield` keeps inner work running when the caller is cancelled. Keep a reference to the task, or the work can be lost.",
    language: "python",
    code: `async def handle(record):
    commit = asyncio.create_task(persist(record))
    try:
        return await asyncio.shield(commit)
    except asyncio.CancelledError:
        await commit          # finish the write, then give up
        raise`,
    testingTip:
      "Cancel the caller mid-write and assert that the record was still stored exactly once.",
    lessons: ["cancellation-and-rollback", "retries-and-shutdown", "vanishing-checkpoint", "overloaded-outpost"],
  },
  {
    id: "contextvars",
    section: "concurrency",
    title: "Request-scoped state with contextvars",
    summary:
      "Each task gets a copy of the context, so concurrent requests keep their own IDs. A module-level global mixes them up.",
    language: "python",
    code: `request_id = contextvars.ContextVar("request_id", default="-")

async def handle(identifier):
    request_id.set(identifier)
    await step()               # sees this request's id
    return request_id.get()`,
    testingTip:
      "Run many requests concurrently with random sleeps and assert that each one sees only its own ID.",
    lessons: ["context-vars", "adaptive-limits", "controlling-downstream-work"],
  },
  {
    id: "condition-wait-for",
    section: "concurrency",
    title: "Recheck the state after waking up",
    summary:
      "Waking up does not mean the condition still holds. Another waiter may have taken the item. `Condition.wait_for` rechecks the predicate before returning.",
    language: "python",
    code: `async def take(cond, items):
    async with cond:
        await cond.wait_for(lambda: items)
        return items.pop()`,
    testingTip:
      "Wake two consumers for one item and assert that one of them goes back to waiting instead of crashing on an empty list.",
    lessons: ["wait-for-the-signal", "what-happened-vs-known"],
  },

  // ── Resilience ─────────────────────────────────────────────────────
  {
    id: "circuit-breaker",
    section: "resilience",
    title: "Circuit breaker",
    summary:
      "After repeated failures the breaker opens and fails fast. After a cooldown it lets one probe through (half-open). Many probes at once cause a recovery stampede.",
    language: "python",
    code: `def call(self, operation):
    if self.state == "open":
        if self.clock() - self.opened_at < self.reset_after:
            raise CircuitOpen()
        self.state = "half_open"   # allow a single probe
    try:
        result = operation()
    except Exception:
        self._record_failure()
        raise
    self.state, self.failures = "closed", 0
    return result`,
    testingTip:
      "Drive the breaker with a fake clock through closed, open, half-open and closed again. Assert that the open state never calls the dependency.",
    lessons: ["circuit-breaker-recovery", "recovery-stampede"],
  },
  {
    id: "retry-jitter",
    section: "resilience",
    title: "Exponential backoff with full jitter",
    summary:
      "Synchronized clients retry in waves. Random jitter spreads them out, and a server's Retry-After is a floor, not a suggestion.",
    language: "python",
    code: `def retry_delay(attempt, rng, base=0.1, cap=10.0, retry_after=0.0):
    ceiling = min(cap, base * 2 ** attempt)
    return max(retry_after, rng.uniform(0, ceiling))`,
    testingTip:
      "Seed the random generator, simulate 1,000 clients and assert that the busiest 100 ms window holds far fewer than all of them.",
    lessons: ["retries-and-shutdown", "cache-creek"],
  },
  {
    id: "retry-budget",
    section: "resilience",
    title: "Retry once, with a budget",
    summary:
      "Three layers that each retry three times make 27 calls. Retry at one deliberate layer and cap retries as a share of requests.",
    language: "python",
    code: `class RetryBudget:
    def __init__(self, ratio=0.1, cap=10.0):
        self.ratio, self.cap, self.tokens = ratio, cap, cap

    def record_request(self):
        self.tokens = min(self.cap, self.tokens + self.ratio)

    def allow_retry(self):
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False`,
    testingTip:
      "At a 50% failure rate, assert that retries stay near 10% of requests. At low failure rates, assert that the occasional retry is still allowed.",
    lessons: ["controlling-downstream-work", "adaptive-limits", "noisy-neighbor"],
  },
  {
    id: "deadline-propagation",
    section: "resilience",
    title: "Propagate the remaining deadline",
    summary:
      "Pass the time left, not a fresh timeout, to each downstream call. Skip a retry that cannot finish in time.",
    language: "python",
    code: `async def call_within(operation, deadline, clock):
    remaining = deadline - clock()
    if remaining <= 0:
        raise DeadlineExceeded()
    async with asyncio.timeout(remaining):
        return await operation()`,
    testingTip:
      "After the first call uses most of the budget, assert that the second call receives only the remainder and that no retry starts that cannot fit.",
    lessons: ["request-deadlines", "recovery-stampede", "cache-creek", "deadlines-and-concurrency"],
  },
  {
    id: "graceful-degradation",
    section: "resilience",
    title: "Degrade on infrastructure failures, not on bugs",
    summary:
      "Fall back to a cached or partial answer when a dependency is down, and say that it is stale. Catch only the failures you mean to tolerate, so programming errors stay loud.",
    language: "python",
    code: `def forecast(cache, provider):
    try:
        return Forecast(provider.fetch(), stale=False)
    except (TimeoutError, ConnectionError):
        return Forecast(cache.last_good(), stale=True)`,
    testingTip:
      "Parametrize over the infrastructure failures (they degrade) and over KeyError and TypeError (they propagate).",
    lessons: ["graceful-degradation", "last-item"],
  },
  {
    id: "completeness-contract",
    section: "resilience",
    title: "Say what a partial answer left out",
    summary:
      "Take the expected sources from the contract, not from whoever answered, and give every missing one a reason. Bugs and cancellation propagate; an answer with no data is an error.",
    language: "python",
    code: `EXPECTED = ("solar", "geomagnetic", "propagation")

missing = {name: "not-configured" for name in EXPECTED if name not in providers}
# ...call the configured ones, catching only TimeoutError, ProviderError, ConnectionError
if not data:
    raise NoSources(missing)
return Forecast(data=data, missing=missing)   # complete = not missing`,
    testingTip:
      "Leave a provider out of the configuration and assert that the report lists it as missing, not that it looks complete. Assert awaits on the provider mocks, not just calls.",
    lessons: ["incomplete-signal", "graceful-degradation"],
  },
  {
    id: "bulkhead",
    section: "resilience",
    title: "Bulkheads per dependency",
    summary:
      "A shared pool lets one slow dependency take every slot. Give each dependency its own limit and fail fast when admission waits too long.",
    language: "python",
    code: `pools = {"predictions": asyncio.Semaphore(8),
         "observations": asyncio.Semaphore(8)}

async def call(dependency, operation):
    async with asyncio.timeout(0.05):     # admission timeout
        await pools[dependency].acquire()
    try:
        return await operation()
    finally:
        pools[dependency].release()`,
    testingTip:
      "Make one dependency hang and assert that calls to the other keep their normal latency.",
    lessons: ["tail-latency-and-isolation", "noisy-neighbor"],
  },
  {
    id: "load-shedding",
    section: "resilience",
    title: "Shed load early",
    summary:
      "Reject work you cannot finish in time with a fast 503, instead of queuing it until it times out. Use 429 for a single client over quota.",
    language: "python",
    code: `async def handle(self, work):
    if self.in_flight >= self.limit:
        raise Overloaded(status=503)
    self.in_flight += 1
    try:
        return await work()
    finally:
        self.in_flight -= 1`,
    testingTip:
      "Send 200 requests against a limit of 100. Assert that exactly 100 are rejected quickly and that the rest succeed.",
    lessons: ["poison-messages-and-shedding", "cache-creek", "overloaded-outpost"],
  },

  // ── Messaging ──────────────────────────────────────────────────────
  {
    id: "idempotent-consumer",
    section: "messaging",
    title: "Idempotent consumer",
    summary:
      "Delivery is at least once. Record the event ID and apply the effect in the same transaction, so a redelivery is a no-op.",
    language: "python",
    code: `def handle(db, event):
    with db:  # one transaction
        inserted = db.execute(
            "INSERT OR IGNORE INTO processed_events VALUES (?)",
            (event["id"],),
        ).rowcount
        if inserted:
            apply_effect(db, event)
    return bool(inserted)`,
    testingTip:
      "Deliver the same event twice and assert one effect. Crash between the marker and the effect and assert that both roll back.",
    lessons: ["replay-safe-consumers", "outbox-and-replay-safety", "what-happened-vs-known", "retries-and-shutdown"],
  },
  {
    id: "transactional-outbox",
    section: "messaging",
    title: "Transactional outbox",
    summary:
      "Write the state change and the outgoing event in one transaction. A separate publisher sends the events and marks them sent, so a broker outage loses nothing.",
    language: "python",
    code: `def update_email(db, customer_id, email):
    with db:
        db.execute("UPDATE customers SET email = ? WHERE id = ?",
                   (email, customer_id))
        db.execute("INSERT INTO outbox_events (event_id, payload) "
                   "VALUES (?, ?)", (new_id(), json.dumps({"email": email})))`,
    testingTip:
      "Make the broker fail after commit. Assert that the event stays pending and is published on the next run.",
    lessons: ["transactional-outbox", "outbox-and-replay-safety"],
  },
  {
    id: "poison-quarantine",
    section: "messaging",
    title: "Quarantine poison messages",
    summary:
      "A message that can never succeed should not block the queue. Retry transient errors a bounded number of times, and move invalid messages aside with the reason.",
    language: "python",
    code: `def handle(message, store, quarantine, attempts=3):
    try:
        observation = Observation.model_validate(message)
    except ValidationError as error:
        quarantine.append((message, str(error)))
        return
    for attempt in range(attempts):
        try:
            return store(observation)
        except TransientError:
            if attempt == attempts - 1:
                raise`,
    testingTip:
      "Mix one invalid message into a batch. Assert that it is quarantined with its reason and that the rest are processed.",
    lessons: ["poison-messages-and-shedding", "overloaded-outpost"],
  },
  {
    id: "version-guard",
    section: "messaging",
    title: "Ignore stale events with a version guard",
    summary:
      "Events arrive out of order. Apply an update only if its version is newer than the stored one, in one conditional statement.",
    language: "python",
    code: `def apply(db, entity, version, status):
    return db.execute(
        "UPDATE entities SET status = ?, version = ? "
        "WHERE id = ? AND version < ?",
        (status, version, entity, version),
    ).rowcount == 1`,
    testingTip:
      "Deliver version 2 before version 1 and assert that the final state is version 2.",
    lessons: ["out-of-order", "overloaded-outpost", "snapshot-smuggler"],
  },
  {
    id: "reorder-buffer",
    section: "messaging",
    title: "Release a strictly ordered stream in sequence",
    summary:
      "Drop sequence numbers already released, compare payloads before calling a delivery a duplicate, and release while the next number is waiting. Start from the durable checkpoint plus one.",
    language: "python",
    code: `def offer(self, seq, payload):
    if seq < self.next_seq:
        return "already-released", []
    if seq in self.pending:
        if self.pending[seq] != payload:
            raise ConflictingEvent(seq)
        return "duplicate", []
    self.pending[seq] = payload
    released = []
    while self.next_seq in self.pending:
        released.append(self.pending.pop(self.next_seq))
        self.next_seq += 1
    return "released" if released else "buffered", released`,
    testingTip:
      "Redeliver an entry that was already released, then deliver the missing one, and assert that everything behind it is released.",
    lessons: ["missing-dispatch", "out-of-order"],
  },
  {
    id: "contiguous-offsets",
    section: "messaging",
    title: "Commit only contiguous offsets",
    summary:
      "With concurrent workers, offset 7 can finish before offset 5. Commit up to the lowest unfinished offset, never past it.",
    language: "python",
    code: `def finished(self, offset):
    self.done.add(offset)
    while self.next_commit in self.done:
        self.done.remove(self.next_commit)
        self.next_commit += 1
    return self.next_commit   # safe to commit`,
    testingTip:
      "Finish offsets in random order and assert that the committed offset never passes unfinished work.",
    lessons: ["vanishing-checkpoint"],
  },
  {
    id: "subscribe-then-snapshot",
    section: "messaging",
    title: "Subscribe before taking the snapshot",
    summary:
      "If you snapshot first and subscribe second, changes in between are lost. Subscribe first, then load the snapshot, and guard every write with a version.",
    language: "python",
    code: `def bootstrap(source, projection):
    stream = source.subscribe()          # buffer changes from now on
    for key, (version, row) in source.snapshot().items():
        projection.guarded_put(key, version, row)
    for event in stream:
        projection.guarded_put(event.key, event.version, event.row)`,
    testingTip:
      "Inject an update during the snapshot and assert that the projection ends with the newest value.",
    lessons: ["snapshot-smuggler"],
  },
  {
    id: "tolerant-reader",
    section: "messaging",
    title: "Tolerant readers for two versions",
    summary:
      "During a rollout, old and new code run together. Readers ignore unknown fields and normalize each version to one internal shape.",
    language: "python",
    code: `@singledispatch
def normalize(event):
    raise TypeError(f"unknown event {type(event).__name__}")

@normalize.register
def _(event: AccountCreatedV1):
    return Account(event.id, event.name, region="unknown")`,
    testingTip:
      "Build a matrix of old and new consumers against old and new events, and assert that every combination works.",
    lessons: ["two-version-frontier"],
  },

  // ── Databases ──────────────────────────────────────────────────────
  {
    id: "idempotency-key",
    section: "databases",
    title: "Idempotency keys with a unique constraint",
    summary:
      "Let the database decide which retry is first. A unique key turns a duplicate insert into a no-op. Reject a reused key that comes with a different payload.",
    language: "sql",
    code: `INSERT INTO payments (idempotency_key, fingerprint, amount)
VALUES (:key, :fingerprint, :amount)
ON CONFLICT (idempotency_key) DO NOTHING;`,
    testingTip:
      "Retry after a client timeout and assert that there is one row and that the original result is returned.",
    lessons: ["duplicate-writes", "phantom-commit", "last-item"],
  },
  {
    id: "optimistic-concurrency",
    section: "databases",
    title: "Optimistic concurrency with a version column",
    summary:
      "Read the version, then update only if it is unchanged. Zero rows updated means someone else won, so reload and retry or report a conflict.",
    language: "sql",
    code: `UPDATE accounts
SET balance = :balance, version = version + 1
WHERE id = :id AND version = :expected_version;`,
    testingTip:
      "Have two writers read version 7. Assert that exactly one update succeeds.",
    lessons: ["optimistic-concurrency", "service-boundaries", "last-item", "snapshot-smuggler"],
  },
  {
    id: "atomic-update",
    section: "databases",
    title: "Atomic conditional update, not check-then-act",
    summary:
      "Reading a balance and then writing it lets two requests both pass the check. Put the check in the WHERE clause.",
    language: "python",
    code: `def withdraw(db, account_id, amount):
    with db:
        return db.execute(
            "UPDATE accounts SET balance = balance - ? "
            "WHERE id = ? AND balance >= ?",
            (amount, account_id, amount),
        ).rowcount == 1`,
    testingTip:
      "Line up two threads with a Barrier, and assert that the balance never goes negative and only one withdrawal fits.",
    lessons: ["isolation-and-invariants", "last-item"],
  },
  {
    id: "fencing-token",
    section: "databases",
    title: "Fencing tokens",
    summary:
      "A paused leader can wake up after its lease expired. The storage layer rejects writes whose token is older than the newest token it has seen.",
    language: "python",
    code: `def write(db, key, value, token):
    with db:
        return db.execute(
            "UPDATE records SET value = ?, token = ? "
            "WHERE key = ? AND token <= ?",
            (value, token, key, token),
        ).rowcount == 1`,
    testingTip:
      "Let the new leader write with token 34, then send the old leader's write with token 33. Assert that it is rejected.",
    lessons: ["vanishing-checkpoint", "stale-marshal", "expiring-claim"],
  },
  {
    id: "retry-transaction",
    section: "databases",
    title: "Retry the whole transaction on a serialization failure",
    summary:
      "Under SERIALIZABLE, the database may abort a transaction. Retry the whole function, and keep side effects in an outbox so they do not repeat.",
    language: "python",
    code: `def execute_with_retry(db, operation, attempts=3):
    for attempt in range(attempts):
        try:
            with db:
                return operation(db)
        except SerializationFailure:
            if attempt == attempts - 1:
                raise`,
    testingTip:
      "Fail the first attempt and assert one effect and one outbox message, not two emails.",
    lessons: ["expiring-claim", "last-item"],
  },
  {
    id: "lock-ordering",
    section: "databases",
    title: "Lock rows in a consistent order",
    summary:
      "Two transfers that lock A→B and B→A can deadlock. Sort the keys before locking.",
    language: "sql",
    code: `SELECT id, balance FROM accounts
WHERE id IN (:first, :second)
ORDER BY id
FOR UPDATE;`,
    testingTip:
      "Run opposite transfers together and assert that both finish, rather than one being aborted as a deadlock victim.",
    lessons: ["expiring-claim"],
  },
  {
    id: "expand-contract",
    section: "databases",
    title: "Expand, backfill, contract",
    summary:
      "Add the new column, write both while old code still runs, backfill, switch reads, and drop the old column only once no old code remains.",
    language: "sql",
    code: `-- expand
ALTER TABLE accounts ADD COLUMN display_name TEXT;
-- backfill (repeatable)
UPDATE accounts SET display_name = name WHERE display_name IS NULL;
-- contract, only after every reader uses display_name
ALTER TABLE accounts DROP COLUMN name;`,
    testingTip:
      "Run both app versions against the expanded schema. Assert that the backfill is idempotent and that contracting early breaks the old version.",
    lessons: ["two-version-frontier", "testing-assumptions"],
  },

  // ── Distributed Architecture ───────────────────────────────────────
  {
    id: "quorums",
    section: "architecture",
    title: "Quorums overlap when R + W > N",
    summary:
      "With N replicas, writing to W and reading from R means every read quorum meets every write quorum when R + W > N. Choose the newest copy by version alone; overlap is not linearizability.",
    language: "python",
    code: `def quorum_read(group, key, r):
    answering = [rep for rep in group if rep.up][:r]
    if len(answering) < r:
        raise QuorumError(f"{len(answering)} of {r} answered")
    found = [rep.data[key] for rep in answering if key in rep.data]
    if not found:
        return None
    newest = max(s.version for s in found)       # never compare payloads
    values = {s.value for s in found if s.version == newest}
    if len(values) > 1:
        raise ConflictError(f"version {newest}: {sorted(values)}")
    return values.pop()`,
    testingTip:
      "Enumerate every read set and write set of the chosen sizes and assert that they always overlap; then record a history with a write in flight and check that two reads can still disagree on order.",
    lessons: ["replication-and-quorums"],
  },
  {
    id: "consistent-hashing",
    section: "architecture",
    title: "Consistent hashing",
    summary:
      "Adding a node moves only about 1/N of the keys. Use a stable hash, not Python's per-process `hash()`; a key on a point belongs to it, and keys past the top wrap around.",
    language: "python",
    code: `def position(label):
    return int.from_bytes(hashlib.sha256(label.encode()).digest()[:8], "big")

def owner(self, key):
    # first point at or after the key (bisect_left), wrapping past the top
    index = bisect.bisect_left(self.points, position(key)) % len(self.points)
    return self.ring[index][1]`,
    testingTip:
      "Assert invariants over thousands of keys: after a join every key stays or moves to the newcomer, and the same configuration always gives the same owner. Inject positions to test an exact match and the wraparound.",
    lessons: ["fifth-outpost", "testing-assumptions"],
  },
  {
    id: "lamport-clock",
    section: "architecture",
    title: "Lamport clocks for causal order",
    summary:
      "Wall clocks drift. A logical clock orders an event after anything it could have seen. A smaller time does not prove causality: concurrent events still get ordered numbers, and only vector clocks can say concurrent.",
    language: "python",
    code: `class LamportClock:
    def __init__(self):
        self.time = 0

    def local(self):  # sending is a local event too
        self.time += 1
        return self.time

    def receive(self, message_time):
        self.time = max(self.time, message_time) + 1
        return self.time`,
    testingTip:
      "Skew the wall clocks between nodes and assert that a reply still orders after its request.",
    lessons: ["clocks-disagree"],
  },
  {
    id: "saga",
    section: "architecture",
    title: "Sagas with compensations",
    summary:
      "A cross-service workflow cannot roll back. Compensate completed steps in reverse on a definite failure; treat a lost reply as uncertain and retry the same operation ID; record each step durably after it returns.",
    language: "python",
    code: `def run_saga(order_id, steps, record):
    for name, action, compensate in steps:
        if name in record["done"]:
            continue  # recorded: don't repeat
        try:
            action(f"{order_id}:{name}")  # stable operation ID
        except Declined:
            for done in reversed(record["done"]):
                undo = next(c for n, _, c in steps if n == done)
                if undo:
                    undo(f"{order_id}:{done}:undo")
            return "compensated"
        except Uncertain:
            return "uncertain"  # may have happened: retry the same ID later
        record["done"].append(name)  # written after the call returns
    return "completed"`,
    testingTip:
      "Inject a decline at every step and assert the exact compensation log; inject a lost reply and assert nothing is compensated and the retry uses the same ID.",
    lessons: ["sagas-and-clock-skew", "last-item"],
  },
  {
    id: "read-your-writes",
    section: "architecture",
    title: "Read your writes with a position token",
    summary:
      "After a write, the client keeps the commit position. Reads go to a replica only if it has caught up to that position, and otherwise to the primary.",
    language: "python",
    code: `def read(self, key, min_position=0):
    if self.replica.position >= min_position:
        return self.replica.get(key)
    return self.primary.get(key)`,
    testingTip:
      "Write, then read with the returned position while the replica lags. Assert that the writer sees its write.",
    lessons: ["what-happened-vs-known", "vanishing-checkpoint", "phantom-commit"],
  },
  {
    id: "leases",
    section: "architecture",
    title: "Leases judged by one clock",
    summary:
      "Workers with skewed clocks disagree about expiry. Let the coordinator decide, and renew well before the TTL ends.",
    language: "python",
    code: `def acquire(self, worker, ttl):
    now = self.clock()
    if self.holder and now < self.expires_at:
        return None
    self.holder, self.expires_at = worker, now + ttl
    self.token += 1
    return self.token          # fencing token`,
    testingTip:
      "Give two workers different clocks and assert that only the coordinator's clock decides who holds the lease.",
    lessons: ["expiring-claim", "what-happened-vs-known", "stale-marshal"],
  },
  {
    id: "failure-detector",
    section: "architecture",
    title: "Heartbeat failure detection",
    summary:
      "Silence makes a node suspect, not dead. Judge each link by its own rhythm, and ignore heartbeats that arrive out of order.",
    language: "python",
    code: `def heartbeat(self, worker, sequence):
    if sequence <= self.last_sequence.get(worker, -1):
        return                      # stale, out of order
    self.last_sequence[worker] = sequence
    self.last_seen[worker] = self.clock()

def status(self, worker):
    silent = self.clock() - self.last_seen[worker]
    return "suspect" if silent > self.suspect_after else "alive"`,
    testingTip:
      "Advance a fake clock past the threshold and assert suspicion. Then deliver an old sequence number and assert that it does not refresh the worker.",
    lessons: ["tail-latency-and-isolation", "recovery-stampede"],
  },
  {
    id: "anti-entropy",
    section: "architecture",
    title: "Anti-entropy repair with digests",
    summary:
      "Compare bucket hashes over an unambiguous encoding to find the keys that diverged, then repair only those. Deletes are tombstones, kept until every replica has them; a same-version conflict needs an explicit policy.",
    language: "python",
    code: `def diverged_keys(a, b, buckets=16):
    keys = []
    for bucket, (da, db) in enumerate(zip(digests(a, buckets), digests(b, buckets))):
        if da != db:
            keys += [k for k in a.keys() | b.keys()
                     if stable_hash(k) % buckets == bucket and a.get(k) != b.get(k)]
    return sorted(keys)`,
    testingTip:
      "Reconnect a stale replica and assert that only the diverged keys are repaired. Assert that a concurrent conflict raises instead of picking a winner silently.",
    lessons: ["missing-dispatches", "testing-assumptions", "recovery-stampede"],
  },

  // ── Python Language ────────────────────────────────────────────────
  {
    id: "weak-registry",
    section: "python",
    title: "Index what others own with weak references",
    summary:
      "A WeakValueDictionary finds objects without keeping them alive. Dereference once and check for None; close resources explicitly, because collection only frees memory.",
    language: "python",
    code: `registry: weakref.WeakValueDictionary[str, Connection] = weakref.WeakValueDictionary()

def send(name: str, payload: bytes) -> bool:
    conn = registry.get(name)    # one lookup: a strong reference, or None
    if conn is None:
        return False
    conn.send(payload)
    return True`,
    testingTip:
      "Test both sides: alive while its owner holds it, gone after the owner lets go and gc.collect() runs. Either test alone passes for a registry that owns everything.",
    lessons: ["ghosts-in-the-registry"],
  },
  {
    id: "exit-stack",
    section: "python",
    title: "Own a runtime set of resources with AsyncExitStack",
    summary:
      "Enter each resource on one stack: only the ones that opened are closed, newest first, on success, failure, cancellation or a failing close. pop_all() hands them to a caller only once all opened.",
    language: "python",
    code: `async def open_all(names, opener):
    async with AsyncExitStack() as stack:
        opened = [await stack.enter_async_context(opener(n)) for n in names]
        return opened, stack.pop_all()   # ownership moves only on success`,
    testingTip:
      "Use fakes that log opens and closes, make the third one refuse, and assert the exact log: the first two closed in reverse, the third never closed.",
    lessons: ["close-every-gate", "vanishing-checkpoint"],
  },
  {
    id: "cached-property",
    section: "python",
    title: "cached_property needs invalidation",
    summary:
      "The first access stores the value in the instance __dict__ and it never looks at its inputs again. Invalidate on every input change, copy mutable inputs, and add a lock if it must run once under threads.",
    language: "python",
    code: `def add_waypoint(self, point):
    self._waypoints = (*self._waypoints, point)
    self.__dict__.pop("distance_km", None)   # forget what depended on the input`,
    testingTip:
      "Read the value, change an input, read it again: assert the new value and the count of calculations. Also assert that a failed calculation is retried.",
    lessons: ["yesterdays-coordinates"],
  },
  {
    id: "frozen-dataclass",
    section: "python",
    title: "Frozen dataclasses and replace()",
    summary:
      "Value objects should not change under you. `replace()` returns a new object, but it is shallow: mutable fields are shared.",
    language: "python",
    code: `@dataclass(frozen=True, slots=True)
class Observation:
    station: str
    signal_db: float
    version: int = 1

updated = replace(original, signal_db=-12, version=2)`,
    testingTip:
      "Assert that assignment raises FrozenInstanceError, and that a list field is shared between the original and the copy.",
    lessons: ["dataclasses-and-value-objects", "last-item"],
  },
  {
    id: "default-factory",
    section: "python",
    title: "Mutable defaults need default_factory",
    summary:
      "A class-level list is shared by every instance. `field(default_factory=list)` gives each instance its own.",
    language: "python",
    code: `@dataclass
class BatchResult:
    processed: list[str] = field(default_factory=list)
    failed: dict[str, str] = field(default_factory=dict)`,
    testingTip:
      "Create two results, append to one, and assert that the other stays empty.",
    lessons: ["snapshot-smuggler"],
  },
  {
    id: "paramspec-decorator",
    section: "python",
    title: "Decorators that keep the signature",
    summary:
      "`ParamSpec` keeps the wrapped function's parameter types for type checkers, and `functools.wraps` keeps its name and docstring.",
    language: "python",
    code: `P = ParamSpec("P")
R = TypeVar("R")

def traced(fn: Callable[P, R]) -> Callable[P, R]:
    @wraps(fn)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        with span(fn.__name__):
            return fn(*args, **kwargs)
    return wrapper`,
    testingTip:
      "Assert that `inspect.signature` of the decorated function matches the original.",
    lessons: ["preserve-the-contract", "snapshot-smuggler", "configured-callables-and-errors"],
  },
  {
    id: "singledispatch",
    section: "python",
    title: "Dispatch on type with singledispatch",
    summary:
      "Register one implementation per type instead of an if-chain. The base function handles unknown types, so make it fail loudly.",
    language: "python",
    code: `@singledispatch
def normalize(value):
    raise TypeError(f"unsupported {type(value).__name__}")

@normalize.register
def _(value: str) -> str:
    return value.strip().upper()`,
    testingTip:
      "Test each registered type, and assert that an unregistered type raises TypeError.",
    lessons: ["single-dispatch", "two-version-frontier"],
  },
  {
    id: "protocol",
    section: "python",
    title: "Structural interfaces with Protocol",
    summary:
      "A Protocol describes the methods you need, without inheritance. Fakes and real implementations both satisfy it, and the type checker catches a wrong signature.",
    language: "python",
    code: `class EventStore(Protocol):
    def append(self, event_id: str, payload: dict) -> None: ...
    def get(self, event_id: str) -> dict | None: ...`,
    testingTip:
      "Run one contract test against every implementation, including the fake, so the fake cannot drift. A protocol checks shape, not behaviour.",
    lessons: ["tail-latency-and-isolation", "badge-without-bloodline"],
  },
  {
    id: "frozen-cache",
    section: "python",
    title: "Cache immutable values by version",
    summary:
      "lru_cache returns one shared object to every caller. Key it by something whose answer can't change, and return a frozen value so no caller can alter it.",
    language: "python",
    code: `@dataclass(frozen=True)
class Policy:
    version: int
    regions: tuple[str, ...]

@lru_cache(maxsize=128)
def policy(name: str, version: int) -> Policy:
    raw = load(name, version)
    return Policy(version, tuple(raw["regions"]))`,
    testingTip:
      "Clear module-level caches in a fixture before and after each test, so no test reads an answer cached by another.",
    lessons: ["yesterdays-orders", "dataclasses-and-value-objects"],
  },
  {
    id: "exception-chaining",
    section: "python",
    title: "Chain exceptions with raise from",
    summary:
      "Wrap low-level errors in a domain error, and keep the cause for debugging.",
    language: "python",
    code: `def fetch_solar_data():
    try:
        return client.get("/solar")
    except httpx.HTTPError as error:
        raise DataProviderError("solar provider failed") from error`,
    testingTip:
      "Assert the domain error type, and that `__cause__` is the original error.",
    lessons: ["configured-callables-and-errors"],
  },
  {
    id: "strenum-transitions",
    section: "python",
    title: "StrEnum states with explicit transitions",
    summary:
      "A StrEnum validates external input, but it does not stop an illegal transition. Keep an allowed-transitions table.",
    language: "python",
    code: `class BreakerStatus(StrEnum):
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"

ALLOWED = {BreakerStatus.CLOSED: {BreakerStatus.OPEN},
           BreakerStatus.OPEN: {BreakerStatus.HALF_OPEN},
           BreakerStatus.HALF_OPEN: {BreakerStatus.OPEN, BreakerStatus.CLOSED}}`,
    testingTip:
      "Parametrize over every allowed pair, and assert that a disallowed pair raises.",
    lessons: ["recovery-stampede"],
  },
  {
    id: "async-context-manager",
    section: "python",
    title: "Release resources with asynccontextmanager",
    summary:
      "The `finally` runs on success, error and cancellation, so the connection always goes back to the pool.",
    language: "python",
    code: `@asynccontextmanager
async def managed_connection(pool):
    connection = await pool.acquire()
    try:
        yield connection
    finally:
        await pool.release(connection)`,
    testingTip:
      "Assert that the pool is full again after the body succeeds, raises, and is cancelled.",
    lessons: ["expiring-claim", "cache-creek", "vanishing-checkpoint"],
  },

  // ── Testing ────────────────────────────────────────────────────────
  {
    id: "fake-clock",
    section: "testing",
    title: "Inject a fake clock",
    summary:
      "Code that reads time directly is slow and flaky to test. Pass a clock in, and advance it in tests.",
    language: "python",
    code: `class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds`,
    testingTip:
      "Test the boundaries one millisecond either side of expiry, and test a clock that goes backwards.",
    lessons: ["circuit-breaker-recovery", "tail-latency-and-isolation", "expiring-claim"],
  },
  {
    id: "hypothesis-properties",
    section: "testing",
    title: "Property-based tests with Hypothesis",
    summary:
      "Generate many inputs and compare each step with a simple reference model, instead of picking a few examples. Hypothesis shrinks a failure to a minimal case.",
    language: "python",
    code: `ops = st.lists(st.one_of(st.just(("take", 0)),
    st.tuples(st.just("advance"), st.integers(0, 10))))

@given(capacity=st.integers(1, 5), rate=st.integers(0, 3), ops=ops)
def test_bucket_matches_model(capacity, rate, ops):
    bucket, tokens = TokenBucket(capacity, rate), capacity
    for op, seconds in ops:
        if op == "take":
            granted = tokens >= 1
            tokens -= granted
            assert bucket.try_take() == granted
        else:
            tokens = min(capacity, tokens + seconds * rate)
            bucket.advance(seconds)
        assert bucket.tokens == tokens`,
    testingTip:
      "Check each property against a deliberately broken implementation: bounds like 0 <= tokens <= capacity pass for buckets that never spend or always refill.",
    lessons: ["find-the-counterexample", "retries-and-shutdown"],
  },
  {
    id: "stateful-testing",
    section: "testing",
    title: "Stateful tests with RuleBasedStateMachine",
    summary:
      "Hypothesis runs random sequences of operations and checks invariants after each step. It finds orderings you would not think to write.",
    language: "python",
    code: `class JobMachine(RuleBasedStateMachine):
    @rule()
    def claim(self):
        self.store.claim(self.store.version)

    @rule()
    def release(self):
        self.store.release()

    @invariant()
    def version_matches_status(self):
        assert (self.store.version % 2 == 1) == self.store.claimed`,
    testingTip:
      "Also compare the system against a simple model after every step.",
    lessons: ["retries-and-shutdown", "expiring-claim", "snapshot-smuggler"],
  },
  {
    id: "barrier-race",
    section: "testing",
    title: "Reproduce a race with a Barrier",
    summary:
      "Races hide in timing. A Barrier lines threads up right before the critical step, so the race happens on every run.",
    language: "python",
    code: `def read_modify_write(path, barrier):
    value = read_counter(path)
    barrier.wait()             # both threads have read
    write_counter(path, value + 1)`,
    testingTip:
      "Assert that the naive version loses an update and the atomic version keeps both, on every run.",
    lessons: ["last-item", "expiring-claim"],
  },
  {
    id: "contract-fixture",
    section: "testing",
    title: "One contract test, every implementation",
    summary:
      "Parametrize a fixture over the real and in-memory implementations, so the fake cannot drift from the real one. A fresh instance per test, and teardown after the yield.",
    language: "python",
    code: `@pytest.fixture(params=[MemoryRepository, SqliteRepository], ids=lambda c: c.__name__)
def repository(request):
    repo = request.param()
    yield repo
    repo.close()       # runs even when the test fails

@pytest.mark.parametrize("value", ["", "  padded  ", "\u65e5\u672c", "'; --"])
def test_values_round_trip_exactly(repository, value):
    repository.put("k", value)
    assert repository.get("k") == value`,
    testingTip:
      "Add a deliberately broken fake and assert that the contract catches it; keep persistence and transaction tests next to the one implementation that has them.",
    lessons: ["badge-without-bloodline", "one-contract"],
  },
  {
    id: "autospec",
    section: "testing",
    title: "Mocks that check the real signature",
    summary:
      "A plain Mock accepts any call. `create_autospec` rejects calls the real method would reject, and async methods become AsyncMocks.",
    language: "python",
    code: `def test_charge_called_correctly():
    gateway = create_autospec(PaymentGateway, instance=True)
    asyncio.run(process_payment(gateway))
    gateway.charge.assert_awaited_once_with("acct-1", amount=500)`,
    testingTip:
      "Assert `assert_awaited_once_with`, not `assert_called_once_with`: a called coroutine that is never awaited never ran.",
    lessons: ["service-contracts", "incomplete-signal"],
  },
  {
    id: "boundary-tests",
    section: "testing",
    title: "Test the boundaries (and mutate to check)",
    summary:
      "Most off-by-one bugs live at the edges. A test suite that never checks the boundary lets a `>` to `>=` mutant survive.",
    language: "python",
    code: `@pytest.mark.parametrize("limit, ok", [
    (0, False), (1, True), (100, True), (101, False),
])
def test_limit_boundaries(client, limit, ok):
    response = client.get("/observations", params={"limit": limit})
    assert (response.status_code == 200) == ok`,
    testingTip:
      "Flip one comparison in the code under test and confirm that at least one test fails.",
    lessons: ["testing-assumptions", "expiring-claim"],
  },
  {
    id: "factory-fixture",
    section: "testing",
    title: "Factory fixtures",
    summary:
      "Each test states only the fields that matter, and every call returns a fresh object.",
    language: "python",
    code: `@pytest.fixture
def make_observation():
    def factory(**overrides):
        return {"station": "station-7", "signal_db": -14.0,
                "observed_at": 0.0} | overrides
    return factory`,
    testingTip:
      "Assert that two calls return independent objects.",
    lessons: ["last-item"],
  },

  // ── Performance & Observability ────────────────────────────────────
  {
    id: "percentiles",
    section: "observability",
    title: "Watch percentiles, not averages",
    summary:
      "An average hides the slow tail that users feel. Track p95 and p99, and remember that percentile conventions differ between tools.",
    language: "python",
    code: `def percentile(values, q):
    ordered = sorted(values)
    rank = math.ceil(q / 100 * len(ordered))   # nearest-rank
    return ordered[max(rank, 1) - 1]`,
    testingTip:
      "Build a sample where the average looks healthy and assert that p99 does not.",
    lessons: ["green-dashboard", "adaptive-limits"],
  },
  {
    id: "burn-rate",
    section: "observability",
    title: "SLO burn-rate alerts",
    summary:
      "Page on how fast the error budget is burning, at a threshold derived from policy (2% of a 30-day budget in an hour is 14.4), and require both a short and a long window: mild blips stay quiet, while a severe outage still pages. Alert separately when there is no data.",
    language: "python",
    code: `def burn_rate(total, failures, objective=0.999):
    if total == 0:
        return 0.0  # nothing burned; silence needs its own alert
    return (failures / total) / (1 - objective)

def at_least(value, threshold):
    return value >= threshold or math.isclose(value, threshold)

def should_page(short, long, threshold=14.4):
    return at_least(short, threshold) and at_least(long, threshold)`,
    testingTip:
      "Test the exact boundary: 144 failures in 10,000 is a burn of 14.4 on paper but 14.3999… in floating point, and must still page.",
    lessons: ["error-budgets", "green-dashboard"],
  },
  {
    id: "traceparent",
    section: "observability",
    title: "Propagate trace context",
    summary:
      "Keep the trace ID across services and queues, and give each hop a new span ID. A batch consumer links to many traces instead of picking one parent.",
    language: "python",
    code: `def child_traceparent(incoming):
    version, trace_id, _parent, flags = incoming.split("-")
    return f"{version}-{trace_id}-{secrets.token_hex(8)}-{flags}"`,
    testingTip:
      "Assert that the downstream span keeps the trace ID and has a new span ID.",
    lessons: ["distributed-tracing", "queue-tracing"],
  },
  {
    id: "loop-lag",
    section: "observability",
    title: "Measure event-loop lag",
    summary:
      "If a task that sleeps 10 ms wakes up 300 ms late, something is blocking the loop.",
    language: "python",
    code: `async def worst_loop_lag(interval, duration):
    loop, worst = asyncio.get_running_loop(), 0.0
    end = loop.time() + duration
    while loop.time() < end:
        start = loop.time()
        await asyncio.sleep(interval)
        worst = max(worst, loop.time() - start - interval)
    return worst`,
    testingTip:
      "Assert high lag with a blocking handler and low lag after moving the call to `to_thread`.",
    lessons: ["recovery-stampede", "snapshot-smuggler"],
  },
  {
    id: "tracemalloc",
    section: "observability",
    title: "Find leaks with tracemalloc snapshots",
    summary:
      "Warm up first, since a one-time cache is not a leak. Then compare snapshots between batches: steady growth per batch is the leak, and the diff points at the line.",
    language: "python",
    code: `def growth_per_batch(run_batch, batches=3):
    tracemalloc.start()
    run_batch()                               # warm up
    before = tracemalloc.take_snapshot()
    for _ in range(batches):
        run_batch()
    after = tracemalloc.take_snapshot()
    return after.compare_to(before, "lineno")[0]`,
    testingTip:
      "Assert that a warm cache shows no growth and a leaky handler grows with every batch.",
    lessons: ["cache-creek"],
  },
  {
    id: "aimd",
    section: "observability",
    title: "Adaptive concurrency with AIMD",
    summary:
      "Increase the limit slowly while latency is good, and halve it when latency rises. The limit finds the capacity without being told.",
    language: "python",
    code: `def observe(self, latency_ms):
    if latency_ms > self.target_ms:
        self.limit = max(self.minimum, self.limit // 2)
    else:
        self.limit = min(self.maximum, self.limit + 1)
    return self.limit`,
    testingTip:
      "Simulate overload and recovery, and assert that the limit backs off quickly, recovers gradually, and oscillates within a band.",
    lessons: ["controlling-downstream-work", "adaptive-limits"],
  },
  {
    id: "single-flight",
    section: "observability",
    title: "Collapse duplicate requests (single flight)",
    summary:
      "When 100 requests miss the cache at once, make one upstream call and share it. Do not cache a failure, and do not let one waiter's cancellation cancel the others.",
    language: "python",
    code: `async def do(self, key, fetch):
    if key not in self.in_flight:
        self.in_flight[key] = asyncio.create_task(fetch())
        self.in_flight[key].add_done_callback(
            lambda _: self.in_flight.pop(key, None))
    return await asyncio.shield(self.in_flight[key])`,
    testingTip:
      "Fire 100 concurrent misses and assert one upstream call. Cancel one waiter and assert that the rest still get the result.",
    lessons: ["controlling-downstream-work", "cache-creek"],
  },
  {
    id: "open-loop-load",
    section: "observability",
    title: "Use open-loop load tests",
    summary:
      "A closed-loop tester waits for each response before sending the next, so a stall pauses the load and hides the latency. Open-loop arrivals keep coming, as real users do.",
    language: "python",
    code: `def open_loop(duration_ms, rate_per_s):
    gap = 1000 / rate_per_s
    arrivals = [i * gap for i in range(int(duration_ms / gap))]
    return [serve(arrival) - arrival for arrival in arrivals]`,
    testingTip:
      "Inject a one-second stall and assert that the open-loop p99 shows it while the closed-loop p99 does not.",
    lessons: ["adaptive-limits"],
  },
];
