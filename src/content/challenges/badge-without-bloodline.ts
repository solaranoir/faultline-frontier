import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for A Badge Without a Bloodline (issue 287): a HealthChecker Protocol and substitution. */
export const badgeWithoutBloodlineChallenge = CodingChallengeSchema.parse({
  "id": "challenge-badge-without-bloodline",
  "title": "A Badge Without a Bloodline: The HealthChecker Protocol",
  "description": "Define a runtime-checkable HealthChecker Protocol, write two checkers that satisfy it without inheriting from it, and build a watch that accepts any of them, test doubles included.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "from collections.abc import Callable\nfrom typing import Protocol, runtime_checkable\n\n\n# 1. HealthChecker: a runtime-checkable Protocol whose members are\n#      name: str\n#      async def check_health(self) -> bool\nclass HealthChecker(Protocol):\n    pass\n\n\n# 2. Two checkers that satisfy HealthChecker WITHOUT inheriting from it.\nclass DatabaseChecker:\n    \"\"\"name is \"database\". Healthy when ping() returns True.\"\"\"\n\n    def __init__(self, ping: Callable[[], bool]) -> None:\n        pass\n\n\nclass QueueChecker:\n    \"\"\"name is \"queue\". Healthy when depth() is at most max_depth.\"\"\"\n\n    def __init__(self, depth: Callable[[], int], max_depth: int) -> None:\n        pass\n\n\n# 3. A watch that accepts any HealthChecker.\nclass Watch:\n    def __init__(self) -> None:\n        pass\n\n    def add(self, checker: HealthChecker) -> None:\n        \"\"\"Raise TypeError if checker doesn't satisfy HealthChecker, and\n        ValueError if a checker with the same name was already added.\"\"\"\n        pass\n\n    async def report(self) -> dict[str, bool]:\n        \"\"\"Await each checker's check_health(), keyed by checker name.\"\"\"\n        pass\n",
  "instructions": "First, make HealthChecker a typing.Protocol decorated with @runtime_checkable, with two members: name: str, and async def check_health(self) -> bool. Second, write DatabaseChecker(ping), named \"database\" and healthy when ping() returns True, and QueueChecker(depth, max_depth), named \"queue\" and healthy when depth() is at most max_depth. Neither may inherit from HealthChecker: they satisfy it by shape. Third, write Watch: add(checker) raises TypeError if the checker doesn't satisfy HealthChecker and ValueError if a checker with the same name was already added; the async report() awaits each checker's check_health() and returns a dict keyed by name. The tests also add their own fake checker, which inherits nothing, so Watch must depend only on the protocol. Keep the class and method names.",
  "expectedFunction": "Watch.report",
  "hints": [
    "A Protocol's members are written like an ordinary class body: an annotation name: str, and a method whose body is ...",
    "With @runtime_checkable on the protocol, isinstance(checker, HealthChecker) checks that the members exist.",
    "Set self.name in each checker's __init__ so instances have the attribute the protocol declares."
  ],
  "timeLimitSeconds": 5,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "protocol",
      "name": "The protocol",
      "description": "HealthChecker is a runtime-checkable typing.Protocol declaring name and check_health.",
      "visibility": "public",
      "testId": "badge_protocol_defined",
      "points": 15
    },
    {
      "id": "conform",
      "name": "Checkers fit by shape",
      "description": "DatabaseChecker and QueueChecker satisfy HealthChecker without inheriting from it, and report health correctly.",
      "visibility": "public",
      "testId": "badge_checkers_conform_without_inheriting",
      "points": 20
    },
    {
      "id": "substitute",
      "name": "A test double fits too",
      "description": "The watch accepts a fake checker that inherits nothing, and reports its result.",
      "visibility": "public",
      "testId": "badge_substitutes_a_test_double",
      "points": 20
    },
    {
      "id": "reject",
      "name": "No badge, no entry",
      "description": "Objects without check_health or name are rejected with TypeError.",
      "visibility": "public",
      "testId": "badge_rejects_incompatible_objects",
      "points": 20
    },
    {
      "id": "duplicates",
      "name": "Names are unique",
      "description": "Adding a second checker with a name already watched raises ValueError.",
      "visibility": "hidden",
      "testId": "badge_duplicate_names_rejected",
      "points": 10
    },
    {
      "id": "current",
      "name": "Reports current state",
      "description": "Each report asks the checkers again, so a queue that backs up between rounds is reported unhealthy.",
      "visibility": "hidden",
      "testId": "badge_report_reflects_current_state",
      "points": 15
    }
  ],
  "tags": [
    "typing",
    "protocol",
    "structural-typing",
    "test-doubles"
  ]
});
