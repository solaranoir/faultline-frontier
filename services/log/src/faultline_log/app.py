"""The learner persistence API (ADR 0004 §3, §7, §9).

Every learner route authenticates with the learner's secret as a bearer token.
Unknown learners and wrong secrets get the same 401, so IDs can't be probed.
Nothing about a request (IP, user agent, body) is logged.
"""

import re
import time
from collections import defaultdict, deque
from collections.abc import Iterator
from contextlib import asynccontextmanager
from typing import Annotated
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from psycopg import Connection
from psycopg_pool import ConnectionPool
from pydantic import ValidationError

from . import db, store
from .models import Batch
from .settings import Settings

SECRET = re.compile(r"^[A-Z2-7]{26}$")


class RateLimiter:
    """A sliding one-minute window per learner, in memory only."""

    def __init__(self, per_minute: int, clock=time.monotonic) -> None:
        self.per_minute = per_minute
        self.clock = clock
        self.hits: dict[UUID, deque[float]] = defaultdict(deque)

    def allow(self, learner_id: UUID) -> bool:
        now = self.clock()
        hits = self.hits[learner_id]
        while hits and hits[0] <= now - 60:
            hits.popleft()
        if len(hits) >= self.per_minute:
            return False
        hits.append(now)
        return True


def create_app(settings: Settings | None = None, pool: ConnectionPool | None = None) -> FastAPI:
    settings = settings or Settings()
    limiter = RateLimiter(settings.rate_limit_per_minute)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        owned = pool is None
        app.state.pool = pool or db.open_pool(
            settings.database_url.get_secret_value(), settings.pool_min, settings.pool_max
        )
        with app.state.pool.connection() as conn:
            db.migrate(conn)
        try:
            yield
        finally:
            if owned:
                app.state.pool.close()

    app = FastAPI(
        title="Faultline Frontier learner log", lifespan=lifespan, docs_url=None, redoc_url=None
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    def connection(request: Request) -> Iterator[Connection]:
        with request.app.state.pool.connection() as conn:
            yield conn

    Conn = Annotated[Connection, Depends(connection)]

    def secret_of(request: Request) -> str:
        scheme, _, token = request.headers.get("authorization", "").partition(" ")
        if scheme.lower() != "bearer" or not SECRET.match(token):
            raise HTTPException(
                401, "A valid learner secret is required.", {"WWW-Authenticate": "Bearer"}
            )
        return token

    def limited(learner_id: UUID) -> None:
        if not limiter.allow(learner_id):
            raise HTTPException(
                429, "Too many requests. Try again in a minute.", {"Retry-After": "60"}
            )

    def authenticated(learner_id: UUID, request: Request, conn: Conn) -> UUID:
        limited(learner_id)
        if store.learner_matches(conn, learner_id, secret_of(request)) is not True:
            raise HTTPException(
                401, "A valid learner secret is required.", {"WWW-Authenticate": "Bearer"}
            )
        return learner_id

    Learner = Annotated[UUID, Depends(authenticated)]

    @app.get("/healthz")
    def healthz(conn: Conn) -> dict[str, str]:
        conn.execute("SELECT 1")
        return {"status": "ok"}

    @app.put("/v1/learners/{learner_id}", status_code=201)
    def register(
        learner_id: UUID, request: Request, response: Response, conn: Conn
    ) -> dict[str, str]:
        """Create a learner, or confirm an existing one's secret (idempotent)."""
        limited(learner_id)
        secret = secret_of(request)
        if store.register(conn, learner_id, secret):
            return {"status": "created"}
        if store.learner_matches(conn, learner_id, secret):
            response.status_code = 200
            return {"status": "exists"}
        raise HTTPException(
            401, "A valid learner secret is required.", {"WWW-Authenticate": "Bearer"}
        )

    @app.post("/v1/learners/{learner_id}/records")
    async def push(learner_id: Learner, request: Request, conn: Conn) -> dict[str, int]:
        body = b""
        async for chunk in request.stream():
            body += chunk
            if len(body) > settings.max_body_bytes:
                raise HTTPException(413, f"Send at most {settings.max_body_bytes} bytes per batch.")
        try:
            batch = Batch.model_validate_json(body)
        except ValidationError as error:
            # Field locations only: never echo the learner's values back or into logs.
            problems = [
                {"loc": e["loc"], "type": e["type"]} for e in error.errors(include_input=False)
            ][:20]
            raise HTTPException(422, problems) from None
        if len(batch.records) > settings.max_records_per_batch:
            raise HTTPException(
                413, f"Send at most {settings.max_records_per_batch} records per batch."
            )
        return store.push(conn, learner_id, batch.records)

    @app.get("/v1/learners/{learner_id}/changes")
    def changes(learner_id: Learner, conn: Conn, since: Annotated[int, Query(ge=0)] = 0) -> dict:
        records, cursor, more = store.changes(
            conn, learner_id, since, settings.max_changes_per_page
        )
        return {"records": records, "cursor": cursor, "more": more}

    @app.delete("/v1/learners/{learner_id}", status_code=204)
    def delete(learner_id: Learner, conn: Conn) -> Response:
        """Hard-delete the learner and every record (ADR 0004 §9)."""
        store.delete_learner(conn, learner_id)
        limiter.hits.pop(learner_id, None)
        return Response(status_code=204)

    return app
