"""Turns untrusted sandbox artifacts into a trusted verdict.

Everything read from SandboxResult was produced inside the sandbox, so it is
parsed defensively: unknown tests are ignored, missing tests fail, points come
only from the server-side challenge definition, and text is sanitized.
"""

import json
import re
from dataclasses import dataclass
from typing import Any

from .challenges import ChallengeDefinition
from .limits import MAX_OUTPUT_CHARS, MAX_RESULTS_BYTES
from .models import (
    HiddenTestResult,
    Output,
    PublicTestResult,
    TestOutcome,
    TestResult,
    Verdict,
)
from .sandbox import SandboxResult

_ANSI = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]|\x1b[@-Z\\-_]")
_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")
_SOLUTION_PATH = re.compile(r"(?:[\w./-]*/)?solution\.py")
# Where the harness writes an expedition's workspace and tests (harness/run.py).
_PROJECT_ROOT = re.compile(r"/tmp/(?:work|tests)/")  # noqa: S108 (a pattern, not a path)
_FRAME = re.compile(r'^\s*File "([^"]+)"')
_OUTCOMES: set[str] = {"passed", "failed", "error", "skipped"}


@dataclass(frozen=True)
class GradedResult:
    verdict: Verdict
    score: int
    points_earned: int
    points_possible: int
    tests: list[TestResult]
    output: Output
    message: str | None


def clean_text(text: str, limit: int = MAX_OUTPUT_CHARS) -> tuple[str, bool]:
    """Strip terminal escapes and control characters, then truncate."""
    cleaned = _CONTROL.sub("", _ANSI.sub("", text))
    if len(cleaned) > limit:
        return cleaned[:limit], True
    return cleaned, False


def sanitize_message(text: str) -> str:
    """Hide sandbox paths and harness/pytest internals from tracebacks."""
    kept: list[str] = []
    skip_frame = False
    for line in text.splitlines():
        frame = _FRAME.match(line)
        if frame:
            path = frame.group(1)
            skip_frame = any(part in path for part in ("/harness/", "_pytest", "pluggy"))
        elif not line.startswith((" ", "\t")):
            skip_frame = False
        if not skip_frame:
            kept.append(_PROJECT_ROOT.sub("", _SOLUTION_PATH.sub("solution.py", line)))
    return clean_text("\n".join(kept))[0]


def parse_events(raw: bytes | None) -> list[dict[str, Any]]:
    if not raw:
        return []
    events: list[dict[str, Any]] = []
    for line in raw[:MAX_RESULTS_BYTES].decode("utf-8", errors="replace").splitlines():
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(event, dict) and isinstance(event.get("event"), str):
            events.append(event)
    return events


def _output(result: SandboxResult, events: list[dict[str, Any]]) -> Output:
    """Learner output: the harness's "output" event if present, else raw streams.

    The Docker sandbox captures learner prints inside the sandbox and reports
    them as an event; the event is untrusted text like everything else.
    """
    reported = next((e for e in events if e["event"] == "output"), None)
    if reported is not None:
        raw_out, raw_err = reported.get("stdout"), reported.get("stderr")
        already_truncated = reported.get("truncated") is True
    else:
        raw_out = result.stdout.decode("utf-8", errors="replace")
        raw_err = result.stderr.decode("utf-8", errors="replace")
        already_truncated = False

    stdout, out_truncated = clean_text(raw_out if isinstance(raw_out, str) else "")
    stderr, err_truncated = clean_text(raw_err if isinstance(raw_err, str) else "")
    return Output(
        stdout=stdout,
        stderr=stderr,
        truncated=already_truncated or out_truncated or err_truncated,
    )


def _internal_error(challenge: ChallengeDefinition, output: Output) -> GradedResult:
    return GradedResult(
        verdict="internal_error",
        score=0,
        points_earned=0,
        points_possible=challenge.points_possible,
        tests=[],
        output=output,
        message=None,
    )


# Higher is worse. Unknown outcomes rank as errors.
_SEVERITY = {"passed": 0, "skipped": 1, "failed": 2, "error": 3}


