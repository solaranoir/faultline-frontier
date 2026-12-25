import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Crowded Claim: Hot Partitions, Workload Skew, and Key Salting (issue 343). */
export const splitTheClaimChallenge = CodingChallengeSchema.parse({
  "id": "challenge-split-the-claim",
  "title": "Split the Claim: Routing a Hot Key",
  "description": "Model drain time with a hot partition, detect hot keys, and salt them by event so retries stay put, readers find every event, and the collisions and lost ordering are visible.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Split the Claim: route a hot key across partitions without losing track of it.\n\nContract (read it all before you start):\n\ndrain_seconds(loads, workers, rate)\n    An analytical model, not a measurement. loads maps partition -> events waiting.\n    Worker p % workers owns partition p and drains everything it owns at rate\n    events per second. Return the time until the busiest worker is done (0.0 for\n    no loads). ValueError unless workers is an int >= 1 and rate a positive number\n    (bools are not numbers here).\n\nhot_keys(counts, share)\n    Keys whose share of all events is at least share, busiest first, ties by key.\n    [] when there are no events. ValueError unless share is a number in (0, 1].\n\nRouter(partitions, hot=None)\n    hot maps a hot key -> number of salts. ValueError unless partitions is an int\n    >= 1, every hot key is a non-empty string and every salt count an int >= 2.\n    salted_key(key, event_id): an ordinary key is unchanged; a hot key becomes\n        f\"{key}#{point(event_id) % salts}\", so a retried event lands in the same place.\n    partition(key, event_id): point(salted key) % partitions.\n    read_keys(key): every key a reader must visit: [key], or all salted keys in order.\n    read_partitions(key): the distinct partitions those keys live on, sorted.\n    effective_partitions(key): how many distinct partitions that is (salts collide).\n    keeps_order(key): False for a hot key, whose events no longer share one partition.\n\"\"\"\n\nimport hashlib\nfrom collections.abc import Mapping\n\n\ndef point(text: str) -> int:\n    \"\"\"A stable 64-bit position for text (never the built-in hash(), which changes per process).\"\"\"\n    return int.from_bytes(hashlib.sha256(text.encode()).digest()[:8], \"big\")\n\n\ndef drain_seconds(loads: Mapping[int, int], workers: int, rate: float) -> float:\n    raise NotImplementedError\n\n\ndef hot_keys(counts: Mapping[str, int], share: float) -> list[str]:\n    raise NotImplementedError\n\n\nclass Router:\n    def __init__(self, partitions: int, hot: Mapping[str, int] | None = None) -> None:\n        raise NotImplementedError\n\n    def salted_key(self, key: str, event_id: str) -> str:\n        raise NotImplementedError\n\n    def partition(self, key: str, event_id: str) -> int:\n        raise NotImplementedError\n\n    def read_keys(self, key: str) -> list[str]:\n        raise NotImplementedError\n\n    def read_partitions(self, key: str) -> list[int]:\n        raise NotImplementedError\n\n    def effective_partitions(self, key: str) -> int:\n        raise NotImplementedError\n\n    def keeps_order(self, key: str) -> bool:\n        raise NotImplementedError\n",
  "instructions": "Implement drain_seconds(loads, workers, rate), hot_keys(counts, share) and Router(partitions, hot=None) to the contract in the starter's docstring. drain_seconds is an analytical model: worker p % workers owns partition p and drains its events at rate per second; return the busiest worker's time, 0.0 for no loads. hot_keys returns the keys with at least share of all events, busiest first, ties by key. Router salts only the configured hot keys, as f\"{key}#{point(event_id) % salts}\", so the same event always routes the same way; partition is point(salted key) % partitions. read_keys lists every key a reader must visit, read_partitions the distinct partitions they live on (sorted), effective_partitions how many that is, and keeps_order is False for a salted key. Raise ValueError for a partition or worker count that isn't an int of at least 1, a salt count that isn't an int of at least 2, an empty or non-string hot key, a rate that isn't a positive number, or a share outside (0, 1]; bools are not numbers here.",
  "expectedFunction": "Router",
  "hints": [
    "In drain_seconds, add each partition's events to worker partition % workers, then take the largest total.",
    "The salt depends only on the event ID, never on a counter or the arrival order.",
    "A set of partitions, sorted, gives read_partitions; salts that collide count once."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "validation",
      "name": "Configuration",
      "description": "Bad partition, salt, worker, rate and share values are refused.",
      "visibility": "public",
      "testId": "sc_validation",
      "points": 10
    },
    {
      "id": "model",
      "name": "The drain model",
      "description": "Workers share partitions by p % workers, and workers beyond the partition count don't help.",
      "visibility": "public",
      "testId": "sc_model",
      "points": 15
    },
    {
      "id": "normal",
      "name": "Ordinary keys",
      "description": "Keys that aren't hot route, read and keep order exactly as before.",
      "visibility": "public",
      "testId": "sc_normal_keys",
      "points": 10
    },
    {
      "id": "stable",
      "name": "Stable routing",
      "description": "The same event always gets the same salt and partition.",
      "visibility": "public",
      "testId": "sc_stable_routing",
      "points": 15
    },
    {
      "id": "experiment",
      "name": "The seeded experiment",
      "description": "The lesson's 100,000-event workload reproduces 47,985 events and 47.985 s, and salting beats it.",
      "visibility": "hidden",
      "testId": "sc_experiment",
      "points": 10
    },
    {
      "id": "spread",
      "name": "Salt spread",
      "description": "Every salt is used about evenly, and every hot event is on a partition readers visit.",
      "visibility": "hidden",
      "testId": "sc_salt_spread",
      "points": 15
    },
    {
      "id": "fan-out",
      "name": "Read fan-out and collisions",
      "description": "Readers visit every salted key; colliding salts count once.",
      "visibility": "hidden",
      "testId": "sc_fan_out",
      "points": 15
    },
    {
      "id": "detection",
      "name": "Hot-key detection",
      "description": "Keys at or above the share, busiest first, ties by key; nothing for no events.",
      "visibility": "hidden",
      "testId": "sc_hot_detection",
      "points": 10
    }
  ],
  "tags": [
    "partitioning",
    "hot-keys",
    "key-salting",
    "workload-skew",
    "distributed-systems"
  ]
});
