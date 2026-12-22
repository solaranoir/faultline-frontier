import { QuizSchema } from "../../schemas/quiz";

/** Leave No Trace: Advanced pytest Fixtures and Resource Lifecycle (issue 329). Question fixture-scope comes from the original Atomicity Has Boundaries quiz. */
export const pytestFixturesQuiz = QuizSchema.parse({
  id: "quiz-pytest-fixtures",
  title: "pytest Fixtures Knowledge Check",
  description:
    "Six questions on fixture lifecycle, teardown guarantees, scope, shared state and temporary resources.",
  passingScore: 75,
  questions: [
    {
      id: "fixture-scope",
      type: "single-choice",
      prompt:
        "A session-scoped fixture yields a list that tests append to. test_empty passes alone but fails in the full suite. Why?",
      options: [
        { id: "a", text: "Teardown after yield runs before each test" },
        { id: "b", text: "All tests share one list, so earlier tests leave data behind" },
        { id: "c", text: "Session fixtures can't yield" },
      ],
      correctAnswer: "b",
      explanation:
        "A session fixture is created once. Use function scope for mutable state, or reset it in a function-scoped fixture.",
    },
    {
      id: "setup-failure",
      type: "single-choice",
      prompt:
        "A yield fixture opens a connection, then calls a function that raises, before reaching yield. What happens to the connection?",
      options: [
        { id: "a", text: "pytest runs the code after yield to close it" },
        { id: "b", text: "It stays open, because the code after yield never runs" },
        { id: "c", text: "pytest closes every open connection automatically" },
      ],
      correctAnswer: "b",
      explanation:
        "Teardown after yield runs only if setup reached the yield. Register cleanup as soon as the resource exists, with ExitStack or request.addfinalizer.",
    },
    {
      id: "order",
      type: "single-choice",
      prompt:
        "Fixture broker requests fixture db. In what order are they torn down?",
      options: [
        { id: "a", text: "db, then broker" },
        { id: "b", text: "broker, then db" },
        { id: "c", text: "In parallel" },
      ],
      correctAnswer: "b",
      explanation:
        "Dependencies are set up first and torn down last, so nothing is closed while something still uses it.",
    },
    {
      id: "teardown-on-failure",
      type: "true-false",
      prompt:
        "If a test fails an assertion, pytest still runs the teardown of every yield fixture whose setup completed.",
      correctAnswer: true,
      explanation:
        "That part of the common belief is true. The exceptions are setups that fail before yield and processes that are killed.",
    },
    {
      id: "tmp-path",
      type: "single-choice",
      prompt:
        "A session-scoped fixture needs a temporary directory. What should it use?",
      options: [
        { id: "a", text: "tmp_path" },
        { id: "b", text: "tmp_path_factory.mktemp()" },
        { id: "c", text: "A fixed path such as /tmp/tests" },
      ],
      correctAnswer: "b",
      explanation:
        "tmp_path is function-scoped, and a fixture can't request a narrower scope. tmp_path_factory works at any scope.",
    },
    {
      id: "isolation",
      type: "multiple-choice",
      prompt:
        "Which keep tests from affecting each other?",
      options: [
        { id: "a", text: "monkeypatch.setenv instead of assigning os.environ directly" },
        { id: "b", text: "A function-scoped fixture that restores a shared dict in place" },
        { id: "c", text: "A module-level list that every test appends to" },
        { id: "d", text: "Giving each test its own copy of a template database" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "monkeypatch undoes its changes after each test, and per-test copies and resets keep shared objects clean. A module-level list is shared state.",
    },
  ],
});
