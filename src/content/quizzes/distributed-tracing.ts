import { QuizSchema } from "../../schemas/quiz";

/** Issue 338: one question moved from the Service Boundaries quiz, five added. */
export const distributedTracingQuiz = QuizSchema.parse({
  id: "quiz-distributed-tracing",
  title: "Distributed Tracing Knowledge Check",
  description:
    "Six questions on spans, waterfalls, the traceparent header, context propagation and correlation IDs.",
  passingScore: 75,
  questions: [
    {
      id: "trace-propagation",
      type: "single-choice",
      prompt: "A request passes from service A to service B. What should B's span have?",
      options: [
        { id: "a", text: "A new trace ID and a new span ID" },
        { id: "b", text: "The same trace ID and its own span ID" },
        { id: "c", text: "The same trace ID and the same span ID" },
      ],
      correctAnswer: "b",
      explanation:
        "One trace per request; each operation within it gets its own span, linked to its parent.",
    },
    {
      id: "trace-exclusive",
      type: "single-choice",
      prompt:
        "The propagation service's span lasts 85 ms. Its only child, a call to the Solar Data API, lasts 60 ms and runs inside it. What is the propagation service's exclusive (self) time?",
      options: [
        { id: "a", text: "85 ms" },
        { id: "b", text: "25 ms" },
        { id: "c", text: "145 ms" },
      ],
      correctAnswer: "b",
      explanation:
        "Exclusive time is the span's duration minus the time covered by its children: 85 - 60 = 25 ms.",
    },
    {
      id: "trace-parent-field",
      type: "single-choice",
      prompt:
        "Service B receives `traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`. What is 00f067aa0ba902b7 to B?",
      options: [
        { id: "a", text: "B's own span ID, to reuse for its work" },
        { id: "b", text: "The span ID of the caller's span, which B records as its parent" },
        { id: "c", text: "The trace ID" },
      ],
      correctAnswer: "b",
      explanation:
        "B creates a new span ID for itself, records the incoming parent-id as its parent, and sends its own span ID when it calls onward.",
    },
    {
      id: "trace-invalid-header",
      type: "single-choice",
      prompt:
        "A request arrives with a traceparent whose trace ID is all zeros. What should the service do?",
      options: [
        { id: "a", text: "Continue the trace with the zero trace ID" },
        { id: "b", text: "Reject the request with 400 Bad Request" },
        { id: "c", text: "Ignore the header and start a new trace" },
      ],
      correctAnswer: "c",
      explanation:
        "An invalid traceparent is discarded and a new trace starts. Tracing must never make a valid request fail.",
    },
    {
      id: "trace-correlation",
      type: "true-false",
      prompt:
        "Logging the same request ID on every log line gives you distributed tracing.",
      correctAnswer: false,
      explanation:
        "A correlation ID joins log lines, but has no spans, durations or parents, so it cannot show where the time went.",
    },
    {
      id: "trace-context",
      type: "multiple-choice",
      prompt: "How does trace context travel? Select every true statement.",
      options: [
        { id: "a", text: "Inside a process, a ContextVar keeps each concurrent request's span separate" },
        { id: "b", text: "Between services, the caller injects traceparent and the receiver extracts it" },
        { id: "c", text: "A ContextVar automatically carries the trace to the next service over HTTP" },
        { id: "d", text: "A module-level variable is safe for the current span under asyncio" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "ContextVars work within a process and per task; headers carry context across the network. A global is shared by every request on the event loop.",
    },
  ],
});
