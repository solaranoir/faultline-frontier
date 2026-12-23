"""Reference solution for challenge-queue-tracing."""

import contextvars
import itertools
import json
import re
from dataclasses import dataclass, field


@dataclass(frozen=True)
class SpanContext:
    trace_id: str
    span_id: str
    sampled: bool = True


@dataclass
class Span:
    name: str
    context: SpanContext
    parent_id: str | None
    links: list = field(default_factory=list)
    attributes: dict = field(default_factory=dict)


class Recorder:
    def __init__(self):
        self.spans = []
        self._ids = itertools.count(1)

    def start(self, name, parent=None, links=(), **attributes) -> Span:
        n = next(self._ids)
        span = Span(
            name,
            SpanContext(
                parent.trace_id if parent else f"{n:032x}",
                f"{n:016x}",
                parent.sampled if parent else True,
            ),
            parent.span_id if parent else None,
            list(links),
            dict(attributes),
        )
        self.spans.append(span)
        return span


CURRENT = contextvars.ContextVar("current_span", default=None)

_FIELDS = re.compile(r"([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})")


def format_traceparent(ctx: SpanContext) -> str:
    return f"00-{ctx.trace_id}-{ctx.span_id}-{'01' if ctx.sampled else '00'}"


def parse_traceparent(header) -> SpanContext | None:
    if not isinstance(header, str):
        return None
    header = header.strip()
    match = _FIELDS.match(header)
    if not match:
        return None
    version, trace_id, span_id, flags = match.groups()
    rest = header[match.end() :]
    if version == "ff" or (version == "00" and rest) or (rest and not rest.startswith("-")):
        return None
    if trace_id == "0" * 32 or span_id == "0" * 16:
        return None
    return SpanContext(trace_id, span_id, sampled=bool(int(flags, 16) & 0x01))


def publish(recorder: Recorder, body: dict, message_id: str) -> bytes:
    span = recorder.start("publish", parent=CURRENT.get(), **{"messaging.message.id": message_id})
    message = {
        "id": message_id,
        "headers": {"traceparent": format_traceparent(span.context)},
        "body": body,
    }
    return json.dumps(message).encode()


def _context_of(message: dict) -> SpanContext | None:
    headers = message.get("headers")
    return parse_traceparent(headers.get("traceparent")) if isinstance(headers, dict) else None


def consume(recorder: Recorder, raw: bytes, handler):
    message = json.loads(raw)
    span = recorder.start(
        "process", parent=_context_of(message), **{"messaging.message.id": message["id"]}
    )
    token = CURRENT.set(span.context)
    try:
        handler(message["body"])
    finally:
        CURRENT.reset(token)
    return span


def consume_batch(recorder: Recorder, raws: list, handler):
    messages = [json.loads(raw) for raw in raws]
    links = [ctx for ctx in map(_context_of, messages) if ctx is not None]
    span = recorder.start(
        "process batch",
        parent=None,
        links=links,
        **{"messaging.batch.message_count": len(messages)},
    )
    token = CURRENT.set(span.context)
    try:
        for message in messages:
            handler(message["body"])
    finally:
        CURRENT.reset(token)
    return span


def export(span: Span, allowed) -> dict:
    return {
        "name": span.name,
        "trace_id": span.context.trace_id,
        "span_id": span.context.span_id,
        "parent_id": span.parent_id,
        "sampled": span.context.sampled,
        "links": [{"trace_id": link.trace_id, "span_id": link.span_id} for link in span.links],
        "attributes": {
            key: value
            for key, value in span.attributes.items()
            if key in allowed and isinstance(value, (str, int, float, bool))
        },
    }
