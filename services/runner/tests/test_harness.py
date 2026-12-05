"""Runs the real harness against trusted reference code in a subprocess.

These are our own files (reference solutions, starters, deliberately broken
variants), never learner submissions; learner code only runs in a sandbox.
"""

import json
import shutil
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from faultline_runner.challenges import CHALLENGES, ChallengeDefinition
from faultline_runner.grading import grade
from faultline_runner.sandbox import SandboxResult

HARNESS = Path(__file__).parents[1] / "src" / "faultline_runner" / "harness" / "run.py"
REFERENCES = Path(__file__).parent / "reference_solutions"


def run_harness(tmp_path: Path, challenge: ChallengeDefinition, source: str) -> SandboxResult:
    work = tmp_path / "work"
    work.mkdir()
    (work / "solution.py").write_text(source)
    tests = work / challenge.test_module.name
    shutil.copy(challenge.test_module, tests)
    results = tmp_path / "results.jsonl"

    completed = subprocess.run(
        [
            sys.executable,
            str(HARNESS),
            "--solution",
            str(work / "solution.py"),
            "--tests",
            str(tests),
            "--results",
            str(results),
        ],
        capture_output=True,
        timeout=60,
        check=False,
        cwd=work,
    )
    return SandboxResult(
        "exited",
        completed.returncode,
        results.read_bytes() if results.exists() else None,
        completed.stdout,
        completed.stderr,
    )


def reference(challenge: ChallengeDefinition) -> str:
    name = challenge.test_module.stem.removeprefix("tests_")
    return (REFERENCES / f"{name}.py").read_text()


@pytest.mark.parametrize("challenge", CHALLENGES.values(), ids=lambda c: c.id)
def test_reference_solution_is_accepted(tmp_path, challenge):
    result = run_harness(tmp_path, challenge, reference(challenge))
    events = [json.loads(line) for line in result.results.decode().splitlines()]
    reported = [e["testId"] for e in events if e["event"] == "test"]

    # Every declared test exists in the module, and nothing undeclared runs.
    assert sorted(reported) == sorted(t.test_id for t in challenge.tests)
    assert grade(challenge, result).verdict == "accepted"


@pytest.mark.parametrize("challenge", CHALLENGES.values(), ids=lambda c: c.id)
def test_starter_code_is_rejected(tmp_path, challenge):
    graded = grade(challenge, run_harness(tmp_path, challenge, challenge.starter_code))
    assert graded.verdict == "rejected"
    assert graded.score < 100


def test_syntax_errors_are_reported_without_running_tests(tmp_path):
    challenge = CHALLENGES["challenge-stale-marshal"]
    graded = grade(challenge, run_harness(tmp_path, challenge, "def broken(:\n"))
    assert graded.verdict == "syntax_error"
    assert "line 1" in (graded.message or "")


def test_import_time_crash_is_a_runtime_error(tmp_path):
    challenge = CHALLENGES["challenge-stale-marshal"]
    graded = grade(challenge, run_harness(tmp_path, challenge, "raise RuntimeError('boom')\n"))
    assert graded.verdict == "runtime_error"
    assert "boom" in (graded.message or "")


def test_learner_prints_go_to_stdout_not_results(tmp_path):
    challenge = CHALLENGES["challenge-circuit-breaker"]
    source = reference(challenge) + "\nprint('hello from learner')\n"
    result = run_harness(tmp_path, challenge, source)
    assert b"hello from learner" in result.stdout
    assert grade(challenge, result).verdict == "accepted"


def test_hidden_concurrency_test_catches_unsynchronized_store(tmp_path):
    challenge = CHALLENGES["challenge-stale-marshal"]
    racy = """
class FencedStateStore:
    def __init__(self):
        self._records = {}

    def write(self, key, value, token):
        _, stored = self._records.get(key, (None, -1))
        if token < stored:
            return False
        self._records[key] = (value, token)
        return True

    def read(self, key):
        return self._records.get(key)
"""
    graded = grade(challenge, run_harness(tmp_path, challenge, racy))
    hidden = next(t for t in graded.tests if t.test_id == "fenced_store_concurrent_writes")
    assert hidden.outcome == "failed"
    assert graded.verdict == "rejected"


def harness_events(tmp_path: Path, tests_source: str) -> list[dict]:
    tests = tmp_path / "tests_custom.py"
    tests.write_text(tests_source)
    challenge = SimpleNamespace(test_module=tests)
    result = run_harness(tmp_path, challenge, "VALUE = 1\n")  # type: ignore[arg-type]
    return [json.loads(line) for line in result.results.decode().splitlines()]


def test_parametrized_cases_report_under_one_id(tmp_path):
    events = harness_events(
        tmp_path,
        "import pytest\n"
        "from solution import VALUE\n"
        "@pytest.mark.parametrize('expected', [1, 2, 1])\n"
        "def test_value(expected):\n"
        "    assert VALUE == expected\n",
    )
    outcomes = [e["outcome"] for e in events if e["event"] == "test"]
    assert outcomes == ["passed", "failed", "passed"]
    assert {e["testId"] for e in events if e["event"] == "test"} == {"value"}


def test_teardown_failures_are_reported(tmp_path):
    events = harness_events(
        tmp_path,
        "import pytest\n"
        "@pytest.fixture\n"
        "def resource():\n"
        "    yield\n"
        "    raise RuntimeError('cleanup failed')\n"
        "def test_uses_resource(resource):\n"
        "    pass\n",
    )
    reports = [(e["testId"], e["outcome"]) for e in events if e["event"] == "test"]
    assert reports == [("uses_resource", "passed"), ("uses_resource", "error")]
