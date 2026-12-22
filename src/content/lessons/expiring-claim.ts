import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 18 (November 2) and the November 17 daily. Issues #28, #43. */
export const expiringClaimLesson = LessonSchema.parse({
  id: "lesson-expiring-claim-01",
  slug: "expiring-claim",
  title: "The Expiring Claim: Leases, Clocks, Deadlocks, and Transaction Retries",
  summary:
    "Two briefs, one module: lease renewal, clock skew, exact expiry boundaries, whole-transaction retries, deadlocks, asyncio.Barrier, ExitStack, async context managers, and Hypothesis state machines. Ends with a graded challenge.",
  category: "distributed-systems",
  difficulty: "advanced",
  estimatedMinutes: 65,
  learningObjectives: [
    "Renew a lease in the background and stop the work when renewal fails",
    "Validate timestamps from other machines with an explicit, bounded clock-skew allowance",
    "Specify and test lease expiry at the exact boundary with an injected clock",
    "Retry the whole transaction after a serialization failure or deadlock, with side effects outside it",
    "Reproduce a deadlock and prevent it with a consistent lock order",
    "Force race conditions with asyncio.Barrier, and clean up partial or cancelled acquisitions",
    "Use Hypothesis state machines to check that stale versions never claim a job",
  ],
  prerequisites: [
    "The Stale Marshal: Race Conditions at the Frontier",
    "The Last Item Problem: Invariants Across Rows and Requests",
    "TaskGroup: The Posse Stays Together",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A Radio Atlas worker takes a lease on the propagation forecast, then pauses for 30 seconds in garbage collection. The lease expires, a second worker takes over and writes, and the first worker wakes up still believing it owns the forecast. The Stale Marshal taught the fix at the storage end: fencing tokens. This module covers everything around it: keeping a lease, the clocks that decide when it ends, the exact moment it ends, and the transactions that fail along the way. It ends with a graded challenge: The Expiring Claim.",
    },

    // 1. Renewal
    {
      type: "text",
      content:
        "1. Lease renewal. A lease is a lock with an expiry, so a crashed holder cannot block everyone forever. Long jobs renew it periodically, typically at a third of the lease time so one slow renewal does not lose it. The important part is what happens when renewal fails: the worker no longer owns the resource and must stop, not finish the job and hope.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest

class LeaseLost(Exception):
    pass

class FakeLeaseStore:
    def __init__(self, renewals_allowed: int):
        self.renewals_allowed = renewals_allowed
        self.renewals = 0

    async def renew(self, token: int) -> bool:
        self.renewals += 1
        return self.renewals <= self.renewals_allowed   # then the store says: not yours

async def keep_lease(store, token: int, ttl: float) -> None:
    while True:
        await asyncio.sleep(ttl / 3)                   # renew well before expiry
        if not await store.renew(token):
            raise LeaseLost(f"token {token} is no longer valid")

async def run_while_owner(store, token: int, ttl: float, work) -> str:
    async with asyncio.TaskGroup() as group:            # if renewal fails, cancel the work
        keeper = group.create_task(keep_lease(store, token, ttl))
        result = await work()
        keeper.cancel()
    return result

def test_lost_renewal_stops_the_work():
    finished = []

    async def long_job() -> str:
        await asyncio.sleep(0.5)
        finished.append("wrote forecast")             # must not happen without the lease
        return "done"

    async def scenario():
        store = FakeLeaseStore(renewals_allowed=2)
        with pytest.RaisesGroup(LeaseLost):          # TaskGroup wraps it in an ExceptionGroup
            await run_while_owner(store, token=101, ttl=0.09, work=long_job)
        return store.renewals

    assert asyncio.run(scenario()) == 3
    assert finished == []

def test_healthy_renewal_lets_the_work_finish():
    async def short_job() -> str:
        await asyncio.sleep(0.05)
        return "done"

    store = FakeLeaseStore(renewals_allowed=100)
    assert asyncio.run(run_while_owner(store, token=101, ttl=0.09, work=short_job)) == "done"`,
      explanation:
        "The keeper renews every ttl/3. When the store refuses the third renewal, LeaseLost is raised inside the TaskGroup, which cancels the job before it writes. pytest.RaisesGroup matches the ExceptionGroup the TaskGroup raises. Stopping is best effort: a worker paused in garbage collection cannot notice anything, which is why the storage must still check the fencing token (The Stale Marshal). Renewal reduces stale owners; fencing makes them harmless.",
    },

    // 2. Clock skew
    {
      type: "text",
      content:
        "2. Clock skew between services. Leases, tokens, and signed URLs compare timestamps written by one machine with the clock of another. If the issuer runs 30 seconds ahead, its tokens look issued in the future; if the validator runs 20 seconds behind, expired tokens look valid. A small, documented leeway absorbs normal drift. It must stay bounded: a large leeway on an expiry check is a longer-lived credential.",
    },
    {
      type: "code",
      language: "python",
      code: `from datetime import datetime, timedelta, timezone

import pytest

LEEWAY = timedelta(seconds=5)          # documented; never larger than MAX_LEEWAY
MAX_LEEWAY = timedelta(seconds=60)

class InvalidToken(Exception):
    pass

def validate(claims: dict, now: datetime, leeway: timedelta = LEEWAY) -> None:
    assert now.tzinfo is not None, "compare aware UTC datetimes only"
    if leeway > MAX_LEEWAY:
        raise ValueError("leeway is a security bound, not a fix for broken clocks")
    if claims["iat"] > now + leeway:
        raise InvalidToken("issued in the future: the issuer's clock is ahead")
    if now - leeway >= claims["exp"]:
        raise InvalidToken("expired")

T0 = datetime(2026, 11, 17, 12, 0, tzinfo=timezone.utc)

def token_from(issuer_now: datetime, lifetime: int = 30) -> dict:
    return {"iat": issuer_now, "exp": issuer_now + timedelta(seconds=lifetime)}

def test_small_skew_is_tolerated():
    validate(token_from(T0 + timedelta(seconds=3)), now=T0)     # issuer 3 s ahead

def test_30_seconds_ahead_is_rejected_not_absorbed():
    with pytest.raises(InvalidToken, match="future"):
        validate(token_from(T0 + timedelta(seconds=30)), now=T0)

def test_expiry_boundaries_with_leeway():
    claims = token_from(T0)                                     # exp = T0 + 30 s
    validate(claims, now=T0 + timedelta(seconds=34))           # 4 s past exp: inside the 5 s leeway
    with pytest.raises(InvalidToken, match="expired"):
        validate(claims, now=T0 + timedelta(seconds=35))       # exactly exp + leeway: expired

def test_leeway_cannot_be_stretched():
    with pytest.raises(ValueError):
        validate(token_from(T0), now=T0, leeway=timedelta(minutes=10))`,
      explanation:
        "A 3-second skew is tolerated; 30 seconds is rejected as issued in the future, which should also raise an alert about the issuer's clock. The expiry check allows exactly 5 seconds, tested at 4 s past expiry (valid) and at 5 s (expired). The leeway itself is capped, so nobody fixes a drifting clock by quietly widening it to ten minutes. Recovery Is the Normal Path covered why wall-clock time cannot order events at all.",
    },

    // 3. Boundaries
    {
      type: "text",
      content:
        "3. Expiry boundaries and injected clocks. Bugs hide at the exact instant of expiry: is a lease that expires at 10.000 s still held at 10.000 s? Pick one answer, write it down, and test both sides of it. That requires a clock the test controls, so business logic takes a clock instead of calling datetime.now(). Store and compare timezone-aware UTC datetimes.",
    },
    {
      type: "code",
      language: "python",
      code: `from datetime import datetime, timedelta, timezone

import pytest

class FakeClock:
    def __init__(self, now: datetime):
        self.now = now

    def advance(self, seconds: float) -> None:
        self.now += timedelta(seconds=seconds)

def expired(expires_at: datetime, clock: FakeClock) -> bool:
    return clock.now >= expires_at        # documented: expired AT expires_at

@pytest.mark.parametrize("elapsed, is_expired", [(29, False), (30, True), (31, True)])
def test_expiry_boundary(elapsed, is_expired):
    clock = FakeClock(datetime(2026, 11, 17, tzinfo=timezone.utc))
    deadline = clock.now + timedelta(seconds=30)
    clock.advance(elapsed)
    assert expired(deadline, clock) is is_expired

@pytest.mark.parametrize("delta_ms, is_expired", [(-1, False), (0, True), (1, True)])
def test_one_millisecond_either_side(delta_ms, is_expired):
    expires_at = datetime(2026, 11, 17, 0, 0, 30, tzinfo=timezone.utc)
    clock = FakeClock(expires_at + timedelta(milliseconds=delta_ms))
    assert expired(expires_at, clock) is is_expired

def test_naive_and_aware_datetimes_do_not_compare():
    with pytest.raises(TypeError):
        datetime(2026, 11, 17) < datetime(2026, 11, 17, tzinfo=timezone.utc)`,
      explanation:
        "Two parametrized tables test 29, 30, and 31 seconds and 1 ms either side of expires_at without waiting at all. The rule here is exclusive: expired at exactly expires_at. The last test shows why aware datetimes matter: Python refuses to compare naive and aware values, which is better than silently comparing local time with UTC.",
    },

    // 4. Transaction retries
    {
      type: "text",
      content:
        "4. Transaction retry safety. Databases abort transactions on purpose: PostgreSQL raises SQLSTATE 40001 for a serialization failure (often under SERIALIZABLE, as in the write-skew section of The Last Item Problem) and 40P01 for a deadlock. Both are safe to retry, but only the whole logical transaction: the reads too, because the values they returned may have changed. And nothing inside it may have effects the rollback cannot undo.",
    },
    {
      type: "code",
      language: "python",
      code: `import random
import sqlite3

class SerializationFailure(Exception):     # stands in for the driver's 40001 / 40P01 errors
    pass

def execute_with_retry(db, operation, attempts: int = 3, sleep=lambda s: None):
    for attempt in range(attempts):
        try:
            with db:                          # the whole logical transaction
                return operation(db)
        except SerializationFailure:
            if attempt == attempts - 1:
                raise
            sleep(random.uniform(0, 0.1 * 2**attempt))   # full jitter

def make_db():
    db = sqlite3.connect(":memory:")
    db.executescript("""
        CREATE TABLE accounts (id TEXT PRIMARY KEY, credits INTEGER);
        CREATE TABLE outbox (message TEXT);
        INSERT INTO accounts VALUES ('station-7', 10);
    """)
    return db

def test_the_whole_transaction_is_retried_and_effects_go_to_the_outbox():
    db, attempts, emails_sent = make_db(), [], []

    def spend_credit(db):
        attempts.append(1)
        (credits,) = db.execute("SELECT credits FROM accounts").fetchone()  # re-read
        db.execute("UPDATE accounts SET credits = ?", (credits - 1,))
        db.execute("INSERT INTO outbox VALUES ('receipt for station-7')")
        if len(attempts) == 1:
            raise SerializationFailure("could not serialize access")
        return credits - 1

    assert execute_with_retry(db, spend_credit) == 9
    assert len(attempts) == 2
    assert db.execute("SELECT count(*) FROM outbox").fetchone() == (1,)   # rolled back once
    assert emails_sent == []          # a relay sends committed outbox rows later

def test_a_side_effect_inside_the_transaction_repeats():
    db, emails_sent = make_db(), []

    def spend_and_email(db):
        db.execute("UPDATE accounts SET credits = credits - 1")
        emails_sent.append("receipt")                      # cannot be rolled back
        if len(emails_sent) == 1:
            raise SerializationFailure("could not serialize access")

    execute_with_retry(db, spend_and_email)
    assert emails_sent == ["receipt", "receipt"]           # the customer got two`,
      explanation:
        "In the first test the retried operation re-reads the credits, and the outbox row from the failed attempt rolled back with it, so exactly one receipt is queued; a relay sends committed outbox rows later (The Dispatch That Never Left). The second test sends the email inside the transaction: the rollback undoes the UPDATE but not the email, and the customer gets two receipts. Retry with jitter, and cap the attempts.",
    },

    // 5. Deadlocks
    {
      type: "text",
      content:
        "5. Testing deadlocks. Transaction A locks row 1 and wants row 2; transaction B holds row 2 and wants row 1. Neither can continue. PostgreSQL detects the cycle and aborts one of them with a deadlock error, and the other then commits. A deadlock is not necessarily a bug in your code, but your code must handle it: roll back and retry the whole transaction (section 4). Better, prevent it by always taking locks in the same order.",
    },
    {
      type: "code",
      language: "python",
      code: `import threading

ROW_LOCKS = {1: threading.Lock(), 2: threading.Lock()}

def transfer(first: int, second: int, wait: float, barrier: threading.Barrier,
             results: list) -> None:
    with ROW_LOCKS[first]:
        barrier.wait()                                     # both hold their first row
        if ROW_LOCKS[second].acquire(timeout=wait):       # stand-in for deadlock detection
            ROW_LOCKS[second].release()
            results.append("committed")
        else:
            results.append("deadlock: rolled back")        # PostgreSQL: SQLSTATE 40P01

def run(order_a, order_b) -> list:
    barrier, results = threading.Barrier(2, timeout=1), []
    threads = [threading.Thread(target=transfer, args=(*order, wait, barrier, results))
               for order, wait in ((order_a, 0.1), (order_b, 2.0))]   # A is the victim
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return sorted(results)

def test_opposite_lock_order_deadlocks_and_one_is_aborted():
    assert run((1, 2), (2, 1)) == ["committed", "deadlock: rolled back"]

def test_consistent_lock_order_cannot_deadlock():
    results = []

    def ordered(rows, results):
        first, second = sorted(rows)                       # always lowest id first
        with ROW_LOCKS[first], ROW_LOCKS[second]:
            results.append("committed")

    threads = [threading.Thread(target=ordered, args=(rows, results))
               for rows in ((1, 2), (2, 1))]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert results == ["committed", "committed"]`,
      explanation:
        "Two threading locks stand in for row locks. A barrier makes each transaction hold its first row before asking for the second, so the cycle forms on every run. The timeout plays the role of the database's detector and picks A as the victim; B then commits. Taking the rows in sorted order removes the cycle. Against a real database, use two connections, SELECT ... FOR UPDATE in opposite orders, and the same barrier between them.",
    },

    // 6. Barrier
    {
      type: "text",
      content:
        "6. asyncio.Barrier. Python 3.11 added asyncio.Barrier: every participant waits until all of them arrive, then all continue. It is the cleanest way to force a race in a test, for example making two coroutines read the same value before either writes. If one participant crashes, the others would wait forever, so always wrap the wait in a timeout.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest

async def race(use_lock: bool) -> int:
    barrier, lock, state = asyncio.Barrier(2), asyncio.Lock(), {"value": 0}

    async def unsafe_worker() -> None:
        old = state["value"]
        await barrier.wait()                  # both read before either writes
        state["value"] = old + 1

    async def safe_worker() -> None:
        await barrier.wait()                  # same pressure, but read inside the lock
        async with lock:
            state["value"] += 1

    worker = safe_worker if use_lock else unsafe_worker
    await asyncio.gather(worker(), worker())
    return state["value"]

def test_barrier_reproduces_the_lost_update():
    assert asyncio.run(race(use_lock=False)) == 1

def test_fix_makes_it_two():
    assert asyncio.run(race(use_lock=True)) == 2

def test_a_missing_participant_fails_fast_with_a_timeout():
    async def scenario():
        barrier = asyncio.Barrier(2)
        async with asyncio.timeout(0.1):      # the second worker crashed before arriving
            await barrier.wait()

    with pytest.raises(TimeoutError):
        asyncio.run(scenario())`,
      explanation:
        "The unsafe version loses an update every time (result 1). The fixed version uses the same barrier, so the pressure is identical, and reads inside the lock (result 2). The last test shows the timeout turning a missing participant into a quick, clear failure instead of a hung test run. Like asyncio.Lock, a barrier only coordinates coroutines in one event loop.",
    },

    // 7. ExitStack
    {
      type: "text",
      content:
        "7. contextlib.ExitStack. When the number of resources is only known at run time (several files, several row locks), ExitStack enters each context manager and unwinds the ones that succeeded if a later one fails. Partial acquisition is the case that leaks.",
    },
    {
      type: "code",
      language: "python",
      code: `from contextlib import ExitStack

import pytest

class Resource:
    def __init__(self, name: str, log: list):
        if name == "broken":
            raise OSError("cannot open broken")
        self.name, self.log = name, log
        log.append(f"open {name}")

    def __enter__(self):
        return self

    def __exit__(self, *exc) -> None:
        self.log.append(f"close {self.name}")

def open_all(names: list[str], log: list) -> list[str]:
    with ExitStack() as stack:
        resources = [stack.enter_context(Resource(name, log)) for name in names]
        return [resource.name for resource in resources]

def test_partial_acquisition_is_cleaned_up():
    log = []
    with pytest.raises(OSError):
        open_all(["a.csv", "b.csv", "broken"], log)
    assert log == ["open a.csv", "open b.csv", "close b.csv", "close a.csv"]

def test_dynamic_locks_in_a_consistent_order():
    import threading
    locks = {row: threading.Lock() for row in (3, 1, 2)}
    with ExitStack() as stack:
        for row in sorted(locks):                    # sorted: no deadlock (section 3)
            stack.enter_context(locks[row])
        assert all(lock.locked() for lock in locks.values())
    assert not any(lock.locked() for lock in locks.values())`,
      explanation:
        "Opening the third resource fails; the first two are closed in reverse order before the error reaches the caller. The second test combines this with section 5: acquire a dynamic set of locks in sorted order through one ExitStack, and all of them are released together.",
    },

    // 8. asynccontextmanager
    {
      type: "text",
      content:
        "8. @asynccontextmanager for resource lifecycles. An async context manager keeps acquire and release in one place. Its cleanup must run in both failure modes: when the code using the resource raises, and when the task is cancelled while waiting.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextlib import asynccontextmanager

import pytest

class FakePool:
    def __init__(self):
        self.out = 0

    async def acquire(self):
        self.out += 1
        return self

    async def release(self, conn) -> None:
        self.out -= 1

@asynccontextmanager
async def managed_connection(pool):
    conn = await pool.acquire()
    try:
        yield conn
    finally:
        await pool.release(conn)

def test_released_when_the_query_fails():
    async def scenario(pool):
        async with managed_connection(pool):
            raise ConnectionResetError("query failed")

    pool = FakePool()
    with pytest.raises(ConnectionResetError):
        asyncio.run(scenario(pool))
    assert pool.out == 0

def test_released_when_the_caller_is_cancelled():
    async def scenario(pool):
        async def slow_query():
            async with managed_connection(pool):
                await asyncio.sleep(10)

        task = asyncio.create_task(slow_query())
        await asyncio.sleep(0.01)
        assert pool.out == 1
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    pool = FakePool()
    asyncio.run(scenario(pool))
    assert pool.out == 0`,
      explanation:
        "Cancellation arrives as CancelledError at the await inside the with block, so the finally clause in the generator still releases the connection. Test both cases: a cleanup that only runs on success leaks a pool connection per timeout, and a leaked connection is one fewer for the next request.",
    },

    // 9. Hypothesis state machine
    {
      type: "text",
      content:
        "9. Property-based testing of state transitions. A Hypothesis RuleBasedStateMachine generates sequences of operations and checks invariants after every step. It explores orders nobody thought to write by hand, then shrinks any failure to a short reproduction. A Bundle lets the machine remember values from earlier steps, which is exactly how a stale worker behaves: it read a version a while ago and acts on it now.",
    },
    {
      type: "code",
      language: "python",
      code: `from hypothesis import settings
from hypothesis.stateful import Bundle, RuleBasedStateMachine, invariant, rule

class JobStore:
    def __init__(self):
        self.status, self.version = "pending", 0

    def claim(self, expected_version: int) -> bool:
        if self.status != "pending" or self.version != expected_version:
            return False
        self.status, self.version = "processing", self.version + 1
        return True

    def release(self) -> None:
        if self.status == "processing":
            self.status, self.version = "pending", self.version + 1

class JobStateMachine(RuleBasedStateMachine):
    seen = Bundle("seen_versions")

    def __init__(self):
        super().__init__()
        self.store = JobStore()

    @rule(target=seen)
    def observe(self):                       # a worker reads the job and remembers it
        return self.store.version

    @rule(version=seen)
    def claim(self, version):
        stale = version != self.store.version
        claimed = self.store.claim(version)
        assert not (stale and claimed), f"stale version {version} claimed the job"

    @rule()
    def release(self):
        self.store.release()

    @invariant()
    def version_parity_matches_status(self):
        # every transition bumps the version, so pending is even and processing odd
        assert (self.store.version % 2 == 1) == (self.store.status == "processing")

JobStateMachine.TestCase.settings = settings(max_examples=200, deadline=None)
TestJobStateMachine = JobStateMachine.TestCase`,
      explanation:
        "observe() saves the current version into the bundle; claim() later uses any saved version, current or stale. The rule asserts that a stale version never claims the job, and the invariant checks that every transition bumped the version. Break JobStore.claim by dropping the version check and Hypothesis finds a sequence such as observe, claim, release, claim within a few examples.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: The Expiring Claim, a graded challenge in the Proving Grounds. Implement a LeaseManager with an injected clock and fencing tokens. The public tests replay the brief's timeline (A gets token 1 at 0 s; B is rejected at 9 s and gets token 2 at 10 s; at 11 s A's write is rejected and B's accepted), check 1 ms either side of expires_at, renewal and release rules, and 20 threads acquiring at the instant a lease expires. One hidden test checks that tokens are never reused across expiry, release, and reacquisition.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): rewrite acquire() against SQLite with a single conditional UPDATE that both checks expiry and increments the token, so it stays correct across processes. Then add a background renewal task like section 1's and test that a worker whose renewal fails never writes.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Two distributed workers believe they own the same job. How do you prevent conflicting writes? Use leases for temporary ownership, with a monotonically increasing fencing token issued on every acquisition. The storage layer atomically rejects writes carrying an older token than the newest it has seen. Renew leases well before expiry and stop work when renewal fails, but do not rely on that alone, because a paused process cannot notice. Test expiry at the exact boundary with an injected clock, worker pauses, concurrent acquisition, and recovery after crashes, and make job processing idempotent where possible. A distributed lock alone does not guarantee exclusive execution after a lease expires.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Ownership can expire while execution continues. Time decides when a lease ends, but atomic state transitions, checked where the data lives, decide who actually owns the resource.",
    },
  ],
  simulationId: "sim-expiring-claim-01",
  quizId: "quiz-expiring-claim-01",
  codingChallengeId: "challenge-expiring-claim",
  tags: [
    "leases",
    "fencing-tokens",
    "clock-skew",
    "transactions",
    "deadlocks",
    "asyncio",
    "hypothesis",
  ],
  published: true,
  version: 1,
});
