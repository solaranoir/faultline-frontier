"""The sandbox broker and the API's client for it (ADR 0001, "Deployment: the sandbox broker")."""

import asyncio
import base64

import httpx2
import pytest
from fastapi.testclient import TestClient
from test_api import CHALLENGE, wait_for_completion

from faultline_runner.broker import BrokerSettings, create_broker_app
from faultline_runner.challenges import get_challenge
from faultline_runner.limits import MAX_SOURCE_BYTES
from faultline_runner.sandbox import FakeSandbox, SandboxRequest, SandboxResult
from faultline_runner.sandbox_broker import (
    BrokerSandbox,
    BrokerSandboxConfig,
    decode_result,
    encode_result,
)

TOKEN = "test-token"


class RecordingSandbox(FakeSandbox):
    def __init__(self) -> None:
        self.requests: list[SandboxRequest] = []

    async def run(self, request: SandboxRequest) -> SandboxResult:
        self.requests.append(request)
        return await super().run(request)


def broker(token: str | None = None, sandbox=None) -> TestClient:
    settings = BrokerSettings(token=token) if token else BrokerSettings()
    return TestClient(create_broker_app(settings, sandbox=sandbox or FakeSandbox()))


def test_runs_a_known_challenge_with_its_own_definition():
    sandbox = RecordingSandbox()
    response = broker(sandbox=sandbox).post(
        "/v1/runs", json={"challengeId": CHALLENGE, "source": "class X: pass"}
    )
    assert response.status_code == 200
    result = decode_result(response.json())
    assert result.exit_reason == "exited"
    assert b'"outcome": "passed"' in (result.results or b"")
    # The definition (tests, limits) comes from the broker's copy, not the request.
    assert sandbox.requests[0].challenge is get_challenge(CHALLENGE)


@pytest.mark.parametrize(
    ("body", "status"),
    [
        ({"challengeId": "challenge-nope", "source": "x"}, 404),
        ({"challengeId": CHALLENGE, "source": "x", "image": "alpine"}, 400),
        ({"challengeId": CHALLENGE, "source": "x", "tests": "assert True"}, 400),
        ({"challengeId": CHALLENGE}, 400),
        ({"challengeId": 1, "source": "x"}, 400),
        ({"challengeId": CHALLENGE, "source": "é" * (MAX_SOURCE_BYTES // 2 + 1)}, 413),
    ],
)
def test_rejects_anything_but_a_known_challenge_and_source(body, status):
    sandbox = RecordingSandbox()
    assert broker(sandbox=sandbox).post("/v1/runs", json=body).status_code == status
    assert sandbox.requests == []


def test_rejects_oversized_and_non_json_bodies():
    client = broker()
    assert client.post("/v1/runs", content=b"x" * (3 * MAX_SOURCE_BYTES)).status_code == 413
    assert client.post("/v1/runs", content=b"{not json").status_code == 400


def test_requires_the_token_when_one_is_configured():
    client = broker(token=TOKEN)
    body = {"challengeId": CHALLENGE, "source": "x"}
    assert client.post("/v1/runs", json=body).status_code == 401
    wrong = {"Authorization": "Bearer nope"}
    assert client.post("/v1/runs", json=body, headers=wrong).status_code == 401
    right = {"Authorization": f"Bearer {TOKEN}"}
    assert client.post("/v1/runs", json=body, headers=right).status_code == 200


def test_exposes_only_runs_and_health():
    client = broker()
    assert client.get("/healthz").json() == {"status": "ok"}
    assert client.get("/readyz").status_code == 200
    for path in ("/docs", "/openapi.json", "/redoc"):
        assert client.get(path).status_code == 404


def test_result_round_trips_through_the_wire_format():
    result = SandboxResult("timeout", None, b'{"event": "start"}\n', b"out\x00\xff", b"err")
    assert decode_result(encode_result(result)) == result
    no_results = SandboxResult("failed_to_start", None, None, b"", b"")
    assert decode_result(encode_result(no_results)) == no_results


@pytest.mark.parametrize(
    "body",
    [
        [],
        {"exitReason": "escaped", "exitCode": 0, "results": None, "stdout": "", "stderr": ""},
        {"exitReason": "exited", "exitCode": True, "results": None, "stdout": "", "stderr": ""},
        {"exitReason": "exited", "exitCode": 0, "results": "!!", "stdout": "", "stderr": ""},
        {"exitReason": "exited", "exitCode": 0, "results": None, "stdout": 3, "stderr": ""},
    ],
)
def test_malformed_responses_are_rejected(body):
    with pytest.raises(ValueError):
        decode_result(body)


def run_through(transport: httpx2.AsyncBaseTransport, token: str | None = None) -> SandboxResult:
    sandbox = BrokerSandbox(BrokerSandboxConfig(url="http://broker", token=token), transport)
    request = SandboxRequest(challenge=get_challenge(CHALLENGE), source="class X: pass")
    return asyncio.run(sandbox.run(request))


def test_client_sends_only_the_challenge_id_source_and_token():
    seen: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        ok = SandboxResult("exited", 0, b"", b"", b"")
        return httpx2.Response(200, json=encode_result(ok))

    assert run_through(httpx2.MockTransport(handler), token=TOKEN).exit_reason == "exited"
    assert seen[0].url.path == "/v1/runs"
    assert seen[0].headers["authorization"] == f"Bearer {TOKEN}"
    assert set(httpx2.Response(200, content=seen[0].content).json()) == {"challengeId", "source"}


@pytest.mark.parametrize(
    "handler",
    [
        lambda _: httpx2.Response(500),
        lambda _: httpx2.Response(401),
        lambda _: httpx2.Response(200, content=b"not json"),
        lambda _: httpx2.Response(200, json={"exitReason": "escaped"}),
        lambda _: httpx2.Response(200, content=b"x" * (5 * 1024 * 1024)),
    ],
)
def test_client_treats_a_bad_broker_as_failed_to_start(handler):
    assert run_through(httpx2.MockTransport(handler)).exit_reason == "failed_to_start"


def test_client_treats_an_unreachable_broker_as_failed_to_start():
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("refused", request=request)

    assert run_through(httpx2.MockTransport(handler)).exit_reason == "failed_to_start"


def test_api_grades_end_to_end_through_the_broker(make_client):
    broker_app = create_broker_app(BrokerSettings(token=TOKEN), sandbox=FakeSandbox())
    sandbox = BrokerSandbox(
        BrokerSandboxConfig(url="http://broker", token=TOKEN), httpx2.ASGITransport(app=broker_app)
    )
    client = make_client(sandbox=sandbox)
    submission = client.post(
        "/v1/submissions", json={"challengeId": CHALLENGE, "source": "class X: pass"}
    ).json()
    assert wait_for_completion(client, submission["submissionId"])["verdict"] == "accepted"
    assert client.get("/readyz").status_code == 200


def test_api_reports_not_ready_when_the_broker_is_down(make_client):
    def handler(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("refused", request=request)

    sandbox = BrokerSandbox(BrokerSandboxConfig(url="http://broker"), httpx2.MockTransport(handler))
    assert make_client(sandbox=sandbox).get("/readyz").status_code == 503


def test_b64_fields_are_ascii():
    encoded = encode_result(SandboxResult("exited", 0, b"\xff", b"\x00", b""))
    assert base64.b64decode(encoded["results"]) == b"\xff"
