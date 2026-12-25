import { LessonSchema } from "../../schemas/lesson";

/** The Late Dispatch (issue 334): a deterministic replication-lag model, monotonic reads, version barriers with bounded waits, and freshness policies. */
export const lateDispatchLesson = LessonSchema.parse({
  id: "lesson-late-dispatch",
  slug: "late-dispatch",
  title: "The Late Dispatch: Replication Lag and Read Consistency",
  summary:
    "A replica that is 80 ms behind can serve an old value, miss a new one, or apply updates in the wrong order. Model lag deterministically, keep a client's reads monotonic with a session position, wait behind a version barrier with a bound, and write freshness policies that fail loudly.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-missing-update",
  estimatedMinutes: 35,
  learningObjectives: [
    "Reproduce stale values, missing values, delayed application and out-of-order delivery with a deterministic lag model.",
    "Keep a client's reads monotonic with a session position and a version barrier.",
    "Bound a barrier wait and choose a fallback when it expires.",
    "Explain why fixed-duration primary routing is a mitigation, and define a freshness policy that refuses data that is too old.",
  ],
  prerequisites: [
    "Copies Have Obligations: Quorum Reads and Writes",
    "Word Travels Slow: Read-After-Write Consistency",
    "The Missing Dispatch: Reorder Buffers and Sequence Gaps",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: At 12:00:00.000 the Radio Atlas API revises a solar observation on the primary. At 12:00:00.050 an analytics query reads a replica. The replica applies the revision at 12:00:00.080. For 80 milliseconds the replica tells the truth about the past. Word Travels Slow taught read-your-writes; this lesson models the lag itself, and the guarantees a client can still get from copies that are behind.",
    },
    {
      type: "text",
      content:
        "1. A lag model you can drive. Real replication lag depends on network, load and replay speed, so tests that sleep are slow and flaky. Model it instead: the primary numbers each commit with a log sequence number (LSN) and schedules its delivery to each replica after a delay the test chooses, and a scheduler runs deliveries only when the test advances time. A careful replica applies entries strictly in LSN order, holding back any that arrive early, exactly like the reorder buffer in The Missing Dispatch.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A deterministic replication model: time moves only when the test advances it."""
import heapq
from collections.abc import Callable
from dataclasses import dataclass, field


class Scheduler:
    def __init__(self) -> None:
        self.now = 0.0
        self._queue: list[tuple[float, int, Callable[[], None]]] = []
        self._seq = 0

    def call_at(self, when: float, action: Callable[[], None]) -> None:
        heapq.heappush(self._queue, (when, self._seq, action))   # seq breaks ties in call order
        self._seq += 1

    def run_until(self, when: float) -> None:
        while self._queue and self._queue[0][0] <= when:
            at, _, action = heapq.heappop(self._queue)
            self.now = at
            action()
        self.now = max(self.now, when)

    def next_event(self) -> float | None:
        return self._queue[0][0] if self._queue else None


@dataclass
class Entry:
    lsn: int                 # log sequence number: the primary's commit order
    key: str
    value: str
    committed_at: float


@dataclass
class Replica:
    name: str
    in_order: bool = True    # False models a replica that applies whatever arrives
    applied_lsn: int = 0
    data: dict[str, str] = field(default_factory=dict)
    waiting: dict[int, Entry] = field(default_factory=dict)

    def receive(self, entry: Entry) -> None:
        if not self.in_order:
            self.data[entry.key] = entry.value
            self.applied_lsn = max(self.applied_lsn, entry.lsn)
            return
        self.waiting[entry.lsn] = entry
        while self.applied_lsn + 1 in self.waiting:       # apply only the next LSN in order
            nxt = self.waiting.pop(self.applied_lsn + 1)
            self.data[nxt.key] = nxt.value
            self.applied_lsn = nxt.lsn


class Primary:
    def __init__(self, scheduler: Scheduler, replicas: list[Replica],
                 delay: Callable[[Replica, int], float]) -> None:
        self.scheduler, self.replicas, self.delay = scheduler, replicas, delay
        self.lsn = 0
        self.data: dict[str, str] = {}
        self.log: list[Entry] = []

    def write(self, key: str, value: str) -> int:
        self.lsn += 1
        entry = Entry(self.lsn, key, value, self.scheduler.now)
        self.data[key] = value
        self.log.append(entry)
        for replica in self.replicas:
            arrive = self.scheduler.now + self.delay(replica, entry.lsn)
            self.scheduler.call_at(arrive, lambda r=replica, e=entry: r.receive(e))
        return entry.lsn`,
      explanation:
        "Nothing here sleeps. Scheduler.run_until(t) runs every delivery due by t, in time order. Replica.receive applies the next LSN and anything waiting behind it; in_order=False models a replica that applies whatever arrives.",
    },
    {
      type: "code",
      language: "python",
      code: `from sim import Primary, Replica, Scheduler


def radio_atlas(delays: dict[int, float], in_order: bool = True):
    scheduler = Scheduler()
    replica = Replica("analytics", in_order=in_order)
    primary = Primary(scheduler, [replica], lambda _replica, lsn: delays.get(lsn, 0.0))
    return scheduler, primary, replica


def test_stale_existing_value_then_delayed_application():
    scheduler, primary, replica = radio_atlas({1: 0.0, 2: 0.080})
    primary.write("obs-17", "kp 4.3")
    scheduler.run_until(0.0)
    primary.write("obs-17", "kp 5.0")              # 12:00:00.000 the observation is revised
    scheduler.run_until(0.050)                     # 12:00:00.050 analytics query
    assert replica.data["obs-17"] == "kp 4.3"      # an old value, not an error
    scheduler.run_until(0.080)
    assert replica.data["obs-17"] == "kp 5.0"      # 12:00:00.080 the replica applies it


def test_missing_new_value():
    scheduler, primary, replica = radio_atlas({1: 0.080})
    primary.write("obs-18", "kp 6.1")
    scheduler.run_until(0.050)
    assert "obs-18" not in replica.data            # "not found" may only mean "not yet"


def test_out_of_order_delivery_overwrites_a_newer_value():
    delays = {1: 0.0, 2: 0.090, 3: 0.030}         # the correction overtakes the revision
    naive = radio_atlas(delays, in_order=False)
    careful = radio_atlas(delays)
    for scheduler, primary, _ in (naive, careful):
        primary.write("obs-17", "kp 4.3")
        primary.write("obs-17", "kp 5.0")          # LSN 2
        primary.write("obs-17", "kp 5.2")          # LSN 3, a correction
        scheduler.run_until(0.050)
    assert naive[2].data["obs-17"] == "kp 5.2"
    assert careful[2].data["obs-17"] == "kp 4.3"   # LSN 3 waits for LSN 2
    for scheduler, _, _ in (naive, careful):
        scheduler.run_until(0.100)
    assert naive[2].data["obs-17"] == "kp 5.0"     # the late LSN 2 wins: wrong forever
    assert careful[2].data["obs-17"] == "kp 5.2"`,
      explanation:
        "Four behaviours from one model: an existing key serves its old value, a new key is simply absent (not found may mean not yet), the update lands at its delivery time, and a correction that overtakes the revision is held back. The careless replica ends on LSN 2's value forever.",
    },
    {
      type: "text",
      content:
        "2. Eventual consistency, and what clients notice. Eventual consistency promises that replicas converge if writes stop and delivery succeeds. It promises nothing about any single read. Clients notice two things first. Read-your-writes: after I write, I see my write (Word Travels Slow routes those reads or waits for the writer's position). Monotonic reads: once I've seen a value, I never see an older one. A dashboard that refreshes against a pool of replicas breaks monotonic reads whenever two refreshes hit replicas at different positions.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass

from sim import Primary, Replica, Scheduler


class StaleReadError(Exception):
    """No copy reached the required position within the wait budget."""


@dataclass
class Session:
    seen_lsn: int = 0          # the newest position this client has written or read


def write(primary: Primary, session: Session, key: str, value: str) -> int:
    lsn = primary.write(key, value)
    session.seen_lsn = max(session.seen_lsn, lsn)
    return lsn


def read_at_least(scheduler: Scheduler, replica: Replica, key: str,
                  min_lsn: int, timeout: float) -> str | None:
    """Version barrier with bounded waiting: never answer from behind min_lsn."""
    deadline = scheduler.now + timeout
    while replica.applied_lsn < min_lsn:
        nxt = scheduler.next_event()
        if nxt is None or nxt > deadline:
            scheduler.run_until(deadline)
            raise StaleReadError(f"{replica.name} at {replica.applied_lsn}, needed {min_lsn}")
        scheduler.run_until(nxt)
    return replica.data.get(key)


def session_read(scheduler: Scheduler, primary: Primary, replica: Replica,
                 session: Session, key: str, timeout: float) -> str | None:
    try:
        value = read_at_least(scheduler, replica, key, session.seen_lsn, timeout)
        session.seen_lsn = max(session.seen_lsn, replica.applied_lsn)
    except StaleReadError:
        value = primary.data.get(key)              # fallback: the primary is never behind
        session.seen_lsn = max(session.seen_lsn, primary.lsn)
    return value`,
      explanation:
        "A Session remembers the newest LSN the client has written or read. read_at_least is a version barrier: it answers only from a replica that has applied min_lsn, waiting by advancing the scheduler, and raises StaleReadError at the deadline instead of answering from behind.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

from reads import Session, StaleReadError, read_at_least, session_read
from sim import Primary, Replica, Scheduler


def two_replicas():
    scheduler = Scheduler()
    fast, slow = Replica("fast"), Replica("slow")
    lag = {"fast": 0.010, "slow": 0.500}
    primary = Primary(scheduler, [fast, slow], lambda replica, _lsn: lag[replica.name])
    primary.write("obs-17", "kp 4.3")
    scheduler.run_until(1.0)                       # both replicas have LSN 1
    primary.write("obs-17", "kp 5.0")
    scheduler.run_until(1.020)                     # fast has LSN 2, slow does not
    return scheduler, primary, fast, slow


def test_reading_any_replica_can_go_back_in_time():
    _, _, fast, slow = two_replicas()
    assert fast.data["obs-17"] == "kp 5.0"         # the dashboard's first refresh
    assert slow.data["obs-17"] == "kp 4.3"         # the next refresh hits the slow replica


def test_a_session_position_keeps_reads_monotonic():
    scheduler, primary, fast, slow = two_replicas()
    session = Session()
    assert session_read(scheduler, primary, fast, session, "obs-17", timeout=0.0) == "kp 5.0"
    assert session.seen_lsn == 2
    # The slow replica is behind the session: wait up to 100 ms, then use the primary.
    assert session_read(scheduler, primary, slow, session, "obs-17", timeout=0.100) == "kp 5.0"


def test_bounded_wait_succeeds_when_the_replica_catches_up_in_time():
    scheduler, _, _, slow = two_replicas()
    assert read_at_least(scheduler, slow, "obs-17", min_lsn=2, timeout=1.0) == "kp 5.0"
    assert scheduler.now == pytest.approx(1.500)   # it waited only as long as needed


def test_bounded_wait_gives_up_at_the_deadline():
    scheduler, _, _, slow = two_replicas()
    with pytest.raises(StaleReadError):
        read_at_least(scheduler, slow, "obs-17", min_lsn=2, timeout=0.100)
    assert scheduler.now == pytest.approx(1.120)   # no later than the budget`,
      explanation:
        "The fast replica has LSN 2 and the slow one doesn't. Without a session the second refresh goes back in time. With one, the slow replica is asked for LSN 2 or newer; it can't get there within 100 ms, so the read falls back to the primary. The last two tests pin the wait to the moment the replica catches up, and to the deadline when it doesn't.",
    },
    {
      type: "text",
      content:
        "3. Primary routing, barriers, and bounded waiting. Three tools, three costs. Routing reads to the primary is always fresh but puts load on one machine. Routing for a fixed window after a write (say five seconds) is cheap and usually works, but it assumes lag stays under the window, and lag is unbounded: a replica that falls eight seconds behind breaks it silently. A version barrier compares positions instead of guessing at time, so it holds however long the lag; its cost is the wait, which must be bounded, with a fallback chosen in advance: the primary, an error, or an explicitly stale answer labelled as such.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

from reads import Session, StaleReadError, session_read, write
from sim import Primary, Replica, Scheduler


def setup(lag: float):
    scheduler = Scheduler()
    replica = Replica("replica")
    primary = Primary(scheduler, [replica], lambda _r, _lsn: lag)
    return scheduler, primary, replica


def read_primary_for_a_while(primary, replica, written_at, now, key, window=5.0):
    """Fixed-duration routing: read the primary for \`window\` seconds after a write."""
    source = primary.data if now - written_at < window else replica.data
    return source.get(key)


def test_fixed_window_routing_works_while_lag_stays_inside_the_window():
    scheduler, primary, replica = setup(lag=2.0)
    primary.write("obs-17", "kp 5.0")
    scheduler.run_until(6.0)
    assert read_primary_for_a_while(primary, replica, 0.0, 6.0, "obs-17") == "kp 5.0"


def test_fixed_window_routing_is_a_mitigation_not_a_guarantee():
    scheduler, primary, replica = setup(lag=8.0)   # a replica falls 8 s behind
    primary.write("obs-17", "kp 5.0")
    scheduler.run_until(6.0)
    assert read_primary_for_a_while(primary, replica, 0.0, 6.0, "obs-17") is None   # own write: gone


def test_a_version_barrier_holds_however_long_the_lag():
    scheduler, primary, replica = setup(lag=8.0)
    session = Session()
    write(primary, session, "obs-17", "kp 5.0")
    scheduler.run_until(6.0)
    assert session_read(scheduler, primary, replica, session, "obs-17", timeout=0.5) == "kp 5.0"


def staleness(primary: Primary, replica: Replica, now: float) -> float:
    """How long the oldest entry this replica hasn't applied has been committed."""
    behind = [entry for entry in primary.log if entry.lsn > replica.applied_lsn]
    return now - behind[0].committed_at if behind else 0.0


def dashboard_read(scheduler, primary, replica, key, max_staleness=2.0):
    """The dashboard accepts data up to 2 s old, and says so when it can't have it."""
    if staleness(primary, replica, scheduler.now) > max_staleness:
        raise StaleReadError("replica is more than 2 s behind")
    return replica.data.get(key)


def test_a_freshness_policy_fails_loudly_instead_of_serving_old_data():
    scheduler, primary, replica = setup(lag=3.0)
    primary.write("obs-17", "kp 4.3")
    scheduler.run_until(1.5)
    assert dashboard_read(scheduler, primary, replica, "obs-17") is None   # 1.5 s behind: allowed
    scheduler.run_until(2.5)
    with pytest.raises(StaleReadError):
        dashboard_read(scheduler, primary, replica, "obs-17")              # 2.5 s: refused
    scheduler.run_until(3.0)
    assert dashboard_read(scheduler, primary, replica, "obs-17") == "kp 4.3"`,
      explanation:
        "The fixed window works with 2 s of lag and fails with 8 s, returning nothing for the client's own write. The barrier, given the session's LSN, holds either way. The last test is a freshness policy: the dashboard accepts data up to 2 s old, and when the replica is further behind it raises instead of quietly serving an old chart.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "A fixed-duration primary window is a mitigation, not a guarantee. Use it where an occasional stale read is acceptable, and measure lag against the window so you know when it isn't.",
    },
    {
      type: "text",
      content:
        "4. Freshness policies belong to the application. 'How stale is acceptable?' has a different answer per use: a billing page needs read-your-writes, an operations dashboard can accept seconds, a monthly report can accept hours. Write the policy down per read path, measure staleness the way the policy states it (here: how long the oldest unapplied commit has been waiting), and test both sides of the boundary, including what the user sees when no copy is fresh enough.",
    },
    {
      type: "text",
      content:
        "25-MINUTE LAB: Deliver the Missing Update, stage 2 of the replicated store, a graded challenge in the Proving Grounds. Build LaggingStore on the supplied deterministic scheduler: commit on the primary, deliver to each replica after its delay, apply strictly in LSN order, and read behind a version barrier that waits event by event and never past its deadline. Hidden tests replay a hundred and fifty random schedules against a model.",
    },
    {
      type: "text",
      content:
        "5. Debrief. Lag produces stale values, missing values, late application and reordering, and a deterministic model reproduces each on demand. Eventual consistency says nothing about a single read; sessions and barriers do, by comparing positions instead of trusting time. Bound every wait, decide the fallback ahead of time, and make freshness a stated, tested policy per read path. The next lesson asks what 'correct' means across many clients at once.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Users see a value flicker back to an older one after refreshing a dashboard. What's happening, and how do you fix it? Successive reads are landing on replicas at different replication positions, which breaks monotonic reads. Give the client a session position (the newest LSN it has seen), and serve each read only from a replica at or past it, waiting a bounded time and falling back to the primary or a fresher replica. Sticky routing to one replica also helps until that replica fails over. Follow-up: why not just read from the primary for a few seconds after each write? It assumes lag stays under the window; when it doesn't, the bug returns silently.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Compare positions, not clocks. A replica is fresh enough when it has applied what the reader needs, and every wait for that has a bound and a planned fallback.",
    },
  ],
  simulationId: "sim-late-dispatch",
  quizId: "quiz-late-dispatch",
  tags: ["replication-lag", "read-consistency", "monotonic-reads", "version-barriers", "distributed-systems"],
  published: true,
  version: 1,
});
