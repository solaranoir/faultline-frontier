import { LessonSchema } from "../../schemas/lesson";

/** Redundancy Is Not Resilience (issue 324 keeps this lesson's IDs): the cumulative replication-recovery lesson. */
export const dataDistributionAndRepairLesson = LessonSchema.parse({
  id: "lesson-data-distribution-and-repair-01",
  slug: "data-distribution-and-repair",
  title: "Redundancy Is Not Resilience: Proving Replica Recovery",
  summary:
    "The original lab replicated three copies and passed its three tests. Finish it the obvious way and watch what those tests miss: writes nobody stored, deletes that come back, conflicts settled by string order, and 'converged' with a replica down. Then specify a recovery contract and prove it.",
  category: "distributed-systems",
  difficulty: "advanced",
  codingChallengeId: "challenge-recover-the-replicas",
  estimatedMinutes: 35,
  learningObjectives: [
    "Specify a replication recovery contract: availability, write acceptance, version allocation, repair counts, conflicts and convergence.",
    "Explain why a replication demo that passes its tests doesn't prove recovery, and name the failures it misses.",
    "Test healthy replication, outages, refused writes, reconnection, stale and missing repair, repeated cycles, conflicts, tombstones and idempotence.",
    "Extend repair to survive interruption and a membership change, and say which assumptions that depends on.",
  ],
  prerequisites: [
    "The Missing Dispatches: Anti-Entropy, Replica Divergence, and Repair",
    "Copies Have Obligations: Quorum Reads and Writes",
    "The Fifth Outpost: Consistent Hashing and Data Placement",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Five lessons covered placement, repair, partial answers, resources and derived state. This one asks the question that made them necessary: after an outage, can the cluster prove it recovered? The original version of this lesson ended with a lab, three replicas and three tests: healthy replication converges, an outage doesn't stop writes, and repair fixes stale records. All three pass on an implementation that loses deletes and picks conflict winners by alphabetical order.",
    },
    {
      type: "text",
      content:
        "1. A demo is not a proof. Finish the original lab the obvious way. A global version counter, writes to whichever replicas are up, delete by removing the key, repair by taking max() of (version, value) tuples, and converged() comparing the replicas that are up. The original three tests pass.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass, field


@dataclass
class Replica:
    name: str
    up: bool = True
    data: dict[str, tuple[int, str]] = field(default_factory=dict)


class NaiveCluster:
    """The original lab, finished the obvious way. It replicates; it doesn't prove recovery."""

    def __init__(self, names):
        self.replicas = [Replica(n) for n in names]
        self.version = 0

    def write(self, key, value):
        self.version += 1
        up = [r for r in self.replicas if r.up]
        for r in up:
            r.data[key] = (self.version, value)
        return len(up)                                # no acceptance policy: 0 acks is "fine"

    def delete(self, key):
        for r in self.replicas:
            if r.up:
                r.data.pop(key, None)                 # forgetting, not recording, the delete

    def anti_entropy(self):
        repairs = 0
        up = [r for r in self.replicas if r.up]
        for key in {k for r in up for k in r.data}:
            newest = max(r.data[key] for r in up if key in r.data)   # tuples: the value breaks ties
            for r in up:
                if r.data.get(key) != newest:
                    r.data[key] = newest
                    repairs += 1
        return repairs

    def converged(self):
        up = [r for r in self.replicas if r.up]       # a down replica doesn't count
        return all(r.data == up[0].data for r in up)`,
      explanation:
        "Each shortcut is one line: no acceptance check in write, pop in delete, tuple max in anti_entropy, and only the replicas that are up in converged.",
    },
    {
      type: "code",
      language: "python",
      code: `from naive import NaiveCluster


def test_healthy_replication_converges():
    cluster = NaiveCluster(["a", "b", "c"])
    assert cluster.write("obs-17", "kp 4.3") == 3
    assert cluster.converged()


def test_outage_does_not_stop_writes():
    cluster = NaiveCluster(["a", "b", "c"])
    cluster.replicas[2].up = False
    assert cluster.write("obs-17", "kp 5.0") == 2


def test_recovery_repairs_stale_records():
    cluster = NaiveCluster(["a", "b", "c"])
    cluster.write("obs-17", "kp 4.3")
    cluster.replicas[2].up = False
    cluster.write("obs-17", "kp 5.0")
    cluster.replicas[2].up = True
    assert cluster.anti_entropy() == 1
    assert cluster.converged()`,
      explanation:
        "The original lab's three tests, filled in. Every one passes.",
    },
    {
      type: "code",
      language: "python",
      code: `from naive import NaiveCluster


def test_a_write_with_every_replica_down_is_accepted():
    cluster = NaiveCluster(["a", "b", "c"])
    for r in cluster.replicas:
        r.up = False
    assert cluster.write("obs-17", "kp 4.3") == 0     # nobody stored it; nobody objected


def test_a_delete_comes_back_after_recovery():
    cluster = NaiveCluster(["a", "b", "c"])
    cluster.write("obs-17", "kp 4.3")
    cluster.replicas[2].up = False
    cluster.delete("obs-17")
    cluster.replicas[2].up = True
    cluster.anti_entropy()
    assert all(r.data["obs-17"] == (1, "kp 4.3") for r in cluster.replicas)   # resurrected


def test_a_conflict_is_settled_by_string_order():
    cluster = NaiveCluster(["a", "b"])
    cluster.replicas[0].data["obs-9"] = (4, "kp 10.0")
    cluster.replicas[1].data["obs-9"] = (4, "kp 2.0")
    cluster.anti_entropy()
    assert cluster.replicas[0].data["obs-9"] == (4, "kp 2.0")   # "2" > "1": kp 10.0 is lost


def test_converged_while_a_replica_is_down():
    cluster = NaiveCluster(["a", "b", "c"])
    cluster.replicas[2].up = False
    cluster.write("obs-17", "kp 5.0")
    assert cluster.converged()                        # c holds nothing, and it still says yes`,
      explanation:
        "Four failures the demo tests never looked for. A write with every replica down returns 0 acknowledgments and no error. A delete during an outage is undone by repair. A same-version conflict is settled because '2' sorts after '1', losing kp 10.0. And converged() says yes while replica c is down and empty.",
    },
    {
      type: "text",
      content:
        "2. The recovery contract. Proving recovery starts with writing down what recovery means, clause by clause. Availability: a replica is up or down, and a down replica applies nothing, answers nothing and is left alone by repair; coming back up repairs nothing by itself. Write acceptance: the coordinator knows who is up, and a write needs at least W of them; otherwise it's refused before anything is applied, so no partial copies exist (unlike Copies Have Obligations, where replicas could fail mid-write). Versions: one coordinator numbers each key's writes, and a refused write uses no version. Deletes: tombstones, from The Missing Dispatches. Repair: among the replicas that are up, the newest version wins, absent copies count as missing and older ones as stale, and two different records under the newest version are a reported conflict. Convergence: every replica up and every replica identical. Each clause becomes at least one test.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Convergence has to include availability. 'All the replicas I can see agree' is true of a cluster with one replica up. A recovery test that only checks the replicas that are up can pass in the middle of an outage.",
    },
    {
      type: "text",
      content:
        "25-MINUTE LAB: Recover the Replicas, a required graded challenge in the Proving Grounds. Implement Cluster to the contract above: write and delete with acceptance and per-key versions, fail and recover, read, anti_entropy with a report of missing, stale and conflicting records, and converged. The tests cover healthy replication, temporary outages, too few replicas, reconnection, stale and missing repair, five recovery cycles, conflicts and their resolution by a later write, tombstones, untouched down replicas and 150 random histories checked against a model.",
    },
    {
      type: "text",
      content:
        "3. Optional extension: interrupted repair and a new member (ungraded). Two events the contract leaves out. A repair pass can stop halfway, when the process is killed or a time budget runs out, and a new replica can join with nothing. Both are safe under one condition: every copy is whole, so after any prefix of a repair each record is either old or new, never half of each. Then resuming is just running repair again, and a new member is a replica on which every record is missing. Run it locally; it works on plain dictionaries, so it fits beside any cluster design.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Optional extension: repair that can be interrupted, and a replica that joins later.

Replicas are plain dicts of key -> (version, value) here, so this works beside any
cluster design. Assumes no conflicts (stage 2 of the lab handles those).
"""


def plan(replicas: dict[str, dict]) -> list[tuple[str, str]]:
    """Every (replica, key) copy that repair would write, in a stable order."""
    keys = sorted({k for data in replicas.values() for k in data})
    work = []
    for key in keys:
        newest = max(data[key][0] for data in replicas.values() if key in data)
        for name in sorted(replicas):
            current = replicas[name].get(key)
            if current is None or current[0] < newest:
                work.append((name, key))
    return work


def repair_step(replicas: dict[str, dict], budget: int) -> int:
    """Write at most budget copies, each one whole; return how many are still to do."""
    work = plan(replicas)
    for name, key in work[:budget]:
        newest = max((data[key] for data in replicas.values() if key in data), key=lambda r: r[0])
        replicas[name][key] = newest
    return len(work) - min(budget, len(work))`,
      explanation:
        "plan lists every copy repair would write, in a stable order. repair_step writes at most budget of them and returns how many remain. Nothing is remembered between passes: the plan is recomputed from the replicas, so a crash between passes loses nothing.",
    },
    {
      type: "code",
      language: "python",
      code: `from extension import plan, repair_step


def cluster():
    a = {f"obs-{i}": (2, "new") for i in range(10)}
    return {"a": a, "b": {f"obs-{i}": (1, "old") for i in range(10)}, "c": dict(a)}


def test_an_interrupted_repair_resumes_and_finishes():
    replicas = cluster()
    remaining = repair_step(replicas, budget=4)        # then the process is stopped
    assert remaining == 6
    assert all(v in {(1, "old"), (2, "new")} for v in replicas["b"].values())   # no half-written record
    passes = 1
    while remaining:                                   # each pass resumes from the plan
        remaining = repair_step(replicas, budget=4)
        passes += 1
    assert passes == 3 and replicas["a"] == replicas["b"] == replicas["c"]
    assert plan(replicas) == []                        # resuming after the end does nothing


def test_a_new_member_starts_empty_and_is_filled_by_repair():
    replicas = cluster()
    repair_step(replicas, budget=100)
    replicas["d"] = {}                                 # membership change: d joins
    assert len(plan(replicas)) == 10                   # every record is missing on d
    assert repair_step(replicas, budget=100) == 0
    assert replicas["d"] == replicas["a"]`,
      explanation:
        "Stopped after 4 of 10 copies, replica b holds only whole records, and two more passes finish the job. A joining replica d needs exactly ten copies, one per record. Membership changes that also move ownership (The Fifth Outpost) need the migration steps from Rebuilding the Bridge on top of this.",
    },
    {
      type: "text",
      content:
        "4. Debrief. Redundancy gives you copies. Resilience is a set of behaviours you can state and test: writes accepted only when they can be stored, deletes that stay deleted, conflicts that are reported instead of guessed, repairs that can be counted and repeated, and a definition of converged that a down replica can't satisfy. The tests that prove it are the ones that would have failed on the demo.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: How would you test that a replicated store recovers from an outage? Script it. Take a replica down, write and delete while it's away, bring it back, run repair, and assert the exact repair counts and the final state of every replica, including the tombstones. Then repeat the cycle with different replicas, run repair twice to prove idempotence, inject a same-version conflict to prove it's reported rather than settled, and check that 'converged' is false while any replica is down. Follow-up: what does a demo test miss? Everything it didn't script: refused writes, resurrected deletes, conflicts and partial availability.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Redundancy is not resilience. Copies are only useful if divergence is detected, conflicts are resolved on purpose, deletes survive outages, and recovery is proven by tests that could fail.",
    },
  ],
  simulationId: "sim-data-distribution-and-repair-01",
  quizId: "quiz-data-distribution-and-repair-01",
  tags: ["replication", "recovery", "anti-entropy", "tombstones", "distributed-systems"],
  published: true,
  version: 2,
});
