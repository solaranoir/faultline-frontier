"""Fixtures for The Land Office Rush. Read-only: supplied by the expedition.

Every test gets a fresh database file and a freshly imported app, so no state
leaks between tests. The app is called in process; no test opens a port.
"""

import importlib
import uuid
from collections.abc import Callable, Iterator

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def db_path(tmp_path, monkeypatch):
    path = tmp_path / "land_office.db"
    monkeypatch.setenv("LAND_OFFICE_DB", str(path))
    return path


@pytest.fixture
def client(db_path) -> Iterator[TestClient]:
    import app.main

    main = importlib.reload(app.main)
    with TestClient(main.app) as test_client:
        yield test_client


@pytest.fixture
def file_claim(client) -> Callable[..., object]:
    """POST /claims with a fresh idempotency key unless one is given."""

    def file(prospector: object = "Ada Byrne", plot: object = 7, key: str | None = None):
        return client.post(
            "/claims",
            json={"prospector": prospector, "plot": plot},
            headers={"Idempotency-Key": key or str(uuid.uuid4())},
        )

    return file
