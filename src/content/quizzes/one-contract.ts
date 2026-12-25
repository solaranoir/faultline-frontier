import { QuizSchema } from "../../schemas/quiz";

/** One Contract, Many Implementations: Parametrized Fixtures (issue 334). */
export const oneContractQuiz = QuizSchema.parse({
  id: "quiz-one-contract",
  title: "One Contract Knowledge Check",
  description:
    "Five questions on parametrized fixtures, teardown, fixture scope, defective fakes and what a contract suite proves.",
  passingScore: 80,
  questions: [
    {
      id: "contract-suite",
      type: "multiple-choice",
      prompt:
        "Which statements are true?",
      options: [
        { id: "a", text: "A fixture with params=[A, B] runs each test that uses it twice" },
        { id: "b", text: "request.param holds the parameter for the current run" },
        { id: "c", text: "A shared contract suite can only pass if the fake and the adapter share code" },
        { id: "d", text: "A shared contract suite can catch a fake that behaves differently from the real adapter" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "The suite checks behaviour through the interface; it doesn't care how either implementation works inside.",
    },
    {
      id: "teardown",
      type: "single-choice",
      prompt:
        "Where does a yield fixture's teardown go, and when does it run?",
      options: [
        { id: "a", text: "Before the yield; before the test" },
        { id: "b", text: "After the yield; after the test, even if the test failed" },
        { id: "c", text: "In a finalizer that runs when the object is collected" },
      ],
      correctAnswer: "b",
      explanation:
        "pytest resumes the fixture after the test, pass or fail. Collection timing isn't a teardown strategy.",
    },
    {
      id: "scope",
      type: "single-choice",
      prompt:
        "A repository fixture is changed from function scope to module scope. What risk appears?",
      options: [
        { id: "a", text: "Tests run slower" },
        { id: "b", text: "Tests share one repository per parameter, so results can depend on test order" },
        { id: "c", text: "The parameters are ignored" },
      ],
      correctAnswer: "b",
      explanation:
        "Function scope gives each test a fresh instance; wider scopes share state across tests.",
    },
    {
      id: "defective-fake",
      type: "single-choice",
      prompt:
        "A fake passes every test with ordinary values. Which addition is most likely to expose a fake that 'cleans up' input?",
      options: [
        { id: "a", text: "More tests with ordinary values" },
        { id: "b", text: "Edge cases: empty and padded strings, Unicode, quotes and SQL-looking text" },
        { id: "c", text: "Running the suite twice" },
      ],
      correctAnswer: "b",
      explanation:
        "Defects hide in the cases nobody wrote. The contract names unusual values as ordinary data.",
    },
    {
      id: "finite",
      type: "true-false",
      prompt:
        "If the in-memory fake passes the same contract suite as the SQLite adapter, the two are equivalent.",
      correctAnswer: false,
      explanation:
        "They agree on the cases written. Grow the suite from every disagreement, and keep persistence and transactions in implementation-specific tests.",
    },
  ],
});
