"""The boundary between the trusted API and untrusted execution.

A Sandbox receives learner source as opaque text and returns raw, untrusted
artifacts. Grading (grading.py) turns those into a verdict on the trusted side.
"""

import json
import re
from dataclasses import dataclass
from typing import Literal, Protocol

from .challenges import ChallengeDefinition

ExitReason = Literal["exited", "timeout", "oom", "failed_to_start"]


@dataclass(frozen=True)
class SandboxRequest:
    challenge: ChallengeDefinition
    source: str


@dataclass(frozen=True)
class SandboxResult:
    exit_reason: ExitReason
    exit_code: int | None
    # Contents of the harness results file (JSON Lines), or None if absent.
    results: bytes | None
    stdout: bytes
    stderr: bytes


class Sandbox(Protocol):
    async def run(self, request: SandboxRequest) -> SandboxResult: ...


_SIMULATED_SYNTAX_ERROR = 'File "solution.py", line 1\nSyntaxError: invalid syntax (simulated)'
_MARKER = re.compile(r"^\s*#\s*fake-verdict:\s*([a-z_]+)\s*$", re.MULTILINE)


class FakeSandbox:
    """A simulated sandbox for development and tests. It NEVER executes code.

    It emits harness-format results so the full grading path is exercised:
    - `# fake-verdict: <verdict>` in the source forces that outcome;
    - unchanged starter code fails every test but the first;
    - anything else passes every test.
    """

    async def run(self, request: SandboxRequest) -> SandboxResult:
        challenge = request.challenge
        match = _MARKER.search(request.source)
        forced = match.group(1) if match else None

        if forced is None:
            forced = (
                "rejected"
                if request.source.strip() == challenge.starter_code.strip()
                else "accepted"
            )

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
