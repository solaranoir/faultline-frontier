import { QuizSchema } from "../../schemas/quiz";

/** Find the Counterexample: Property-Based Testing (issue 337). */
export const findTheCounterexampleQuiz = QuizSchema.parse({
  id: "quiz-find-the-counterexample",
  title: "Find the Counterexample Knowledge Check",
  description:
    "Six questions on properties, reference models, shrinking, reproducibility and dependencies.",
  passingScore: 80,
  questions: [
    {
      id: "property",
      type: "single-choice",
      prompt:
        "A token bucket's tests check that tokens stay between 0 and capacity after every operation. Which broken bucket do they catch?",
      options: [
        { id: "a", text: "One that grants every take without spending a token" },
        { id: "b", text: "One that refills to full on any advance" },
        { id: "c", text: "Neither: both stay within bounds" },
      ],
      correctAnswer: "c",
      explanation:
        "Bounds-only invariants are true of many wrong implementations. Check how each operation changes the state, or compare with a reference model.",
    },
    {
      id: "model",
      type: "single-choice",
      prompt:
        "What makes a good reference model for a property test?",
      options: [
        { id: "a", text: "A copy of the implementation under test" },
        { id: "b", text: "A deliberately simple version you trust, run in lockstep" },
        { id: "c", text: "A list of expected outputs for a few inputs" },
      ],
      correctAnswer: "b",
      explanation:
        "A copy shares the bugs. A simple, obviously correct model, run step by step beside the real one, says what every operation should do.",
    },
    {
      id: "shrink",
      type: "true-false",
      prompt:
        "Shrinking changes the bug being reported to a simpler one.",
      correctAnswer: false,
      explanation:
        "A shrinker keeps only smaller inputs that still fail the same check, so the minimal case shows the same failure with the noise removed.",
    },
    {
      id: "reproduce",
      type: "multiple-choice",
      prompt:
        "Which make a property-test failure reproducible?",
      options: [
        { id: "a", text: "Drawing every choice from a random.Random(seed) the test owns" },
        { id: "b", text: "Calling random.random() directly" },
        { id: "c", text: "Pinning the failing case with @example" },
        { id: "d", text: "Hypothesis replaying saved failures from its example database" },
      ],
      correctAnswers: ["a", "c", "d"],
      explanation:
        "The global generator is shared with everything else in the process. A private seeded generator, a pinned example or a saved database entry all bring the failure back.",
    },
    {
      id: "examples",
      type: "single-choice",
      prompt:
        "Should property tests replace example tests?",
      options: [
        { id: "a", text: "Yes: generated inputs cover the examples" },
        { id: "b", text: "No: keep examples for known cases and regressions, and add properties for the rest" },
        { id: "c", text: "No: property tests are too slow for CI" },
      ],
      correctAnswer: "b",
      explanation:
        "Examples document specific behavior and pin past bugs; properties search for cases nobody thought of.",
    },
    {
      id: "dependency",
      type: "single-choice",
      prompt:
        "The grading sandbox has only pytest installed. What should a graded property-testing exercise do?",
      options: [
        { id: "a", text: "import hypothesis and hope it's there" },
        { id: "b", text: "Use a seeded generator, a model and a shrinker from the standard library" },
        { id: "c", text: "Skip the tests when Hypothesis is missing" },
      ],
      correctAnswer: "b",
      explanation:
        "Verify a dependency is available before grading with it. The idea doesn't need the library, and skipped tests grade nothing.",
    },
  ],
});
