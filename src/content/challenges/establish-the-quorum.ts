import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Copies Have Obligations: Quorum Reads and Writes (issue 334): stage 1 of the replicated store. */
export const establishTheQuorumChallenge = CodingChallengeSchema.parse({
  "id": "challenge-establish-the-quorum",
  "title": "Establish the Quorum: Stage 1 of the Replicated Store",
  "description": "Validate quorum sizes, count acknowledgments, keep partial writes honest, and choose the newest copy by version, never by payload.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Establish the Quorum: stage 1 of the replicated store (issue 334).\n\nSimulator assumptions: one coordinator assigns versions; the replica list and its\norder are fixed; a replica that is up applies a write immediately and keeps it;\na replica that is down neither applies writes nor answers reads. Nothing here is\ndurable or linearizable: stage 3 shows why.\n\"\"\"\nfrom dataclasses import dataclass, field\n\n\nclass QuorumError(Exception):\n    \"\"\"Fewer replicas answered than the quorum requires.\"\"\"\n\n\nclass ConflictError(Exception):\n    \"\"\"Replicas hold different values under the same version.\"\"\"\n\n\n@dataclass(frozen=True)\nclass Stamped:\n    version: int\n    value: str\n\n\n@dataclass\nclass Replica:\n    name: str\n    up: bool = True\n    data: dict[str, Stamped] = field(default_factory=dict)\n\n\nclass QuorumStore:\n    \"\"\"A single coordinator over independent replicas: a teaching model, not a database.\"\"\"\n\n    def __init__(self, replicas: list[Replica], w: int, r: int) -> None:\n        # TODO: validate (see the instructions), then keep the replicas, w and r.\n        raise NotImplementedError\n\n    def put(self, key: str, value: str) -> tuple[int, int]:\n        # TODO: take the key's next version (even if this write fails), apply it to\n        # every replica that is up, and return (version, acks), or raise QuorumError.\n        raise NotImplementedError\n\n    def get(self, key: str) -> str | None:\n        # TODO: ask the first r replicas that are up; compare versions, never values.\n        raise NotImplementedError\n",
  "instructions": "Implement QuorumStore(replicas, w, r). Raise ValueError for an empty replica list, duplicate names, w or r that isn't an int between 1 and the number of replicas (bool included), or r + w that doesn't exceed it. put(key, value) takes the key's next version (versions count per key, starting at 1, and a failed write's version is never reused), applies Stamped(version, value) to every replica that is up, and returns (version, acks); if fewer than w acknowledged, raise QuorumError and leave the applied copies where they are. get(key) asks the first r replicas that are up, in list order (QuorumError if fewer than r are up), and returns the value with the highest version, or None if none of them has the key. Two different values under the newest version raise ConflictError. Compare versions only, never values.",
  "expectedFunction": "QuorumStore",
  "hints": [
    "A failed write still reached some replicas. Don't roll them back, and don't hand its version out again.",
    "max() over (version, value) tuples lets the value break a tie. Find the newest version first, then look at the values under it.",
    "Count acknowledgments from replicas that are up; a down replica neither applies nor acknowledges."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "validation",
      "name": "Quorum sizes",
      "description": "Sizes, names and r + w > n are checked before anything else.",
      "visibility": "public",
      "testId": "eq_validation",
      "points": 10
    },
    {
      "id": "acks",
      "name": "Acknowledgments",
      "description": "Writes reach the replicas that are up and count their acknowledgments; versions are per key.",
      "visibility": "public",
      "testId": "eq_write_acknowledgments",
      "points": 15
    },
    {
      "id": "partial",
      "name": "Partial failure",
      "description": "A failed write stays applied where it landed, and its version is never reused.",
      "visibility": "public",
      "testId": "eq_partial_failure",
      "points": 15
    },
    {
      "id": "overlap",
      "name": "Every read quorum",
      "description": "All ten three-replica read quorums of five see a write acknowledged by three.",
      "visibility": "public",
      "testId": "eq_every_read_quorum_sees_the_write",
      "points": 15
    },
    {
      "id": "read-rules",
      "name": "Read quorum rules",
      "description": "Reads use exactly the first r replicas that are up.",
      "visibility": "hidden",
      "testId": "eq_read_quorum_rules",
      "points": 15
    },
    {
      "id": "versions",
      "name": "Versions, not payloads",
      "description": "The newest version wins whatever the strings say; a tie with different values is a conflict.",
      "visibility": "hidden",
      "testId": "eq_versions_not_payloads",
      "points": 15
    },
    {
      "id": "randomized",
      "name": "Two hundred clusters",
      "description": "Random failures, writes, reads and injected copies, compared with a model step by step.",
      "visibility": "hidden",
      "testId": "eq_randomized",
      "points": 15
    }
  ],
  "tags": [
    "quorums",
    "replication",
    "versioning",
    "partial-failure",
    "distributed-systems"
  ]
});
