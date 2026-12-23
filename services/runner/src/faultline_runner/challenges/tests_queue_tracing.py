"""Grading tests for challenge-queue-tracing. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
Messages cross the "queue" as bytes, and span ids come from the provided
recorder's counter, so every expected id is known in advance.
"""

import json

import pytest
from solution import (
    CURRENT,
    Recorder,
    SpanContext,
    consume,
    consume_batch,
    export,
    format_traceparent,
    parse_traceparent,
    publish,
)

TRACE = "4bf92f3577b34da6a3ce929d0e0e4736"
SPAN = "00f067aa0ba902b7"
VALID = f"00-{TRACE}-{SPAN}-01"


def raw(header=None, message_id="m-1", body=None):
    headers = {} if header is None else {"traceparent": header}
    return json.dumps(
        {"id": message_id, "headers": headers, "body": body or {"order_id": "ord-7"}}
    ).encode()


def ignore(body):
    return None


def test_qt_traceparent_round_trip():
    assert parse_traceparent(VALID) == SpanContext(TRACE, SPAN, True)
    assert parse_traceparent(f"  {VALID} ") == SpanContext(TRACE, SPAN, True), (
        "surrounding whitespace is ignored"
    )
    assert format_traceparent(SpanContext(TRACE, SPAN, True)) == VALID
    assert parse_traceparent(VALID[:-2] + "00") == SpanContext(TRACE, SPAN, False)
    assert parse_traceparent(VALID[:-2] + "03").sampled is True, "only bit 0x01 means sampled"
    assert format_traceparent(SpanContext(TRACE, SPAN, False)).endswith("-00")


def test_qt_traceparent_rejects_invalid():
    assert parse_traceparent(VALID) is not None, "rejecting everything is not validation"
    for header in [
        None,
        42,
        b"00",
        "",
        "garbage",
        VALID.upper(),
        VALID[:-1],
        f"00-{'0' * 32}-{SPAN}-01",
        f"00-{TRACE}-{'0' * 16}-01",
        "ff" + VALID[2:],
        VALID + "-00",
        VALID + "x",
        f"00-{TRACE}-{SPAN}",
        f"00_{TRACE}_{SPAN}_01",
        f"00-{TRACE[:-1]}g-{SPAN}-01",
    ]:
        assert parse_traceparent(header) is None, repr(header)


def test_qt_traceparent_future_version():
    assert parse_traceparent(f"01-{TRACE}-{SPAN}-01") == SpanContext(TRACE, SPAN, True)
    assert parse_traceparent(f"cc-{TRACE}-{SPAN}-01-whatever-comes-next") == SpanContext(
        TRACE, SPAN, True
    )
    assert parse_traceparent(f"cc-{TRACE}-{SPAN}-01x") is None, "extra fields must follow a dash"


def test_qt_publish_consume_continues_trace():
    recorder = Recorder()
    request = recorder.start("POST /orders")
    token = CURRENT.set(request.context)
    try:
        message = publish(recorder, {"order_id": "ord-7"}, "m-1")
    finally:
        CURRENT.reset(token)
    assert isinstance(message, bytes)
    decoded = json.loads(message.decode("utf-8"))
    assert decoded["id"] == "m-1" and decoded["body"] == {"order_id": "ord-7"}
    publish_span = recorder.spans[1]
    assert publish_span.name == "publish" and publish_span.parent_id == request.context.span_id
    assert publish_span.attributes == {"messaging.message.id": "m-1"}
    assert decoded["headers"] == {"traceparent": format_traceparent(publish_span.context)}

    seen = []
    process = consume(recorder, message, seen.append)
    assert seen == [{"order_id": "ord-7"}]
    assert process.name == "process" and process.parent_id == publish_span.context.span_id
    assert process.context.trace_id == request.context.trace_id
    assert process.attributes == {"messaging.message.id": "m-1"}


def test_qt_missing_context_new_root_not_ambient():
    recorder = Recorder()
    ambient = recorder.start("poll the queue")
    token = CURRENT.set(ambient.context)
    try:
        for header in (None, "not a traceparent", VALID.upper()):
            span = consume(recorder, raw(header), ignore)
            assert span.parent_id is None, (
                f"{header!r}: a new trace, not a child of whatever was current"
            )
            assert span.context.trace_id == span.context.span_id.rjust(32, "0")
            assert span.context.trace_id != ambient.context.trace_id
    finally:
        CURRENT.reset(token)
    no_headers = json.dumps({"id": "m-9", "body": {}}).encode()
    assert consume(recorder, no_headers, ignore).parent_id is None


