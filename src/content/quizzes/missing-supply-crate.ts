import { QuizSchema } from "../../schemas/quiz";

export const missingSupplyCrateQuiz = QuizSchema.parse({
  id: "quiz-missing-supply-crate",
  title: "Quartermaster's Knowledge Check",
  description: "Lost updates, invariants, atomic updates and tests that force the interleaving.",
  passingScore: 75,
  questions: [
    {
      id: "trace-lost-update",
      type: "single-choice",
      prompt:
        "Stock is 10. Orders A and B each run: read stock, check stock >= 1, write stock - 1. The schedule is: A reads, B reads, A writes, B writes. Both report success. What is the final stock?",
      options: [
        { id: "a", text: "8" },
        { id: "b", text: "9" },
        { id: "c", text: "10" },
      ],
      correctAnswer: "b",
      explanation:
        "Both orders read 10, so both write 10 - 1 = 9. B's write replaces A's instead of building on it: a lost update. Run one after the other, the result would be 8. Nothing reverts to 10, because both writes did happen.",
      points: 10,
    },
    {
      id: "detect-in-test",
      type: "single-choice",
      prompt: "Which assertion would catch the lost update in a test that runs two orders at once?",
      options: [
        { id: "a", text: "Assert that neither order raised an exception" },
        { id: "b", text: "Assert that both orders returned True and the final stock is 8" },
        { id: "c", text: "Assert that the UPDATE statement was called twice" },
      ],
      correctAnswer: "b",
      explanation:
        "The racy handler raises nothing and does call UPDATE twice, so those assertions pass while the data is wrong. The invariant (final stock = start - successful purchases) is what fails, so assert both the success count and the final stock.",
      points: 10,
    },
    {
      id: "process-local-lock",
      type: "single-choice",
      prompt:
        "The shop's API runs as four worker processes. A developer wraps the read-and-write in a module-level threading.Lock. What does that achieve?",
      options: [
        { id: "a", text: "It prevents lost updates everywhere, because the lock guards the code" },
        { id: "b", text: "It prevents races between threads in one process, but requests in different workers still race" },
        { id: "c", text: "Nothing, because Python threads can't race" },
      ],
      correctAnswer: "b",
      explanation:
        "A threading.Lock lives in one process's memory, so each worker has its own. Threads inside one worker are serialized, but two workers still read the same row and overwrite each other. Python threads can and do interleave between statements like these.",
      points: 10,
    },
    {
      id: "atomic-pattern",
      type: "single-choice",
      prompt: "Which change makes the decrement safe for every worker process at once?",
      options: [
        { id: "a", text: "UPDATE inventory SET stock = stock - ? WHERE item = ? AND stock >= ?, and treat rowcount 1 as success" },
        { id: "b", text: "Read the stock twice and write only if both reads agree" },
        { id: "c", text: "Retry the read-then-write whenever the final stock looks wrong" },
      ],
      correctAnswer: "a",
      explanation:
        "The conditional UPDATE puts the check and the change in one atomic statement against the current value, so no other request can slip between them. Reading twice still leaves a gap before the write, and the application can't tell afterwards which update was lost.",
      points: 10,
    },
    {
      id: "flaky-pass",
      type: "single-choice",
      prompt:
        "A test starts two threads that each call the racy handler once, with no barrier, and asserts final stock 8. It passes 200 runs in a row. What does that tell you?",
      options: [
        { id: "a", text: "The handler is safe under concurrency" },
        { id: "b", text: "Very little: the bad interleaving is rare, so the test seldom produces it" },
        { id: "c", text: "The database must be serializing the threads" },
      ],
      correctAnswer: "b",
      explanation:
        "The race needs one order's read to land between the other's read and write, a window of microseconds. Without something like a barrier in that gap, the test almost never creates the schedule it claims to check.",
      points: 10,
    },
    {
      id: "misleading-setup",
      type: "multiple-choice",
      prompt: "Which test setups could make a racy handler look correct?",
      options: [
        { id: "a", text: "Both threads share a single database connection" },
        { id: "b", text: "The database is replaced with a mock that returns 10 and records calls" },
        { id: "c", text: "Each thread opens its own connection to the same database file, and a barrier pauses both after their reads" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "A shared connection serializes the threads' statements, and a mock can't show what a real database does with two concurrent transactions. Separate connections with a barrier in the gap is the setup that exposes the race.",
      points: 10,
    },
  ],
});
