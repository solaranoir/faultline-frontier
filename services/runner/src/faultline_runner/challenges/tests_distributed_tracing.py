"""Grading tests for challenge-distributed-tracing. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import asyncio
import re

import pytest
from solution import current_span, inject, parse_traceparent, span

TRACE = "4bf92f3577b34da6a3ce929d0e0e4736"
PARENT = "00f067aa0ba902b7"
HEADER = f"00-{TRACE}-{PARENT}-01"


def is_span_id(value):
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{16}", value) and value != "0" * 16


def is_trace_id(value):
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{32}", value) and value != "0" * 32


def outgoing():
    header = inject({})["traceparent"]
    _version, trace_id, parent_id, flags = header.split("-")
    return trace_id, parent_id, flags


def test_tr_parse_valid():
    assert parse_traceparent(HEADER) == (TRACE, PARENT, True)
    assert parse_traceparent(f"00-{TRACE}-{PARENT}-00") == (TRACE, PARENT, False)
    assert parse_traceparent(f"00-{TRACE}-{PARENT}-03") == (TRACE, PARENT, True), "bit 0 is sampled"


INVALID = [
    None,
    "",
    f"00-{TRACE}-{PARENT}",  # a field missing
    f"00-{TRACE[:-1]}-{PARENT}-01",  # trace id too short
    f"00-{TRACE.upper()}-{PARENT}-01",  # uppercase hex
    f"00-{'0' * 32}-{PARENT}-01",  # all-zero trace id
    f"00-{TRACE}-{'0' * 16}-01",  # all-zero parent id
    f"ff-{TRACE}-{PARENT}-01",  # forbidden version
    f"00-{TRACE}-{PARENT}-01-extra",  # version 00 has exactly four fields
    f"00-{TRACE}-{PARENT[:-1]}g-01",  # not hex
    f"00-{TRACE}-{PARENT}-1",  # flags too short
]


def test_tr_parse_rejects_invalid():
    assert parse_traceparent(HEADER) is not None, "a valid header still parses"
    accepted = [header for header in INVALID if parse_traceparent(header) is not None]
    assert accepted == [], f"these invalid headers were accepted: {accepted}"


def test_tr_parse_future_version():
    assert parse_traceparent(f"cc-{TRACE}-{PARENT}-01-what-the-future-adds") == (
        TRACE,
        PARENT,
        True,
    )


def test_tr_continue_remote_trace():
    with span("POST /predict", {"TraceParent": HEADER}) as server:
        assert server.trace_id == TRACE, "the trace continues"
        assert server.parent_id == PARENT, "the caller's span is the parent"
        assert is_span_id(server.span_id) and server.span_id != PARENT, "a new span id of its own"
        assert server.sampled is True
        assert current_span() is server
    with span("POST /predict", {"traceparent": f"00-{TRACE}-{PARENT}-00"}) as unsampled:
        assert unsampled.sampled is False, "the sampling decision travels with the trace"


def test_tr_new_trace_when_header_invalid():
    with span("a", {"traceparent": f"00-{'0' * 32}-{PARENT}-01"}) as first:
        assert is_trace_id(first.trace_id) and first.trace_id != "0" * 32
        assert first.parent_id is None and is_span_id(first.span_id)
    with span("b", {}) as second:
        assert second.parent_id is None
        assert second.trace_id != first.trace_id, "each new trace gets its own id"


def test_tr_local_children_and_reset():
    assert current_span() is None
    with span("predict", {"traceparent": HEADER}) as root:
        with span("solar-data") as child:
            assert child.trace_id == root.trace_id
            assert child.parent_id == root.span_id
            assert child.span_id not in (root.span_id, PARENT)
            assert current_span() is child
        assert current_span() is root, "the outer span is current again"
    assert current_span() is None
    with pytest.raises(RuntimeError), span("fails", {}):
        raise RuntimeError("handler bug")
    assert current_span() is None, "restored even when the block raises"


def test_tr_inject_across_hops():
    assert inject({"accept": "json"}) == {"accept": "json"}, "no span: headers unchanged"
    with span("gateway", {"traceparent": f"00-{TRACE}-{PARENT}-00"}) as a:
        to_b = inject({})
        with span("propagation", to_b) as b:
            to_c = inject({})
            with span("solar-api", to_c) as c:
                pass
    assert to_b["traceparent"] == f"00-{TRACE}-{a.span_id}-00"
    assert to_c["traceparent"] == f"00-{TRACE}-{b.span_id}-00"
    assert (b.parent_id, c.parent_id) == (a.span_id, b.span_id), "each hop's parent is its caller"
    assert len({a.span_id, b.span_id, c.span_id}) == 3
    assert {a.trace_id, b.trace_id, c.trace_id} == {TRACE}


def test_tr_context_isolation():
    other_trace = "a" * 31 + "b"
    seen = {}

    async def request(name, header):
        with span(name, {"traceparent": header}) as mine:
            for _ in range(3):
                await asyncio.sleep(0)  # let the other request run in between
                seen.setdefault(name, []).append((current_span() is mine, outgoing()[:2]))
            with span("db"):
                await asyncio.sleep(0)
                seen[name].append((current_span().parent_id == mine.span_id, outgoing()[0]))

    async def main():
        await asyncio.gather(
            request("one", HEADER), request("two", f"00-{other_trace}-{PARENT}-01")
        )

    asyncio.run(main())
    assert all(ok for ok, _ in seen["one"]) and all(ok for ok, _ in seen["two"]), seen
    assert {entry[1][0] for entry in seen["one"][:3]} == {TRACE}
    assert {entry[1][0] for entry in seen["two"][:3]} == {other_trace}
