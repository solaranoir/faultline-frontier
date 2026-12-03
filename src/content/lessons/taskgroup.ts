import { LessonSchema } from "../../schemas/lesson";

export const taskGroupLesson = LessonSchema.parse({
  id: "lesson-taskgroup",
  slug: "taskgroup",
  title: "TaskGroup: The Posse Stays Together",
  summary:
    "Structured concurrency with asyncio.TaskGroup: related tasks start together, fail together, and clean up together.",
  category: "python",
  difficulty: "intermediate",
  estimatedMinutes: 20,
  learningObjectives: [
    "Launch related coroutines with asyncio.TaskGroup",
    "Predict what happens to siblings when one child raises",
    "Handle failures with except* and ExceptionGroup",
    "Choose between TaskGroup and gather for partial-success workflows",
  ],
  prerequisites: ["Python 3.11+", "async/await fundamentals"],
  content: [
    {
      type: "text",
      content:
        "Structured concurrency means every task has an owner, and no task outlives the block that started it. asyncio.TaskGroup (Python 3.11+) is the standard-library tool for this.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


async def run():
    async with asyncio.TaskGroup() as group:
        forecast = group.create_task(fetch_forecast())
        telemetry = group.create_task(fetch_telemetry())
    # Reaching this line means both tasks finished successfully.
    return forecast.result(), telemetry.result()`,
      explanation:
        "The async with block does not exit until every child task has finished.",
    },
    {
      type: "text",
      content:
        "When a child fails: if fetch_forecast raises an ordinary exception, the group cancels every unfinished sibling, waits for them to finish their cleanup, then raises an ExceptionGroup containing the failures.",
    },
    {
      type: "code",
      language: "python",
      code: `async def fetch_telemetry():
    try:
        await stream_readings()
    finally:
        await close_connection()  # runs on cancellation too


async def main():
    try:
        await run()
    except* ConnectionError as group:
        for exc in group.exceptions:
            log.warning("upstream failed: %s", exc)`,
      explanation:
        "except* matches exceptions inside an ExceptionGroup by type. finally blocks in cancelled siblings still run.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Swallowing CancelledError inside a child breaks the group's cleanup. If you catch it to clean up, re-raise it.",
    },
    {
      type: "text",
      content:
        "TaskGroup vs gather: TaskGroup is all-or-nothing by default. When partial results are acceptable, catch exceptions inside each child and return a result object, or use asyncio.gather(..., return_exceptions=True) deliberately.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Test it: make one child raise immediately while another awaits an Event. Assert that the waiting child observed cancellation and ran its finally block.",
    },
  ],
  simulationId: "sim-taskgroup",
  quizId: "quiz-taskgroup",
  tags: ["asyncio", "structured-concurrency", "cancellation"],
  published: true,
});
