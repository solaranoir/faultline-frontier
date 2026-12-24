import { LessonSchema } from "../../schemas/lesson";

/** Preserve the Contract (issue 337): ParamSpec and TypeVar for decorators, static signatures versus runtime metadata, and examples checked by mypy. */
export const preserveTheContractLesson = LessonSchema.parse({
  id: "lesson-preserve-the-contract",
  slug: "preserve-the-contract",
  title: "Preserve the Contract: ParamSpec and Typed Decorators",
  summary:
    "A decorator typed with Callable[..., Any] erases the wrapped function's signature: wrong calls type-check and the return type becomes Any. ParamSpec and TypeVar carry both through. Learn what that preserves statically, what functools.wraps preserves at runtime, and what neither checks.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-preserve-the-contract",
  estimatedMinutes: 25,
  learningObjectives: [
    "Show how Callable[..., Any] hides a decorated function's parameters and return type from a type checker.",
    "Type a decorator with Callable[P, R], P.args, P.kwargs and TypeVar so positional, keyword and return types survive.",
    "Distinguish static signature preservation from runtime metadata copied by functools.wraps.",
    "Keep runnable examples separate from deliberately invalid static ones, and check the static ones with mypy.",
  ],
  prerequisites: [
    "Find the Counterexample: Property-Based Testing",
    "Tools of the Trade: Configured Callables and Exception Translation",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The saga's retry and audit decorators wrap every service call. Since they were added, the type checker has stopped noticing anything about those calls: a missing argument, a string where an amount belongs, a result used as the wrong type. The decorators work; their types lie. Make them tell the truth.",
    },
    {
      type: "text",
      content:
        "1. A decorator that hides the signature. A wrapper written as def wrapper(*args, **kwargs) and typed as Callable[..., Any] accepts any arguments and returns Any. That's what the type checker now believes about the decorated function, so every mistake at its call sites disappears.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A decorator typed with Callable[..., Any] hides the wrapped signature."""

from collections.abc import Callable
from typing import Any


def logged(func: Callable[..., Any]) -> Callable[..., Any]:
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        print(f"calling {func.__name__}")
        return func(*args, **kwargs)

    return wrapper


@logged
def calculate_total(price: float, quantity: int) -> float:
    return price * quantity


calculate_total(9.99, "3")  # no error reported: the checker sees Callable[..., Any]
total = calculate_total(9.99, 3)
total.upper()  # no error either: the return type became Any`,
      explanation:
        "mypy --strict reports nothing here. Both bad lines run until they fail at runtime: the first multiplies a float by a string and raises TypeError; the second calls .upper() on a float.",
    },
    {
      type: "text",
      content:
        "2. ParamSpec and TypeVar. A ParamSpec, P, stands for a whole parameter list: positional and keyword parameters, defaults and keyword-only markers. Callable[P, R] is any function with those parameters returning R; inside the wrapper, *args: P.args and **kwargs: P.kwargs say the wrapper accepts exactly those parameters and passes them on. A TypeVar, R, carries the return type through. Typed this way, the decorated function keeps its full signature for the type checker. On Python 3.12 the same thing can be written def logged[**P, R](func: Callable[P, R]) -> Callable[P, R].",
    },
    {
      type: "code",
      language: "python",
      code: `"""ParamSpec carries the parameters through; TypeVar carries the return type."""

from collections.abc import Callable
from functools import wraps
from typing import ParamSpec, TypeVar

P = ParamSpec("P")
R = TypeVar("R")


def logged(func: Callable[P, R]) -> Callable[P, R]:
    @wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        print(f"calling {func.__name__}")
        return func(*args, **kwargs)

    return wrapper


@logged
def calculate_total(price: float, quantity: int, *, currency: str = "USD") -> float:
    return price * quantity


calculate_total(9.99, 3)
calculate_total(9.99, quantity=3, currency="EUR")
calculate_total(9.99, "3")  # mypy error: [arg-type]
calculate_total(9.99)  # mypy error: [call-arg]
calculate_total(9.99, 3, "EUR")  # mypy error: [call-arg]
calculate_total(9.99, 3, region="EU")  # mypy error: [call-arg]
total = calculate_total(9.99, 3)
total.upper()  # mypy error: [attr-defined]`,
      explanation:
        "mypy --strict reports exactly the five marked lines: a str where an int belongs [arg-type], a missing positional argument [call-arg], a keyword-only argument passed positionally [call-arg], an unknown keyword [call-arg], and a float used as a str [attr-defined]. The valid calls above them, including the keyword form, pass.",
    },
    {
      type: "text",
      content:
        "3. Static signatures and runtime metadata. ParamSpec changes what the type checker believes; it adds no runtime check. functools.wraps does the runtime half: it copies __name__, __doc__ and other attributes, and sets __wrapped__, which inspect.signature follows, so help(), logs and frameworks that inspect signatures see the original. Without wraps, the wrapper reports its own name and its *args, **kwargs signature. Neither one validates a call's argument types at runtime; a bad call still runs until it fails.",
    },
    {
      type: "code",
      language: "python",
      code: `"""At runtime, functools.wraps keeps metadata; ParamSpec checks nothing."""

import inspect
from collections.abc import Callable
from functools import wraps
from typing import ParamSpec, TypeVar

P = ParamSpec("P")
R = TypeVar("R")


def bare(func: Callable[P, R]) -> Callable[P, R]:
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        return func(*args, **kwargs)

    return wrapper


def wrapped(func: Callable[P, R]) -> Callable[P, R]:
    @wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        return func(*args, **kwargs)

    return wrapper


def calculate_total(price: float, quantity: int) -> float:
    """Price times quantity."""
    return price * quantity


def test_without_wraps_the_wrapper_shows_its_own_identity():
    f = bare(calculate_total)
    assert f.__name__ == "wrapper" and f.__doc__ is None
    assert str(inspect.signature(f)) == "(*args: P.args, **kwargs: P.kwargs) -> ~R"


def test_wraps_copies_name_doc_and_points_at_the_original():
    f = wrapped(calculate_total)
    assert (f.__name__, f.__doc__) == ("calculate_total", "Price times quantity.")
    assert f.__wrapped__ is calculate_total  # type: ignore[attr-defined]
    assert str(inspect.signature(f)) == "(price: float, quantity: int) -> float"


def test_paramspec_does_not_check_calls_at_runtime():
    f = wrapped(calculate_total)
    assert f(2, "3") == "33"  # type: ignore[arg-type]  # int * str: silently wrong`,
      explanation:
        "The last test shows the limit: through the typed, wrapped decorator, f(2, '3') returns '33'. Only a type checker, or a runtime validator, would have stopped it.",
    },
    {
      type: "text",
      content:
        "4. Keep runnable and failing examples apart. A file with deliberately invalid calls can't also be a test that runs: the calls would fail, or worse, succeed. Keep static examples in their own files, mark each line that must fail with the expected error code, and have a test run the type checker over them and compare. If a mypy upgrade stops reporting one, or starts reporting a line you call valid, the test fails and the lesson's claim gets fixed. This lesson's static files are checked that way, with mypy --strict, on every change.",
    },
    {
      type: "text",
      content:
        "15-MINUTE LAB: Preserve the Contract, a graded challenge in the Proving Grounds. Write retry(times, on) and audited(log), typed with ParamSpec and wrapped with functools.wraps. Hidden tests check the metadata and signature through stacked decorators, that a bad call still raises TypeError through the wrapper, exactly how many attempts are made, and what is logged before a call that fails.",
    },
    {
      type: "text",
      content:
        "5. Debrief. Callable[..., Any] turns a decorated function into 'anything goes' for the type checker. Callable[P, R] with P.args, P.kwargs and a TypeVar keeps parameters, keyword-only markers and the return type. functools.wraps keeps the runtime identity. Neither validates values at runtime: at a trust boundary, that's a validator's job, which the next lesson takes up for dictionaries.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Why use ParamSpec instead of Callable[..., Any] for a decorator? Because the decorator's type is what the type checker uses for every decorated function. With Callable[..., Any], wrong arguments and misused results all type-check. With Callable[P, R] the decorated function keeps its exact parameters and return type, so mistakes are caught where they're written. It's a static guarantee only: pair it with functools.wraps for runtime metadata, and validate untrusted input at runtime separately.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A wrapper should be invisible to its callers: the same parameters, the same result, the same name. Say so to the type checker with ParamSpec, and to the runtime with functools.wraps.",
    },
  ],
  simulationId: "sim-preserve-the-contract",
  quizId: "quiz-preserve-the-contract",
  tags: ["typing", "paramspec", "decorators", "mypy", "functools"],
  published: true,
  version: 1,
});
