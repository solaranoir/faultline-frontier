import { QuizSchema } from "../../schemas/quiz";

export const dataDistributionAndRepairQuiz = QuizSchema.parse({
  id: "quiz-data-distribution-and-repair-01",
  title: "Data Distribution and Repair Knowledge Check",
  description:
    "Seven questions on consistent hashing, anti-entropy, partial failures, AsyncExitStack, cached_property, and AsyncMock.",
  passingScore: 80,
  questions: [
    {
      id: "ring-moves",
      type: "single-choice",
      prompt:
        "A cluster grows from 4 to 5 nodes. Roughly what fraction of keys should move with a well-balanced consistent-hash ring?",
      options: [
        { id: "a", text: "About 1/5" },
        { id: "b", text: "About 4/5" },
        { id: "c", text: "None" },
      ],
      correctAnswer: "a",
      explanation:
        "The new node takes over its share of the ring. Modulo partitioning would move about 4/5.",
    },
    {
      id: "builtin-hash",
      type: "single-choice",
      prompt: "Why should a partitioner not use Python's built-in hash() on string keys?",
      options: [
        { id: "a", text: "It is too slow" },
        { id: "b", text: "String hashes are randomized per process, so servers would disagree about ownership" },
        { id: "c", text: "It only returns positive numbers" },
      ],
      correctAnswer: "b",
      explanation:
        "Hash randomization (PYTHONHASHSEED) changes str hashes between processes. Use a stable hash such as SHA-256.",
    },
    {
      id: "vnodes",
      type: "true-false",
      prompt: "Basic consistent hashing with one point per node guarantees evenly sized partitions.",
      correctAnswer: false,
      explanation:
        "With one point per node the arcs can differ wildly. Virtual nodes or weights smooth the distribution.",
    },
    {
      id: "anti-entropy",
      type: "multiple-choice",
      prompt: "Which should a test of an anti-entropy process check?",
      options: [
        { id: "a", text: "Divergent records are detected" },
        { id: "b", text: "Running the repair twice changes nothing the second time" },
        { id: "c", text: "Conflicting updates at the same version follow a defined policy" },
        { id: "d", text: "The highest version always wins, without exception" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation:
        "Highest-version-wins is one possible policy, not a guarantee; same-version conflicts need an explicit rule.",
    },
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
      explanation: "Degraded results are only useful when consumers can recognize them.",
    },
    {
      id: "exit-stack",
      type: "single-choice",
      prompt:
        "Inside an AsyncExitStack, connections db1 and db2 open and db3 raises during __aenter__. What happens?",
      options: [
        { id: "a", text: "db1 and db2 stay open until garbage collection" },
        { id: "b", text: "db2 then db1 are closed, and the error propagates" },
        { id: "c", text: "The error is suppressed and the block continues" },
      ],
      correctAnswer: "b",
      explanation: "Everything entered so far is exited in reverse order.",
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
      explanation: "The call happened, but the coroutine never ran. Assert on awaits for async dependencies.",
    },
  ],
});
