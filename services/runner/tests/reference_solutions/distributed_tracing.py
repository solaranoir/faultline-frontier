import re
import secrets
from collections.abc import Iterator, MutableMapping
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass


@dataclass(frozen=True)
class Span:
    name: str
    trace_id: str  # 32 lowercase hex characters, shared by the whole trace
    span_id: str  # 16 lowercase hex characters, this operation's own id
    parent_id: str | None  # the caller's span id, or None for a root span
    sampled: bool


def new_trace_id() -> str:
    return secrets.token_hex(16)


def new_span_id() -> str:
    return secrets.token_hex(8)


_current: ContextVar[Span | None] = ContextVar("current_span", default=None)

_HEX = re.compile(r"[0-9a-f]+")


def _hex(value: str, length: int) -> bool:
    return len(value) == length and _HEX.fullmatch(value) is not None


def parse_traceparent(header: str | None) -> tuple[str, str, bool] | None:
    if not header:
        return None
    fields = header.strip().split("-")
    if len(fields) < 4:
        return None
    version, trace_id, parent_id, flags = fields[:4]
    if not _hex(version, 2) or version == "ff":
        return None
    if version == "00" and len(fields) != 4:
        return None
    if not _hex(trace_id, 32) or trace_id == "0" * 32:
        return None
    if not _hex(parent_id, 16) or parent_id == "0" * 16:
        return None
    if not _hex(flags, 2):
        return None
    return trace_id, parent_id, bool(int(flags, 16) & 1)


def _header(headers: MutableMapping[str, str], name: str) -> str | None:
    for key, value in headers.items():
        if key.lower() == name:
            return value
    return None


@contextmanager
def span(name: str, headers: MutableMapping[str, str] | None = None) -> Iterator[Span]:
    parent = _current.get()
    if headers is not None:
        incoming = parse_traceparent(_header(headers, "traceparent"))
        if incoming:
            trace_id, parent_id, sampled = incoming
            new = Span(name, trace_id, new_span_id(), parent_id, sampled)
        else:
            new = Span(name, new_trace_id(), new_span_id(), None, True)
    elif parent is not None:
        new = Span(name, parent.trace_id, new_span_id(), parent.span_id, parent.sampled)
    else:
        new = Span(name, new_trace_id(), new_span_id(), None, True)
    token = _current.set(new)
    try:
        yield new
    finally:
        _current.reset(token)


def current_span() -> Span | None:
    return _current.get()


def inject(headers: MutableMapping[str, str]) -> MutableMapping[str, str]:
    active = _current.get()
    if active is not None:
        flags = "01" if active.sampled else "00"
        headers["traceparent"] = f"00-{active.trace_id}-{active.span_id}-{flags}"
    return headers
