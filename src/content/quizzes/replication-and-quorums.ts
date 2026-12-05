import { QuizSchema } from "../../schemas/quiz";

export const replicationAndQuorumsQuiz = QuizSchema.parse({
  id: "quiz-replication-and-quorums-01",
  title: "Replication and Quorums Knowledge Check",
  description:
    "Seven questions on quorums, replication lag, linearizability, asyncio.Condition, weakref, and parametrized fixtures.",
  passingScore: 80,
  questions: [
    {
      id: "overlap",
      type: "single-choice",
      prompt: "Which configuration guarantees that every read quorum overlaps every write quorum?",
      options: [
        { id: "a", text: "N = 5, W = 2, R = 3" },
        { id: "b", text: "N = 5, W = 3, R = 3" },
        { id: "c", text: "N = 5, W = 1, R = 1" },
      ],
      correctAnswer: "b",
      explanation:
        "Overlap needs R + W > N. 3 + 3 = 6 > 5; 2 + 3 = 5 is not greater than 5.",
    },
    {
      id: "availability",
      type: "single-choice",
      prompt: "With N = 5 and W = 3, how many replicas can be unavailable while writes still succeed?",
      options: [
        { id: "a", text: "1" },
        { id: "b", text: "2" },
        { id: "c", text: "3" },
      ],
      correctAnswer: "b",
      explanation: "Three of five must acknowledge, so up to two can be down.",
    },
    {
      id: "overlap-not-linear",
      type: "true-false",
      prompt: "If R + W > N, the system is linearizable.",
      correctAnswer: false,
      explanation:
        "Overlap is necessary but not sufficient: concurrent writes, partially applied failed writes, and in-flight writes can still produce non-linearizable histories.",
    },
    {
      id: "lag",
      type: "single-choice",
      prompt:
        "A user submits an observation and is redirected to a page that reads from a replica. The page sometimes shows nothing. What is the most direct fix?",
      options: [
        { id: "a", text: "Retry the write" },
        { id: "b", text: "Read the writer's own data from the primary, or wait for the replica to apply the write" },
        { id: "c", text: "Add more replicas" },
      ],
      correctAnswer: "b",
      explanation:
        "This is replication lag on a read-after-write path. More replicas do not shorten the lag.",
    },
    {
      id: "linearizable-history",
      type: "single-choice",
      prompt:
        "A register holds 10. write(20) runs from t = 0 to t = 1. A read runs from t = 2 to t = 3. Which results are linearizable?",
      options: [
        { id: "a", text: "Only 20" },
        { id: "b", text: "10 or 20" },
        { id: "c", text: "Only 10" },
      ],
      correctAnswer: "a",
      explanation:
        "The read began after the write completed, so it must see 20. If they overlapped, either value would be allowed.",
    },
    {
      id: "condition",
      type: "single-choice",
      prompt: "Why should code use condition.wait_for(predicate) rather than a bare condition.wait()?",
      options: [
        { id: "a", text: "wait() does not release the lock" },
        { id: "b", text: "A wakeup only means the state changed; the predicate may still be false" },
        { id: "c", text: "wait_for() is faster" },
      ],
      correctAnswer: "b",
      explanation:
        "notify_all() wakes every waiter. Each must re-check whether the state it needs is actually true.",
    },
    {
      id: "fixtures-weakref",
      type: "multiple-choice",
      prompt: "Which statements are true?",
      options: [
        { id: "a", text: "A fixture with params=[A, B] runs each test that uses it twice" },
        { id: "b", text: "A WeakValueDictionary keeps its values alive until they are removed" },
        { id: "c", text: "Weak references suit objects that must stay open until explicitly closed" },
        { id: "d", text: "A shared contract suite can catch a fake that behaves differently from the real adapter" },
      ],
      correctAnswers: ["a", "d"],
      explanation:
        "Weak references never keep objects alive, so they are wrong for resources something must own.",
    },
  ],
});
