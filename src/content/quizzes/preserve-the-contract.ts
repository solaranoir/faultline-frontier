import { QuizSchema } from "../../schemas/quiz";

/** Preserve the Contract: ParamSpec and Typed Decorators (issue 337). */
export const preserveTheContractQuiz = QuizSchema.parse({
  id: "quiz-preserve-the-contract",
  title: "Preserve the Contract Knowledge Check",
  description:
    "Five questions on ParamSpec, TypeVar, functools.wraps and checking static examples.",
  passingScore: 80,
  questions: [
    {
      id: "lost",
      type: "single-choice",
      prompt:
        "A decorator is typed Callable[..., Any] -> Callable[..., Any]. What does mypy report for a decorated call with a wrong argument type?",
      options: [
        { id: "a", text: "An arg-type error" },
        { id: "b", text: "Nothing" },
        { id: "c", text: "A warning that the decorator is untyped" },
      ],
      correctAnswer: "b",
      explanation:
        "The decorated function's type is now Callable[..., Any]: any arguments, any result.",
    },
    {
      id: "parts",
      type: "single-choice",
      prompt:
        "In def logged(func: Callable[P, R]) -> Callable[P, R], what does R preserve?",
      options: [
        { id: "a", text: "The parameter list" },
        { id: "b", text: "The return type" },
        { id: "c", text: "The function's name" },
      ],
      correctAnswer: "b",
      explanation:
        "P carries the parameters (via P.args and P.kwargs); the TypeVar R carries the return type.",
    },
    {
      id: "wraps",
      type: "multiple-choice",
      prompt:
        "Which does functools.wraps do?",
      options: [
        { id: "a", text: "Copies __name__ and __doc__ from the wrapped function" },
        { id: "b", text: "Sets __wrapped__, which inspect.signature follows" },
        { id: "c", text: "Checks argument types at runtime" },
        { id: "d", text: "Tells mypy the wrapper's parameters" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "wraps is runtime metadata only. Static signatures come from ParamSpec; runtime type checks come from validation.",
    },
    {
      id: "keyword-only",
      type: "true-false",
      prompt:
        "With ParamSpec, mypy reports a keyword-only parameter passed positionally to a decorated function.",
      correctAnswer: true,
      explanation:
        "P captures the full parameter list, including keyword-only markers and defaults.",
    },
    {
      id: "static-files",
      type: "single-choice",
      prompt:
        "How should a lesson keep deliberately invalid static examples honest?",
      options: [
        { id: "a", text: "Put them in the runnable tests and expect TypeError" },
        { id: "b", text: "Keep them in separate files, mark expected errors, and have a test run the type checker and compare" },
        { id: "c", text: "Describe the errors in comments only" },
      ],
      correctAnswer: "b",
      explanation:
        "Invalid calls can't run as tests. A type-checker test fails if the reported errors and the marked lines ever drift apart.",
    },
  ],
});
