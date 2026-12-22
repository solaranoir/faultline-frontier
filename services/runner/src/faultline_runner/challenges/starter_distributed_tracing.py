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


def parse_traceparent(header: str | None) -> tuple[str, str, bool] | None:
    """Return (trace_id, parent_span_id, sampled) from a W3C traceparent header.

    Format: version-traceid-parentid-flags, all lowercase hex, for example
    00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01.
    - version: 2 hex characters, never "ff". Version 00 has exactly four
      fields. A higher version may append more fields: parse the first four
      and ignore the rest.
    - trace id: 32 hex, not all zeros. parent id: 16 hex, not all zeros.
    - flags: 2 hex; sampled is bit 0 (flags 01 = sampled).
    Return None for a missing or invalid header.
    """
    pass


@contextmanager
def span(name: str, headers: MutableMapping[str, str] | None = None) -> Iterator[Span]:
    """Start a span, make it the current span while the block runs, then restore.

    - headers given (an incoming request): if they hold a valid traceparent
      (header names are case-insensitive), continue that trace: same trace id
      and sampled flag, a new span id, and the caller's span as parent.
      Otherwise start a new trace: new trace id, no parent, sampled.
    - headers None (local work): become a child of the current span, or start
      a new trace if there is none.
    - Restore the previous current span on exit, even if the block raises.
      Concurrent requests must never see each other's spans.
    """
    pass


def current_span() -> Span | None:
    """The span the calling code is running in, or None."""
    pass


def inject(headers: MutableMapping[str, str]) -> MutableMapping[str, str]:
    """Write the current span's traceparent into outgoing headers and return them.

    The receiver's parent must be this span, so the parent field is this
    span's own id. Flags are 01 when sampled, 00 when not. With no current
    span, return the headers unchanged.
    """
    pass
