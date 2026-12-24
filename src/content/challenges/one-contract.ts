import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for One Contract, Many Implementations: Parametrized Fixtures (issue 334). */
export const oneContractChallenge = CodingChallengeSchema.parse({
  "id": "challenge-one-contract",
  "title": "One Contract: Catch the Fake That Lies",
  "description": "Write one contract checker, run it against real and defective repositories, and tear down every repository it creates.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"One Contract, Many Implementations: a contract checker for repositories (issue 334).\n\nThe contract: put(key, value) stores a string under a string key, replacing any\nearlier value; get(key) returns exactly the string stored last, or None if the\nkey was never stored. Keys are independent, and so are repositories. Empty\nstrings, whitespace, Unicode and punctuation are ordinary data. close() releases\nresources. Passing every check is evidence of equivalence, not proof.\n\"\"\"\nfrom collections.abc import Callable\n\nCHECKS = [\n    \"round_trip\",\n    \"missing_key\",\n    \"overwrite\",\n    \"independent_keys\",\n    \"empty_string\",\n    \"whitespace\",\n    \"unicode\",\n    \"special_characters\",\n    \"fresh_instance\",\n]\n\n\ndef check_contract(factory: Callable[[], object]) -> list[str]:\n    \"\"\"Run every check in CHECKS on fresh repositories from factory(); return the\n    names of the checks that failed, in CHECKS order. Close every repository.\"\"\"\n    raise NotImplementedError\n",
  "instructions": "Implement check_contract(factory). Run every check in CHECKS, in order, each on fresh repositories from factory(), and return the names of the checks that failed, in CHECKS order. A check fails if a value is wrong or anything raises. The checks, exactly: round_trip puts \"obs-17\" = \"kp 4.3\" and gets it back; missing_key gets \"never-stored\" and expects None; overwrite puts \"kp 4.3\" then \"kp 5.0\" under \"obs-17\" and expects the second; independent_keys puts obs-17 = \"kp 4.3\", obs-18 = \"kp 6.1\", obs-17 = \"kp 5.0\" and expects both current values; empty_string stores \"\" and expects \"\" back; whitespace stores \"  padded  \" and expects it unchanged; unicode uses \"été 日本 —\" as both key and value; special_characters stores \"'; DROP TABLE kv; --\" and \"50% _off_\", each as key and value, and reads both back; fresh_instance puts obs-17 in one repository and expects a second, new one to return None for it. Close every repository you create exactly once, even if its check raised; if close() raises, that check fails.",
  "expectedFunction": "check_contract",
  "hints": [
    "Give each check its own list of created repositories, and close them in a finally block.",
    "None and \"\" are different answers. Compare with == and is None, never with truthiness.",
    "The grader counts repositories: one per check, and two for fresh_instance."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "correct",
      "name": "Real implementations pass",
      "description": "A dictionary repository and a SQLite repository pass every check.",
      "visibility": "public",
      "testId": "oc_correct_repositories_pass",
      "points": 15
    },
    {
      "id": "values",
      "name": "Value defects",
      "description": "Trimming, empty-as-missing, ASCII-only and escaping fakes each fail exactly one check.",
      "visibility": "public",
      "testId": "oc_value_defects",
      "points": 15
    },
    {
      "id": "keys",
      "name": "Key defects",
      "description": "First-write-wins and one-slot fakes fail the checks they break, and only those.",
      "visibility": "public",
      "testId": "oc_key_defects",
      "points": 15
    },
    {
      "id": "exceptions",
      "name": "Exceptions and empty answers",
      "description": "A fake that raises, or answers \"\" for a missing key, fails rather than crashing the checker.",
      "visibility": "hidden",
      "testId": "oc_exceptions_are_failures",
      "points": 15
    },
    {
      "id": "fresh",
      "name": "Fresh instances",
      "description": "Repositories that share state fail fresh_instance; each check gets new ones.",
      "visibility": "hidden",
      "testId": "oc_fresh_instances",
      "points": 15
    },
    {
      "id": "teardown",
      "name": "Teardown",
      "description": "Every repository is closed exactly once, even when its check raised.",
      "visibility": "hidden",
      "testId": "oc_teardown",
      "points": 15
    },
    {
      "id": "close-fails",
      "name": "Failing teardown",
      "description": "A repository whose close() raises fails every check.",
      "visibility": "hidden",
      "testId": "oc_close_failures",
      "points": 10
    }
  ],
  "tags": [
    "pytest",
    "fixtures",
    "contract-testing",
    "test-doubles",
    "testing"
  ]
});
