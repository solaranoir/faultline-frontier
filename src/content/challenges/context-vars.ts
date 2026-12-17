import { CodingChallengeSchema } from "../../schemas";

/** Practical work for C-LO-02 trace and log correlation (#188). */
export const contextVarsChallenge = CodingChallengeSchema.parse({
  id: "challenge-context-vars",
  title: "Trace the Outlaws: Request IDs Across the Territory",
  description: "Stamp every log line with its request's ID: across concurrent requests, onto calls to other services, and through a queue to a background worker.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "import asyncio\nimport uuid\nfrom collections.abc import Awaitable, Callable\nfrom contextvars import ContextVar\nfrom typing import Any\n\n# The logger reads this to stamp every line with the request's ID.\n# Keep its name and default: the tests read it the same way.\nrequest_id: ContextVar[str | None] = ContextVar(\"request_id\", default=None)\n\n\nasync def handle_request(\n    headers: dict[str, str], handler: Callable[[], Awaitable[Any]]\n) -> Any:\n    \"\"\"Run handler() as one request, with request_id set for everything it does.\n\n    Use the X-Request-ID header if there is one; otherwise make a new ID\n    (uuid.uuid4().hex). Return the handler's result, or let its error reach\n    the caller. Either way, request_id is back to what it was afterwards.\n    \"\"\"\n    pass\n\n\ndef outgoing_headers() -> dict[str, str]:\n    \"\"\"Headers for a call to another service, carrying the current request's ID.\n\n    Outside any request, return no headers.\n    \"\"\"\n    pass\n\n\ndef enqueue(queue: asyncio.Queue, payload: Any) -> None:\n    \"\"\"Put payload on the queue for a worker to process later.\"\"\"\n    pass\n\n\nasync def consume_one(\n    queue: asyncio.Queue, process: Callable[[Any], Awaitable[None]]\n) -> None:\n    \"\"\"Take one item from the queue and await process(payload).\n\n    The worker runs outside any request, so everything process() logs must\n    carry the ID of the request that enqueued the payload.\n    \"\"\"\n    pass\n",
  instructions: "Implement handle_request, outgoing_headers, enqueue and consume_one. The logger reads the request_id ContextVar to stamp every line, so keep its name and default. handle_request(headers, handler) runs one request: set request_id from the X-Request-ID header, or make a new ID with uuid.uuid4().hex if there isn't one, await handler(), and return its result. Afterwards, whether the handler returned or raised, request_id must be back to what it was before. Many requests run concurrently, and each line must carry its own request's ID. outgoing_headers() returns {\"X-Request-ID\": <current ID>} for a call to another service, or {} outside a request. enqueue(queue, payload) hands work to a background worker; consume_one(queue, process) takes one item and awaits process(payload). The worker was started before any request, so it has no request ID of its own: everything process() logs must carry the ID of the request that enqueued it, and process must receive the payload unchanged. Do not change the function names or signatures.",
  expectedFunction: "handle_request",
  hints: [
    "A module-level variable is shared by every request at once. request_id.set() returns a token; request_id.reset(token) in a finally block puts the old value back.",
    "Each asyncio task gets a copy of the context it was created in, but nothing carries context across the network or through a queue. You have to send it yourself: a header for one, part of the message for the other.",
    "enqueue can put (request_id.get(), payload) on the queue. consume_one unpacks it, sets request_id to the carried ID around process(payload), and resets it afterwards.",
  ],
  timeLimitSeconds: 5,
  memoryLimitMb: 128,
  tests: [
    { id: "carry", name: "Logs carry the request ID", description: "Everything the handler logs carries the request's X-Request-ID.", visibility: "public", testId: "context_vars_logs_carry_request_id", points: 15 },
    { id: "generate", name: "An ID when none is sent", description: "A request without X-Request-ID gets a new ID, the same throughout the request and different for the next one.", visibility: "public", testId: "context_vars_generates_id_when_missing", points: 10 },
    { id: "isolated", name: "Concurrent requests stay apart", description: "Across 20 interleaved concurrent requests, every log line carries its own request's ID.", visibility: "public", testId: "context_vars_concurrent_requests_isolated", points: 25 },
    { id: "reset", name: "Reset afterwards", description: "After a request returns or fails, request_id is back to what it was before, even when that wasn't None, and the handler's error reaches the caller.", visibility: "public", testId: "context_vars_reset_after_request", points: 10 },
    { id: "headers", name: "Across the network", description: "Calls to other services carry X-Request-ID; outside a request, no header is sent.", visibility: "public", testId: "context_vars_outgoing_headers", points: 15 },
    { id: "queue", name: "Through the queue", description: "A worker started before any request logs each job under the request that enqueued it, and gets the payload unchanged.", visibility: "hidden", testId: "context_vars_queue_hop", points: 25 },
  ],
  tags: ["contextvars", "tracing", "logging", "asyncio"],
});
