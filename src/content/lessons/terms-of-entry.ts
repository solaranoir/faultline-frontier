import { LessonSchema } from "../../schemas/lesson";

/** Issue 343: the Annotated section of Test the Assumptions, expanded into its own lesson. */
export const termsOfEntryLesson = LessonSchema.parse({
  id: "lesson-terms-of-entry",
  slug: "terms-of-entry",
  title: "Terms of Entry: Annotated, Runtime Validation, and API Boundaries",
  summary:
    "Annotated attaches metadata to a type without changing it. See who reads that metadata, build a small validator from it with the standard library, then let FastAPI enforce and document the same boundary, and test both sides of every limit.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-check-the-papers",
  estimatedMinutes: 30,
  learningObjectives: [
    "Explain what Annotated adds: to Python and type checkers the type is unchanged, and the metadata is for whoever asks for it.",
    "Read metadata with get_type_hints(include_extras=True) and build a small runtime validator from it.",
    "Distinguish static typing, runtime validation and API documentation as separate consumers of the same declaration.",
    "Test accepted and rejected boundaries, defaults, malformed input and the response content.",
    "Use FastAPI's Query metadata to validate and document a parameter, and know when a framework is available.",
  ],
  prerequisites: [
    "Terms of the Treaty: Service Contracts and Compatibility",
    "The Gatekeeper: Reusable Attribute Validation with Python Descriptors",
    "The Dispatch Manifest: TypedDict at the Boundary",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The observations endpoint takes a limit between 1 and 100, defaulting to 20. That rule lives in a docstring, a validation branch and the API docs, and they have drifted apart. typing.Annotated lets one declaration carry it: the type stays int, and the bounds ride along as metadata for whatever needs them. This lesson builds a small consumer of that metadata by hand, then shows the framework version, so it is clear which part is Python and which part is FastAPI.",
    },
    {
      type: "text",
      content:
        "1. Metadata is only data. Annotated[int, Range(ge=1, le=100)] is int to Python and to a type checker; calling the function with 500 works. The metadata does nothing until something reads it. get_type_hints() strips it by default, and include_extras=True keeps it, so a validator, a serializer and a documentation generator can each pick out the items they understand and ignore the rest. Nested Annotated flattens: an alias Limit = Annotated[int, Range(ge=1)] can be reused and extended.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass
from typing import Annotated, get_args, get_origin, get_type_hints


@dataclass(frozen=True)
class Range:
    ge: int | None = None
    le: int | None = None


def observations(
    limit: Annotated[int, Range(ge=1, le=100)] = 20,
) -> list[str]:
    return [f"obs-{i}" for i in range(limit)]


def test_to_python_and_type_checkers_it_is_an_int():
    assert (
        get_type_hints(observations)["limit"] is int
    )  # metadata stripped by default
    assert observations(3) == [
        "obs-0",
        "obs-1",
        "obs-2",
    ]  # nothing is enforced at call time
    assert len(observations(500)) == 500  # Range is only data


def test_metadata_is_there_for_whoever_asks():
    hint = get_type_hints(observations, include_extras=True)["limit"]
    assert get_origin(hint) is Annotated
    assert get_args(hint) == (int, Range(ge=1, le=100))


def test_nested_annotated_flattens():
    Limit = Annotated[int, Range(ge=1)]
    assert get_args(Annotated[Limit, "docs"]) == (int, Range(ge=1), "docs")`,
      explanation:
        "Range here is an ordinary frozen dataclass. The first test is the important one: nothing is enforced at call time. Static typing, runtime validation and documentation are three different consumers, and each must be wired up.",
    },
    {
      type: "text",
      content:
        "2. A boundary validator. A query string arrives as text, so validation is conversion plus constraints. Convert strictly: \"1.5\", \"\" and \"ten\" are not integers, and int(\"1.5\") raising is not the only case, since float-then-int would quietly accept it. Then check each constraint, and report every problem with where it was and what came in, rather than stopping at the first. A default fills in an absent parameter and is not itself validated: frameworks trust the code's defaults, so a default that breaks its own Range is a bug no request can catch.",
    },
    {
      type: "code",
      language: "python",
      code: `import re
from typing import Annotated, get_args, get_origin, get_type_hints

from test_ex1_annotated import Range

_INT = re.compile(r"[+-]?\\d+")


def parse_query(func, raw: dict[str, str]) -> dict:
    """A tiny metadata consumer: convert, check Range, report it all."""
    hints = get_type_hints(func, include_extras=True)
    defaults = func.__defaults__ or ()
    names = func.__code__.co_varnames[: func.__code__.co_argcount]
    defaults = dict(
        zip(names[len(names) - len(defaults) :], defaults, strict=True)
    )
    values, errors = {}, []
    for name in names:
        base, *metadata = (
            get_args(hints[name])
            if get_origin(hints[name]) is Annotated
            else (hints[name],)
        )
        if name not in raw:
            if name in defaults:
                values[name] = defaults[name]
            else:
                errors.append((name, "missing"))
            continue
        if base is int and not _INT.fullmatch(raw[name]):
            errors.append((name, "int_parsing"))
            continue
        value = base(raw[name])
        for item in metadata:
            if (
                isinstance(item, Range)
                and item.ge is not None
                and value < item.ge
            ):
                errors.append((name, "greater_than_equal"))
            if (
                isinstance(item, Range)
                and item.le is not None
                and value > item.le
            ):
                errors.append((name, "less_than_equal"))
        values[name] = value
    if errors:
        raise ValueError(errors)
    return values`,
      explanation:
        "About thirty lines of standard library: read the hints with their extras, split the base type from the metadata, convert, apply every Range, collect the errors.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest
from boundary import parse_query
from test_ex1_annotated import observations


@pytest.mark.parametrize(
    ("text", "expected"), [("1", 1), ("100", 100), ("+7", 7)]
)
def test_accepted(text, expected):
    assert parse_query(observations, {"limit": text}) == {"limit": expected}


@pytest.mark.parametrize(
    ("text", "problem"),
    [
        ("0", "greater_than_equal"),
        ("101", "less_than_equal"),
        ("1.5", "int_parsing"),
        ("", "int_parsing"),
        ("ten", "int_parsing"),
    ],
)
def test_rejected(text, problem):
    with pytest.raises(ValueError) as info:
        parse_query(observations, {"limit": text})
    assert info.value.args[0] == [("limit", problem)]


def test_the_default_is_used_and_not_validated():
    assert parse_query(observations, {}) == {"limit": 20}`,
      explanation:
        "Parametrized tests on both sides of both bounds, plus malformed input. 1 and 100 are accepted, 0 and 101 are rejected, and the error names the parameter and the rule.",
    },
    {
      type: "text",
      content:
        "3. The framework version. FastAPI reads Query(ge=1, le=100) from the same Annotated declaration, validates the parameter, returns 422 with a structured error, and writes the bounds into the OpenAPI schema. The runner's project sandbox includes FastAPI and its TestClient, so this example runs in the Proving Grounds' project mode; the graded challenge uses only the standard library, because it runs where FastAPI isn't installed.",
    },
    {
      type: "code",
      language: "python",
      code: `from typing import Annotated

from fastapi import FastAPI, Query
from fastapi.testclient import TestClient

app = FastAPI()


@app.get("/observations")
def get_observations(limit: Annotated[int, Query(ge=1, le=100)] = 20):
    return {"limit": limit}


client = TestClient(app)


def test_both_sides_of_both_bounds():
    assert client.get("/observations").json() == {"limit": 20}
    assert client.get("/observations", params={"limit": 1}).json() == {
        "limit": 1
    }
    assert client.get("/observations", params={"limit": 100}).json() == {
        "limit": 100
    }
    for bad, kind in (
        (0, "greater_than_equal"),
        (101, "less_than_equal"),
        ("ten", "int_parsing"),
    ):
        response = client.get("/observations", params={"limit": bad})
        assert response.status_code == 422
        assert response.json()["detail"][0]["type"] == kind
        assert response.json()["detail"][0]["loc"] == ["query", "limit"]


def test_the_same_metadata_documents_the_endpoint():
    (parameter,) = app.openapi()["paths"]["/observations"]["get"][
        "parameters"
    ]
    assert parameter["schema"] == {
        "type": "integer",
        "maximum": 100,
        "minimum": 1,
        "default": 20,
        "title": "Limit",
    }
    assert parameter["required"] is False`,
      explanation:
        "The response tests check the status, the error type and its location, not just the status. The last test shows the payoff: one declaration produced both the validation and the documented schema.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Test the response content, not only the status code. A 422 for the wrong reason, a missing field or a typo in the error location still passes a status-only test. Assert the error type and location for each rejected case.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: Check the Papers, a graded challenge in the Proving Grounds. Build parse, call and describe from Annotated metadata with the standard library: strict conversion, inclusive Range, Length and Pattern constraints, every error collected in order, extras rejected, defaults trusted, handler bugs left alone, and an OpenAPI-style description from the same declarations.",
    },
    {
      type: "text",
      content:
        "4. Debrief. Annotated keeps the type honest and moves the rules next to it, but only consumers make the rules real. Build or choose the consumer deliberately, test both sides of every boundary and malformed input, and check what the response says. When FastAPI is available, let it validate and document from the same metadata; when it isn't, the same declaration still drives a small validator.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: What does Annotated do at runtime? Nothing on its own: the annotation is the base type plus metadata stored with it. Tools such as FastAPI, Pydantic or your own validator read the metadata (typing.get_type_hints with include_extras=True) and act on it, while type checkers see only the base type. Follow-up: how do you test a validated parameter? Both sides of each limit, malformed input, the default, and the error body, not just the status code.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Declare a boundary once, next to the type, and test every consumer of that declaration from both sides of the limit.",
    },
  ],
  simulationId: "sim-terms-of-entry",
  quizId: "quiz-terms-of-entry",
  tags: ["typing", "annotated", "validation", "api-boundaries", "python"],
  published: true,
  version: 1,
});
