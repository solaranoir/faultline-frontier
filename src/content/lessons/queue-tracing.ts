import { LessonSchema } from "../../schemas/lesson";

/** Issue 326: the queue-tracing material from The Green Dashboard Incident, corrected and expanded. */
export const queueTracingLesson = LessonSchema.parse({
  id: "lesson-queue-tracing",
  slug: "queue-tracing",
  title: "Follow the Freight: Trace Context Across Queues",
  summary:
    "An order's trace stops at the loading dock: the worker that ships it starts a trace of its own. Put trace context into the message, continue it from the message and nowhere else, link batches to every producer, tell trace identity from message identity, and decide which attributes may ever leave the process.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-queue-tracing",
  estimatedMinutes: 35,
  learningObjectives: [
    "Distinguish in-process execution context (ContextVar) from context serialized into a message, and carry a traceparent through a serialization round trip",
    "Validate traceparent fields, keep the sampled flag, and start a new trace for missing or malformed context",
    "Take a consumer span's parent from the message only, and reset context so nothing leaks between messages",
    "Link a batch span to each producer by trace id and span id, and handle redelivery and mixed-trace batches",
    "Export only approved attributes, keep personal data out of spans, metrics labels and baggage, and explain sampling and export limits",
  ],
  prerequisites: [
    "Following the Signal: Distributed Tracing",
    "ContextVars: Trace the Outlaws",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: At the Outpost, POST /orders accepts a freight order, records it, and publishes order.created to the freight queue. Minutes later a worker in another process reserves the stock and books the wagon. When a customer's order took four hours, the trace showed a request that finished in 80 ms, and the worker's spans sat in a trace of their own, with nothing connecting the two. Somewhere between the dock and the worker the context fell off the freight. This lesson puts it in the crate.",
    },
    {
      type: "text",
      content:
        "1. Two kinds of context. A ContextVar holds execution context: the current span for code running in this process, copied into tasks it starts. Following the Signal used it to keep concurrent requests apart. A message is different: it leaves the process as bytes, and nothing in memory goes with it. To continue a trace across a queue, the producer serializes the context into the message's headers (inject), and the consumer reads it back out (extract) and starts its span as a child. An earlier version of this material demonstrated this with Python's queue.Queue and called it a process boundary. It was not: an in-memory queue passes the same Python objects, so a test can pass even if nothing would survive serialization. The recorder below is an in-memory teaching model too, but every message goes through JSON bytes, which is what a real broker carries.",
    },
    {
      type: "code",
      language: "python",
      code: `"""An in-memory teaching recorder for spans: not a tracing library."""
import contextvars
import itertools
import json
import re
from dataclasses import dataclass, field

TRACEPARENT = re.compile(r"([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})")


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
    links: list[SpanContext] = field(default_factory=list)
    attributes: dict = field(default_factory=dict)


class Recorder:
    """Keeps spans in a list. Ids come from a counter, so tests can predict them."""

    def __init__(self):
        self.spans: list[Span] = []
        self._ids = itertools.count(1)

    def start(self, name, parent: SpanContext | None, links=(), **attributes) -> Span:
        n = next(self._ids)
        trace_id = parent.trace_id if parent else f"{n:032x}"
        sampled = parent.sampled if parent else True
        span = Span(name, SpanContext(trace_id, f"{n:016x}", sampled),
                    parent.span_id if parent else None, list(links), attributes)
        self.spans.append(span)
        return span


CURRENT: contextvars.ContextVar[SpanContext | None] = contextvars.ContextVar("current", default=None)


def format_traceparent(ctx: SpanContext) -> str:
    return f"00-{ctx.trace_id}-{ctx.span_id}-{'01' if ctx.sampled else '00'}"


def parse_traceparent(header) -> SpanContext | None:
    """A valid version-00 header, or None. Missing and malformed are treated alike."""
    if not isinstance(header, str):
        return None
    match = TRACEPARENT.fullmatch(header.strip())
    if not match:
        return None
    version, trace_id, span_id, flags = match.groups()
    if version != "00" or trace_id == "0" * 32 or span_id == "0" * 16:
        return None
    return SpanContext(trace_id, span_id, sampled=bool(int(flags, 16) & 0x01))


def publish(recorder: Recorder, order_id: str, message_id: str) -> bytes:
    """Start a publish span under the current span and put its context in the message."""
    span = recorder.start("publish order.created", parent=CURRENT.get(), **{"order.id": order_id})
    message = {
        "id": message_id,
        "headers": {"traceparent": format_traceparent(span.context)},
        "body": {"order_id": order_id},
    }
    return json.dumps(message).encode()  # what actually crosses the queue: bytes


def consume(recorder: Recorder, raw: bytes) -> Span:
    """Continue the trace from the message, and only from the message."""
    message = json.loads(raw)
    remote = parse_traceparent(message.get("headers", {}).get("traceparent"))
    span = recorder.start("process order.created", parent=remote,
                          **{"order.id": message["body"]["order_id"], "messaging.message.id": message["id"]})
    token = CURRENT.set(span.context)  # child work inside the handler joins this span
    try:
        recorder.start("reserve stock", parent=CURRENT.get())
    finally:
        CURRENT.reset(token)          # the next message starts clean
    return span`,
      explanation:
        "Recorder is a teaching model, not a tracing library: it keeps spans in a list and numbers their ids, so tests can predict them. publish() starts a publish span under the current span, writes its context as a traceparent header, and returns bytes. consume() parses the bytes, extracts the context, and starts the process span with that context as its parent. It sets the span as current while the handler's own work runs, and resets it in finally.",
    },
    {
      type: "code",
      language: "python",
      code: `from freight import CURRENT, Recorder, consume, publish


def test_the_worker_continues_the_request_trace_through_bytes():
    recorder = Recorder()
    request = recorder.start("POST /orders", parent=None)
    token = CURRENT.set(request.context)
    try:
        raw = publish(recorder, "ord-7", message_id="m-1")
    finally:
        CURRENT.reset(token)

    assert isinstance(raw, bytes)          # serialized: no Python objects cross the queue
    process = consume(recorder, raw)       # in a real system: another process, later
    _, publish_span, _, reserve = recorder.spans
    assert process.context.trace_id == request.context.trace_id
    assert process.parent_id == publish_span.context.span_id
    assert reserve.parent_id == process.context.span_id
    assert CURRENT.get() is None           # nothing leaks out of the handler`,
      explanation:
        "The request span, the publish span, the process span and the handler's child span share one trace, and each parent is the span before it. The message is bytes when it crosses, so anything not written into it is gone. This test still runs in one process. Proving that context survives your real broker and client library takes an integration test against them.",
    },
    {
      type: "text",
      content:
        "2. The traceparent in a message. The W3C traceparent header has four fields: a version (00), a 32-digit trace id, a 16-digit parent span id, and two digits of flags, all lowercase hex. Bit 0x01 of the flags says the trace is sampled; a consumer should keep that decision, or traces arrive with holes. Version ff is forbidden, and all-zero ids are invalid. Following the Signal parsed this header for HTTP; the rules are the same in a message. What changes is the failure policy. A message with a missing or malformed traceparent must still be processed: start a new trace, and never drop or reject the message for its tracing headers. tracestate, a second header carrying vendor-specific key-value pairs, travels alongside traceparent and is passed on unchanged; this lesson does not parse it. In production, OpenTelemetry's propagators inject and extract these headers (and baggage) for each messaging library; the tests are what prove they survive your queue.",
    },
    {
      type: "code",
      language: "python",
      code: `from freight import SpanContext, format_traceparent, parse_traceparent

VALID = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"


def test_fields_and_the_sampled_flag_survive_a_round_trip():
    ctx = parse_traceparent(VALID)
    assert ctx == SpanContext("4bf92f3577b34da6a3ce929d0e0e4736", "00f067aa0ba902b7", sampled=True)
    assert format_traceparent(ctx) == VALID
    unsampled = parse_traceparent(VALID[:-2] + "00")
    assert unsampled.sampled is False and format_traceparent(unsampled).endswith("-00")


def test_missing_and_malformed_context_are_rejected_alike():
    for header in [
        None, "", "garbage",
        VALID.upper(),                                    # uppercase hex is not allowed
        "00-" + "0" * 32 + "-00f067aa0ba902b7-01",        # all-zero trace id
        "00-4bf92f3577b34da6a3ce929d0e0e4736-" + "0" * 16 + "-01",  # all-zero span id
        "ff" + VALID[2:],                                 # version ff is forbidden
        VALID + "-extra",                                 # version 00 has exactly four fields
    ]:
        assert parse_traceparent(header) is None, header`,
      explanation:
        "A valid header round-trips exactly, including an unsampled flag. Every invalid form, from None to an uppercase header to a version-00 header with an extra field, is treated the same way as a missing one: parse_traceparent returns None, and consume() starts a new trace.",
    },
    {
      type: "text",
      content:
        "3. Parents come from the message, and from nowhere else. The earlier example's start_span took parent=None to mean 'use whatever span is current'. In a worker, the current span might be the polling loop's, or the previous message's if the handler forgot to reset it. A message without context would then become a child of an unrelated trace, which is worse than no parent: it is a wrong answer that looks right. Keep the two meanings apart. The consumer's parent is the message's context, and when there is none it starts a new trace explicitly. Context set for a handler is reset in finally, so the next message starts clean.",
    },
    {
      type: "code",
      language: "python",
      code: `import json

from freight import CURRENT, Recorder, consume


def message(header=None, message_id="m-1"):
    headers = {"traceparent": header} if header else {}
    return json.dumps({"id": message_id, "headers": headers, "body": {"order_id": "ord-7"}}).encode()


def test_a_message_without_context_starts_a_new_trace_even_inside_another_span():
    recorder = Recorder()
    unrelated = recorder.start("poll the queue", parent=None)
    token = CURRENT.set(unrelated.context)  # whatever the worker was doing
    try:
        process = consume(recorder, message())
    finally:
        CURRENT.reset(token)
    assert process.parent_id is None
    assert process.context.trace_id != unrelated.context.trace_id


def test_one_message_never_inherits_the_previous_ones_context():
    recorder = Recorder()
    first = consume(recorder, message("00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"))
    second = consume(recorder, message("not a header", message_id="m-2"))
    assert second.context.trace_id != first.context.trace_id
    assert second.parent_id is None and CURRENT.get() is None`,
      explanation:
        "The first test processes a context-free message inside an unrelated span: the process span must start its own trace. If consume() fell back to CURRENT.get(), the test would fail. The second test processes two messages in a row and checks that the second, with a malformed header, inherits nothing from the first. Remove the reset in consume() and this test fails, along with the round trip in test_ex1.",
    },
    {
      type: "text",
      content:
        "4. Batches link, and links have identities. A single message's process span is usually a child of its publish span, though OpenTelemetry's messaging conventions also allow a link when the consumer's work is better shown as its own trace. A batch consumer has no single cause: one span processes messages from many requests, often from different traces. Give it no parent and one link per message, and make each link the producer's trace id and span id. A trace id alone points at a whole trace, not at the span that published the message. Test the identities of the links, not only how many there are: a count of three is satisfied by three copies of the wrong link.",
    },
    {
      type: "code",
      language: "python",
      code: `import json

from freight import Recorder, SpanContext, consume, parse_traceparent


def process_batch(recorder: Recorder, raws: list[bytes]):
    """One span for the batch, linked to every message's producer: a link per cause."""
    links = []
    for raw in raws:
        ctx = parse_traceparent(json.loads(raw).get("headers", {}).get("traceparent"))
        if ctx is not None:
            links.append(ctx)
    return recorder.start("process batch", parent=None, links=links, **{"messaging.batch.message_count": len(raws)})


def msg(trace_id, span_id, message_id):
    header = f"00-{trace_id}-{span_id}-01"
    return json.dumps({"id": message_id, "headers": {"traceparent": header}, "body": {"order_id": "o"}}).encode()


A, B = "a" * 32, "b" * 32


def test_a_mixed_trace_batch_links_each_producer_by_trace_and_span():
    recorder = Recorder()
    batch = process_batch(recorder, [msg(A, "1" * 16, "m-1"), msg(B, "2" * 16, "m-2"), msg(A, "3" * 16, "m-3")])
    assert batch.parent_id is None
    assert batch.links == [SpanContext(A, "1" * 16), SpanContext(B, "2" * 16), SpanContext(A, "3" * 16)]


def test_a_redelivered_message_gets_a_second_process_span_in_the_same_trace():
    recorder = Recorder()
    raw = msg(A, "1" * 16, "m-1")
    first, second = consume(recorder, raw), consume(recorder, raw)
    assert first.context.trace_id == second.context.trace_id == A
    assert first.parent_id == second.parent_id == "1" * 16
    assert first.context.span_id != second.context.span_id
    # Deduplicate by message id, never by trace id: many messages share one trace.
    assert first.attributes["messaging.message.id"] == second.attributes["messaging.message.id"] == "m-1"`,
      explanation:
        "The batch holds three messages from two traces, and its links are exactly the three producer contexts, in order. The second test delivers one message twice. Both process spans join the same trace under the same publish span, each with its own span id. That is the difference between trace identity and message identity: one trace can carry many messages, and one message can be processed twice. Use the message id, not the trace id, to deduplicate, as in The Echo That Arrived Twice.",
    },
    {
      type: "text",
      content:
        "5. What may leave the process. The earlier example removed attributes named in a denylist (email, card_number). A denylist fails open: a new field, a renamed one, a nested dict or an exception message that quotes a card number all pass through. Use an approved-attribute policy instead: only listed keys with flat values are exported, and anything new is excluded until someone approves it. Record an exception's type, not its message, and a URL's path, not its query string. Baggage, a header that propagates key-value pairs to every downstream service, may reach third parties, so never put personal data in it. Business identifiers need judgment: an order id usually identifies freight, but a customer id identifies a person. Span attributes and metric labels differ too: a span can carry a unique order id, while a metric label with one value per order creates a new time series for each, and can bring down the metrics system. Finally, incoming trace context is not evidence of anything. A caller can send any traceparent, including one that forces sampling, so never use it for authorization, and limit how much externally forced sampling you honour.",
    },
    {
      type: "code",
      language: "python",
      code: `import json
from urllib.parse import urlsplit

from freight import Recorder

ALLOWED = {"order.id", "messaging.message.id", "http.route", "url.path", "error.type"}


def export(span) -> bytes:
    """What leaves the process: approved, flat attributes only."""
    kept = {}
    for key, value in span.attributes.items():
        if key not in ALLOWED or not isinstance(value, (str, int, float, bool)):
            continue  # unknown keys and nested data never leave
        kept[key] = value
    return json.dumps({"name": span.name, "trace_id": span.context.trace_id, "attributes": kept}).encode()


def record_failure(span, error: Exception, url: str) -> None:
    span.attributes["error.type"] = type(error).__name__   # the type, not the message
    span.attributes["url.path"] = urlsplit(url).path        # no query string


def test_only_approved_attributes_reach_the_exporter():
    recorder = Recorder()
    span = recorder.start("process order.created", parent=None, **{
        "order.id": "ord-7",
        "customer.email": "ada@example.com",                 # not on the list
        "order": {"card_number": "4111 1111 1111 1111"},     # nested: dropped whole
    })
    record_failure(span, ValueError("card 4111 1111 1111 1111 declined"),
                   "https://pay.example/charge?card=4111111111111111&email=ada@example.com")
    exported = export(span).decode()
    assert "ord-7" in exported and "ValueError" in exported and "/charge" in exported
    for secret in ("ada@example.com", "4111", "card="):
        assert secret not in exported`,
      explanation:
        "The test checks the bytes the exporter produces, because that is the boundary where data leaves. The email address was never approved, the nested card number is dropped whole, the exception contributes only its type, and the URL only its path. The order id, which is approved, gets through.",
    },
    {
      type: "text",
      content:
        "6. Sampling and export limits. Most systems decide at the start of a trace whether to keep it (head sampling), and that decision travels in the sampled flag, so unsampled spans are never exported. Exporters batch spans in memory and drop them when their buffer is full or the process dies. A trace with a missing span is therefore normal, and the gap may be sampling, an exporter dropping data, or a process that never received the context. Check which before concluding the work never happened.",
    },
    {
      type: "text",
      content:
        "7. Debrief. Execution context lives in a process; to cross a queue, inject it into the message, and test it through bytes. Continue the trace from the message only, start a new trace when the context is missing or malformed, keep the sampled flag, and reset context between messages. Batches link to each producer by trace id and span id. Deduplicate by message id, never by trace id. Export only approved, flat attributes, keep personal data out of spans, labels and baggage, and never treat incoming context as authorization.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Your API's traces end at the point where it publishes to a queue, and the consumers' spans start new traces. How do you fix it, and how do you know it is fixed? Inject the publish span's context into the message headers as a traceparent, and have the consumer extract it and start its span as a child, taking the parent only from the message, so a message without context starts a new trace instead of inheriting whatever was current. Use links for batch consumers. Then test it through a serialization round trip, check parent ids and link identities rather than counts, and confirm with an integration test against the real broker client.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Context only crosses a boundary if you write it into what crosses. Test what arrives, not what you meant to send.",
    },
  ],
  simulationId: "sim-queue-tracing",
  quizId: "quiz-queue-tracing",
  tags: ["observability", "tracing", "queues", "privacy", "testing"],
  published: true,
  version: 1,
});
