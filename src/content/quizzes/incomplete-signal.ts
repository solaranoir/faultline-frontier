import { QuizSchema } from "../../schemas/quiz";

/** An Incomplete Signal: Partial Results and Completeness Contracts (issue 324). */
export const incompleteSignalQuiz = QuizSchema.parse({
  id: "quiz-incomplete-signal",
  title: "Completeness Contracts Knowledge Check",
  description:
    "Five questions on degraded responses, expected sources, gather's exception behaviour, bugs and awaited assertions.",
  passingScore: 80,
  questions: [
    {
      id: "partial",
      type: "single-choice",
      prompt:
        "One of three providers times out and the API returns the other two results. What makes this graceful degradation rather than a silent bug?",
      options: [
        { id: "a", text: "Returning HTTP 200" },
        { id: "b", text: "Metadata that tells the consumer which data is missing or stale" },
        { id: "c", text: "Retrying the slow provider until it answers" },
      ],
      correctAnswer: "b",
      explanation:
        "Degraded results are only useful when consumers can recognize them.",
    },
    {
      id: "expected-sources",
      type: "single-choice",
      prompt:
        "A forecast reports missing sources by checking which configured providers failed. A deployment forgets to configure one. What does the response say?",
      options: [
        { id: "a", text: "That source is missing: not-configured" },
        { id: "b", text: "Nothing: it looks complete" },
        { id: "c", text: "It raises a configuration error" },
      ],
      correctAnswer: "b",
      explanation:
        "If expected sources come from the configuration, a missing configuration is invisible. Define them in the contract.",
    },
    {
      id: "gather",
      type: "single-choice",
      prompt:
        "asyncio.gather(a(), b(), c()) is awaited without options and b() raises KeyError. What happens to a() and c()?",
      options: [
        { id: "a", text: "They are cancelled" },
        { id: "b", text: "They keep running after gather raises" },
        { id: "c", text: "gather waits for them, then raises" },
      ],
      correctAnswer: "b",
      explanation:
        "gather propagates the first exception immediately and doesn't cancel the others. TaskGroup cancels siblings.",
    },
    {
      id: "bug",
      type: "single-choice",
      prompt:
        "Which exception should a provider call catch and report as 'missing'?",
      options: [
        { id: "a", text: "Exception, so one bad provider can't break the forecast" },
        { id: "b", text: "ConnectionError and the provider's own documented errors" },
        { id: "c", text: "CancelledError, so cancellation shows up as missing" },
      ],
      correctAnswer: "b",
      explanation:
        "Catch what the contract expects. Bugs must propagate, and cancellation must never be swallowed.",
    },
    {
      id: "awaited",
      type: "single-choice",
      prompt:
        "Code calls client.get(42) on an AsyncMock but forgets to await it. Which assertion fails?",
      options: [
        { id: "a", text: "client.get.assert_called_once_with(42)" },
        { id: "b", text: "client.get.assert_awaited_once_with(42)" },
        { id: "c", text: "Both pass" },
      ],
      correctAnswer: "b",
      explanation:
        "The call happened, but the coroutine never ran. Assert on awaits for async dependencies.",
    },
  ],
});
