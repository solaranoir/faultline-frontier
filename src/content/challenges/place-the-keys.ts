import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Fifth Outpost: Consistent Hashing and Data Placement (issue 324). */
export const placeTheKeysChallenge = CodingChallengeSchema.parse({
  "id": "challenge-place-the-keys",
  "title": "Place the Keys: A Consistent-Hash Ring",
  "description": "Place keys on a ring with exact rules for matches, wraparound and collisions, build replica preference lists, and change membership without moving more than you must.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Place the Keys: a consistent-hash ring (issue 324).\n\nRing rules: positions are 64-bit integers from point(label); node \"n\" owns the\npoints of labels \"n#0\" .. \"n#<vnodes-1>\". A key belongs to the first point at or\nafter its own position, clockwise (an exact match belongs to that point), and\nwraps to the lowest point past the top. Two points at the same position are\nordered by node name, so the lower name owns the shared position.\n\"\"\"\n\nimport bisect  # noqa: F401  (bisect_left finds the first point at or after a position)\nimport hashlib\nfrom collections.abc import Callable, Iterable\n\n\ndef point(label: str) -> int:\n    \"\"\"Supplied: a stable 64-bit position. Never use hash(): it changes per process.\"\"\"\n    return int.from_bytes(hashlib.sha256(label.encode()).digest()[:8], \"big\")\n\n\nclass HashRing:\n    def __init__(self, nodes: Iterable[str], vnodes: int = 100,\n                 position: Callable[[str], int] = point) -> None:\n        # TODO: validate (ValueError): at least one node; names are non-empty, unique\n        # strings; vnodes is an int >= 1 (not a bool).\n        # TODO: self.nodes = the names, sorted, as a tuple; build the sorted ring of\n        # (position(f\"{name}#{i}\"), name) points.\n        raise NotImplementedError\n\n    def owner(self, key: str) -> str:\n        # TODO: the first point at or after position(key), wrapping past the top.\n        raise NotImplementedError\n\n    def preference_list(self, key: str, n: int) -> list[str]:\n        # TODO: the first n distinct nodes clockwise from the key (ValueError for a bad n).\n        raise NotImplementedError\n\n    def with_node(self, name: str) -> \"HashRing\":\n        # TODO: a new ring with one more node (ValueError if it's already there).\n        raise NotImplementedError\n\n    def without_node(self, name: str) -> \"HashRing\":\n        # TODO: a new ring without the node (ValueError if it isn't there).\n        raise NotImplementedError\n\n\ndef moved_keys(before: HashRing, after: HashRing, keys: Iterable[str]) -> dict[str, tuple[str, str]]:\n    # TODO: {key: (old owner, new owner)} for every key whose owner changed.\n    raise NotImplementedError\n",
  "instructions": "Implement HashRing(nodes, vnodes=100, position=point) and moved_keys(before, after, keys). Raise ValueError for no nodes, a name that isn't a non-empty string, duplicate names, or vnodes that isn't an int of at least 1 (bool included). nodes is the sorted tuple of names. Node n has points position(f\"{n}#{i}\") for i in range(vnodes). owner(key) is the node of the first point at or after position(key); an exact match belongs to that point, and a key past the highest point wraps to the lowest. Points at the same position are ordered by node name, so the lower name owns the shared position. preference_list(key, n) returns the first n distinct nodes clockwise from the key, starting with its owner (ValueError unless n is an int from 1 to the number of nodes). with_node(name) and without_node(name) return new rings with the same vnodes and position function, and raise ValueError for a node already present or absent. moved_keys returns {key: (old owner, new owner)} for the keys whose owner changed.",
  "expectedFunction": "HashRing",
  "hints": [
    "bisect.bisect_left over the sorted positions finds the first point at or after a key; take the index modulo the number of points to wrap.",
    "Sort (position, name) pairs and ties resolve by name for free.",
    "Pass self._position to the new ring in with_node and without_node, or a ring built with a custom position function changes its rules when it grows."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "validation",
      "name": "Configuration",
      "description": "Bad nodes and vnodes are refused; nodes are sorted.",
      "visibility": "public",
      "testId": "pk_validation",
      "points": 10
    },
    {
      "id": "edges",
      "name": "Exact match and wraparound",
      "description": "Keys on a point, between points and past the top, with a position table; membership keeps the table.",
      "visibility": "public",
      "testId": "pk_exact_match_and_wraparound",
      "points": 15
    },
    {
      "id": "deterministic",
      "name": "Same configuration, same placement",
      "description": "Node order doesn't change ownership.",
      "visibility": "public",
      "testId": "pk_deterministic",
      "points": 10
    },
    {
      "id": "adding",
      "name": "Adding a node",
      "description": "Over 10,000 keys, keys move only to the newcomer, about a fifth of them.",
      "visibility": "public",
      "testId": "pk_adding_moves_only_to_newcomer",
      "points": 15
    },
    {
      "id": "collisions",
      "name": "Collisions",
      "description": "A shared position belongs to the lower name, whatever the configuration order.",
      "visibility": "hidden",
      "testId": "pk_collisions",
      "points": 10
    },
    {
      "id": "removing",
      "name": "Removing a node",
      "description": "Only the departed node's keys move, and they spread over the survivors.",
      "visibility": "hidden",
      "testId": "pk_removing_moves_only_from_departed",
      "points": 15
    },
    {
      "id": "balance",
      "name": "Balance",
      "description": "100 virtual nodes keep four nodes within bounds; one point per node doesn't.",
      "visibility": "hidden",
      "testId": "pk_balance",
      "points": 10
    },
    {
      "id": "preference",
      "name": "Preference lists",
      "description": "Distinct nodes clockwise, starting with the owner, wrapping and skipping repeats.",
      "visibility": "hidden",
      "testId": "pk_preference_list",
      "points": 15
    }
  ],
  "tags": [
    "consistent-hashing",
    "partitioning",
    "virtual-nodes",
    "invariants",
    "distributed-systems"
  ]
});
