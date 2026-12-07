"""The boundary between the trusted API and untrusted execution.

A Sandbox receives learner source as opaque text and returns raw, untrusted
artifacts. Grading (grading.py) turns those into a verdict on the trusted side.
"""

import json
import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal, Protocol

from .challenges import ChallengeDefinition, ChallengeTest
from .expeditions import ExpeditionDefinition, workspace_files

ExitReason = Literal["exited", "timeout", "oom", "failed_to_start"]


@dataclass(frozen=True)
class SandboxRequest:
    challenge: ChallengeDefinition
    source: str


@dataclass(frozen=True)
class ProjectRequest:
    """An expedition run (ADR 0005). `files` holds only the learner's editable files,
    already checked by validate_workspace; everything else comes from the definition."""

    expedition: ExpeditionDefinition
    stage_id: str
    files: Mapping[str, str]
    # None: the definition's fixed seed. Only the flakiness gate sets one.
    seed: int | None = None

    def payload(self) -> dict[str, object]:
        return {
            "files": workspace_files(self.expedition, self.stage_id, dict(self.files)),
            "tests": self.expedition.test_files_through(self.stage_id),
            "seed": self.expedition.seed if self.seed is None else self.seed,
        }

    def as_challenge(self) -> ChallengeDefinition:
        """The run as the grader sees it: the stage's cumulative tests, a point each."""
        e = self.expedition
        return ChallengeDefinition(
            id=f"{e.id}/{self.stage_id}",
            python_version="3.12",
            time_limit_seconds=e.time_limit_seconds,
            memory_limit_mb=e.memory_limit_mb,
            tests=tuple(
                ChallengeTest(t.test_id, t.visibility, 1) for _, t in e.tests_through(self.stage_id)
            ),
            test_module=e.tests_dir,
            starter_code="",
        )


AnyRequest = SandboxRequest | ProjectRequest


@dataclass(frozen=True)
class SandboxResult:
    exit_reason: ExitReason
    exit_code: int | None
    # Contents of the harness results file (JSON Lines), or None if absent.
    results: bytes | None
    stdout: bytes
    stderr: bytes


class Sandbox(Protocol):
    async def run(self, request: AnyRequest) -> SandboxResult: ...


_SIMULATED_SYNTAX_ERROR = 'File "solution.py", line 1\nSyntaxError: invalid syntax (simulated)'
_MARKER = re.compile(r"^\s*#\s*fake-verdict:\s*([a-z_]+)\s*$", re.MULTILINE)


class FakeSandbox:
    """A simulated sandbox for development and tests. It NEVER executes code.

    It emits harness-format results so the full grading path is exercised:
    - `# fake-verdict: <verdict>` in the source forces that outcome;
    - unchanged starter code fails every test but the first;
    - anything else passes every test.
    """

    async def run(self, request: AnyRequest) -> SandboxResult:
        if isinstance(request, ProjectRequest):
            # The marker may be in any file; an untouched workspace fails like a starter.
            challenge = request.as_challenge()
            source = "\n".join(request.files.values())
            starter = "\n".join(
                f.content
                for path, f in request.expedition.files_through(request.stage_id).items()
                if path in request.files
            )
        else:
            challenge, source = request.challenge, request.source
            starter = challenge.starter_code
        match = _MARKER.search(source)
        forced = match.group(1) if match else None

        if forced is None:
            forced = "rejected" if source.strip() == starter.strip() else "accepted"

        events: list[dict[str, object]] = []
        if forced == "internal_error":
            return SandboxResult("failed_to_start", None, None, b"", b"")

        events.append({"event": "start"})

        if forced == "syntax_error":
            events.append(
                {
                    "event": "syntax_error",
                    "message": _SIMULATED_SYNTAX_ERROR,
                    "line": 1,
                }
            )
            return self._result("exited", 0, events)

        if forced == "runtime_error":
            events.append(
                {"event": "collection_error", "message": "RuntimeError: boom (simulated)"}
            )
            events.append({"event": "end", "exitStatus": 2})
            return self._result("exited", 0, events)

        finished = challenge.tests
        if forced in ("timeout", "memory_limit"):
            finished = challenge.tests[: (len(challenge.tests) + 1) // 2]

        for index, test in enumerate(finished):
            passed = forced == "accepted" or (forced == "rejected" and index == 0)
            events.append(
                {
                    "event": "test",
                    "testId": test.test_id,
                    "outcome": "passed" if passed else "failed",
                    "durationMs": 1.0,
                    "message": None
                    if passed
                    else f"AssertionError: {test.test_id} failed (simulated)",
                }
            )

        if forced == "timeout":
            return self._result("timeout", None, events)
        if forced == "memory_limit":
            return self._result("oom", None, events)

        events.append({"event": "end", "exitStatus": 0 if forced == "accepted" else 1})
        return self._result("exited", 0, events)

    @staticmethod
    def _result(
        reason: ExitReason, code: int | None, events: list[dict[str, object]]
    ) -> SandboxResult:
        lines = "".join(json.dumps(event) + "\n" for event in events)
        return SandboxResult(
            exit_reason=reason,
            exit_code=code,
            results=lines.encode(),
            stdout=b"[simulated sandbox] code was not executed\n",
            stderr=b"",
        )
