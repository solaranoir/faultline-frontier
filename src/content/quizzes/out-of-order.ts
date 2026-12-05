import { QuizSchema } from "../../schemas/quiz";

export const outOfOrderQuiz = QuizSchema.parse({
  id: "quiz-out-of-order-01",
  title: "Event Ordering Knowledge Check",
  description: "Six questions on version guards, redelivery, poison messages, heapq, lru_cache, and contract tests.",
  passingScore: 80,
  questions: [
    {
      id: "guard",
      type: "single-choice",
      prompt: "Events for one account arrive as versions 3, 1, 2. What should the stored state be?",
      options: [
        { id: "a", text: "Version 2, the last to arrive" },
        { id: "b", text: "Version 3, the newest" },
        { id: "c", text: "Version 1, the first created" },
      ],
      correctAnswer: "b",
      explanation: "Apply an event only if its version is newer than the stored one.",
    },
    {
      id: "atomic",
      type: "true-false",
      prompt:
        "With several consumers, reading the stored version and then writing if the event is newer is safe, as long as both happen in Python quickly.",
      correctAnswer: false,
      explanation: "Two consumers can both read the old version. Make the check part of the write: UPDATE ... WHERE version < new.",
    },
    {
      id: "crash",
      type: "single-choice",
      prompt: "Where should a consumer record the IDs of messages it has processed?",
      options: [
        { id: "a", text: "In memory, cleared on restart" },
        { id: "b", text: "In the database, after the business transaction commits" },
        { id: "c", text: "In the same transaction as the business change" },
      ],
      correctAnswer: "c",
      explanation: "Then a crash after the commit leaves the ID recorded, and a rollback removes both.",
    },
    {
      id: "poison",
      type: "multiple-choice",
      prompt: "Which deliveries should be quarantined rather than retried?",
      options: [
        { id: "a", text: "A body that is not valid JSON" },
        { id: "b", text: "An event whose version is a string" },
        { id: "c", text: "A database lock timeout" },
        { id: "d", text: "An event older than the stored version" },
      ],
      correctAnswers: ["a", "b"],
      explanation: "Malformed messages never succeed. A timeout is transient, and an old version is simply stale.",
    },
    {
      id: "heap",
      type: "single-choice",
      prompt: "A heap-based reorder buffer has received sequence numbers 1, 3, 4, and 5. What does it release?",
      options: [
        { id: "a", text: "1, 3, 4, 5" },
        { id: "b", text: "Only 1; 3 to 5 wait for 2" },
        { id: "c", text: "Nothing until all five arrive" },
      ],
      correctAnswer: "b",
      explanation: "A buffer cannot recover an event it never received. It needs a timeout for gaps.",
    },
    {
      id: "cache",
      type: "single-choice",
      prompt: "Which is a safe use of functools.lru_cache?",
      options: [
        { id: "a", text: "get_policy(policy_version)" },
        { id: "b", text: "get_account_status(account_id)" },
        { id: "c", text: "get_latest_event(entity_id)" },
      ],
      correctAnswer: "a",
      explanation: "A versioned policy never changes. The other two return state that changes under the same key.",
    },
  ],
});
