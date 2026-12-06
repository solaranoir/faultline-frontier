"""FastAPI application for the runner API (docs/code-runner-contract.md)."""

import asyncio
import json
import time
import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import ValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from .challenges import get_challenge
from .jobs import SubmissionQueue
from .limits import MAX_REQUEST_BYTES, MAX_SOURCE_BYTES
from .models import (
    CompletedSubmission,
    Limits,
    PendingSubmission,
    Problem,
    ProblemError,
    Submission,
    SubmissionRequest,
)
from .rate_limit import RateLimiter
from .sandbox import FakeSandbox, Sandbox
from .sandbox_broker import BrokerSandbox, BrokerSandboxConfig
from .sandbox_docker import DockerSandbox, DockerSandboxConfig
from .settings import Settings
from .store import SubmissionRecord, SubmissionStore

PROBLEM_JSON = "application/problem+json"


def _problem_response(problem: Problem) -> JSONResponse:
    headers = {}
    if problem.retry_after_seconds is not None:
        headers["Retry-After"] = str(problem.retry_after_seconds)
    return JSONResponse(
        problem.model_dump(by_alias=True, exclude_none=True),
        status_code=problem.status,
        media_type=PROBLEM_JSON,
        headers=headers,
    )


def _invalid(detail: str) -> ProblemError:
    return ProblemError(
        Problem(type="invalid-request", title="Invalid request", status=400, detail=detail)
    )


def _to_wire(record: SubmissionRecord) -> Submission:
    if record.status != "completed":
        return PendingSubmission(
            submission_id=record.submission_id,
            challenge_id=record.challenge_id,
            created_at=record.created_at,
            status=record.status,
        )

    graded = record.graded
    challenge = get_challenge(record.challenge_id)
    if graded is None or challenge is None or record.completed_at is None:
        raise RuntimeError(f"incomplete record {record.submission_id}")
    return CompletedSubmission(
        submission_id=record.submission_id,
        challenge_id=record.challenge_id,
        created_at=record.created_at,
        completed_at=record.completed_at,
        verdict=graded.verdict,
        score=graded.score,
        points_earned=graded.points_earned,
        points_possible=graded.points_possible,
        tests=graded.tests,
        output=graded.output,
        message=graded.message,
        limits=Limits(
            time_limit_seconds=challenge.time_limit_seconds,
            memory_limit_mb=challenge.memory_limit_mb,
        ),
    )


def _wire_json(submission: Submission, status_code: int, headers: dict[str, str] | None = None):
    return Response(
        submission.model_dump_json(by_alias=True, exclude_none=True),
        status_code=status_code,
        media_type="application/json",
        headers=headers,
    )


async def _read_limited_body(request: Request) -> bytes:
    declared = request.headers.get("content-length")
    if declared is not None and declared.isdigit() and int(declared) > MAX_REQUEST_BYTES:
        raise _too_large()

    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > MAX_REQUEST_BYTES:
            raise _too_large()
    return bytes(body)


def _too_large() -> ProblemError:
    return ProblemError(
        Problem(
            type="source-too-large",
            title="Source too large",
            status=413,
            detail=f"Source must be at most {MAX_SOURCE_BYTES} bytes of UTF-8.",
        )
    )


def build_sandbox(settings: Settings) -> Sandbox:
    if settings.sandbox == "fake":
        return FakeSandbox()
    if settings.sandbox == "broker":
        token = settings.broker_token.get_secret_value() if settings.broker_token else None
        return BrokerSandbox(BrokerSandboxConfig(url=settings.broker_url, token=token))
    return DockerSandbox(
        DockerSandboxConfig(
            image=settings.sandbox_image,
            docker=settings.docker_binary,
            runtime=settings.docker_runtime,
            cpus=settings.sandbox_cpus,
        )
    )


