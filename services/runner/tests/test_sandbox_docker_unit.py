"""Supervisor tests against a fake Docker CLI (tests/fake_docker.py).

They check the isolation flags, that learner source travels only over stdin,
and how exits map to verdicts, without needing Docker.
"""

import asyncio
import dataclasses
import json
import sys
from pathlib import Path

import pytest

from faultline_runner.challenges import CHALLENGES
from faultline_runner.grading import grade
from faultline_runner.sandbox import SandboxRequest
from faultline_runner.sandbox_docker import (
    CONTAINER_LABEL,
    DockerSandbox,
    DockerSandboxConfig,
    _exit_reason,
    _read_capped,
)

FAKE_DOCKER = Path(__file__).with_name("fake_docker.py")
CHALLENGE = CHALLENGES["challenge-stale-marshal"]
SECRET_SOURCE = "SECRET_LEARNER_SOURCE = 1\n"


@pytest.fixture
def fake_docker(tmp_path, monkeypatch):
    monkeypatch.setenv("FAKE_DOCKER_DIR", str(tmp_path))

    def make(mode: str = "ok", **config) -> DockerSandbox:
        monkeypatch.setenv("FAKE_DOCKER_MODE", mode)
        wrapper = tmp_path / "docker"
        wrapper.write_text(f'#!/bin/sh\nexec "{sys.executable}" "{FAKE_DOCKER}" "$@"\n')
        wrapper.chmod(0o755)
        return DockerSandbox(
            DockerSandboxConfig(docker=str(wrapper), startup_grace_seconds=0.5, **config)
        )

    return make


def calls(tmp_path: Path) -> list[list[str]]:
    return [json.loads(line) for line in (tmp_path / "calls.jsonl").read_text().splitlines()]


def run(sandbox: DockerSandbox, source: str = SECRET_SOURCE, challenge=CHALLENGE):
    return asyncio.run(sandbox.run(SandboxRequest(challenge, source)))


def test_run_applies_every_isolation_flag(fake_docker, tmp_path):
    run(fake_docker())
    args = next(c for c in calls(tmp_path) if c[0] == "run")
    joined = " ".join(args)

    for flag in (
        "--network none",
        "--read-only",
        "--cap-drop ALL",
        "--security-opt no-new-privileges",
        "--user 10001:10001",
        "--log-driver none",
        "--pids-limit 64",
        f"--memory {CHALLENGE.memory_limit_mb}m",
        f"--memory-swap {CHALLENGE.memory_limit_mb}m",
        f"--label {CONTAINER_LABEL}",
        "--ulimit core=0:0",
    ):
        assert flag in joined, flag
    assert "/tmp:rw,nosuid,nodev,size=16m" in args
    assert f"cpu={CHALLENGE.time_limit_seconds + 1}:{CHALLENGE.time_limit_seconds + 2}" in args
    assert args[-1] == "faultline-runner-sandbox:py3.12"
    # Nothing is mounted from the host and no environment is passed in.
    assert not {"-v", "--volume", "--mount", "-e", "--env", "--env-file", "--privileged"} & set(
        args
    )


def test_gvisor_runtime_is_optional(fake_docker, tmp_path):
    run(fake_docker(runtime="runsc"))
    args = next(c for c in calls(tmp_path) if c[0] == "run")
    assert args[args.index("--runtime") + 1] == "runsc"


def test_source_travels_only_over_stdin(fake_docker, tmp_path):
    run(fake_docker())
    for call in calls(tmp_path):
        assert SECRET_SOURCE.strip() not in " ".join(call)

    payload = json.loads((tmp_path / "stdin.json").read_text())
    assert payload["solution"] == SECRET_SOURCE
    assert payload["testsFilename"] == "tests_stale_marshal.py"
    assert payload["tests"] == CHALLENGE.test_module.read_text()


def test_successful_run_returns_results_and_removes_container(fake_docker, tmp_path):
    result = run(fake_docker())
    assert result.exit_reason == "exited"
    assert b'"event": "end"' in (result.results or b"")
    assert grade(CHALLENGE, result).output.stdout == "hi"

    args = next(c for c in calls(tmp_path) if c[0] == "run")
    assert ["rm", "--force", args[args.index("--name") + 1]] in calls(tmp_path)


def test_wall_clock_timeout_kills_and_keeps_partial_results(fake_docker, tmp_path):
    fast = dataclasses.replace(CHALLENGE, time_limit_seconds=1)
    result = run(fake_docker("partial-then-hang"), challenge=fast)
    assert result.exit_reason == "timeout"
    assert any(c[0] == "kill" for c in calls(tmp_path))

    graded = grade(fast, result)
    assert graded.verdict == "timeout"
    assert [t.test_id for t in graded.tests] == ["fenced_store_initial_write"]


def test_results_flood_is_killed_and_truncated(fake_docker, tmp_path):
    result = run(fake_docker("flood"))
    assert any(c[0] == "kill" for c in calls(tmp_path))
    assert result.exit_reason == "exited"
    assert grade(CHALLENGE, result).verdict == "internal_error"  # no "start" event


def test_docker_failure_is_failed_to_start(fake_docker):
    result = run(fake_docker("docker-error"))
    assert result.exit_reason == "failed_to_start"
    assert grade(CHALLENGE, result).verdict == "internal_error"


def test_missing_docker_binary_is_failed_to_start():
    sandbox = DockerSandbox(DockerSandboxConfig(docker="/nonexistent/docker"))
    assert run(sandbox).exit_reason == "failed_to_start"


def test_sigkill_without_our_kill_is_oom(fake_docker):
    result = run(fake_docker("oom"))
    assert result.exit_reason == "oom"
    assert grade(CHALLENGE, result).verdict == "memory_limit"


@pytest.mark.parametrize(
    ("code", "flags", "expected"),
    [
        (0, {}, "exited"),
        (1, {}, "exited"),
        (137, {}, "oom"),
        (0, {"oom_killed": True}, "oom"),
        (152, {}, "timeout"),
        (137, {"timed_out": True}, "timeout"),
        (137, {"overflowed": True}, "exited"),
        (125, {}, "failed_to_start"),
    ],
)
def test_exit_reason_mapping(code, flags, expected):
    options = {"timed_out": False, "overflowed": False, "oom_killed": False, **flags}
    assert _exit_reason(code, **options) == expected


def test_read_capped_drains_past_the_cap():
    async def scenario():
        reader = asyncio.StreamReader()
        reader.feed_data(b"a" * 10)
        reader.feed_data(b"b" * 10)
        reader.feed_eof()
        overflows = []
        data = await _read_capped(reader, 15, on_overflow=lambda: overflows.append(1))
        return data, overflows

    (data, overflowed), overflows = asyncio.run(scenario())
    assert data == b"a" * 10 + b"b" * 5
    assert overflowed is True
    assert overflows == [1]
