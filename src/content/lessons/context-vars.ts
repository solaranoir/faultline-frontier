import { LessonSchema } from "../../schemas/lesson";

export const contextVarsLesson = LessonSchema.parse({
  id: "lesson-context-vars",
  slug: "context-vars",
  title: "ContextVars: Trace the Outlaws",
  summary:
    "Carry request-scoped data like trace IDs through concurrent async code without passing it through every function.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-context-vars",
  estimatedMinutes: 20,
  learningObjectives: [
    "Isolate request-scoped values across concurrent asyncio tasks",
    "Set and reset a ContextVar safely with tokens",
    "Explain how context flows into tasks and to_thread calls",
    "Propagate trace context explicitly across service boundaries",
  ],
  prerequisites: ["async/await fundamentals"],
  content: [
    {
      type: "text",
      content:
        "A global variable is shared by every concurrent request, so it cannot hold a per-request trace ID. A ContextVar holds a value per execution context, and each asyncio task runs in its own copy of the context.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from contextvars import ContextVar

trace_id: ContextVar[str] = ContextVar("trace_id", default="-")


def blocking_lookup() -> str:
    return trace_id.get()


async def handle(identifier: str) -> str:
    token = trace_id.set(identifier)
    try:
        return await asyncio.to_thread(blocking_lookup)
    finally:
        trace_id.reset(token)`,
      explanation:
        "to_thread copies the current context into the worker thread, so blocking_lookup sees the right trace ID.",
    },
    {
      type: "text",
      content:
        "How context flows: when a task is created, it receives a copy of the creator's context. Changes the child makes are not visible to the parent. This is why two concurrent requests can each set trace_id without interfering.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Always reset in finally. Code that runs in a reused context, such as some framework middleware or thread pools you manage yourself, can otherwise leak one request's value into the next.",
    },
    {
      type: "text",
      content:
        "Crossing service boundaries: a ContextVar exists only inside one process. To follow a request into another service or a message broker, put the trace ID in an HTTP header or message metadata, and set the ContextVar again on the receiving side.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Test it: run two handle() calls concurrently with different IDs and assert each returns its own ID. Then assert trace_id.get() is back to the default after both finish.",
    },
  ],
  simulationId: "sim-context-vars",
  quizId: "quiz-context-vars",
  tags: ["contextvars", "asyncio", "observability", "tracing"],
  published: true,
});
