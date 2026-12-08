"""The sandbox broker: the only deployed process with access to Docker.

ADR 0001, "Deployment: the sandbox broker". In a container deployment the API
holds no Docker socket. It sends (challenge ID, source) to this broker over an
internal network. The broker looks the challenge up in its own copy of the
definitions and runs the fixed, hardened `docker run` from DockerSandbox, so a
compromised API can choose neither the image, the flags, nor the tests.

This module holds the wire format and the API-side client. The broker's HTTP
app is in broker.py.
"""

import base64
import logging
from dataclasses import dataclass
from typing import Any

import httpx2

from .sandbox import AnyRequest, ExitReason, ProjectRequest, SandboxResult

log = logging.getLogger(__name__)

RUNS_PATH = "/v1/runs"
# Expedition runs (ADR 0005): the broker re-validates the workspace against its own
# copy of the definition, which also picks the image.
PROJECT_RUNS_PATH = "/v1/project-runs"
# Results are capped at 1 MiB and stderr at 64 KiB by the supervisor; base64 and
# JSON add a third. Anything larger is not a well-behaved broker.
MAX_RESPONSE_BYTES = 4 * 1024 * 1024
_EXIT_REASONS: frozenset[str] = frozenset({"exited", "timeout", "oom", "failed_to_start"})
_FAILED = SandboxResult("failed_to_start", None, None, b"", b"")


def _b64(data: bytes | None) -> str | None:
    return None if data is None else base64.b64encode(data).decode("ascii")


def encode_result(result: SandboxResult) -> dict[str, Any]:
    return {
        "exitReason": result.exit_reason,
        "exitCode": result.exit_code,
        "results": _b64(result.results),
        "stdout": _b64(result.stdout),
        "stderr": _b64(result.stderr),
    }


def decode_result(body: Any) -> SandboxResult:
    """Parse a broker response. Raises ValueError on anything malformed."""
    if not isinstance(body, dict):
        raise ValueError("response is not an object")
    reason = body.get("exitReason")
    code = body.get("exitCode")
    if reason not in _EXIT_REASONS:
        raise ValueError("unknown exit reason")
    if code is not None and (not isinstance(code, int) or isinstance(code, bool)):
        raise ValueError("exit code is not an integer")

    def field(name: str, *, optional: bool = False) -> bytes | None:
        value = body.get(name)
        if value is None and optional:
            return None
        if not isinstance(value, str):
            raise ValueError(f"{name} is not base64 text")
        return base64.b64decode(value, validate=True)

    exit_reason: ExitReason = reason
    return SandboxResult(
        exit_reason=exit_reason,
        exit_code=code,
        results=field("results", optional=True),
        stdout=field("stdout") or b"",
        stderr=field("stderr") or b"",
    )


@dataclass(frozen=True)
class BrokerSandboxConfig:
    url: str
    token: str | None = None
    # Added to the challenge's time limit: container start, teardown, the network hop.
    overhead_seconds: float = 15.0


class BrokerSandbox:
    """The API's Sandbox when it runs in a container: forwards runs to the broker."""

    def __init__(
        self, config: BrokerSandboxConfig, transport: httpx2.AsyncBaseTransport | None = None
    ) -> None:
        self.config = config
        headers = {"Authorization": f"Bearer {config.token}"} if config.token else {}
        self._client = httpx2.AsyncClient(
            base_url=config.url, headers=headers, transport=transport, follow_redirects=False
        )

    async def run(self, request: AnyRequest) -> SandboxResult:
        if isinstance(request, ProjectRequest):
            path = PROJECT_RUNS_PATH
            body: dict[str, object] = {
                "expeditionId": request.expedition.id,
                "stageId": request.stage_id,
                "files": dict(request.files),
            }
            limit = request.expedition.time_limit_seconds
        else:
            path = RUNS_PATH
            body = {"challengeId": request.challenge.id, "source": request.source}
            limit = request.challenge.time_limit_seconds
        try:
            response = await self._client.post(
                path, json=body, timeout=limit + self.config.overhead_seconds
            )
        except httpx2.HTTPError:
            log.exception("sandbox broker unreachable")
            return _FAILED
        if response.status_code != 200:
            log.error("sandbox broker answered %d", response.status_code)
            return _FAILED
        if len(response.content) > MAX_RESPONSE_BYTES:
            log.error("sandbox broker response too large")
            return _FAILED
        try:
            return decode_result(response.json())
        except ValueError:
            log.exception("sandbox broker response malformed")
            return _FAILED

    async def is_ready(self) -> bool:
        try:
            response = await self._client.get("/readyz", timeout=5.0)
        except httpx2.HTTPError:
            return False
        return response.status_code == 200

    async def aclose(self) -> None:
        await self._client.aclose()
