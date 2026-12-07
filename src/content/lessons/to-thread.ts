import { LessonSchema } from "../../schemas/lesson";

export const toThreadLesson = LessonSchema.parse({
  id: "lesson-to-thread",
  slug: "to-thread",
  title: "to_thread: Don't Block the Trail",
  summary:
    "Keep the event loop responsive by moving blocking synchronous calls into worker threads, and know what cancellation can't stop.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-to-thread",
  estimatedMinutes: 20,
  learningObjectives: [
    "Recognize blocking calls that stall an asyncio event loop",
    "Offload blocking I/O with asyncio.to_thread",
    "Explain why cancelling the awaiter does not stop the thread",
    "Account for the default thread pool's limited size",
  ],
  prerequisites: ["Python 3.9+", "async/await fundamentals"],
  content: [
    {
      type: "text",
      content:
        "An asyncio event loop runs one piece of Python at a time. A synchronous call such as time.sleep, a blocking file read, or a legacy database driver holds the loop hostage until it returns, and every other request on that loop waits.",
    },
    {
      type: "code",
      language: "python",
      code: `import time


def legacy_read() -> str:
    time.sleep(2)  # blocking I/O stand-in
    return "ready"


async def handler_bad():
    return legacy_read()  # stalls the whole loop for 2 seconds`,
      explanation:
        "Declaring the handler async does not make the work inside it non-blocking.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


async def handler():
    return await asyncio.to_thread(legacy_read)`,
      explanation:
        "to_thread runs the function in the loop's default thread pool and awaits the result, so other coroutines keep running.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Cancelling the coroutine that awaits to_thread does not stop the thread. Python cannot forcibly interrupt synchronous code; the call runs to completion and its result is discarded.",
    },
    {
      type: "text",
      content:
        "Capacity: the default executor has a bounded number of worker threads. If every thread is busy with slow calls, new to_thread calls queue. For heavy workloads, size a dedicated ThreadPoolExecutor or move the work to a separate process or job queue.",
    },
    {
      type: "text",
      content:
        "CPU-bound work: threads help with blocking I/O, but CPU-bound Python code still contends for the interpreter. Use a process pool for heavy computation.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Test it: run a heartbeat coroutine that ticks every 100 ms while a 1-second blocking call runs via to_thread. Assert that the heartbeat ticked several times. Then run the call without to_thread and watch the heartbeat stall.",
    },
  ],
  simulationId: "sim-to-thread",
  quizId: "quiz-to-thread",
  tags: ["asyncio", "threads", "blocking-io", "cancellation"],
  published: true,
});
