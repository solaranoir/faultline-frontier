import { LessonSchema } from "../../schemas/lesson";

/** Issue 343: the hot-partitions section of Test the Assumptions, expanded into its own lesson. */
export const crowdedClaimLesson = LessonSchema.parse({
  id: "lesson-crowded-claim",
  slug: "crowded-claim",
  title: "The Crowded Claim: Hot Partitions, Workload Skew, and Key Salting",
  summary:
    "One transmitter produces 40% of the Radio Atlas's observations, and adding workers stops helping. Separate keys, partitions and workers, reproduce the seeded skew experiment with an analytical drain model, and salt the hot key without breaking retries, reads or ordering by accident.",
  category: "distributed-systems",
  difficulty: "advanced",
  codingChallengeId: "challenge-split-the-claim",
  estimatedMinutes: 30,
  learningObjectives: [
    "Distinguish keys, events, partitions, workers and processing capacity, and explain why hashing spreads keys but not traffic.",
    "Use an analytical drain-time model, say what it leaves out, and reproduce the seeded workload experiment.",
    "Explain the scaling ceiling: workers beyond the partition count sit idle, and more partitions can't split one key.",
    "Salt a hot key with stable, event-based routing, and account for salt collisions, read fan-out and lost per-key ordering.",
    "Test routing with invariants and make skew observable.",
  ],
  prerequisites: [
    "The Fifth Outpost: Consistent Hashing and Data Placement",
    "Find the Counterexample: Property-Based Testing",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Radio Atlas partitions ingestion by transmitter callsign, and The Fifth Outpost made placement fair: every key gets an even share of the ring. Then one contest station, KK7QEA, starts producing 40% of all observations. Its partition backs up, the team doubles the consumers, and nothing improves. Consistent hashing spreads keys, not traffic: every event for KK7QEA has the same key, so it lands in the same partition however fair the ring is.",
    },
    {
      type: "text",
      content:
        "1. Keys, partitions, workers. Five things are easy to blur. A key is what an event is partitioned by (the callsign). An event is one observation. A partition is an ordered log that holds the events for many keys. A worker consumes partitions, and each partition is consumed by one worker at a time, which is what preserves per-key order. Capacity is how fast a worker drains what it owns. The drain-time function below is an analytical model, not a measurement: worker p % workers owns partition p, each worker drains its events at 1,000 per second, and nothing else costs anything. It ignores batching, network, rebalancing pauses and per-event variation, so use it to reason about ceilings and compare designs, then measure the real system.",
    },
    {
      type: "code",
      language: "python",
      code: `import hashlib
import random
from collections import Counter

PARTITIONS = 8
HOT = "KK7QEA"


def point(text: str) -> int:
    return int.from_bytes(hashlib.sha256(text.encode()).digest()[:8], "big")


def synthetic_callsigns(n: int, seed: int = 7) -> list[str]:
    rng = random.Random(seed)  # the same skewed workload every run
    others = [f"K{i:04d}" for i in range(2_000)]
    return [
        HOT if rng.random() < 0.40 else rng.choice(others) for _ in range(n)
    ]


def drain_seconds(loads: Counter, workers: int, rate: int = 1_000) -> float:
    """An analytical model, not a measurement.

    Worker p % workers owns partition p, and each worker drains its
    partitions one event at a time at rate events per second,
    and nothing else (network, batching, rebalancing) costs anything."""
    per_worker = Counter()
    for partition, count in loads.items():
        per_worker[partition % workers] += count
    return max(per_worker.values()) / rate`,
      explanation:
        "The workload is synthetic but seeded, so every run produces the same 100,000 events. point() is SHA-256 based for the same reason as in The Fifth Outpost: Python's hash() changes between processes.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections import Counter

from workload import (
    HOT,
    PARTITIONS,
    drain_seconds,
    point,
    synthetic_callsigns,
)


def partition_loads(keys):
    return Counter(point(key) % PARTITIONS for key in keys)


def test_the_seeded_workload_is_what_the_lesson_says():
    keys = synthetic_callsigns(100_000)
    assert keys.count(HOT) == 40_260  # 40.3% of events, one key
    loads = partition_loads(keys)
    assert (
        loads[point(HOT) % PARTITIONS] == 47_985
    )  # its partition holds 48%
    assert min(loads.values()) == 6_624


def test_more_workers_stop_helping_at_the_hot_partition():
    loads = partition_loads(synthetic_callsigns(100_000))
    times = {w: drain_seconds(loads, w) for w in (1, 2, 4, 8, 16)}
    assert times == {1: 100.0, 2: 72.398, 4: 56.392, 8: 47.985, 16: 47.985}
    # 16 workers on 8 partitions: 8 sit idle, and one worker still owns
    # the hot partition


def test_more_partitions_do_not_split_one_key():
    keys = synthetic_callsigns(100_000)
    loads16 = Counter(point(key) % 16 for key in keys)
    assert (
        drain_seconds(loads16, 16) == 43.787
    )  # still bounded by KK7QEA's 40,260`,
      explanation:
        "These are the reproduced numbers. KK7QEA has 40,260 events, and its partition holds 47,985 of 100,000. Drain time falls from 100 s with one worker to 47.985 s with eight, then stays there with sixteen: eight workers sit idle, and one worker still owns the hot partition. Sixteen partitions don't help much either (43.787 s), because one key still can't be split.",
    },
    {
      type: "text",
      content:
        "2. Salting, and what it costs. Salting splits one hot key into several: KK7QEA#0 to KK7QEA#7. Three details decide whether that works. The salt must come from the event, not from arrival order: salting by position means a retried event gets a different salt, lands in a different partition, and slips past deduplication. Salts can collide: eight salted keys hash to only four of the eight partitions here, with four on partition 0, so the drain time falls to 28.449 s, not the ideal 12.5 s. And every reader now has to visit all eight salted keys (read fan-out), while events for KK7QEA are no longer in one ordered log.",
    },
    {
      type: "code",
      language: "python",
      code: `from workload import point

SALTS = {"KK7QEA": 8}


def salted_key(key: str, event_id: str) -> str:
    # The salt comes from the event, so a retry lands on the same partition.
    salts = SALTS.get(key)
    return key if salts is None else f"{key}#{point(event_id) % salts}"


def partition(key: str, event_id: str, partitions: int = 8) -> int:
    return point(salted_key(key, event_id)) % partitions


def read_keys(key: str) -> list[str]:
    salts = SALTS.get(key)
    return [key] if salts is None else [f"{key}#{i}" for i in range(salts)]`,
      explanation:
        "Only configured hot keys are salted, and the salt is point(event_id) % salts: the same event always routes the same way. read_keys lists everything a reader must visit.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections import Counter

from routing import partition, read_keys, salted_key
from workload import HOT, drain_seconds, point, synthetic_callsigns


def test_salting_cuts_the_drain_time_but_not_eightfold():
    keys = synthetic_callsigns(100_000)
    loads = Counter(
        partition(key, f"evt-{i}") for i, key in enumerate(keys)
    )
    assert (
        drain_seconds(loads, 8) == 28.449
    )  # from 47.985 s; the ideal is 12.5 s


def test_salts_collide():
    partitions = sorted({point(k) % 8 for k in read_keys(HOT)})
    assert partitions == [0, 1, 2, 6]  # eight salts, four partitions
    assert Counter(point(k) % 8 for k in read_keys(HOT))[0] == 4


def test_salting_by_arrival_order_breaks_retries():
    def by_arrival(key, position):
        return f"{key}#{position % 8}"

    first_try, retry = (
        by_arrival(HOT, 17),
        by_arrival(HOT, 18),
    )  # same event, delivered again
    assert first_try != retry  # lands somewhere else: dedupe misses it
    assert salted_key(HOT, "evt-17") == salted_key(HOT, "evt-17")


def test_a_reader_must_visit_every_salt():
    assert read_keys(HOT) == [f"{HOT}#{i}" for i in range(8)]
    assert read_keys("K0001") == ["K0001"]`,
      explanation:
        "The measured drain time is 28.449 s, the salt collisions show up as [0, 1, 2, 6], and two deliveries of the same event, salted by arrival order, land on different keys.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Salting gives up per-key ordering. KK7QEA#3 and KK7QEA#5 are consumed independently, which is fine for independent observations and wrong for events that must apply in order, such as a sequence of state changes. Alternatives, depending on the workload: a different partition key altogether, a dedicated partition and worker for the heavy key, pre-aggregating at the edge, or admission control for that sender (The Overloaded Outpost and The Noisy Neighbor come back to this).",
    },
    {
      type: "text",
      content:
        "3. Invariants and observability. Example tests check one key. Routing deserves invariants: no event is lost or duplicated, ordinary keys route exactly as before, and every hot event lands somewhere a reader will look. Skew should be visible before it is an incident: per-partition event counts and consumer lag, the busiest partition against the mean, and the top keys by volume. The hot partition here is 3.81 times the mean; after salting it is 2.29.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections import Counter

from routing import partition, read_keys
from workload import HOT, point, synthetic_callsigns

KEYS = synthetic_callsigns(20_000, seed=11)


def test_no_event_is_lost_or_duplicated():
    loads = Counter(
        partition(key, f"evt-{i}") for i, key in enumerate(KEYS)
    )
    assert sum(loads.values()) == len(KEYS)


def test_only_the_hot_key_moves():
    for i, key in enumerate(KEYS):
        if key != HOT:
            assert partition(key, f"evt-{i}") == point(key) % 8


def test_every_hot_event_is_findable_by_a_reader():
    reachable = {point(k) % 8 for k in read_keys(HOT)}
    assert all(
        partition(HOT, f"evt-{i}") in reachable
        for i, key in enumerate(KEYS)
        if key == HOT
    )


def test_skew_is_observable():
    plain = Counter(point(key) % 8 for key in KEYS)
    salted = Counter(
        partition(key, f"evt-{i}") for i, key in enumerate(KEYS)
    )

    def skew(loads):  # busiest partition / mean partition
        return max(loads.values()) / (sum(loads.values()) / len(loads))

    assert round(skew(plain), 2) == 3.81
    assert skew(salted) < 0.65 * skew(plain)`,
      explanation:
        "The invariants run over 20,000 events with a different seed, so they don't depend on the numbers above. The skew ratio is the kind of figure a dashboard should show per partition.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: Split the Claim, a graded challenge in the Proving Grounds. Implement the drain-time model, hot-key detection by share of traffic, and a Router that salts configured hot keys by event ID, lists the keys and distinct partitions a reader must visit, counts salt collisions and reports which keys still keep their order. Hidden tests reproduce the seeded experiment.",
    },
    {
      type: "text",
      content:
        "4. Debrief. A hot key is a traffic problem, not a placement problem, so more workers, more partitions and better hashing all leave the same ceiling. Name the model's assumptions before trusting its numbers. Salt deliberately, from the event, and pay for it knowingly: collisions, fan-out reads, and no per-key order. A Controlled Outcome for Every Message, next on the trail, picks up what happens when consumers rebalance and when a partition can't keep up at all.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Doubling consumers didn't reduce lag. Why? Each partition is consumed by one consumer at a time, so lag is bounded by the busiest partition. If one key carries a large share of traffic, its partition sets the floor, and consumers beyond the partition count sit idle. Fixes: change the partition key, salt the hot key (stable salts, fan-out reads, no per-key order), give it dedicated capacity, or shed or aggregate its load. Verify with per-partition lag and top-key metrics, not average throughput.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Hashing spreads keys, not traffic. Measure load per partition and per key, and treat any fix for a hot key as a trade: say what it costs in ordering and reads.",
    },
  ],
  simulationId: "sim-crowded-claim",
  quizId: "quiz-crowded-claim",
  tags: ["partitioning", "hot-keys", "workload-skew", "key-salting", "distributed-systems"],
  published: true,
  version: 1,
});
