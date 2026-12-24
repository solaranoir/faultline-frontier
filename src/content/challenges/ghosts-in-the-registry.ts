import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Ghosts in the Registry: Weak References and Object Ownership (issue 334). */
export const ghostsInTheRegistryChallenge = CodingChallengeSchema.parse({
  "id": "challenge-ghosts-in-the-registry",
  "title": "Ghosts in the Registry: Find Connections Without Owning Them",
  "description": "Build a connection registry on weak references, dereference safely, and close connections explicitly instead of waiting for collection.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Ghosts in the Registry: a connection registry that owns nothing (issue 334).\"\"\"\nimport weakref\n\n\nclass ConnectionRegistry:\n    \"\"\"Finds live connections by name without keeping any of them alive.\"\"\"\n\n    def __init__(self) -> None:\n        # TODO: hold connections without owning them.\n        pass\n\n    def register(self, name: str, connection: object) -> None:\n        raise NotImplementedError\n\n    def get(self, name: str) -> object | None:\n        raise NotImplementedError\n\n    def names(self) -> list[str]:\n        raise NotImplementedError\n\n    def __len__(self) -> int:\n        raise NotImplementedError\n\n    def close_all(self) -> int:\n        raise NotImplementedError\n",
  "instructions": "Implement ConnectionRegistry. register(name, connection) stores the connection under a non-empty str name (ValueError otherwise) without keeping it alive, replacing any earlier entry; an object that can't be weakly referenced raises TypeError and isn't stored. get(name) returns the connection if it is still alive, otherwise None. names() returns the names of live connections, sorted, and len() counts them. close_all() calls close() once on every live connection, forgets them all, and returns how many it closed. The registry must hold no strong reference to any connection between calls.",
  "expectedFunction": "ConnectionRegistry",
  "hints": [
    "weakref.WeakValueDictionary drops an entry when its value is collected.",
    "Look a connection up once and keep the result in a local; checking and then dereferencing again can race the collector.",
    "In close_all, take strong references for the length of the loop with list(...values()), then let them go."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "positive",
      "name": "Alive while owned",
      "description": "A connection its owner still holds is found by name.",
      "visibility": "public",
      "testId": "gr_positive_ownership",
      "points": 15
    },
    {
      "id": "negative",
      "name": "Gone when released",
      "description": "Once the owner lets go, the registry neither keeps nor returns it.",
      "visibility": "public",
      "testId": "gr_negative_ownership",
      "points": 20
    },
    {
      "id": "get",
      "name": "Safe lookups",
      "description": "get returns None for missing or collected connections, never raises.",
      "visibility": "public",
      "testId": "gr_get_is_safe",
      "points": 10
    },
    {
      "id": "names",
      "name": "Live names",
      "description": "names() and len() count only live connections, sorted.",
      "visibility": "hidden",
      "testId": "gr_names_skip_the_dead",
      "points": 15
    },
    {
      "id": "replace",
      "name": "Replacement",
      "description": "Registering a name again replaces the entry without reviving the old one.",
      "visibility": "hidden",
      "testId": "gr_replace",
      "points": 10
    },
    {
      "id": "close",
      "name": "Explicit cleanup",
      "description": "close_all closes each live connection once and forgets them.",
      "visibility": "hidden",
      "testId": "gr_close_all",
      "points": 20
    },
    {
      "id": "eligibility",
      "name": "Eligibility",
      "description": "Objects that can't be weakly referenced, and bad names, are refused.",
      "visibility": "hidden",
      "testId": "gr_eligibility",
      "points": 10
    }
  ],
  "tags": [
    "weak-references",
    "object-lifetime",
    "resource-cleanup",
    "garbage-collection",
    "python"
  ]
});
