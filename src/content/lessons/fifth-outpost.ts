import { LessonSchema } from "../../schemas/lesson";

/** Issue 324: the consistent-hashing section of Redundancy Is Not Resilience, expanded into its own lesson. */
export const fifthOutpostLesson = LessonSchema.parse({
  id: "lesson-fifth-outpost",
  slug: "fifth-outpost",
  title: "The Fifth Outpost: Consistent Hashing and Data Placement",
  summary:
    "The Radio Atlas grows from four storage nodes to five. Place keys on a consistent-hash ring with exact rules for matches, wraparound and collisions, reproduce the 10,000-key movement experiment, and prove placement with invariants instead of examples.",
  category: "distributed-systems",
  difficulty: "advanced",
  codingChallengeId: "challenge-place-the-keys",
  estimatedMinutes: 30,
  learningObjectives: [
    "Distinguish partitioning from replication, and explain why modulo placement moves most keys when the node count changes.",
    "Define ring ownership exactly: deterministic positions, the first point at or after a key, wraparound, and one owner for a collision.",
    "Measure key movement and balance with and without virtual nodes, and reproduce the 10,000-key experiment.",
    "Separate a change of logical ownership from physical data migration and from a node that is only temporarily down.",
    "Test placement with invariants: determinism, keys move only to a newcomer, only away from a departed node, and bounded imbalance.",
  ],
  prerequisites: [
    "Copies Have Obligations: Quorum Reads and Writes",
    "Find the Counterexample: Property-Based Testing",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Radio Atlas stores observations on four nodes and is about to add a fifth. Partitioning decides which node owns each key; replication, from Copies Have Obligations, decides how many copies that owner keeps. This lesson is about the first question: how to place keys so that growing the cluster moves as little data as possible, and how to prove the placement rules hold for every key, not just the ones a test happened to pick.",
    },
    {
      type: "text",
      content:
        "1. Placement on a ring. Modulo placement, hash(key) % nodes, sends almost every key somewhere new when the node count changes. A consistent-hash ring maps nodes and keys to positions on the same circle of 64-bit numbers. A key belongs to the first node point at or after its own position, clockwise. Three rules make that exact. Positions must be deterministic across processes, so the ring uses SHA-256, never Python's hash(), whose string results change with PYTHONHASHSEED. A key that lands exactly on a point belongs to that point (bisect_left, not bisect_right). And a key past the highest point wraps around to the lowest. Two nodes can, rarely, hash to the same position; sorting points by (position, name) gives that position one documented owner.",
    },
    {
      type: "code",
      language: "python",
      code: `import bisect
import hashlib


def position(label: str) -> int:
    # Not hash(): str hashes are randomized per process (PYTHONHASHSEED).
    return int.from_bytes(hashlib.sha256(label.encode()).digest()[:8], "big")


class HashRing:
    def __init__(self, nodes: list[str], vnodes: int = 100, place=position):
        if not nodes or len(set(nodes)) != len(nodes):
            raise ValueError("nodes must be non-empty and unique")
        if type(vnodes) is not int or vnodes < 1:
            raise ValueError("vnodes must be an int of at least 1")
        self.place = place
        # Equal positions sort by node name, so a collision has one documented owner.
        self.ring = sorted((place(f"{node}#{i}"), node) for node in nodes for i in range(vnodes))
        self.points = [p for p, _ in self.ring]

    def owner(self, key: str) -> str:
        # First point at or after the key's position (an exact match owns it),
        # wrapping from the top of the ring back to the lowest point.
        index = bisect.bisect_left(self.points, self.place(key))
        return self.ring[index % len(self.ring)][1]`,
      explanation:
        "The ring is a sorted list of (position, node) points. bisect_left finds the first point at or after the key, and the modulo wraps an index past the end back to zero. Configuration is validated up front: no nodes, duplicate names or a vnodes count below one is a configuration error, not a quiet empty ring.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest
from ring import HashRing


def table(**points):
    return lambda label: points[label.replace("#", "_").replace("-", "_")]


def test_exact_match_and_wraparound():
    place = table(a_0=100, b_0=200, c_0=300, k_on_a=100, k_mid=150, k_top=301)
    ring = HashRing(["a", "b", "c"], vnodes=1, place=place)
    assert ring.owner("k-on-a") == "a"            # exactly on a point: that point's node
    assert ring.owner("k-mid") == "b"             # otherwise the next point clockwise
    assert ring.owner("k-top") == "a"             # past the highest point: wrap around


def test_collision_has_one_owner():
    place = table(zed_0=100, amy_0=100, k=100)
    for order in (["zed", "amy"], ["amy", "zed"]):
        assert HashRing(order, vnodes=1, place=place).owner("k") == "amy"


def test_configuration_is_validated():
    for nodes, vnodes in (([], 10), (["a", "a"], 10), (["a"], 0), (["a"], True)):
        with pytest.raises(ValueError):
            HashRing(nodes, vnodes)`,
      explanation:
        "A test can't wait for SHA-256 to produce an exact match or a collision, so it injects a position table and builds them on purpose. Both node orders give the shared position to amy: the rule is deterministic, not an accident of insertion order.",
    },
    {
      type: "text",
      content:
        "2. The movement experiment. Ten thousand keys, four nodes, then five. On the ring, adding the fifth node moves 1,673 keys (16.7%, close to the ideal 1/5). Modulo placement moves 8,061 (80.6%). Ownership is decided by configuration alone: two servers with the same node list, in any order, agree on every key.",
    },
    {
      type: "code",
      language: "python",
      code: `from ring import HashRing, position

KEYS = [f"CALL{i:05d}" for i in range(10_000)]


def moved(before, after) -> int:
    return sum(before(key) != after(key) for key in KEYS)


def test_adding_a_node_moves_few_keys():
    four = HashRing(["n1", "n2", "n3", "n4"])
    five = HashRing(["n1", "n2", "n3", "n4", "n5"])

    ring_moves = moved(four.owner, five.owner)
    modulo_moves = moved(lambda k: f"n{position(k) % 4 + 1}",
                         lambda k: f"n{position(k) % 5 + 1}")
    print(f"ring {ring_moves}, modulo {modulo_moves}")

    assert ring_moves < 0.30 * len(KEYS)          # ideal is 1/5 = 20%
    assert modulo_moves > 0.70 * len(KEYS)        # modulo reshuffles about 80%


def test_same_configuration_same_assignment():
    a = HashRing(["n1", "n2", "n3"])
    b = HashRing(["n3", "n1", "n2"])              # order of configuration doesn't matter
    assert all(a.owner(k) == b.owner(k) for k in KEYS)`,
      explanation:
        "Measured with these keys and SHA-256 positions: 1,673 moves on the ring, 8,061 with modulo. The bounds leave room for a different key set while still failing a modulo implementation by a wide margin.",
    },
    {
      type: "text",
      content:
        "3. Invariants and balance. Examples check the keys you chose. Invariants check every key: when a node joins, a key either stays where it was or moves to the newcomer, never between old nodes; when a node leaves, only its keys move, and they spread over the survivors. Balance is a separate property. With one point per node, these keys split 758, 2,385, 3,230 and 3,627. With 100 virtual nodes each, the split is 2,394 to 2,632. Virtual nodes (or weights, for bigger machines) smooth the arcs; they don't change the movement guarantees.",
    },
    {
      type: "code",
      language: "python",
      code: `from ring import HashRing

KEYS = [f"CALL{i:05d}" for i in range(10_000)]
NODES = ["n1", "n2", "n3", "n4", "n5"]


def test_a_newcomer_only_takes_keys():
    four, five = HashRing(NODES[:4]), HashRing(NODES)
    for key in KEYS:
        assert five.owner(key) in {four.owner(key), "n5"}    # nothing moves between old nodes


def test_a_departure_only_gives_keys_away():
    five, four = HashRing(NODES), HashRing([n for n in NODES if n != "n3"])
    for key in KEYS:
        if five.owner(key) != "n3":
            assert four.owner(key) == five.owner(key)        # only n3's keys move
    assert len({four.owner(k) for k in KEYS if five.owner(k) == "n3"}) > 1


def test_virtual_nodes_balance_the_load():
    def spread(vnodes):
        ring = HashRing(NODES[:4], vnodes)
        counts = [sum(ring.owner(k) == n for k in KEYS) for n in NODES[:4]]
        return min(counts), max(counts)

    print("vnodes=1", spread(1), "vnodes=100", spread(100))
    low, high = spread(100)
    assert high - low < 0.15 * len(KEYS) / 4
    low, high = spread(1)
    assert high - low > 0.5 * len(KEYS) / 4`,
      explanation:
        "The first two tests are the guarantees that make consistent hashing worth using, checked over all 10,000 keys. The third measures spread with 1 and 100 virtual nodes, so a change that quietly drops virtual nodes fails a test instead of a capacity plan.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Ownership is not data. The ring says which node should own a key; moving the bytes there is a migration with its own failure modes (copy, verify, switch reads, then delete), covered in Test the Assumptions. A node that is down for a minute still owns its keys: requests go to the next nodes on its preference list until it returns, and the ring doesn't change. Rebuilding the ring for every blip would turn a short outage into two migrations.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: Place the Keys, a graded challenge in the Proving Grounds. Build HashRing with validation, exact-match and wraparound ownership, one owner for collisions, preference lists of distinct nodes for replica placement, and membership changes that return a new ring. Hidden tests inject position tables for the edge cases and check the movement and balance invariants over 10,000 keys.",
    },
    {
      type: "text",
      content:
        "4. Debrief. A placement scheme is a set of rules, and each rule deserves a test that would fail if it were broken: deterministic positions, inclusive matches, wraparound, collision order, validation. The ring's promise is about movement, so test movement as an invariant over many keys. Then keep three events apart: a membership change (the ring changes), a migration (data moves to match it), and an outage (neither happens). The next lesson asks what happens to the copies on those nodes when one falls behind.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Why use consistent hashing instead of hash(key) % N? Changing N under modulo reassigns most keys, here 80.6% when going from four nodes to five, so every resize is a near-total reshuffle. On a ring, a new node takes only the keys between its points and their predecessors, about 1/N. Follow-up: does consistent hashing balance load? Not on its own: with one point per node, arcs vary by a factor of four here. Virtual nodes or weights fix balance, and hot keys need different tools entirely (Test the Assumptions).",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A partitioner is a promise about every key. Write the rules down, then test them as invariants over thousands of keys, including the exact match and the wraparound.",
    },
  ],
  simulationId: "sim-fifth-outpost",
  quizId: "quiz-fifth-outpost",
  tags: ["partitioning", "consistent-hashing", "virtual-nodes", "invariants", "distributed-systems"],
  published: true,
  version: 1,
});
