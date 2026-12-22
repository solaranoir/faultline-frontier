import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Following the Signal: Distributed Tracing (issue 338): parse, continue and propagate W3C trace context. */
export const distributedTracingChallenge = CodingChallengeSchema.parse({
  "id": "challenge-distributed-tracing",
  "title": "Following the Signal: Carry the Trace",
  "description": "Validate traceparent headers, continue a trace across service boundaries with new span ids and correct parents, and keep concurrent requests' spans apart.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import secrets\nfrom collections.abc import Iterator, MutableMapping\nfrom contextlib import contextmanager\nfrom contextvars import ContextVar\nfrom dataclasses import dataclass\n\n\n@dataclass(frozen=True)\nclass Span:\n    name: str\n    trace_id: str  # 32 lowercase hex characters, shared by the whole trace\n    span_id: str  # 16 lowercase hex characters, this operation's own id\n    parent_id: str | None  # the caller's span id, or None for a root span\n    sampled: bool\n\n\ndef new_trace_id() -> str:\n    return secrets.token_hex(16)\n\n\ndef new_span_id() -> str:\n    return secrets.token_hex(8)\n\n\n_current: ContextVar[Span | None] = ContextVar(\"current_span\", default=None)\n\n\ndef parse_traceparent(header: str | None) -> tuple[str, str, bool] | None:\n    \"\"\"Return (trace_id, parent_span_id, sampled) from a W3C traceparent header.\n\n    Format: version-traceid-parentid-flags, all lowercase hex, for example\n    00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01.\n    - version: 2 hex characters, never \"ff\". Version 00 has exactly four\n      fields. A higher version may append more fields: parse the first four\n      and ignore the rest.\n    - trace id: 32 hex, not all zeros. parent id: 16 hex, not all zeros.\n    - flags: 2 hex; sampled is bit 0 (flags 01 = sampled).\n    Return None for a missing or invalid header.\n    \"\"\"\n    pass\n\n\n@contextmanager\ndef span(name: str, headers: MutableMapping[str, str] | None = None) -> Iterator[Span]:\n    \"\"\"Start a span, make it the current span while the block runs, then restore.\n\n    - headers given (an incoming request): if they hold a valid traceparent\n      (header names are case-insensitive), continue that trace: same trace id\n      and sampled flag, a new span id, and the caller's span as parent.\n      Otherwise start a new trace: new trace id, no parent, sampled.\n    - headers None (local work): become a child of the current span, or start\n      a new trace if there is none.\n    - Restore the previous current span on exit, even if the block raises.\n      Concurrent requests must never see each other's spans.\n    \"\"\"\n    pass\n\n\ndef current_span() -> Span | None:\n    \"\"\"The span the calling code is running in, or None.\"\"\"\n    pass\n\n\ndef inject(headers: MutableMapping[str, str]) -> MutableMapping[str, str]:\n    \"\"\"Write the current span's traceparent into outgoing headers and return them.\n\n    The receiver's parent must be this span, so the parent field is this\n    span's own id. Flags are 01 when sampled, 00 when not. With no current\n    span, return the headers unchanged.\n    \"\"\"\n    pass\n",
  "instructions": "This is a simplified tracing toolkit, not a replacement for OpenTelemetry: no timing, sampling policy or export. Implement four pieces. parse_traceparent(header) returns (trace_id, parent_span_id, sampled) for a valid W3C traceparent, or None: lowercase hex; version never ff; version 00 has exactly four fields, while a higher version may add fields, which you ignore; trace id 32 characters, parent id 16, neither all zeros; flags 2 characters, sampled being bit 0. span(name, headers=None) is a context manager. With headers (an incoming request, header names case-insensitive), it continues a valid traceparent's trace: same trace id and sampled flag, a new span id, and the caller's span as parent. Otherwise it starts a new trace. With headers=None it becomes a child of the current span, or starts a new trace. While the block runs, the span is current, and the previous span is restored on exit, even if the block raises. Use the ContextVar provided so that concurrent asyncio requests never see each other's spans. current_span() returns the current span or None. inject(headers) writes the current span's traceparent (version 00, the current span's own id as the parent field, flags 01 or 00) and returns the headers. Use new_trace_id() and new_span_id() for new ids.",
  "expectedFunction": "span",
  "hints": [
    "The traceparent's third field is the sender's span id. It becomes your parent_id, never your own span_id.",
    "ContextVar.set() returns a token. Pass it to reset() in a finally block to restore the previous span.",
    "A module-level variable is shared by every request on the event loop; a ContextVar is not.",
    "Check each field's length and characters separately, then reject all-zero ids and version ff."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "parse",
      "name": "Parses a valid header",
      "description": "A valid traceparent gives its trace id, parent id and sampled bit.",
      "visibility": "public",
      "testId": "tr_parse_valid",
      "points": 10
    },
    {
      "id": "reject",
      "name": "Rejects invalid headers",
      "description": "Missing fields, wrong lengths, uppercase hex, all-zero ids, version ff and extra fields on version 00 all return None.",
      "visibility": "public",
      "testId": "tr_parse_rejects_invalid",
      "points": 15
    },
    {
      "id": "future",
      "name": "Reads a future version",
      "description": "A higher version with extra fields is parsed from its first four fields.",
      "visibility": "public",
      "testId": "tr_parse_future_version",
      "points": 10
    },
    {
      "id": "continue",
      "name": "Continues the caller's trace",
      "description": "A server span keeps the trace id and sampled flag, takes the caller's span as parent and gets its own span id.",
      "visibility": "public",
      "testId": "tr_continue_remote_trace",
      "points": 15
    },
    {
      "id": "new",
      "name": "Starts a new trace when it must",
      "description": "An invalid or missing header starts a new trace with no parent.",
      "visibility": "public",
      "testId": "tr_new_trace_when_header_invalid",
      "points": 10
    },
    {
      "id": "children",
      "name": "Local children and restore",
      "description": "A nested span is a child of the current one, and the previous span is current again afterwards, even after an exception.",
      "visibility": "public",
      "testId": "tr_local_children_and_reset",
      "points": 15
    },
    {
      "id": "hops",
      "name": "Three services, one trace",
      "description": "Gateway, propagation service and Solar API share one trace; each hop's parent is its caller and the sampling decision travels with it.",
      "visibility": "hidden",
      "testId": "tr_inject_across_hops",
      "points": 15
    },
    {
      "id": "isolation",
      "name": "Concurrent requests stay apart",
      "description": "Two interleaved asyncio requests each see only their own spans and inject only their own trace.",
      "visibility": "hidden",
      "testId": "tr_context_isolation",
      "points": 10
    }
  ],
  "tags": [
    "tracing",
    "observability",
    "contextvars",
    "w3c-trace-context"
  ]
});