def create_app(
    settings: Settings | None = None,
    *,
    sandbox: Sandbox | None = None,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
    monotonic: Callable[[], float] = time.monotonic,
    new_id: Callable[[], str] = lambda: str(uuid.uuid4()),
) -> FastAPI:
    settings = settings or Settings()
    sandbox = sandbox or build_sandbox(settings)

    store = SubmissionStore(settings.max_stored_submissions)
    limiter = RateLimiter(
        settings.rate_limit_per_minute, settings.max_in_flight_per_client, monotonic
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        jobs = SubmissionQueue(
            sandbox=sandbox,
            store=store,
            limiter=limiter,
            depth=settings.queue_depth,
            workers=settings.workers,
            now=now,
        )
        app.state.jobs = jobs
        if isinstance(sandbox, DockerSandbox):
            await sandbox.remove_stale_containers()
        jobs.start()
        try:
            yield
        finally:
            await jobs.stop()
            if isinstance(sandbox, BrokerSandbox):
                await sandbox.aclose()

    app = FastAPI(title="Faultline Frontier Runner", version="1", lifespan=lifespan)
    app.state.store = store
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "Accept"],
        expose_headers=["Location", "Retry-After"],
    )

    @app.exception_handler(ProblemError)
    async def handle_problem(_: Request, error: ProblemError) -> JSONResponse:
        return _problem_response(error.problem)

    @app.exception_handler(RequestValidationError)
    async def handle_validation(_: Request, error: RequestValidationError) -> JSONResponse:
        return _problem_response(_invalid(str(error.errors()[:3])).problem)

    @app.exception_handler(StarletteHTTPException)
    async def handle_http(_: Request, error: StarletteHTTPException) -> JSONResponse:
        if error.status_code == 404:
            return _problem_response(Problem(type="not-found", title="Not found", status=404))
        return _problem_response(
            Problem(type="invalid-request", title=str(error.detail), status=error.status_code)
        )

    @app.post("/v1/submissions", status_code=202)
    async def create_submission(request: Request) -> Response:
        raw = await _read_limited_body(request)
        try:
            payload = SubmissionRequest.model_validate(json.loads(raw))
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            raise _invalid("Body must be JSON.") from error
        except ValidationError as error:
            raise _invalid(str(error.errors(include_url=False)[:3])) from error

        if len(payload.source.encode("utf-8")) > MAX_SOURCE_BYTES:
            raise _too_large()

        challenge = get_challenge(payload.challenge_id)
        if challenge is None:
            raise ProblemError(
                Problem(type="unknown-challenge", title="Unknown challenge", status=404)
            )

        client = request.client.host if request.client else "unknown"
        retry_after = limiter.check(client)
        if retry_after is not None:
            raise ProblemError(
                Problem(
                    type="rate-limited",
                    title="Too many submissions",
                    status=429,
                    retry_after_seconds=retry_after,
                )
            )

        record = SubmissionRecord(
            submission_id=new_id(),
            challenge_id=challenge.id,
            client_key=client,
            created_at=now(),
            source=payload.source,
        )
        try:
            request.app.state.jobs.enqueue(record)
        except asyncio.QueueFull as error:
            limiter.release(client)
            raise ProblemError(
                Problem(
                    type="service-unavailable",
                    title="Grader is busy",
                    status=503,
                    retry_after_seconds=10,
                )
            ) from error

        store.add(record)
        return _wire_json(
            _to_wire(record),
            202,
            headers={"Location": f"/v1/submissions/{record.submission_id}"},
        )

    @app.get("/v1/submissions/{submission_id}")
    async def read_submission(submission_id: str) -> Response:
        record = store.get(submission_id)
        if record is None:
            raise ProblemError(Problem(type="not-found", title="Submission not found", status=404))
        return _wire_json(_to_wire(record), 200)

    @app.get("/healthz")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/readyz")
    async def ready() -> JSONResponse:
        """Ready when the sandbox can run submissions (for example, the image exists)."""
        checkable = isinstance(sandbox, DockerSandbox | BrokerSandbox)
        is_ready = await sandbox.is_ready() if checkable else True
        return JSONResponse(
            {"status": "ready" if is_ready else "sandbox-unavailable", "sandbox": settings.sandbox},
            status_code=200 if is_ready else 503,
        )

    return app


app = create_app()
