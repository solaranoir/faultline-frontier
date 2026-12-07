"""Sandbox entry point: compile the solution, run the challenge tests, report results.

Two modes:

    python run.py --stdio
        Used by the Docker sandbox. Reads {"solution", "tests", "testsFilename"} as
        JSON from stdin, writes files under $TMPDIR (a size-limited tmpfs), and
        writes results to the ORIGINAL stdout. Before any learner code runs, file
        descriptors 1 and 2 are redirected to files in the tmpfs, so learner prints
        never reach the results channel; they are reported as an "output" event.

    python run.py --solution S --tests T --results R
    python run.py --project PAYLOAD.json --root DIR --results R
        Writes results to file R; learner output goes to this process's stdout.
        Used by tests that run the harness directly on trusted reference code.

Expedition runs (ADR 0005) send {"files": {path: text}, "tests": {name: text}}
instead. Files are written under $TMPDIR/work and tests under $TMPDIR/tests, each
path checked again here (the API has already validated them against the
definition); the tests' directory comes first on sys.path so no file of the
learner's can shadow a test module or conftest.py.

Results are JSON Lines, one event per line, flushed as they happen so a killed
run still reports the tests that finished:

    {"event": "start"}
    {"event": "syntax_error", "message": "...", "line": 3}
    {"event": "collection_error", "message": "..."}
    {"event": "test", "testId": "...", "outcome": "passed", "durationMs": 1.2, "message": null}
    {"event": "output", "stdout": "...", "stderr": "...", "truncated": false}
    {"event": "end", "exitStatus": 0}

Learner code shares this process and could still tamper with grading (for
example by writing to the saved results descriptor). That only affects the
learner's own score and is an accepted risk (contract, section 5).
"""

import argparse
import json
import os
import re
import sys
import tempfile
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest

Emit = Callable[[dict[str, Any]], None]

MAX_MESSAGE_CHARS = 16 * 1024
MAX_OUTPUT_CHARS = 16 * 1024
MAX_INPUT_CHARS = 2 * 1024 * 1024

# Mirrors faultline_runner.expeditions.SAFE_PATH: relative, lower-case, no dot segments.
SAFE_PATH = re.compile(r"^[a-z_][a-z0-9_]*(/[a-z_][a-z0-9_]*)*\.(py|sql|md)$")
TEST_FILE = re.compile(r"^(conftest|tests_[a-z0-9_]+|support_[a-z0-9_]+)\.py$")

# Contract section 4: learner code sees only these environment variables
# (plus PYTEST_VERSION, which pytest sets itself once it starts).
ALLOWED_ENV = {
    "PATH",
    "HOME",
    "TMPDIR",
    "LANG",
    "PYTHONHASHSEED",
    "PYTHONDONTWRITEBYTECODE",
    "PYTHONUNBUFFERED",
    # Expedition runs: the scenario seed (ADR 0005 §8), set from the payload.
    "FRONTIER_SEED",
}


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
        if report.when == "teardown" and not report.failed:
            return
        if report.when == "call" or not report.passed:
            # A failing fixture (setup or teardown) is an error; otherwise
            # passed | failed | skipped. The grader keeps the worst report per test.
            outcome = "error" if report.when != "call" and report.failed else report.outcome
            self.emit(
                {
                    "event": "test",
                    "testId": _test_id(report.nodeid),
                    "outcome": outcome,
                    "durationMs": round(report.duration * 1000, 3),
                    "message": _truncate(report.longreprtext) if report.failed else None,
                }
            )


def _format_syntax_error(
    error: SyntaxError | ValueError, filename: str = "solution.py"
) -> tuple[str, int | None]:
    if isinstance(error, SyntaxError):
        lines = [f'File "{filename}", line {error.lineno}']
        if error.text:
            lines.append("    " + error.text.rstrip("\n"))
            if error.offset:
                lines.append("    " + " " * (error.offset - 1) + "^")
        lines.append(f"{type(error).__name__}: {error.msg}")
        return "\n".join(lines), error.lineno
    return f"ValueError in {filename}: {error}", None


def _run_tests(solution: Path, tests: Path, emit: Emit) -> int | None:
    """Emit start, then a syntax error or per-test results. None if no tests ran."""
    emit({"event": "start"})

    source = solution.read_text(encoding="utf-8", errors="replace")
    try:
        compile(source, "solution.py", "exec")
    except (SyntaxError, ValueError) as error:
        message, line = _format_syntax_error(error)
        emit({"event": "syntax_error", "message": message, "line": line})
        return None

    sys.path.insert(0, str(solution.parent))
    return int(
        pytest.main(
            [
                str(tests),
                "-s",  # learner prints go to file descriptor 1
                "-p",
                "no:terminal",  # keep pytest's own output out of it
                "-p",
                "no:cacheprovider",
                "--rootdir",
                str(tests.parent),
                "-o",
                "python_files=tests_*.py",
            ],
            plugins=[ResultsPlugin(emit)],
        )
    )


def _pytest(tests: Path, emit: Emit) -> int:
    return int(
        pytest.main(
            [
                str(tests),
                "-s",
                "-p",
                "no:terminal",
                "-p",
                "no:cacheprovider",
                "--rootdir",
                str(tests),
                "--confcutdir",
                str(tests),
                "-o",
                "python_files=tests_*.py",
            ],
            plugins=[ResultsPlugin(emit)],
        )
    )


