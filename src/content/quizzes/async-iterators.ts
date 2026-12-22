import { QuizSchema } from "../../schemas/quiz";

/** Issue 322: new quiz for the async-iterator lesson. */
export const asyncIteratorsQuiz = QuizSchema.parse({
  id: "quiz-async-iterators",
  title: "Async Iterators and Streaming Knowledge Check",
  description:
    "Six questions on async generators, pull-based streaming, sleep(0), cleanup and resuming streams.",
  passingScore: 75,
  questions: [
    {
      id: "generator-kinds",
      type: "single-choice",
      prompt: "Which function produces many values and can await between them?",
      options: [
        { id: "a", text: "async def with return" },
        { id: "b", text: "def with yield" },
        { id: "c", text: "async def with yield" },
      ],
      correctAnswer: "c",
      explanation:
        "An async generator awaits between values and yields them one at a time; consume it with async for.",
    },
    {
      id: "pull-based",
      type: "single-choice",
      prompt:
        "An async generator reads pages from a link. The consumer processes the first record and stops. How many pages were fetched?",
      options: [
        { id: "a", text: "All of them, before the first record was yielded" },
        {
          id: "b",
          text: "One: the generator only runs when the consumer asks for the next value",
        },
        { id: "c", text: "Two, because generators prefetch" },
      ],
      correctAnswer: "b",
      explanation:
        "Async generators are pull-based: they pause at each yield until the consumer asks again.",
    },
    {
      id: "sleep-zero",
      type: "single-choice",
      prompt: "What does await asyncio.sleep(0) do?",
      options: [
        { id: "a", text: "Waits until every other task has finished" },
        {
          id: "b",
          text: "Suspends the current task for one trip through the event loop, so other ready tasks take a step",
        },
        {
          id: "c",
          text: "Is required in an async generator to make it stream",
        },
      ],
      correctAnswer: "b",
      explanation:
        "It yields one turn to the event loop and nothing more. Generators stream because of yield, not sleep(0).",
    },
    {
      id: "partial-delivery",
      type: "true-false",
      prompt:
        "When an async generator raises midway, the consumer loses the records it already processed.",
      correctAnswer: false,
      explanation:
        "The exception surfaces inside async for after the earlier records were handled; they are kept.",
    },
    {
      id: "early-close",
      type: "single-choice",
      prompt:
        "A consumer breaks out of async for over a generator that holds a connection in try/finally. When does the connection close?",
      options: [
        { id: "a", text: "Immediately, at the break" },
        {
          id: "b",
          text: "Only when something closes the generator; use contextlib.aclosing() to do it as the block exits",
        },
        { id: "c", text: "Never" },
      ],
      correctAnswer: "b",
      explanation:
        "break leaves the generator suspended. Garbage collection or loop shutdown closes it eventually; aclosing() closes it immediately.",
    },
    {
      id: "checkpoint-dedupe",
      type: "multiple-choice",
      prompt:
        "A stream drops and you reconnect. Which practices deliver each record exactly once?",
      options: [
        {
          id: "a",
          text: "Resume from a checkpoint: the position after the last record handled",
        },
        { id: "b", text: "Discard resent records below the checkpoint" },
        { id: "c", text: "Bound the number of reconnects, then raise" },
        {
          id: "d",
          text: "Advance the checkpoint as soon as a record is received, before it is handled",
        },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation:
        "Advancing the checkpoint before handling risks skipping a record after a crash. Resume, de-duplicate and bound the retries.",
    },
  ],
});
