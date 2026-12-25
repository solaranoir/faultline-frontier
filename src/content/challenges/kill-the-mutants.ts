import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Mutant in the Machine: Mutation Testing and Assertion Effectiveness (issue 343). */
export const killTheMutantsChallenge = CodingChallengeSchema.parse({
  "id": "challenge-kill-the-mutants",
  "title": "Kill the Mutants: A Mutation Tester",
  "description": "Build a small mutation tester on the ast module: generate single-site mutants, apply them one at a time, run a suite against each, and score the result honestly.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "\"\"\"Kill the Mutants: a small mutation tester built on the ast module.\n\nContract:\n\nmutants(source) returns every single-site mutant, sorted by line, then column, then\n    ast.walk order, then operator position, with ids m1, m2, ... in that order.\n    Operators:\n      comparison  <  <=  >  >=  ==  !=  become  <=  <  >=  >  !=  ==  (one mutant per\n                  operator in a chained comparison; is, in and the rest are skipped)\n      arithmetic  + and - swap\n      boolean     and and or swap\n      constant    True and False swap; an int n becomes n + 1 (bools aren't ints here;\n                  floats, strings and None are left alone)\n    Each Mutant records id, operator, line, col (the node's lineno and col_offset),\n    original and replacement as text, and site, whatever you need to find the node again.\napply(source, mutant) returns the source (via ast.unparse) with only that site changed.\nrun(source, name, suite, chosen=None) loads the function called name from source\n    (ValueError if there isn't one) and calls suite(function). If the suite raises\n    anything on the original, raise SuiteError. Otherwise run it against each mutant\n    (all of them, or chosen): any exception kills the mutant; passing means it survived.\n    Return a Report with the killed and survived ids in mutant order.\nReport.total is the number of mutants judged. Report.score(equivalent=()) is\n    killed / (total - equivalent): equivalent ids must all be survivors (ValueError\n    otherwise), and the score is None when nothing is left to judge.\n\"\"\"\n\n\nimport ast\nfrom collections.abc import Callable, Iterable\nfrom dataclasses import dataclass, field\n\nCOMPARISON = {ast.Lt: ast.LtE, ast.LtE: ast.Lt, ast.Gt: ast.GtE, ast.GtE: ast.Gt, ast.Eq: ast.NotEq, ast.NotEq: ast.Eq}\nARITHMETIC = {ast.Add: ast.Sub, ast.Sub: ast.Add}\nBOOLEAN = {ast.And: ast.Or, ast.Or: ast.And}\nSYMBOLS = {ast.Lt: \"<\", ast.LtE: \"<=\", ast.Gt: \">\", ast.GtE: \">=\", ast.Eq: \"==\", ast.NotEq: \"!=\",\n           ast.Add: \"+\", ast.Sub: \"-\", ast.And: \"and\", ast.Or: \"or\"}\n\n\n@dataclass(frozen=True)\nclass Mutant:\n    id: str\n    operator: str\n    line: int\n    col: int\n    original: str\n    replacement: str\n    site: tuple[int, int] = field(repr=False, compare=False)\n\n\nclass SuiteError(Exception):\n    \"\"\"The suite fails on the original code, so it can't judge mutants.\"\"\"\n\n\n@dataclass\nclass Report:\n    killed: list[str]\n    survived: list[str]\n\n    @property\n    def total(self) -> int:\n        raise NotImplementedError\n\n    def score(self, equivalent: Iterable[str] = ()) -> float | None:\n        raise NotImplementedError\n\n\ndef mutants(source: str) -> list[Mutant]:\n    raise NotImplementedError\n\n\ndef apply(source: str, mutant: Mutant) -> str:\n    raise NotImplementedError\n\n\ndef run(source: str, name: str, suite: Callable, chosen: Iterable[Mutant] | None = None) -> Report:\n    raise NotImplementedError\n",
  "instructions": "Implement mutants(source), apply(source, mutant), run(source, name, suite, chosen=None) and Report.total and Report.score to the contract in the starter's docstring. Operators: comparison (< <= > >= == != swap as given), arithmetic (+ and -), boolean (and and or) and constant (True and False swap; an int n becomes n + 1; bools aren't ints; other constants are left alone). One mutant per site, one per operator in a chained comparison, sorted by line, column, ast.walk order and operator position, with ids m1, m2, .... apply changes exactly one site and returns ast.unparse output. run loads the named function (ValueError if missing), raises SuiteError if the suite fails on the original, and counts any exception on a mutant as a kill. score is killed / (total - equivalent), equivalent ids must be survivors (ValueError otherwise), and None when nothing is left to judge.",
  "expectedFunction": "run",
  "hints": [
    "Enumerate ast.walk(tree) and remember each site's index: reparsing the same source walks the same nodes in the same order.",
    "Store enough in Mutant.site to find the node again, including which operator of a chained comparison.",
    "Run the suite on the original first: a suite that fails there can't judge anything."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "comparison",
      "name": "Comparison mutants",
      "description": "Each comparison operator, including chained ones, gives one mutant.",
      "visibility": "public",
      "testId": "km_comparison",
      "points": 15
    },
    {
      "id": "operators",
      "name": "All four operators",
      "description": "Arithmetic, boolean and constant mutants appear in source order with stable ids.",
      "visibility": "public",
      "testId": "km_operators",
      "points": 15
    },
    {
      "id": "apply",
      "name": "One site at a time",
      "description": "Each mutant changes exactly one site, with the right behaviour.",
      "visibility": "public",
      "testId": "km_apply",
      "points": 15
    },
    {
      "id": "kill",
      "name": "Killed and survived",
      "description": "Weak and strong suites kill and spare the right mutants, and chosen mutants are honoured.",
      "visibility": "public",
      "testId": "km_kill_and_survive",
      "points": 15
    },
    {
      "id": "errors",
      "name": "Errors kill",
      "description": "Any exception kills a mutant; a suite failing on the original is refused.",
      "visibility": "hidden",
      "testId": "km_errors_kill",
      "points": 10
    },
    {
      "id": "score",
      "name": "Score",
      "description": "Equivalent mutants are excluded, must be survivors, and nothing to judge gives None.",
      "visibility": "hidden",
      "testId": "km_score",
      "points": 10
    },
    {
      "id": "equivalent",
      "name": "An equivalent mutant",
      "description": "A clamp's >= mutant survives every test and is excluded from the score.",
      "visibility": "hidden",
      "testId": "km_equivalent_example",
      "points": 10
    },
    {
      "id": "validation",
      "name": "Validation",
      "description": "Missing functions, syntax errors and empty sources are handled.",
      "visibility": "hidden",
      "testId": "km_validation",
      "points": 10
    }
  ],
  "tags": [
    "mutation-testing",
    "ast",
    "assertions",
    "test-design",
    "python"
  ]
});