def _worst_per_test(events: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """One event per test ID: its worst outcome, with durations summed.

    A test ID can report more than once: each parametrized case, and a
    teardown error after the call. Taking the worst means a failing case
    cannot hide behind a passing one, and a later forged "passed" event
    cannot upgrade a real failure.
    """
    worst: dict[str, dict[str, Any]] = {}
    for event in events:
        test_id = event.get("testId")
        if event["event"] != "test" or not isinstance(test_id, str):
            continue
        current = worst.get(test_id)
        if current is None:
            worst[test_id] = dict(event)
            continue
        duration = event.get("durationMs")
        total = current.get("durationMs")
        if _severity(event) > _severity(current):
            worst[test_id] = dict(event)
        if isinstance(duration, int | float) and isinstance(total, int | float):
            worst[test_id]["durationMs"] = total + duration
    return worst


def _severity(event: dict[str, Any]) -> int:
    return _SEVERITY.get(str(event.get("outcome")), _SEVERITY["error"])


def grade(challenge: ChallengeDefinition, result: SandboxResult) -> GradedResult:
    events = parse_events(result.results)
    output = _output(result, events)

    if result.exit_reason == "failed_to_start":
        return _internal_error(challenge, output)

    kinds = {event["event"] for event in events}

    # If the harness never started, the platform failed, not the learner.
    if "start" not in kinds:
        return _internal_error(challenge, output)

    syntax = next((e for e in events if e["event"] == "syntax_error"), None)
    if syntax is not None:
        return GradedResult(
            verdict="syntax_error",
            score=0,
            points_earned=0,
            points_possible=challenge.points_possible,
            tests=[],
            output=output,
            message=sanitize_message(str(syntax.get("message", "SyntaxError"))),
        )

    reported = _worst_per_test(events)

    collection_error = next((e for e in events if e["event"] == "collection_error"), None)
    ended = "end" in kinds

    message: str | None = None
    if result.exit_reason == "timeout":
        verdict: Verdict = "timeout"
        message = f"Time limit of {challenge.time_limit_seconds}s exceeded."
    elif result.exit_reason == "oom":
        verdict = "memory_limit"
        message = f"Memory limit of {challenge.memory_limit_mb} MB exceeded."
    elif collection_error is not None:
        verdict = "runtime_error"
        message = sanitize_message(str(collection_error.get("message", "")))
    elif not ended:
        verdict = "runtime_error"
        message = "Your code exited before all tests finished."
    else:
        verdict = "accepted"  # refined below

    complete_run = verdict == "accepted"
    tests: list[TestResult] = []
    for test in challenge.tests:
        event = reported.get(test.test_id)
        if event is None and not complete_run:
            continue  # killed or crashed: report only tests that finished

        raw_outcome = event.get("outcome") if event else "failed"
        outcome: TestOutcome = raw_outcome if raw_outcome in _OUTCOMES else "error"  # type: ignore[assignment]
        earned = test.points if outcome == "passed" else 0

        if test.visibility == "hidden":
            tests.append(
                HiddenTestResult(
                    test_id=test.test_id,
                    outcome=outcome,
                    points_earned=earned,
                    points_possible=test.points,
                )
            )
            continue

        detail: str | None = None
        if outcome != "passed":
            raw_message = event.get("message") if event else None
            detail = (
                sanitize_message(raw_message)
                if isinstance(raw_message, str) and raw_message
                else "This test did not report a result."
            )
        duration = event.get("durationMs") if event else None
        tests.append(
            PublicTestResult(
                test_id=test.test_id,
                outcome=outcome,
                points_earned=earned,
                points_possible=test.points,
                duration_ms=float(duration) if isinstance(duration, int | float) else 0.0,
                message=detail,
            )
        )

    if complete_run:
        verdict = "accepted" if all(t.outcome == "passed" for t in tests) else "rejected"

    points_earned = sum(t.points_earned for t in tests)
    points_possible = challenge.points_possible
    return GradedResult(
        verdict=verdict,
        score=round(points_earned / points_possible * 100),
        points_earned=points_earned,
        points_possible=points_possible,
        tests=tests,
        output=output,
        message=message,
    )
