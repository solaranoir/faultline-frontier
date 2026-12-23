import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Follow the Freight: Trace Context Across Queues (issue 326). */
export const queueTracingChallenge = CodingChallengeSchema.parse({
  "id": "challenge-queue-tracing",
  "title": "Follow the Freight: Context Through the Queue",
  "description": "Carry trace context through serialized messages: parse and format traceparent, continue traces from the message only, link batches to every producer, and export only approved attributes.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import contextvars\nimport itertools\nfrom dataclasses import dataclass, field\n\n# ---- Provided: an in-memory teaching recorder. Do not change this part. ----\n\n\n@dataclass(frozen=True)\nclass SpanContext:\n    trace_id: str  # 32 lowercase hex digits\n    span_id: str  # 16 lowercase hex digits\n    sampled: bool = True\n\n\n@dataclass\nclass Span:\n    name: str\n    context: SpanContext\n    parent_id: str | None\n    links: list = field(default_factory=list)  # SpanContext values\n    attributes: dict = field(default_factory=dict)\n\n\nclass Recorder:\n    \"\"\"Records spans in a list. Ids come from a counter, so tests can predict them.\"\"\"\n\n    def __init__(self):\n        self.spans = []\n        self._ids = itertools.count(1)\n\n    def start(self, name, parent=None, links=(), **attributes) -> Span:\n        \"\"\"A child of `parent` (a SpanContext), or a new trace when parent is None.\"\"\"\n        n = next(self._ids)\n        span = Span(\n            name,\n            SpanContext(\n                parent.trace_id if parent else f\"{n:032x}\",\n                f\"{n:016x}\",\n                parent.sampled if parent else True,\n            ),\n            parent.span_id if parent else None,\n            list(links),\n            dict(attributes),\n        )\n        self.spans.append(span)\n        return span\n\n\nCURRENT = contextvars.ContextVar(\"current_span\", default=None)  # a SpanContext or None\n\n# ---- Yours. ----\n\n\ndef format_traceparent(ctx: SpanContext) -> str:\n    \"\"\"Version 00: \"00-<trace_id>-<span_id>-<flags>\", flags \"01\" if sampled, else \"00\".\"\"\"\n    pass\n\n\ndef parse_traceparent(header) -> SpanContext | None:\n    \"\"\"Return the context in a W3C traceparent header, or None if it is missing or invalid.\n\n    - Ignore leading and trailing whitespace. Anything that is not a str is invalid.\n    - Fields: version (2 hex), trace id (32 hex), span id (16 hex), flags (2 hex),\n      all lowercase, separated by \"-\".\n    - Version \"ff\" is invalid. A trace id of all zeros or a span id of all zeros is invalid.\n    - Version \"00\" has exactly those four fields. A later version may append more\n      after another \"-\": parse the first four and ignore the rest.\n    - sampled is bit 0x01 of the flags.\n    \"\"\"\n    pass\n\n\ndef publish(recorder: Recorder, body: dict, message_id: str) -> bytes:\n    \"\"\"Start a span named \"publish\" whose parent is CURRENT.get(), with the attribute\n    \"messaging.message.id\" set to message_id. Return the message as UTF-8 JSON bytes:\n    {\"id\": message_id, \"headers\": {\"traceparent\": <the publish span's context>}, \"body\": body}.\n    \"\"\"\n    pass\n\n\ndef consume(recorder: Recorder, raw: bytes, handler):\n    \"\"\"Process one message and return its span, named \"process\".\n\n    - The span's parent is the message's traceparent context. If that is missing or\n      invalid, start a new trace: never use whatever span happens to be current.\n    - Set the attribute \"messaging.message.id\" to the message's id.\n    - Call handler(body) with CURRENT set to the process span's context, and restore\n      CURRENT afterwards, even if the handler raises. Let the exception propagate.\n    \"\"\"\n    pass\n\n\ndef consume_batch(recorder: Recorder, raws: list, handler):\n    \"\"\"Process a batch under one span, named \"process batch\", and return it.\n\n    - The batch span starts a new trace (no parent). It links to the context of every\n      message with a valid traceparent, in message order, one link per such message.\n    - Set the attribute \"messaging.batch.message_count\" to the number of messages.\n    - Call handler(body) for each message, in order, with CURRENT set to the batch\n      span's context, and restore CURRENT afterwards, even if a handler raises.\n    \"\"\"\n    pass\n\n\ndef export(span: Span, allowed) -> dict:\n    \"\"\"What may leave the process:\n    {\"name\", \"trace_id\", \"span_id\", \"parent_id\", \"sampled\",\n     \"links\": [{\"trace_id\", \"span_id\"}, ...], \"attributes\": {...}}.\n    Keep only attributes whose key is in `allowed` and whose value is a str, int, float\n    or bool. Nested values (dicts, lists) are dropped even when their key is allowed.\n    \"\"\"\n    pass\n",
  "instructions": "The starter provides SpanContext, Span, a Recorder whose span ids come from a counter, and a CURRENT ContextVar; do not change them. Implement format_traceparent(ctx) and parse_traceparent(header) for W3C version 00 (lowercase hex fields, version ff invalid, all-zero ids invalid, sampled is flag bit 0x01, later versions may append fields after a dash, anything else returns None). publish(recorder, body, message_id) starts a \"publish\" span under CURRENT and returns UTF-8 JSON bytes holding the id, a traceparent header and the body. consume(recorder, raw, handler) starts a \"process\" span whose parent comes from the message only (a new trace when it is missing or invalid), runs handler(body) with CURRENT set to that span, and restores CURRENT even if the handler raises. consume_batch(recorder, raws, handler) starts one \"process batch\" span with no parent and one link per valid message context, in order. export(span, allowed) returns the span's identity, sampling decision, links and only the allowed attributes with flat values. The docstrings give the exact shapes.",
  "expectedFunction": "consume",
  "hints": [
    "A version-00 header is exactly 55 characters. For a later version, the 56th character, if there is one, must be a dash.",
    "Never fall back to CURRENT.get() for a consumer's parent: a message without context starts a new trace.",
    "Set CURRENT with a token and reset it in finally, for both consume and consume_batch."
  ],
  "timeLimitSeconds": 5,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "round-trip",
      "name": "traceparent round trip",
      "description": "Valid headers parse and format back exactly, including the sampled flag and surrounding whitespace.",
      "visibility": "public",
      "testId": "qt_traceparent_round_trip",
      "points": 10
    },
    {
      "id": "invalid",
      "name": "Invalid headers",
      "description": "Missing, uppercase, short, all-zero, version ff and extra-field headers return None.",
      "visibility": "public",
      "testId": "qt_traceparent_rejects_invalid",
      "points": 10
    },
    {
      "id": "future",
      "name": "Future versions",
      "description": "A later version may append fields after a dash; anything else after the flags is invalid.",
      "visibility": "public",
      "testId": "qt_traceparent_future_version",
      "points": 5
    },
    {
      "id": "continue",
      "name": "Publish and consume",
      "description": "The message is JSON bytes, and the process span continues the request's trace under the publish span.",
      "visibility": "public",
      "testId": "qt_publish_consume_continues_trace",
      "points": 15
    },
    {
      "id": "no-ambient",
      "name": "No ambient parents",
      "description": "A message with missing or malformed context starts a new trace, even inside another span.",
      "visibility": "public",
      "testId": "qt_missing_context_new_root_not_ambient",
      "points": 10
    },
    {
      "id": "reset",
      "name": "Context reset",
      "description": "The handler runs inside the process span, and CURRENT is restored even when it raises.",
      "visibility": "public",
      "testId": "qt_context_reset_and_isolation",
      "points": 10
    },
    {
      "id": "batch",
      "name": "Batch links",
      "description": "A mixed-trace batch links each valid producer by trace id and span id, in order.",
      "visibility": "public",
      "testId": "qt_batch_links_identities",
      "points": 15
    },
    {
      "id": "redelivery",
      "name": "Redelivery and identity",
      "description": "A redelivered message gets a second span in the same trace; message ids, not trace ids, identify messages.",
      "visibility": "public",
      "testId": "qt_redelivery_and_message_identity",
      "points": 10
    },
    {
      "id": "export",
      "name": "Approved attributes only",
      "description": "Export keeps only allowed, flat attributes, and leaves the span unchanged.",
      "visibility": "public",
      "testId": "qt_export_allowlist",
      "points": 10
    },
    {
      "id": "sampled",
      "name": "Sampling decision",
      "description": "An unsampled upstream decision is kept on the process span and on onward messages.",
      "visibility": "hidden",
      "testId": "qt_sampled_flag_propagates",
      "points": 5
    }
  ],
  "tags": [
    "tracing",
    "queues",
    "privacy",
    "testing"
  ]
});
