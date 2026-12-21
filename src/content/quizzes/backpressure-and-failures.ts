import { QuizSchema } from "../../schemas/quiz";

/**
 * Issue 322: rewritten for the Signal Processing Pipeline lab. half-open,
 * fake-clock and mechanisms stay (reworded for the pipeline's workers);
 * unbounded-queue and task-done moved to The Bottleneck Trail,
 * cancellation-rollback to No Taking It Back and except-star to When the
 * Posse Falls Apart, each with its id unchanged.
 */
export const backpressureAndFailuresQuiz = QuizSchema.parse({
  id: "quiz-backpressure-and-failures-01",
  title: "Signal Processing Pipeline Knowledge Check",
  description:
    "Six questions on the pipeline's limits, accounting and failure policies, and on putting a breaker in front of concurrent workers.",
  passingScore: 80,
  questions: [
    {
      id: "read-ahead",
      type: "single-choice",
      prompt:
        "The pipeline has a queue of 5 and 2 workers, both stuck in process(). How many observations has the producer read from the source?",
      options: [
        { id: "a", text: "5" },
        { id: "b", text: "7" },
        { id: "c", text: "8: two active, five queued and one held in put()" },
        { id: "d", text: "All 20" },
      ],
      correctAnswer: "c",
      explanation:
        "The producer reads one more, then waits in put() for room. More than 8 means the queue is not bounding admission.",
    },
    {
      id: "source-failure",
      type: "single-choice",
      prompt:
        "The radio link raises after 7 observations. What does the pipeline's policy do?",
      options: [
        {
          id: "a",
          text: "Cancel everything at once and return the partial lists",
        },
        {
          id: "b",
          text: "Finish the 7 accepted observations, stop the workers, then re-raise the link's error",
        },
        { id: "c", text: "Retry the link forever" },
      ],
      correctAnswer: "b",
      explanation:
        "The report stays exact for everything read, and the caller still learns the run was incomplete.",
    },
    {
      id: "completion-order",
      type: "true-false",
      prompt:
        "With two workers, the succeeded list is in the same order as the observations arrived.",
      correctAnswer: false,
      explanation:
        "Workers finish in whatever order processing completes. Compare outcomes as sorted lists or sets.",
    },
    {
      id: "half-open",
      type: "single-choice",
      prompt:
        "Both pipeline workers share one circuit breaker in front of the database. What must its half-open state guarantee?",
      options: [
        {
          id: "a",
          text: "Every waiting worker may try once the cooldown ends",
        },
        {
          id: "b",
          text: "A limited number of trial requests (often one) decide whether to close or reopen, even when both workers arrive at once",
        },
        {
          id: "c",
          text: "All requests are rejected until an operator resets it",
        },
      ],
      correctAnswer: "b",
      explanation:
        "Half-open admits a limited number of probes. With concurrent workers the check and the claim must be one step, as The Half-Open Stampede shows.",
    },
    {
      id: "fake-clock",
      type: "single-choice",
      prompt:
        "How should a test check that the pipeline's breaker recovers after its 30-second cooldown?",
      options: [
        { id: "a", text: "time.sleep(30) and then call it" },
        { id: "b", text: "Inject a clock and advance it by 30 seconds" },
        { id: "c", text: "Set the cooldown to 0 in the test" },
      ],
      correctAnswer: "b",
      explanation:
        "An injected clock tests the real 30-second boundary instantly and deterministically. A cooldown of 0 skips the behaviour under test.",
    },
    {
      id: "mechanisms",
      type: "single-choice",
      prompt:
        "Which mechanism controls how many operations run at the same time?",
      options: [
        { id: "a", text: "Rate limiter (token bucket)" },
        {
          id: "b",
          text: "Concurrency limiter (a semaphore, or a fixed number of workers)",
        },
        { id: "c", text: "Circuit breaker (state machine)" },
      ],
      correctAnswer: "b",
      explanation:
        "Rate limiting controls frequency, backpressure controls producers, and a breaker gates unhealthy dependencies. A semaphore or worker pool caps simultaneous work.",
    },
  ],
});
