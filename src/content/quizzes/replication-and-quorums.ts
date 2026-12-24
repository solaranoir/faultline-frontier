import { QuizSchema } from "../../schemas/quiz";

/** Copies Have Obligations: Quorum Reads and Writes (issue 334 keeps this module's IDs). */
export const replicationAndQuorumsQuiz = QuizSchema.parse({
  id: "quiz-replication-and-quorums-01",
  title: "Quorum Reads and Writes Knowledge Check",
  description:
    "Six questions on quorum overlap, availability, failed writes, version conflicts, write quorums and what overlap does not guarantee.",
  passingScore: 80,
  questions: [
    {
      id: "overlap",
      type: "single-choice",
      prompt:
        "Which configuration guarantees that every read quorum overlaps every write quorum?",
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
      prompt:
        "With N = 5 and W = 3, how many replicas can be unavailable while writes still succeed?",
      options: [
        { id: "a", text: "1" },
        { id: "b", text: "2" },
        { id: "c", text: "3" },
      ],
      correctAnswer: "b",
      explanation:
        "Three of five must acknowledge, so up to two can be down.",
    },
    {
      id: "overlap-not-linear",
      type: "true-false",
      prompt:
        "If R + W > N, the system is linearizable.",
      correctAnswer: false,
      explanation:
        "Overlap alone isn't enough: in-flight writes, failed writes that were partly applied, and writers that pick the same version can all produce histories no single order explains.",
    },
    {
      id: "partial-write",
      type: "single-choice",
      prompt:
        "A write reaches 2 of the 3 replicas it needed and the client gets QuorumError. What can a later read return?",
      options: [
        { id: "a", text: "Never the failed value: a failed write is rolled back" },
        { id: "b", text: "The failed value, if its read quorum includes a replica that applied it" },
        { id: "c", text: "An error until the write is retried" },
      ],
      correctAnswer: "b",
      explanation:
        "Nothing undid the write on the replicas that applied it. Readers must tolerate it, and a retry should reuse its version or an idempotency key.",
    },
    {
      id: "version-tie",
      type: "single-choice",
      prompt:
        "Two replicas answer (3, \"kp 4.3\") and (3, \"kp 10.0\"). What should the read do?",
      options: [
        { id: "a", text: "Return max() of the tuples" },
        { id: "b", text: "Return the first answer" },
        { id: "c", text: "Report a conflict, or apply a tie-breaker that is part of the version" },
      ],
      correctAnswer: "c",
      explanation:
        "max() would let the string order of the payloads pick the winner. Equal versions with different values are a conflict.",
    },
    {
      id: "write-write",
      type: "single-choice",
      prompt:
        "Why does W > N/2 matter even when R + W > N already holds?",
      options: [
        { id: "a", text: "It makes reads faster" },
        { id: "b", text: "Any two write quorums share a replica, which can refuse a version it already holds" },
        { id: "c", text: "It makes the store linearizable" },
      ],
      correctAnswer: "b",
      explanation:
        "With W = 2 of 5, two writers can succeed on disjoint replicas with the same version. Write-write intersection gives a replica the chance to stop the second, if it checks versions.",
    },
  ],
});
