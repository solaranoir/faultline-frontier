import { LessonSchema } from "../../schemas/lesson";

/** Issue 322: the ExceptionGroup section of Accepting Work Isn't Finishing It, taught on its own and expanded. */
export const exceptionGroupsLesson = LessonSchema.parse({
  id: "lesson-exception-groups",
  slug: "exception-groups",
  title: "When the Posse Falls Apart: ExceptionGroup and except*",
  summary:
    "The surveyor's import stopped at the first bad record, so fixing forty records took forty runs. Report every failure at once with ExceptionGroup, split them by kind with except*, account for every leaf in nested groups, and keep expected record problems apart from real bugs.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-exception-groups",
  estimatedMinutes: 30,
  learningObjectives: [
    "Raise and inspect an ExceptionGroup without any asynchronous code",
    "Use except* to handle failures by type, knowing that several clauses can run and unmatched failures propagate",
    "Account for every leaf exception in nested groups, and use split() and subgroup()",
    "Separate expected per-item failures from unexpected failures that must propagate",
    "Explain how many failures a TaskGroup collects, and test grouping logic without relying on scheduling",
  ],
  prerequisites: ["TaskGroup: The Posse Stays Together", "Basic pytest usage"],
  content: [
    {
      type: "text",
      content:
        "The land office imports survey records in batches of forty. The validator raises on the first bad record, so the surveyor gets one error, fixes that record, runs the import again, and gets the next error. A batch with nine bad records takes ten runs. Each failure was real and each error message was clear; the problem is that the code could only report one of them at a time. Since Python 3.11 an exception can carry several others: ExceptionGroup.",
    },
    {
      type: "text",
      content:
        "1. One exception that carries several. ExceptionGroup(message, exceptions) is an ordinary exception whose .exceptions attribute is a tuple of the exceptions it carries. It needs nothing from asyncio: any code that wants to report several independent failures together can build one. The list must not be empty, and every member must be an Exception; BaseExceptionGroup is the base class that may also carry BaseExceptions such as KeyboardInterrupt. Raise a group when the failures are independent and the caller benefits from seeing all of them, such as validation of a whole batch. Don't use one when the first failure makes the rest meaningless.",
    },
    {
      type: "code",
      language: "python",
      code: `def check(record: dict) -> dict:
    if "station" not in record:
        raise ValueError(f"record {record['n']}: missing station")
    if record.get("elevation", 0) < 0:
        raise ValueError(f"record {record['n']}: negative elevation")
    return record

def check_all(records: list[dict]) -> list[dict]:
    results, errors = [], []
    for record in records:
        try:
            results.append(check(record))
        except Exception as error:     # keep going: collect, don't stop
            errors.append(error)
    if errors:
        raise ExceptionGroup(f"{len(errors)} of {len(records)} records invalid", errors)
    return results

batch = [{"n": 1, "station": "Mesa"}, {"n": 2}, {"n": 3, "station": "Ridge", "elevation": -4}]
try:
    check_all(batch)
except ExceptionGroup as group:
    print(group.message)
    for error in group.exceptions:
        print(" -", error)
# 2 of 3 records invalid
#  - record 2: missing station
#  - record 3: negative elevation`,
      explanation:
        "Executable, with no event loop anywhere. One run reports both bad records, so the surveyor fixes them together. The Proving Grounds builds this check_all() with one more rule: only Exception is collected, so an interrupt still stops the batch at once.",
    },
    {
      type: "text",
      content:
        "2. except* handles each kind once. A normal except clause matches the whole exception. An except* clause matches by the types of the exceptions inside a group: except* ValueError as group receives a new ExceptionGroup holding only the ValueErrors. Every except* clause is tried in turn, so one raise can run several clauses, each with its own subgroup. Whatever no clause matched is re-raised automatically, as a group, when the handlers finish. And a plain exception raised into a try with except* clauses is treated as a group of one.",
    },
    {
      type: "code",
      language: "python",
      code: `def import_batch():
    raise ExceptionGroup("import failed", [
        ValueError("record 2: missing station"),
        TypeError("record 5: elevation is 'high'"),
        ValueError("record 9: negative elevation"),
        KeyError("record 11: unknown county"),
    ])

try:
    try:
        import_batch()
    except* ValueError as group:
        print("invalid records:", len(group.exceptions))
    except* TypeError as group:
        print("type problems:", len(group.exceptions))
except ExceptionGroup as rest:
    print("propagated:", [type(e).__name__ for e in rest.exceptions])
# invalid records: 2
# type problems: 1
# propagated: ['KeyError']`,
      explanation:
        "Executable. Both except* clauses ran, each with only its matching exceptions, and the KeyError nobody handled propagated in a new group. A plain except ValueError would not have matched at all, because the exception raised was a group.",
    },
    {
      type: "text",
      content:
        "3. Nested groups and leaf accounting. Groups can contain groups: one record with two problems can raise its own group, which then sits inside the batch's group. len(group.exceptions) counts only the top level. To count or report every individual failure, walk the tree to its leaves. except* matches leaves at any depth and keeps the nesting in the subgroup it hands you. group.subgroup(ValueError) returns the matching part (or None), and group.split(ValueError) returns a (matching, rest) pair: the same split except* performs, available as ordinary method calls.",
    },
    {
      type: "code",
      language: "python",
      code: `def leaves(error: BaseException) -> list[BaseException]:
    if isinstance(error, BaseExceptionGroup):
        found = []
        for inner in error.exceptions:
            found.extend(leaves(inner))
        return found
    return [error]

batch = ExceptionGroup("batch", [
    ValueError("record 2: missing station"),
    ExceptionGroup("record 7", [ValueError("missing time"), TypeError("bad elevation")]),
])
print("top level:", len(batch.exceptions))
print("leaves:", len(leaves(batch)))

invalid, rest = batch.split(ValueError)
print("ValueError leaves:", [str(e) for e in leaves(invalid)])
print("the rest:", [str(e) for e in leaves(rest)])
# top level: 2
# leaves: 3
# ValueError leaves: ['record 2: missing station', 'missing time']
# the rest: ['bad elevation']`,
      explanation:
        "Executable. Counting .exceptions would report 2 failures when there are 3. split() keeps record 7's group structure on both sides, and leaves() flattens either side for reporting.",
    },
    {
      type: "text",
      content:
        "4. Rules of except*. A try statement uses either except or except*, never both. except* ExceptionGroup is a TypeError, because the clause always works on leaves. return, break and continue are not allowed inside an except* block: the remaining clauses still have to run and the leftovers still have to be re-raised, so set a variable and act on it after the try. An exception raised inside an except* handler is combined with the unhandled leftovers into the group that propagates.",
    },
    {
      type: "text",
      content:
        "5. Expected failures versus unexpected ones. Not every failure in a batch means the same thing. A missing station is an expected per-record problem: report it, reject the record or the batch, and carry on. A TypeError from code that should never see that type is a bug: it must propagate, loudly, rather than be reported as a bad record. except* makes the policy one clause: handle the expected type, and everything else propagates without a single line of code. The failure to avoid is except* Exception, which turns every bug into a validation message.",
    },
    {
      type: "code",
      language: "python",
      code: `def import_batch(records, check):
    try:
        return check_all(records, check), []
    except* ValueError as group:            # expected: report every one
        reasons = [str(e) for e in leaves(group)]
    return [], reasons                      # anything else has propagated

def check_all(records, check):
    results, errors = [], []
    for record in records:
        try:
            results.append(check(record))
        except Exception as error:
            errors.append(error)
    if errors:
        raise ExceptionGroup("batch failed", errors)
    return results

def leaves(error):
    if isinstance(error, BaseExceptionGroup):
        return [leaf for inner in error.exceptions for leaf in leaves(inner)]
    return [error]

def check(elevation):
    if isinstance(elevation, str):
        raise TypeError(f"{elevation!r} reached the validator")   # a bug upstream
    if elevation < 0:
        raise ValueError(f"elevation {elevation} is negative")
    return elevation

print(import_batch([1, -2, 3, -4], check))
try:
    import_batch([1, -2, "high"], check)
except ExceptionGroup as bug:
    print("bug propagated:", [str(e) for e in leaves(bug)])
# ([], ['elevation -2 is negative', 'elevation -4 is negative'])
# bug propagated: ["'high' reached the validator"]`,
      explanation:
        "Executable. The first batch has only expected failures and returns both reasons. The second has one of each: the ValueError is handled, and the TypeError propagates on its own. This is the shape of the Proving Grounds' import_batch().",
    },
    {
      type: "text",
      content:
        "6. Where groups come from in async code, and how many failures you get. TaskGroup: The Posse Stays Together showed that a TaskGroup raises an ExceptionGroup when its tasks fail. What it collects is every failure that has happened by the time the group finishes. When the first task fails, TaskGroup cancels the others. A sibling that fails in the same event-loop step as the first is usually collected too; a sibling that would have failed one await later is cancelled first, and its failure never happens. So the number of exceptions in a TaskGroup's group depends on scheduling. The earlier version of this lesson released two failures from the same Event and presented it as if both were guaranteed to arrive; that relies on the order of the event loop's ready queue, not on any documented promise.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

async def failures(extra_steps: int) -> list[str]:
    both_ready = asyncio.Event()

    async def fail(error, steps=0):
        await both_ready.wait()
        for _ in range(steps):
            await asyncio.sleep(0)     # one more trip through the event loop
        raise error

    names = []
    try:
        async with asyncio.TaskGroup() as group:
            group.create_task(fail(ConnectionError("database unavailable")))
            group.create_task(fail(TimeoutError("API timed out"), extra_steps))
            both_ready.set()
    except* Exception as caught:
        names = [type(e).__name__ for e in caught.exceptions]
    return names

print(asyncio.run(failures(0)))   # ['ConnectionError', 'TimeoutError']
print(asyncio.run(failures(1)))   # ['ConnectionError']: the other was cancelled`,
      explanation:
        "Executable. One extra await before the second failure and it never happens: TaskGroup cancelled that task first. Handle whatever subset arrives, and never write code or tests that depend on all of a TaskGroup's failures being present.",
    },
    {
      type: "text",
      content:
        '7. Test grouping logic without scheduling. Keep two kinds of test apart. Tests of your exception-group handling should construct or provoke the group directly and synchronously, as every example before section 6 does: the result is the same on every run. Assert on the leaves, not just the type: pytest.raises(ExceptionGroup) only proves that some group was raised. pytest 8\'s excinfo.group_contains(ValueError, match=...) checks for a particular leaf. Tests of TaskGroup behaviour, such as "a failure cancels the siblings", are scheduling tests: coordinate them with Events, and assert only what TaskGroup guarantees, never the exact number of collected failures.',
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

def test_every_invalid_record_is_reported():
    with pytest.raises(ExceptionGroup) as caught:
        check_all([1, -2, 3, -4], check)
    assert [str(e) for e in leaves(caught.value)] == [
        "elevation -2 is negative",
        "elevation -4 is negative",
    ]
    assert caught.group_contains(ValueError, match="-4")`,
      explanation:
        "Illustrative pytest test, using check_all(), check() and leaves() from section 5. It needs no event loop and no timing, so it is deterministic, and it checks each leaf rather than just the fact that a group was raised.",
    },
    {
      type: "text",
      content:
        "8. Debrief. When failures are independent, report them all: collect them into an ExceptionGroup, with or without asyncio. Handle them by kind with except*, where several clauses can run and anything unmatched propagates. Count leaves, not top-level members, and use split() and subgroup() when you need the pieces. Handle the failures you expect, and let unexpected ones propagate. From a TaskGroup, expect whatever subset of failures happened before cancellation. Signals on the Wind looks at work that arrives as a stream instead of a batch.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Report every failure you found, handle only the ones you expected, and let the rest be heard.",
    },
  ],
  simulationId: "sim-exception-groups",
  quizId: "quiz-exception-groups",
  tags: [
    "exception-groups",
    "except-star",
    "error-handling",
    "taskgroup",
    "pytest",
  ],
  published: true,
  version: 1,
});
