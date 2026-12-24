import { QuizSchema } from "../../schemas/quiz";

/** The Late Dispatch: Replication Lag and Read Consistency (issue 334). */
export const lateDispatchQuiz = QuizSchema.parse({
  id: "quiz-late-dispatch",
  title: "The Late Dispatch Knowledge Check",
  description:
    "Five questions on replication lag, monotonic reads, version barriers, fixed primary windows and freshness policies.",
  passingScore: 80,
  questions: [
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
      id: "monotonic",
      type: "single-choice",
      prompt:
        "A dashboard shows kp 5.2, then kp 4.3 on the next refresh, though nobody wrote kp 4.3 again. Which guarantee broke?",
      options: [
        { id: "a", text: "Monotonic reads" },
        { id: "b", text: "Eventual consistency" },
        { id: "c", text: "Durability" },
      ],
      correctAnswer: "a",
      explanation:
        "The two refreshes hit replicas at different positions. The replicas still converge, so eventual consistency holds.",
    },
    {
      id: "barrier",
      type: "single-choice",
      prompt:
        "What does a version barrier compare before a replica may answer?",
      options: [
        { id: "a", text: "The replica's clock with the primary's" },
        { id: "b", text: "The replica's applied position with the position the reader needs" },
        { id: "c", text: "The number of replicas that are up" },
      ],
      correctAnswer: "b",
      explanation:
        "Positions are exact where clocks are not. The reader needs at least its session's LSN.",
    },
    {
      id: "fixed-window",
      type: "true-false",
      prompt:
        "Routing a user's reads to the primary for five seconds after each write guarantees read-your-writes.",
      correctAnswer: false,
      explanation:
        "It works only while lag stays under five seconds, and lag is unbounded. It's a mitigation; a barrier on the write's position is the guarantee.",
    },
    {
      id: "freshness",
      type: "multiple-choice",
      prompt:
        "A dashboard accepts data up to 2 seconds old, and the only replica is 3 seconds behind. Which responses fit a stated freshness policy?",
      options: [
        { id: "a", text: "Serve the replica's data without comment" },
        { id: "b", text: "Fall back to the primary" },
        { id: "c", text: "Show an explicit 'data delayed' state instead of a silent old chart" },
        { id: "d", text: "Wait without a limit until the replica catches up" },
      ],
      correctAnswers: ["b", "c"],
      explanation:
        "A policy says what happens when no copy is fresh enough: a fallback or a visible failure, never silent staleness or an unbounded wait.",
    },
  ],
});
