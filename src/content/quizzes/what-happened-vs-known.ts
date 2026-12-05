import { QuizSchema } from "../../schemas/quiz";

export const whatHappenedQuiz = QuizSchema.parse({
  id: "quiz-what-happened-vs-known-01",
  title: "What Is Known Knowledge Check",
  description:
    "Six questions on consumer idempotency, clock skew, read-your-writes, Condition, weakref, and subprocess tests.",
  passingScore: 80,
  questions: [
    {
      id: "consumer",
      type: "single-choice",
      prompt:
        "A consumer commits its processed-event marker, then applies the business effect in a second transaction. What can a crash between them cause?",
      options: [
        { id: "a", text: "A duplicate effect when the event is redelivered" },
        { id: "b", text: "An event marked processed whose effect never happens" },
        { id: "c", text: "Nothing: the outbox redelivers it" },
      ],
      correctAnswer: "b",
      explanation: "The redelivery is treated as a duplicate, so the effect is lost for good.",
    },
    {
      id: "skew",
      type: "single-choice",
      prompt: "Two workers with skewed clocks disagree about whether a lease has expired. What is the fix?",
      options: [
        { id: "a", text: "Compare time.monotonic() readings between the workers" },
        { id: "b", text: "Let one authoritative coordinator decide expiry, and fence writes with tokens" },
        { id: "c", text: "Add a 5-second margin to every worker's check" },
      ],
      correctAnswer: "b",
      explanation:
        "Monotonic clocks are not comparable across machines, and margins only narrow the window.",
    },
    {
      id: "token",
      type: "single-choice",
      prompt:
        "A client sends consistency token 42. The replica has applied position 40. Where should the read go?",
      options: [
        { id: "a", text: "The replica, since it is cheaper" },
        { id: "b", text: "The primary" },
        { id: "c", text: "Return 404 and ask the client to retry" },
      ],
      correctAnswer: "b",
      explanation: "The replica has not applied the client's write yet.",
    },
    {
      id: "condition",
      type: "true-false",
      prompt: "After condition.notify_all(), every woken waiter can assume its predicate is true.",
      correctAnswer: false,
      explanation: "A wake-up is a hint. Use wait_for() or a while loop to re-check.",
    },
    {
      id: "weakref",
      type: "multiple-choice",
      prompt: "A Connection registers a weakref.finalize that closes its socket. Which statements are true?",
      options: [
        { id: "a", text: "The socket closes as soon as the code is done with the connection" },
        { id: "b", text: "A forgotten strong reference keeps the socket open" },
        { id: "c", text: "Calling close() explicitly releases the socket immediately" },
        { id: "d", text: "A WeakSet of live connections keeps them alive for diagnostics" },
      ],
      correctAnswers: ["b", "c"],
      explanation: "The finalizer runs when the object dies; a WeakSet never keeps anything alive.",
    },
    {
      id: "subprocess",
      type: "multiple-choice",
      prompt: "A test runs a worker with subprocess.run(). Which settings make it isolated and reliable?",
      options: [
        { id: "a", text: "An explicit env= dictionary" },
        { id: "b", text: "A config file under tmp_path" },
        { id: "c", text: "A timeout" },
        { id: "d", text: "shell=True" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation: "shell=True adds a shell's parsing and environment, which isolation is trying to avoid.",
    },
  ],
});
