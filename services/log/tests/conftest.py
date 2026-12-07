import os
import uuid

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg_pool import ConnectionPool

from faultline_log.app import create_app
from faultline_log.settings import Settings

# A disposable database: every table in it is dropped at the start of the run.
URL = os.environ.get("LOG_TEST_DATABASE_URL", "postgresql://postgres:dev@127.0.0.1:55432/postgres")
SECRET = "K7Q2MABCDEFGHIJKLMNOPQRSTU"
OTHER_SECRET = "ZZZZZ22222333334444455555Z"


@pytest.fixture(scope="session")
def pool():
    with psycopg.connect(URL, autocommit=True) as conn:
        conn.execute("DROP SCHEMA public CASCADE")
        conn.execute("CREATE SCHEMA public")
    pool = ConnectionPool(URL, min_size=1, max_size=8, open=True, kwargs={"autocommit": True})
    yield pool
    pool.close()


@pytest.fixture
def make_client(pool):
    clients = []

    def factory(**overrides) -> TestClient:
        client = TestClient(create_app(Settings(**overrides), pool=pool))
        client.__enter__()
        clients.append(client)
        return client

    yield factory
    for client in clients:
        client.__exit__(None, None, None)
    with pool.connection() as conn:
        conn.execute("TRUNCATE learners CASCADE")


@pytest.fixture
def client(make_client):
    return make_client()


@pytest.fixture
def learner(client):
    learner_id = str(uuid.uuid4())
    assert client.put(f"/v1/learners/{learner_id}", headers=auth()).status_code == 201
    return learner_id


def auth(secret: str = SECRET) -> dict[str, str]:
    return {"Authorization": f"Bearer {secret}"}
