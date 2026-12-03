import itertools
from collections.abc import Iterator
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from faultline_runner.main import create_app
from faultline_runner.settings import Settings


class Clock:
    def __init__(self) -> None:
        self.seconds = 1000.0

    def monotonic(self) -> float:
        return self.seconds

    def advance(self, seconds: float) -> None:
        self.seconds += seconds


@pytest.fixture
def clock() -> Clock:
    return Clock()


@pytest.fixture
def make_client(clock: Clock):
    clients: list[TestClient] = []

    def factory(sandbox=None, **overrides) -> TestClient:
        settings = Settings(
            **{
                "sandbox": "fake",
                "rate_limit_per_minute": 100,
                "max_in_flight_per_client": 10,
                **overrides,
            }
        )
        counter = itertools.count(1)
        app = create_app(
            settings,
            now=lambda: datetime(2026, 12, 3, 18, 0, 0, tzinfo=UTC),
            monotonic=clock.monotonic,
            new_id=lambda: f"00000000-0000-4000-8000-{next(counter):012d}",
            sandbox=sandbox,
        )
        client = TestClient(app)
        client.__enter__()
        clients.append(client)
        return client

    yield factory
    for client in clients:
        client.__exit__(None, None, None)


@pytest.fixture
def client(make_client) -> Iterator[TestClient]:
    return make_client()
