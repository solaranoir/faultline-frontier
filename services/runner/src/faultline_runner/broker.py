"""The sandbox broker's HTTP app (ADR 0001, "Deployment: the sandbox broker").

Deployed as its own container, on an internal network the API can reach and
nothing else can. It is the only process with the Docker socket, and it can do
exactly one thing with it: run a known challenge's tests against learner source
in a fresh, hardened sandbox. The request names a challenge ID; the image,
flags, limits and tests all come from this process's own configuration and
challenge definitions, never from the request.
"""

import asyncio
import hmac
import json
import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from .challenges import get_challenge
from .expeditions import MAX_WORKSPACE_BYTES, get_expedition, validate_workspace
from .limits import MAX_SOURCE_BYTES
from .sandbox import ProjectRequest, Sandbox, SandboxRequest
from .sandbox_broker import PROJECT_RUNS_PATH, RUNS_PATH, encode_result
from .sandbox_docker import DockerSandbox, DockerSandboxConfig

log = logging.getLogger(__name__)

# The source plus JSON quoting and the challenge ID.
MAX_BODY_BYTES = 2 * MAX_SOURCE_BYTES + 1024
# The workspace, as JSON escaping (\uXXXX) at most sixfold, plus paths and IDs.
MAX_PROJECT_BODY_BYTES = 6 * MAX_WORKSPACE_BYTES + 16 * 1024


class BrokerSettings(BaseSettings):
    """Broker configuration, read from BROKER_* environment variables."""

    model_config = SettingsConfigDict(env_prefix="BROKER_")

    sandbox_image: str = "faultline-runner-sandbox:py3.12"
    # The only other image a run may use (ADR 0005 §5), chosen by the definition.
    sandbox_project_image: str = "faultline-runner-sandbox-project:py3.12"
    # "runsc" in production (gVisor).
    docker_runtime: str | None = None
    docker_binary: str = "docker"
    sandbox_cpus: float = 1.0
    # Shared with the API. When set, every run must present it.
    token: SecretStr | None = None
    # Containers running at once; further runs wait. The API's worker count should match.
    max_concurrent_runs: int = 2


def _error(status: int, detail: str) -> JSONResponse:
    return JSONResponse({"detail": detail}, status_code=status)


def create_broker_app(settings: BrokerSettings | None = None, *, sandbox: Sandbox | None = None):
    settings = settings or BrokerSettings()
    sandbox = sandbox or DockerSandbox(
        DockerSandboxConfig(
            image=settings.sandbox_image,
            project_image=settings.sandbox_project_image,
            docker=settings.docker_binary,
            runtime=settings.docker_runtime,
            cpus=settings.sandbox_cpus,
        )
    )
    slots = asyncio.Semaphore(settings.max_concurrent_runs)
    expected = settings.token.get_secret_value().encode() if settings.token else None

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        if isinstance(sandbox, DockerSandbox):
            await sandbox.remove_stale_containers()
        yield

    app = FastAPI(
        title="Faultline Frontier sandbox broker",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    async def read_payload(request: Request, cap: int) -> dict | JSONResponse:
        """Token, size and JSON checks shared by both routes."""
        if expected is not None:
            given = request.headers.get("authorization", "").removeprefix("Bearer ").encode()
            if not hmac.compare_digest(given, expected):
                return _error(401, "missing or wrong token")

        length = request.headers.get("content-length")
        if length is not None and (not length.isdigit() or int(length) > cap):
            return _error(413, "request too large")
        body = b""
        async for chunk in request.stream():
            body += chunk
            if len(body) > cap:
                return _error(413, "request too large")

        try:
            payload = json.loads(body)
        except ValueError:
            return _error(400, "body is not JSON")
        if not isinstance(payload, dict):
            return _error(400, "body is not an object")
        return payload

    @app.post(RUNS_PATH)
    async def run(request: Request) -> JSONResponse:
        payload = await read_payload(request, MAX_BODY_BYTES)
        if isinstance(payload, JSONResponse):
            return payload
        if set(payload) != {"challengeId", "source"}:
            return _error(400, "expected exactly challengeId and source")
        challenge_id, source = payload["challengeId"], payload["source"]
        if not isinstance(challenge_id, str) or not isinstance(source, str):
            return _error(400, "challengeId and source must be strings")
        if len(source.encode("utf-8", errors="surrogatepass")) > MAX_SOURCE_BYTES:
            return _error(413, "source too large")
        challenge = get_challenge(challenge_id)
        if challenge is None:
            return _error(404, "unknown challenge")

        async with slots:
            result = await sandbox.run(SandboxRequest(challenge=challenge, source=source))
        return JSONResponse(encode_result(result))

    @app.post(PROJECT_RUNS_PATH)
    async def project_run(request: Request) -> JSONResponse:
        payload = await read_payload(request, MAX_PROJECT_BODY_BYTES)
        if isinstance(payload, JSONResponse):
            return payload
        if set(payload) != {"expeditionId", "stageId", "files"}:
            return _error(400, "expected exactly expeditionId, stageId and files")
        expedition_id = payload["expeditionId"]
        expedition = get_expedition(expedition_id) if isinstance(expedition_id, str) else None
        if expedition is None:
            return _error(404, "unknown expedition")
        # The same check as the API's, against the broker's own copy of the definition.
        problems = validate_workspace(expedition, payload["stageId"], payload["files"])
        if problems:
            return _error(422, "; ".join(problems[:5]))

        async with slots:
            result = await sandbox.run(
                ProjectRequest(expedition, payload["stageId"], payload["files"])
            )
        return JSONResponse(encode_result(result))

    @app.get("/healthz")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/readyz")
    async def ready() -> JSONResponse:
        is_ready = await sandbox.is_ready() if isinstance(sandbox, DockerSandbox) else True
        return JSONResponse(
            {"status": "ready" if is_ready else "sandbox-unavailable"},
            status_code=200 if is_ready else 503,
        )

    return app


def main() -> None:
    import uvicorn

    uvicorn.run(
        "faultline_runner.broker:create_broker_app",
        factory=True,
        host=os.environ.get("BROKER_HOST", "127.0.0.1"),
        port=int(os.environ.get("BROKER_PORT", "8100")),
    )


if __name__ == "__main__":
    main()
