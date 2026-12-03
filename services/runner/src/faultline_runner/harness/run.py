"""Sandbox entry point: compile the solution, run the challenge tests, report results.

Usage (inside the sandbox):
    python run.py --solution /work/solution.py --tests /work/tests_x.py --results /out/results.jsonl

Results are JSON Lines, one event per line, flushed as they happen so a killed
run still reports the tests that finished:

    {"event": "start"}
    {"event": "syntax_error", "message": "...", "line": 3}
    {"event": "collection_error", "message": "..."}
    {"event": "test", "testId": "...", "outcome": "passed", "durationMs": 1.2, "message": null}
    {"event": "end", "exitStatus": 0}

The supervisor reads results only from this file, never from stdout, so learner
prints cannot impersonate results. Learner code shares this process and could
still tamper with grading; that is an accepted risk (contract, section 5).
"""

import argparse
import json
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest

Emit = Callable[[dict[str, Any]], None]

MAX_MESSAGE_CHARS = 16 * 1024


def _test_id(nodeid: str) -> str:
    name = nodeid.split("::")[-1].split("[")[0]
    return name.removeprefix("test_")


def _truncate(text: str) -> str:
    return text if len(text) <= MAX_MESSAGE_CHARS else text[:MAX_MESSAGE_CHARS] + "\n…"


class ResultsPlugin:
    def __init__(self, emit: Emit) -> None:
        self.emit = emit

    def pytest_collectreport(self, report: pytest.CollectReport) -> None:
        if report.failed:
            self.emit({"event": "collection_error", "message": _truncate(report.longreprtext)})

    def pytest_runtest_logreport(self, report: pytest.TestReport) -> None:
        if report.when == "call" or (report.when == "setup" and not report.passed):
            # A failing fixture is an error; otherwise passed | failed | skipped.
            outcome = "error" if report.when == "setup" and report.failed else report.outcome
            self.emit(
                {
                    "event": "test",
                    "testId": _test_id(report.nodeid),
                    "outcome": outcome,
                    "durationMs": round(report.duration * 1000, 3),
                    "message": _truncate(report.longreprtext) if report.failed else None,
                }
            )


def _format_syntax_error(error: SyntaxError | ValueError) -> tuple[str, int | None]:
    if isinstance(error, SyntaxError):
        lines = [f'File "solution.py", line {error.lineno}']
        if error.text:
            lines.append("    " + error.text.rstrip("\n"))
            if error.offset:
                lines.append("    " + " " * (error.offset - 1) + "^")
        lines.append(f"{type(error).__name__}: {error.msg}")
        return "\n".join(lines), error.lineno
    return f"ValueError: {error}", None


def run(solution: Path, tests: Path, results: Path) -> int:
    with results.open("a", encoding="utf-8") as out:

        def emit(event: dict[str, Any]) -> None:
            out.write(json.dumps(event) + "\n")
            out.flush()

        emit({"event": "start"})

        source = solution.read_text(encoding="utf-8", errors="replace")
        try:
            compile(source, "solution.py", "exec")
        except (SyntaxError, ValueError) as error:
            message, line = _format_syntax_error(error)
            emit({"event": "syntax_error", "message": message, "line": line})
            return 0

        sys.path.insert(0, str(solution.parent))
        exit_status = pytest.main(
            [
                str(tests),
                "-s",  # learner prints go to the sandbox's stdout
                "-p",
                "no:terminal",  # keep pytest's own output out of stdout
                "-p",
                "no:cacheprovider",
                "--rootdir",
                str(tests.parent),
                "-o",
                "python_files=tests_*.py",
            ],
            plugins=[ResultsPlugin(emit)],
        )
        emit({"event": "end", "exitStatus": int(exit_status)})
        return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--solution", type=Path, required=True)
    parser.add_argument("--tests", type=Path, required=True)
    parser.add_argument("--results", type=Path, required=True)
    args = parser.parse_args(argv)
    return run(args.solution, args.tests, args.results)


if __name__ == "__main__":
    sys.exit(main())
