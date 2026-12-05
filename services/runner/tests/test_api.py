import asyncio
import time

from faultline_runner.limits import MAX_REQUEST_BYTES, MAX_SOURCE_BYTES
from faultline_runner.sandbox import SandboxRequest, SandboxResult

CHALLENGE = "challenge-stale-marshal"


def wait_for_completion(client, submission_id: str, timeout: float = 5.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        body = client.get(f"/v1/submissions/{submission_id}").json()
        if body["status"] == "completed":
            return body
        time.sleep(0.01)
    raise AssertionError("submission did not complete")


def test_submit_and_poll_to_completion(client):
    response = client.post(
        "/v1/submissions", json={"challengeId": CHALLENGE, "source": "class X: pass"}
    )
    assert response.status_code == 202
    body = response.json()
    assert body["status"] == "queued"
    assert response.headers["location"] == f"/v1/submissions/{body['submissionId']}"

    completed = wait_for_completion(client, body["submissionId"])
    assert completed["verdict"] == "accepted"
    assert completed["score"] == 100
    assert completed["limits"] == {"timeLimitSeconds": 5.0, "memoryLimitMb": 128}


def test_hidden_tests_never_carry_messages(client):
    submission = client.post(
        "/v1/submissions", json={"challengeId": CHALLENGE, "source": "# fake-verdict: rejected"}
    ).json()
    completed = wait_for_completion(client, submission["submissionId"])
    hidden = [t for t in completed["tests"] if t["visibility"] == "hidden"]
    assert hidden and all("message" not in t for t in hidden)


def test_rejects_unknown_fields(client):
    response = client.post(
        "/v1/submissions",
        json={"challengeId": CHALLENGE, "source": "", "timeLimitSeconds": 9999},
    )
    assert response.status_code == 400
    assert response.headers["content-type"] == "application/problem+json"
    assert response.json()["type"] == "invalid-request"


def test_rejects_non_json(client):
    response = client.post(
        "/v1/submissions", content=b"not json", headers={"Content-Type": "application/json"}
    )
    assert response.status_code == 400


def test_rejects_source_over_limit_in_bytes(client):
    source = "é" * (MAX_SOURCE_BYTES // 2 + 1)  # under the limit in characters
    response = client.post("/v1/submissions", json={"challengeId": CHALLENGE, "source": source})
    assert response.status_code == 413
    assert response.json()["type"] == "source-too-large"


def test_rejects_oversized_bodies_before_parsing(client):
    response = client.post(
        "/v1/submissions",
        content=b"x" * (MAX_REQUEST_BYTES + 1),
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 413


def test_unknown_challenge(client):
    response = client.post("/v1/submissions", json={"challengeId": "nope", "source": ""})
    assert response.status_code == 404
    assert response.json()["type"] == "unknown-challenge"


def test_unknown_submission(client):
    response = client.get("/v1/submissions/does-not-exist")
    assert response.status_code == 404
    assert response.json()["type"] == "not-found"


def test_rate_limits_per_minute(make_client, clock):
    client = make_client(rate_limit_per_minute=2)
    payload = {"challengeId": CHALLENGE, "source": ""}

    for _ in range(2):
        submission = client.post("/v1/submissions", json=payload).json()
        wait_for_completion(client, submission["submissionId"])

    limited = client.post("/v1/submissions", json=payload)
    assert limited.status_code == 429
    assert limited.json()["type"] == "rate-limited"
    assert int(limited.headers["retry-after"]) > 0

    clock.advance(61)
    assert client.post("/v1/submissions", json=payload).status_code == 202


class BlockingSandbox:
    """Holds every run until released, to observe in-flight and queue limits."""

    def __init__(self) -> None:
        self.release = asyncio.Event()

    async def run(self, request: SandboxRequest) -> SandboxResult:
        await self.release.wait()
        return SandboxResult("failed_to_start", None, None, b"", b"")


def test_one_submission_in_flight_per_client(make_client):
    client = make_client(max_in_flight_per_client=1, sandbox=BlockingSandbox())
    payload = {"challengeId": CHALLENGE, "source": ""}

    assert client.post("/v1/submissions", json=payload).status_code == 202
    assert client.post("/v1/submissions", json=payload).status_code == 429


def test_full_queue_returns_503(make_client):
    client = make_client(queue_depth=1, workers=1, sandbox=BlockingSandbox())
    payload = {"challengeId": CHALLENGE, "source": ""}

    statuses = [client.post("/v1/submissions", json=payload).status_code for _ in range(3)]
    # One running in the worker, one waiting in the queue, then the queue is full.
    assert statuses == [202, 202, 503]


class ExplodingSandbox:
    async def run(self, request: SandboxRequest) -> SandboxResult:
        raise RuntimeError("sandbox crashed")


def test_sandbox_crash_is_an_internal_error(make_client):
    client = make_client(sandbox=ExplodingSandbox())
    submission = client.post("/v1/submissions", json={"challengeId": CHALLENGE, "source": ""})
    completed = wait_for_completion(client, submission.json()["submissionId"])
    assert completed["verdict"] == "internal_error"
    assert completed["score"] == 0


def test_cors_allows_the_frontend_origin(client):
    response = client.options(
        "/v1/submissions",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
