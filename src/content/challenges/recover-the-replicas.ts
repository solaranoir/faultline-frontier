import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Redundancy Is Not Resilience: Proving Replica Recovery (issue 324): the required recovery lab. */
export const recoverTheReplicasChallenge = CodingChallengeSchema.parse({
  "id": "challenge-recover-the-replicas",
  "title": "Recover the Replicas: Prove the Cluster Recovered",
  "description": "Build a three-replica store to a written recovery contract: write acceptance, per-key versions, tombstones, outages, counted repairs, reported conflicts and a convergence test a down replica can't pass.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Recover the Replicas: a cumulative replication-recovery exercise (issue 324).\n\nSimulator contract, all in memory:\n- Availability: a replica is up or down. A down replica applies nothing, answers\n  nothing and is left alone by repair; recover() brings it back exactly as it was.\n- Acceptance: the coordinator knows who is up. A write needs at least w replicas\n  up; otherwise it is refused before anything is applied, and uses no version.\n  An accepted write is applied to, and acknowledged by, every replica that is up.\n- Versions: one coordinator numbers each key's writes 1, 2, 3, ... A delete is a\n  write of a tombstone (value None).\n- Repair: anti_entropy() compares the replicas that are up. For each key, the\n  newest version wins. A copy that is absent is \"missing\"; an older one is\n  \"stale\"; each copy written counts once. Two different records under the newest\n  version are a conflict: reported, never settled by looking at values.\n- Convergence: every replica is up and all hold identical data.\n\"\"\"\n\nfrom dataclasses import dataclass, field\n\n\nclass QuorumError(Exception):\n    \"\"\"Fewer replicas are up than the write quorum needs.\"\"\"\n\n\n@dataclass(frozen=True)\nclass Record:\n    version: int\n    value: str | None  # None marks a tombstone\n\n\n@dataclass\nclass Replica:\n    name: str\n    up: bool = True\n    data: dict[str, Record] = field(default_factory=dict)\n\n\n@dataclass\nclass RecoveryReport:\n    missing: int = 0\n    stale: int = 0\n    conflicts: list[str] = field(default_factory=list)  # sorted keys\n\n    @property\n    def repairs(self) -> int:\n        return self.missing + self.stale\n\n\nclass Cluster:\n    def __init__(self, names: list[str], w: int) -> None:\n        # TODO: validate (ValueError): names non-empty, unique, non-empty strings; w an int\n        # from 1 to len(names), not a bool. self.replicas = {name: Replica(name)}.\n        raise NotImplementedError\n\n    def write(self, key: str, value: str) -> tuple[int, int]:\n        # TODO: QuorumError (and nothing applied, no version used) if fewer than w are up;\n        # otherwise the key's next version on every replica that is up. Return (version, acks).\n        raise NotImplementedError\n\n    def delete(self, key: str) -> tuple[int, int]:\n        raise NotImplementedError  # TODO: a write of a tombstone\n\n    def fail(self, name: str) -> None:\n        raise NotImplementedError  # TODO: ValueError for an unknown name\n\n    def recover(self, name: str) -> None:\n        raise NotImplementedError  # TODO: back up, exactly as it was: no repair yet\n\n    def read(self, name: str, key: str) -> str | None:\n        raise NotImplementedError  # TODO: one replica's value; None if absent or deleted; QuorumError if down\n\n    def force(self, name: str, key: str, record: Record) -> None:\n        \"\"\"Supplied for tests: place a record directly, as a partitioned writer might have.\"\"\"\n        self.replicas[name].data[key] = record\n        # TODO: make sure later writes to key get a higher version than record.version.\n\n    def anti_entropy(self) -> RecoveryReport:\n        # TODO: repair the replicas that are up, as the contract above says.\n        raise NotImplementedError\n\n    def converged(self) -> bool:\n        raise NotImplementedError  # TODO\n",
  "instructions": "Implement Cluster(names, w) to the contract in the starter's docstring. Raise ValueError for names that aren't non-empty, unique, non-empty strings, or a w that isn't an int from 1 to the number of replicas (bool included). write(key, value) and delete(key) need at least w replicas up: otherwise raise QuorumError before applying anything or using a version. An accepted write takes the key's next version (1, 2, ...) and stores Record(version, value) on every replica that is up; delete stores a tombstone, Record(version, None). Both return (version, acks). fail(name) and recover(name) change availability only, and raise ValueError for an unknown name. read(name, key) returns one replica's value, None if absent or deleted, and raises QuorumError if the replica is down. force places a record directly for tests; later writes to that key must get a higher version. anti_entropy() repairs the replicas that are up: per key, the newest version wins; an absent copy counts as missing and an older one as stale; two different records under the newest version go into conflicts (sorted) and are left alone. converged() is true only when every replica is up and all hold identical data.",
  "expectedFunction": "Cluster",
  "hints": [
    "Check availability before choosing a version, so a refused write leaves no trace.",
    "Find the newest version first, then collect the distinct records under it: more than one is a conflict.",
    "converged() must look at every replica, not just the ones that are up."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "healthy",
      "name": "Healthy replication",
      "description": "Writes reach every replica and repair finds nothing.",
      "visibility": "public",
      "testId": "rr_healthy",
      "points": 10
    },
    {
      "id": "outage",
      "name": "Temporary outage",
      "description": "Writes continue on the replicas that are up; the down one is left as it was.",
      "visibility": "public",
      "testId": "rr_outage",
      "points": 10
    },
    {
      "id": "insufficient",
      "name": "Too few replicas",
      "description": "A refused write applies nothing and uses no version.",
      "visibility": "public",
      "testId": "rr_insufficient_replicas",
      "points": 10
    },
    {
      "id": "reconnect",
      "name": "Reconnect and repair",
      "description": "Recovery repairs nothing alone; repair counts stale and missing copies, then finds nothing.",
      "visibility": "public",
      "testId": "rr_reconnect_and_repair",
      "points": 10
    },
    {
      "id": "cycles",
      "name": "Repeated cycles",
      "description": "Five outages in turn, each repaired exactly.",
      "visibility": "hidden",
      "testId": "rr_repeated_cycles",
      "points": 10
    },
    {
      "id": "conflicts",
      "name": "Conflicts",
      "description": "Same-version conflicts are reported and resolved by a later write.",
      "visibility": "hidden",
      "testId": "rr_conflicts",
      "points": 10
    },
    {
      "id": "tombstones",
      "name": "Tombstones",
      "description": "A delete during an outage is repaired, not undone.",
      "visibility": "hidden",
      "testId": "rr_tombstones",
      "points": 10
    },
    {
      "id": "down",
      "name": "Down replicas",
      "description": "Repair leaves down replicas alone; converged() says no.",
      "visibility": "hidden",
      "testId": "rr_down_replicas_untouched",
      "points": 10
    },
    {
      "id": "validation",
      "name": "Configuration",
      "description": "Bad names and quorum sizes are refused.",
      "visibility": "hidden",
      "testId": "rr_validation",
      "points": 5
    },
    {
      "id": "randomized",
      "name": "A hundred and fifty histories",
      "description": "Random outages, writes, deletes and repairs checked against a model.",
      "visibility": "hidden",
      "testId": "rr_randomized",
      "points": 15
    }
  ],
  "tags": [
    "replication",
    "recovery",
    "anti-entropy",
    "tombstones",
    "distributed-systems"
  ]
});