def _write_tree(base: Path, files: dict[str, str], pattern: re.Pattern[str]) -> None:
    """Write each file under base. Refuses any path the pattern doesn't allow, and
    anything that would resolve outside base."""
    base.mkdir(parents=True, exist_ok=True)
    root = base.resolve()
    for path, content in files.items():
        if not isinstance(path, str) or not pattern.match(path) or not isinstance(content, str):
            raise ValueError(f"refused file {path!r}")
        target = root / path
        if not target.resolve().is_relative_to(root):
            raise ValueError(f"refused file {path!r}")
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("x", encoding="utf-8") as handle:
            handle.write(content)


def run_project(payload: dict[str, Any], root: Path, emit: Emit) -> int | None:
    """Write the workspace and its tests under root, then run the tests.

    Emits start, then a syntax error naming the file, or per-test results.
    None if no tests ran.
    """
    files, tests = payload.get("files"), payload.get("tests")
    if not isinstance(files, dict) or not isinstance(tests, dict) or not tests:
        raise ValueError("a project run needs files and tests")
    seed = payload.get("seed")
    if seed is not None:
        if not isinstance(seed, int) or isinstance(seed, bool):
            raise ValueError("the seed must be an integer")
        os.environ["FRONTIER_SEED"] = str(seed)
    work, tests_dir = root / "work", root / "tests"
    _write_tree(work, files, SAFE_PATH)
    _write_tree(tests_dir, tests, TEST_FILE)

    emit({"event": "start"})
    for path in sorted(files):
        if not path.endswith(".py"):
            continue
        try:
            compile(files[path], path, "exec")
        except (SyntaxError, ValueError) as error:
            message, line = _format_syntax_error(error, path)
            emit({"event": "syntax_error", "message": message, "line": line, "path": path})
            return None

    # Tests first, then the workspace: nothing the learner writes shadows a test module.
    sys.path[:0] = [str(tests_dir), str(work)]
    return _pytest(tests_dir, emit)


def _emitter(stream: Any) -> Emit:
    def emit(event: dict[str, Any]) -> None:
        stream.write(json.dumps(event) + "\n")
        stream.flush()

    return emit


def run_files(solution: Path, tests: Path, results: Path) -> int:
    with results.open("a", encoding="utf-8") as out:
        emit = _emitter(out)
        exit_status = _run_tests(solution, tests, emit)
        if exit_status is not None:
            emit({"event": "end", "exitStatus": exit_status})
    return 0


def _read_capped(path: Path) -> tuple[str, bool]:
    with path.open(encoding="utf-8", errors="replace") as handle:
        text = handle.read(MAX_OUTPUT_CHARS + 1)
    return text[:MAX_OUTPUT_CHARS], len(text) > MAX_OUTPUT_CHARS


def run_stdio() -> int:
    for key in list(os.environ):
        if key not in ALLOWED_ENV:
            del os.environ[key]

    payload = json.loads(sys.stdin.read(MAX_INPUT_CHARS))
    project = "files" in payload
    if project:
        # Expedition files live at fixed paths: $TMPDIR/work and $TMPDIR/tests.
        root = Path(tempfile.gettempdir())
        outputs = Path(tempfile.mkdtemp(prefix="run-"))
        solution = tests = root  # unused in a project run
    else:
        tests_name = Path(payload["testsFilename"]).name
        if not tests_name.startswith("tests_") or not tests_name.endswith(".py"):
            raise ValueError(f"unexpected tests filename {tests_name!r}")
        root = outputs = Path(tempfile.mkdtemp(prefix="run-"))
        work = root / "work"
        work.mkdir()
        solution = work / "solution.py"
        tests = work / tests_name
        solution.write_text(payload["solution"], encoding="utf-8")
        tests.write_text(payload["tests"], encoding="utf-8")

    # Keep the real stdout as the results channel, then point fds 1 and 2 at
    # files so nothing the learner prints can land in it.
    results = os.fdopen(os.dup(1), "w", encoding="utf-8")
    emit = _emitter(results)

    learner_out = outputs / "stdout.txt"
    learner_err = outputs / "stderr.txt"
    sys.stdout.flush()
    sys.stderr.flush()
    for fd, path in ((1, learner_out), (2, learner_err)):
        target = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        os.dup2(target, fd)
        os.close(target)

    exit_status = run_project(payload, root, emit) if project else _run_tests(solution, tests, emit)

    sys.stdout.flush()
    sys.stderr.flush()
    stdout, out_truncated = _read_capped(learner_out)
    stderr, err_truncated = _read_capped(learner_err)
    emit(
        {
            "event": "output",
            "stdout": stdout,
            "stderr": stderr,
            "truncated": out_truncated or err_truncated,
        }
    )
    if exit_status is not None:
        emit({"event": "end", "exitStatus": exit_status})
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--stdio", action="store_true")
    parser.add_argument("--solution", type=Path)
    parser.add_argument("--tests", type=Path)
    parser.add_argument("--results", type=Path)
    parser.add_argument("--project", type=Path)
    parser.add_argument("--root", type=Path)
    args = parser.parse_args(argv)

    if args.stdio:
        return run_stdio()
    if args.project:
        if not (args.root and args.results):
            parser.error("--root and --results are required with --project")
        payload = json.loads(args.project.read_text(encoding="utf-8"))
        with args.results.open("a", encoding="utf-8") as out:
            emit = _emitter(out)
            exit_status = run_project(payload, args.root, emit)
            if exit_status is not None:
                emit({"event": "end", "exitStatus": exit_status})
        return 0
    if not (args.solution and args.tests and args.results):
        parser.error("--solution, --tests and --results are required without --stdio")
    return run_files(args.solution, args.tests, args.results)


if __name__ == "__main__":
    sys.exit(main())
