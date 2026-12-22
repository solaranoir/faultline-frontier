import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for When the Posse Falls Apart: ExceptionGroup and except* (issue 322): collecting and splitting failures. */
export const exceptionGroupsChallenge = CodingChallengeSchema.parse({
  id: "challenge-exception-groups",
  title: "When the Posse Falls Apart: Collect Every Failure, Split by Kind",
  description:
    "Flatten nested exception groups, check a whole batch before reporting every failure, and use except* to handle expected failures while unexpected ones propagate.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode:
    'from collections.abc import Callable, Iterable\nfrom typing import Any\n\n\ndef leaves(error: BaseException) -> list[BaseException]:\n    """Every non-group exception inside error, in order, through any nesting.\n\n    A plain exception is its own only leaf.\n    """\n    pass\n\n\ndef check_all(items: Iterable[Any], check: Callable[[Any], Any]) -> list[Any]:\n    """Call check(item) for every item, even after some have failed.\n\n    - If none fail, return the results in item order.\n    - Otherwise raise ExceptionGroup containing every Exception raised, in\n      item order, with a message like "2 of 5 checks failed".\n    - Only collect Exception: anything else (KeyboardInterrupt,\n      CancelledError) propagates at once.\n    """\n    pass\n\n\ndef import_batch(items: Iterable[Any], check: Callable[[Any], Any]) -> tuple[list[Any], list[str]]:\n    """Validate a batch all-or-nothing with check_all().\n\n    - All valid: return (results, []).\n    - ValueError is an expected, per-record problem: if every failure is a\n      ValueError (at any nesting depth), return ([], reasons), where reasons\n      is str() of each ValueError leaf, in order.\n    - Any other failure is unexpected: it must propagate in an exception\n      group that does not contain the ValueErrors. Use except*.\n    """\n    pass\n',
  instructions:
    'Implement three functions; no event loop is involved. leaves(error) returns every non-group exception inside error, in order, through any depth of nesting; a plain exception is its own only leaf. check_all(items, check) calls check(item) for every item, even after some fail. If none fail it returns the results in item order; otherwise it raises an ExceptionGroup of every Exception raised, in item order, whose message says how many failed, such as "2 of 5 checks failed". It collects only Exception: KeyboardInterrupt and other BaseExceptions propagate at once. import_batch(items, check) validates all-or-nothing through check_all(). A clean batch returns (results, []). ValueError is an expected per-record problem: if every failure is a ValueError, at any nesting depth, return ([], reasons), the str() of each ValueError leaf in order. Any other failure is unexpected and must propagate in an exception group that no longer contains the ValueErrors: use except*. Do not change the signatures.',
  expectedFunction: "import_batch",
  hints: [
    "BaseExceptionGroup is the base class of every exception group; recurse into its .exceptions.",
    "ExceptionGroup(message, errors) needs at least one exception, and every one must be an Exception.",
    "except* ValueError as group matches ValueError leaves at any depth; whatever it does not match is re-raised for you when the handler finishes.",
  ],
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    {
      id: "leaves",
      name: "Leaves through nesting",
      description:
        "A group nested three deep yields its four leaves in order; a plain exception yields itself.",
      visibility: "public",
      testId: "eg_leaves_flatten_nested",
      points: 15,
    },
    {
      id: "every",
      name: "Every item is checked",
      description:
        "A clean batch returns its results; a batch with two invalid readings checks all five items and raises a group of both failures, in order, saying 2 of 5.",
      visibility: "public",
      testId: "eg_check_all_runs_every_item",
      points: 20,
    },
    {
      id: "base",
      name: "Interrupts are not collected",
      description:
        "A KeyboardInterrupt from the second item stops the batch at once and propagates on its own.",
      visibility: "public",
      testId: "eg_check_all_lets_base_exceptions_through",
      points: 15,
    },
    {
      id: "clean",
      name: "A clean batch is accepted",
      description:
        "Valid and empty batches return their results and no reasons.",
      visibility: "public",
      testId: "eg_import_batch_accepts_clean_batch",
      points: 10,
    },
    {
      id: "expected",
      name: "Expected failures are reported",
      description:
        "Invalid readings, including one record that raises a nested group of two problems, return no results and all four reasons in order.",
      visibility: "public",
      testId: "eg_import_batch_rejects_expected_failures",
      points: 20,
    },
    {
      id: "unexpected",
      name: "Unexpected failures propagate",
      description:
        "TypeErrors from a batch that also has ValueErrors propagate in a group holding only the TypeErrors.",
      visibility: "hidden",
      testId: "eg_unexpected_failures_propagate",
      points: 20,
    },
  ],
  tags: ["exception-groups", "except-star", "error-handling", "validation"],
});
