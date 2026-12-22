"""Grading tests for challenge-configured-callables-and-errors. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio
import json

import pytest
from solution import (
    ProviderError,
    ProviderResponseInvalid,
    ProviderUnavailable,
    configure,
    fetch_json,
    to_problem,
)

BASE = "https://solar.internal:8443"


class FakeTransport:
    """Records each call; answers with body, or raises error."""

    def __init__(self, body=b'{"kp_index": 4.3}', error=None):
        self.body, self.error, self.calls = body, error, []

    def __call__(self, url, *, timeout):
        self.calls.append((url, timeout))
        if self.error is not None:
            raise self.error
        return self.body


def test_cc_fetch_parses_json():
    transport = FakeTransport()
    assert fetch_json(transport, BASE, "/kp", timeout=1.5) == {"kp_index": 4.3}
    assert transport.calls == [(BASE + "/kp", 1.5)]
    fetch_json(transport, BASE, "/wind")
    assert transport.calls[-1] == (BASE + "/wind", 2.0), "the default timeout is 2.0"


def test_cc_configure_binds_and_overrides():
    primary, backup = FakeTransport(), FakeTransport(b'{"kp_index": 3.0}')
    fast = configure(primary, BASE, timeout=0.8)
    slow = configure(backup, "https://backup.internal", timeout=5.0)
    assert fast("/kp") == {"kp_index": 4.3}
    assert fast("/kp", timeout=0.2) == {"kp_index": 4.3}
    assert slow("/kp") == {"kp_index": 3.0}
    assert primary.calls == [(BASE + "/kp", 0.8), (BASE + "/kp", 0.2)], "an override lasts one call"
    assert backup.calls == [("https://backup.internal/kp", 5.0)]
    assert fast("/kp") == {"kp_index": 4.3} and primary.calls[-1][1] == 0.8


def test_cc_translates_unavailable():
    for original in (
        ConnectionError("connect to 10.0.0.7:8443 refused"),
        TimeoutError("read timed out"),
    ):
        with pytest.raises(ProviderUnavailable) as caught:
            fetch_json(FakeTransport(error=original), BASE, "/kp")
        assert isinstance(caught.value, ProviderError)
        assert caught.value.__cause__ is original, "raise ... from keeps the original as __cause__"


def test_cc_translates_invalid_body():
    for body, cause in (
        (b"<html>502 Bad Gateway</html>", json.JSONDecodeError),
        (b"\xff\xfe{", UnicodeDecodeError),
    ):
        with pytest.raises(ProviderResponseInvalid) as caught:
            fetch_json(FakeTransport(body), BASE, "/kp")
        assert isinstance(caught.value.__cause__, cause)
    for body in (b"[4.3]", b"4.3", b"null"):
        with pytest.raises(ProviderResponseInvalid):
            fetch_json(FakeTransport(body), BASE, "/kp")


def test_cc_bugs_propagate_unchanged():
    for original in (
        TypeError("transport() got an unexpected keyword"),
        ValueError("bad port in URL"),
        KeyError("region"),
        KeyboardInterrupt(),
        asyncio.CancelledError(),
    ):
        with pytest.raises(type(original)) as caught:
            fetch_json(FakeTransport(error=original), BASE, "/kp")
        assert caught.value is original, f"{type(original).__name__} must not be translated"


def test_cc_problem_responses():
    cases = [
        (ProviderUnavailable("x"), 503, "provider-unavailable"),
        (ProviderResponseInvalid("x"), 502, "provider-response-invalid"),
        (KeyError("x"), 500, "internal-error"),
        (RuntimeError("x"), 500, "internal-error"),
    ]
    for error, status, problem_type in cases:
        got_status, body = to_problem(error, "req-7")
        assert (got_status, body.get("type"), body.get("request_id")) == (
            status,
            problem_type,
            "req-7",
        )
        assert set(body) == {"type", "title", "request_id"}
        assert isinstance(body["title"], str) and body["title"]
    assert (
        to_problem(ProviderUnavailable("a"), "r")[1]["title"]
        == to_problem(ProviderUnavailable("b"), "r")[1]["title"]
    ), "the title is fixed text for the type, not the error's message"


def test_cc_problem_hides_internals():
    with pytest.raises(ProviderUnavailable) as caught:
        fetch_json(
            FakeTransport(error=ConnectionError("connect to 10.0.0.7:8443 refused")), BASE, "/kp"
        )
    leaks = []
    for error in (
        caught.value,
        ProviderResponseInvalid(f"GET {BASE}/kp returned invalid JSON"),
        KeyError("SELECT secret_column FROM accounts"),
        RuntimeError("/srv/app/handlers.py line 88"),
    ):
        text = json.dumps(to_problem(error, "req-9"))
        leaks += [
            word
            for word in ("10.0.0.7", "solar.internal", "secret_column", "/srv/app")
            if word in text
        ]
    assert leaks == [], f"internal details reached the public body: {leaks}"
