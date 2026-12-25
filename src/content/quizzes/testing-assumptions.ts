import { QuizSchema } from "../../schemas/quiz";

/** Daily Engineering Brief, Edition 10 (October 25, 2026). Issue #19; refactored in issue 343. */
export const testingAssumptionsQuiz = QuizSchema.parse({
  id: "quiz-testing-assumptions-01",
  title: "Testing Assumptions Knowledge Check",
  description:
    "Five questions on contracts, exact boundaries, fake clocks and proving a suite.",
  passingScore: 80,
  questions: [
    {
      id: "empty-test",
      type: "single-choice",
      prompt:
        "A test's body is ... and it passes. What has it shown?",
      options: [
        { id: "a", text: "That the code meets the requirement" },
        { id: "b", text: "Nothing: it passes on any implementation" },
        { id: "c", text: "That the code doesn't crash" },
      ],
      correctAnswer: "b",
      explanation:
        "Unwritten checks should fail, for example by raising NotImplementedError, so an unfinished suite can't look complete.",
    },
    {
      id: "exact-boundary",
      type: "single-choice",
      prompt:
        "allow() uses tokens > 1 instead of tokens >= 1. Which check notices first?",
      options: [
        { id: "a", text: "Ten immediate requests on a capacity-10 bucket are all accepted" },
        { id: "b", text: "A request after a long wait is accepted" },
        { id: "c", text: "Two buckets are independent" },
      ],
      correctAnswer: "a",
      explanation:
        "The tenth request needs exactly the last token, and > 1 refuses it.",
    },
    {
      id: "fake-clock",
      type: "single-choice",
      prompt:
        "Why inject a fake clock instead of calling time.sleep in the tests?",
      options: [
        { id: "a", text: "Sleeping is slower but otherwise equivalent" },
        { id: "b", text: "Tests can then set exact times, including zero elapsed, fractions and a clock going backwards" },
        { id: "c", text: "The bucket requires it" },
      ],
      correctAnswer: "b",
      explanation:
        "A fake clock makes time a precise test input and keeps the suite fast and deterministic.",
    },
    {
      id: "peeking",
      type: "true-false",
      prompt:
        "A check that asserts bucket.tokens == 10 is as good as one that makes ten allow() calls.",
      correctAnswer: false,
      explanation:
        "It is tied to one implementation's internals and fails on a correct bucket built differently.",
    },
    {
      id: "proof",
      type: "single-choice",
      prompt:
        "How do you know your suite would catch a broken bucket?",
      options: [
        { id: "a", text: "It has 100% coverage" },
        { id: "b", text: "Every check passes on correct buckets and each deliberate mutant fails at least one" },
        { id: "c", text: "It has more than ten tests" },
      ],
      correctAnswer: "b",
      explanation:
        "That is mutation testing, by hand: show the suite passes what is right and fails what is wrong.",
    },
  ],
});
