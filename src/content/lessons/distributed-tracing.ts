import { LessonSchema } from "../../schemas/lesson";

/** Issue 338: the distributed tracing section of Correct at the Boundary, corrected and expanded. */
export const distributedTracingLesson = LessonSchema.parse({
  id: "lesson-distributed-tracing",
  slug: "distributed-tracing",
  title: "Following the Signal: Distributed Tracing",
  summary:
    "POST /predict takes 115 ms and the logs can find the request but not where its time went. Read a trace waterfall and its span tree, take a traceparent header apart, carry trace context across service boundaries and between concurrent requests, and know what a hand-rolled demo leaves to OpenTelemetry.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-distributed-tracing",
  estimatedMinutes: 35,
  learningObjectives: [
    "Say which questions logs, metrics and traces each answer, and how a correlation ID differs from a trace",
    "Read a trace as a tree of spans with trace IDs, span IDs and parents, and compute inclusive and exclusive durations from a waterfall",
    "Take apart and validate a W3C traceparent header, and start a new trace when it is missing or invalid",
    "Propagate trace context across a network hop by injecting and extracting it, and keep concurrent requests' context isolated with ContextVars",
    "Test trace continuity and parent relationships across service boundaries, and explain sampling, export and incomplete traces",
  ],
  prerequisites: ["ContextVars: Trace the Outlaws"],
  content: [
    {
      type: "text",
      content:
        "The forecast desk reports that POST /predict has become slow: about 115 ms, when it used to take 40. Searching the logs for the request's correlation ID finds four lines, from the gateway, the propagation service, a call to the Solar Data API, and a database insert. Every line says the step succeeded. None of them says which step took the time, or which step was waiting on which. A correlation ID can collect a request's log lines; it cannot rebuild the shape of the request. That is what a trace is for.",
    },
    {
      type: "text",
      content:
        "1. Logs, metrics and traces. Each answers a different question. Metrics are numbers aggregated over time, such as request rate, error rate and p99 latency: they tell you that something is wrong and how widespread it is, but not for which request. Logs are timestamped records of individual events: they tell you what a component decided and why, one line at a time. Traces follow one request through every component it touches, recording each operation with a start, a duration and its parent: they tell you where the time went and which call was waiting on which. A correlation ID (often an X-Request-ID header) is a single identifier copied into every log line for one request. It joins logs together, but it has no structure: no durations, no parents, no tree.",
    },
    {
      type: "text",
      content:
        "2. Spans and the trace tree. A trace is a tree of spans. Every span shares the trace's trace ID, has its own span ID, and records the span ID of its parent, the operation that caused it. The root span has no parent. In the forecast desk's trace, the gateway's span is the root. The propagation service's span and the database insert are its children, and the call to the Solar Data API is a child of the propagation service. Because each span knows its parent, a tracing backend can rebuild the tree from spans that arrived separately, from different services, in any order.",
    },
    {
      type: "text",
      content:
        "3. Reading a waterfall: inclusive and exclusive time. A waterfall draws each span as a bar on a shared time axis, children indented under their parents. A span's inclusive duration is its whole bar, from start to end, including time spent waiting on its children. Its exclusive duration (also called self time) is the part not covered by its children. The propagation service's span lasts 85 ms, but 60 ms of that is the Solar Data API call, so the service itself spent only 25 ms. The gateway's 115 ms includes both children; its own work was 12 ms. To find the slow component, look for large exclusive time, or a child whose inclusive time dominates its parent's.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass


@dataclass
class SpanRecord:
    name: str
    span_id: str
    parent_id: str | None
    start_ms: int
    end_ms: int

    @property
    def inclusive_ms(self) -> int:
        return self.end_ms - self.start_ms


spans = [
    SpanRecord("POST /predict (gateway)", "a1", None, 0, 115),
    SpanRecord("propagation-service", "b2", "a1", 5, 90),
    SpanRecord("GET solar-data-api", "c3", "b2", 20, 80),
    SpanRecord("INSERT prediction (PostgreSQL)", "d4", "a1", 92, 110),
]


def exclusive_ms(span: SpanRecord) -> int:
    children = [s for s in spans if s.parent_id == span.span_id]
    return span.inclusive_ms - sum(child.inclusive_ms for child in children)


for span in spans:
    print(f"{span.name:32} inclusive {span.inclusive_ms:3} ms   exclusive {exclusive_ms(span):3} ms")`,
      explanation:
        "Executable. It prints 115 and 12 ms for the gateway, 85 and 25 for the propagation service, and 60 and 18 for the two leaf spans. Subtracting children assumes they ran one after another, as here; children that overlap (concurrent calls) cover the same time once, so a real backend subtracts the union of their intervals. Span IDs are shortened for readability.",
    },
    {
      type: "text",
      content:
        "4. The traceparent header. To keep one trace across services, each outgoing request carries the trace context in a header. The W3C Trace Context standard defines traceparent as four fields separated by hyphens, all lowercase hex. The version is 00. The trace ID is 32 characters and shared by every span in the trace. The parent ID is 16 characters: the span ID of the caller's span, which the receiver records as its parent. The trace flags are 2 characters, where bit 0 is the sampled flag. A companion header, tracestate, carries vendor-specific data. A receiver must validate the header: wrong lengths, non-hex or uppercase characters, an all-zero trace ID or parent ID, or version ff make it invalid. An invalid header is ignored, and the receiver starts a new trace instead of continuing a corrupted one.",
    },
    {
      type: "code",
      language: "http",
      code: `traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01

version    00
trace-id   4bf92f3577b34da6a3ce929d0e0e4736   32 hex: shared by the whole trace
parent-id  00f067aa0ba902b7                   16 hex: the caller's span id
flags      01                                 bit 0 set: sampled`,
      explanation:
        "Illustrative. The parent-id field is easy to misread. It is not the receiver's own span ID: the receiver creates a new span ID for itself and records the incoming parent-id as its parent. When it calls the next service, it sends its own span ID in that position.",
    },
    {
      type: "text",
      content:
        "5. A simplified protocol demonstration. The code below implements just enough of the header to show the mechanics: validate an incoming traceparent, continue its trace with a new span ID and the right parent, or start a new trace, and build the header for the next hop. It is a protocol demonstration, not tracing instrumentation. It records no timing, makes no sampling decisions of its own, ignores tracestate, accepts only version 00, and exports nothing anywhere, so no backend could draw a waterfall from it. In production, OpenTelemetry does all of this for you.",
    },
    {
      type: "code",
      language: "python",
      code: `import re
import secrets

TRACEPARENT = re.compile(r"00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})")


def parse(header: str | None) -> tuple[str, str, str] | None:
    """(trace_id, parent_id, flags), or None if the header is missing or invalid."""
    match = TRACEPARENT.fullmatch(header or "")
    if not match:
        return None
    trace_id, parent_id, flags = match.groups()
    if trace_id == "0" * 32 or parent_id == "0" * 16:
        return None
    return trace_id, parent_id, flags


def server_span(incoming: str | None) -> dict:
    """Start this service's span: continue a valid trace, or start a new one."""
    parsed = parse(incoming)
    if parsed is None:
        return {"trace_id": secrets.token_hex(16), "span_id": secrets.token_hex(8),
                "parent_id": None, "flags": "01"}
    trace_id, parent_id, flags = parsed
    return {"trace_id": trace_id, "span_id": secrets.token_hex(8),
            "parent_id": parent_id, "flags": flags}


def outgoing_header(span: dict) -> str:
    # The parent field of the next hop is *this* span's id.
    return f"00-{span['trace_id']}-{span['span_id']}-{span['flags']}"


gateway = server_span(None)                        # no header: a new trace
propagation = server_span(outgoing_header(gateway))
assert propagation["trace_id"] == gateway["trace_id"]       # same trace
assert propagation["parent_id"] == gateway["span_id"]       # linked to its caller
assert propagation["span_id"] != gateway["span_id"]         # its own span
assert server_span("00-XYZ-1-01")["parent_id"] is None      # invalid: new trace
print("ok")`,
      explanation:
        "Executable. fullmatch matters: re.match with a $ anchor would also accept a header followed by a newline. The sampled flag is passed along unchanged, so a downstream service respects the decision made at the start of the trace.",
    },
    {
      type: "text",
      content:
        "6. Context inside a process. Within one service, every function that logs or calls another service needs the current trace and span. Passing them as arguments through every function is impractical. ContextVars: Trace the Outlaws showed the tool for this: a ContextVar holds a value per task, so concurrent requests on one event loop each see their own. Set it when a request starts, and reset it with the token in a finally block when the request ends. A module-level global would be shared by every request on the loop: request B's trace ID would appear in request A's log lines the first time A awaited.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextvars import ContextVar

current_trace: ContextVar[str | None] = ContextVar("current_trace", default=None)


def log(message: str) -> None:
    print(f"trace={current_trace.get()} {message}")


async def handle(request: str, trace_id: str) -> None:
    token = current_trace.set(trace_id)
    try:
        log(f"{request} started")
        await asyncio.sleep(0.01)          # the other request runs here
        log(f"{request} finished")
    finally:
        current_trace.reset(token)


async def main() -> None:
    await asyncio.gather(handle("predict", "aaaa"), handle("forecast", "bbbb"))
    log("after both")                      # trace=None: nothing leaked


asyncio.run(main())`,
      explanation:
        "Executable. The two requests interleave at the await, and each log line still carries its own request's trace. asyncio copies the current context into each new task, which is why the value set inside one task is invisible to the other. A ContextVar does not cross a process or network boundary: that is the header's job.",
    },
    {
      type: "text",
      content:
        "7. Crossing the network: inject and extract. A ContextVar carries context within a process, and a header carries it between processes. When a service makes an outgoing call, it injects the current span's context into the request headers. When a service receives a request, it extracts the context from the headers and makes the new server span current. Every hop must do both. A test can check the whole chain without any tracing infrastructure: run the services in-process, have each record its spans in a list standing in for an exporter, and check one trace ID across all spans, a distinct span ID for each, and each span's parent being its caller's span.",
    },
    {
      type: "code",
      language: "python",
      code: `from tracing_demo import outgoing_header, server_span   # the functions from section 5

exported = []          # stands in for a telemetry exporter


def solar_api(headers: dict) -> None:
    span = server_span(headers.get("traceparent"))
    exported.append(("solar-api", span))


def propagation_service(headers: dict, forward_context: bool = True) -> None:
    span = server_span(headers.get("traceparent"))
    exported.append(("propagation", span))
    outgoing = {"traceparent": outgoing_header(span)} if forward_context else {}
    solar_api(outgoing)


def gateway(headers: dict, **options) -> None:
    span = server_span(headers.get("traceparent"))
    exported.append(("gateway", span))
    propagation_service({"traceparent": outgoing_header(span)}, **options)


def test_one_trace_across_three_services():
    exported.clear()
    gateway({})
    spans = dict(exported)
    assert len({s["trace_id"] for s in spans.values()}) == 1
    assert len({s["span_id"] for s in spans.values()}) == 3
    assert spans["gateway"]["parent_id"] is None
    assert spans["propagation"]["parent_id"] == spans["gateway"]["span_id"]
    assert spans["solar-api"]["parent_id"] == spans["propagation"]["span_id"]


def test_a_hop_that_drops_the_header_breaks_the_trace():
    exported.clear()
    gateway({}, forward_context=False)
    spans = dict(exported)
    assert spans["solar-api"]["trace_id"] != spans["gateway"]["trace_id"]
    assert spans["solar-api"]["parent_id"] is None      # an orphan: a new, separate trace`,
      explanation:
        "Executable with pytest, with section 5's code saved as tracing_demo.py. The second test shows the most common tracing failure: one hop that does not forward the header splits the request into two unrelated traces.",
    },
    {
      type: "text",
      content:
        "8. Incomplete traces. Traces break in predictable ways. A service, proxy or message queue that does not forward the header starts a new trace, leaving orphan spans that never join the original. A process that crashes before exporting loses its spans, leaving a gap in the tree. Sampling is deliberate loss: to control cost, head sampling decides at the root whether to record a trace, and everyone downstream follows the sampled flag, so most requests have no trace at all. Tail sampling instead decides after the trace completes, keeping slow or failed traces, at the cost of buffering every span until then. Clock differences between hosts can make a child appear to start before its parent. Read waterfalls with these failure modes in mind: a missing span is not proof that the operation did not happen.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Correlation IDs connect logs. Traces reconstruct the execution path. Logging a request ID on every line is valuable, and cheap, but it is not distributed tracing: there are no spans, no durations and no parents, so it cannot show where time went.",
    },
    {
      type: "text",
      content:
        "9. OpenTelemetry, conceptually. OpenTelemetry is the vendor-neutral standard for producing traces, metrics and logs. Its API is what application code calls: get a tracer, start spans, add attributes. Its SDK decides what happens to spans: sampling, batching, and export to a collector or backend. Instrumentation libraries for web frameworks, HTTP clients and database drivers create spans and inject and extract traceparent automatically, so most services write little tracing code by hand. Nothing here requires deploying a collector to learn the ideas; the example below only shows the shape of the API.",
    },
    {
      type: "code",
      language: "python",
      code: `from opentelemetry import propagate, trace

tracer = trace.get_tracer("propagation-service")


def predict(request_headers: dict) -> dict:
    context = propagate.extract(request_headers)            # read traceparent
    with tracer.start_as_current_span("predict", context=context) as span:
        span.set_attribute("region", "basin-north")
        outgoing: dict[str, str] = {}
        propagate.inject(outgoing)                          # write traceparent
        return call_solar_api(headers=outgoing)`,
      explanation:
        "Illustrative: it needs the opentelemetry-api and opentelemetry-sdk packages and a configured exporter, which this course does not install. start_as_current_span makes the span current in a ContextVar, exactly the mechanism from section 6.",
    },
    {
      type: "text",
      content:
        "10. Debrief. Metrics say something is wrong, logs say what a component decided, and traces say where a request's time went. A trace is a tree of spans sharing a trace ID, each with its own span ID and its parent's. Exclusive time finds the slow component, and inclusive time shows what it was waiting on. traceparent carries the trace ID, the caller's span ID and the sampled flag; validate it and start fresh when it is invalid. Use ContextVars for context inside a process and inject and extract for context between processes, and test continuity across hops. Expect incomplete traces from dropped headers, lost exports and sampling. Terms of the Treaty turns to another kind of boundary failure: a provider that changes what it sends.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A request that crosses services leaves evidence only where each hop passes it on. Propagation is part of every service's contract.",
    },
  ],
  simulationId: "sim-distributed-tracing",
  quizId: "quiz-distributed-tracing",
  tags: ["tracing", "observability", "w3c-trace-context", "contextvars", "opentelemetry"],
  published: true,
  version: 1,
});