def test_qt_context_reset_and_isolation():
    recorder = Recorder()
    inside = []
    process = consume(recorder, raw(VALID), lambda body: inside.append(CURRENT.get()))
    assert inside == [process.context], "the handler runs inside the process span"
    assert CURRENT.get() is None

    def boom(body):
        raise RuntimeError("handler failed")

    with pytest.raises(RuntimeError):
        consume(recorder, raw(VALID, "m-2"), boom)
    assert CURRENT.get() is None, "restored even when the handler raises"
    with pytest.raises(RuntimeError):
        consume_batch(recorder, [raw(VALID, "m-3")], boom)
    assert CURRENT.get() is None
    later = consume(recorder, raw(None, "m-4"), ignore)
    assert later.parent_id is None, "nothing from an earlier message leaks into the next"


def test_qt_batch_links_identities():
    a, b = "a" * 32, "b" * 32
    raws = [
        raw(f"00-{a}-{'1' * 16}-01", "m-1", {"n": 1}),
        raw("broken", "m-2", {"n": 2}),
        raw(f"00-{b}-{'2' * 16}-00", "m-3", {"n": 3}),
        raw(f"00-{a}-{'3' * 16}-01", "m-4", {"n": 4}),
    ]
    recorder = Recorder()
    seen = []
    batch = consume_batch(recorder, raws, lambda body: seen.append((body["n"], CURRENT.get())))
    assert batch.name == "process batch" and batch.parent_id is None
    assert batch.links == [
        SpanContext(a, "1" * 16, True),
        SpanContext(b, "2" * 16, False),
        SpanContext(a, "3" * 16, True),
    ]
    assert batch.attributes == {"messaging.batch.message_count": 4}
    assert seen == [(n, batch.context) for n in (1, 2, 3, 4)]
    assert CURRENT.get() is None
    assert consume_batch(Recorder(), [], ignore).links == []


def test_qt_redelivery_and_message_identity():
    recorder = Recorder()
    message = raw(VALID, "m-1")
    first, second = consume(recorder, message, ignore), consume(recorder, message, ignore)
    assert first.context.trace_id == second.context.trace_id == TRACE
    assert first.parent_id == second.parent_id == SPAN
    assert first.context.span_id != second.context.span_id, "each delivery is its own span"
    other = consume(recorder, raw(VALID, "m-2"), ignore)
    assert other.context.trace_id == TRACE, (
        "two messages, one trace: trace ids do not identify messages"
    )
    assert {s.attributes["messaging.message.id"] for s in (first, second, other)} == {"m-1", "m-2"}


def test_qt_export_allowlist():
    recorder = Recorder()
    span = recorder.start(
        "process",
        parent=SpanContext(TRACE, SPAN, False),
        links=[SpanContext("c" * 32, "4" * 16)],
        **{
            "order.id": "ord-7",
            "retry.count": 2,
            "cache.hit": False,
            "customer.email": "ada@example.com",
            "order.items": ["saddle"],
            "payment": {"card": "4111 1111 1111 1111"},
        },
    )
    exported = export(
        span, allowed={"order.id", "retry.count", "cache.hit", "order.items", "payment"}
    )
    assert exported == {
        "name": "process",
        "trace_id": TRACE,
        "span_id": span.context.span_id,
        "parent_id": SPAN,
        "sampled": False,
        "links": [{"trace_id": "c" * 32, "span_id": "4" * 16}],
        "attributes": {"order.id": "ord-7", "retry.count": 2, "cache.hit": False},
    }
    assert "ada@example.com" not in json.dumps(exported) and "4111" not in json.dumps(exported)
    assert span.attributes["customer.email"] == "ada@example.com", (
        "export copies; it does not edit the span"
    )


def test_qt_sampled_flag_propagates():
    recorder = Recorder()
    unsampled = raw(VALID[:-2] + "00")
    process = consume(recorder, unsampled, ignore)
    assert process.context.sampled is False, "the upstream sampling decision is kept"
    token = CURRENT.set(process.context)
    try:
        onward = json.loads(publish(recorder, {"n": 1}, "m-2"))
    finally:
        CURRENT.reset(token)
    assert onward["headers"]["traceparent"].endswith("-00")
    assert parse_traceparent(onward["headers"]["traceparent"]).trace_id == TRACE
    fresh = json.loads(publish(Recorder(), {"n": 2}, "m-3"))
    assert fresh["headers"]["traceparent"].endswith("-01"), "a new trace starts sampled"
