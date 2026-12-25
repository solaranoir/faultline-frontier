import { QuizSchema } from "../../schemas/quiz";

/** Terms of Entry: Annotated, Runtime Validation, and API Boundaries (issue 343). */
export const termsOfEntryQuiz = QuizSchema.parse({
  id: "quiz-terms-of-entry",
  title: "Annotated and Validation Knowledge Check",
  description:
    "Five questions on what Annotated does, who reads it, and how to test a boundary.",
  passingScore: 80,
  questions: [
    {
      id: "annotated",
      type: "single-choice",
      prompt:
        "limit: Annotated[int, Query(ge=1, le=100)] = 20. What does GET /observations?limit=101 return?",
      options: [
        { id: "a", text: "200 with limit 100" },
        { id: "b", text: "422 Unprocessable Entity" },
        { id: "c", text: "200 with limit 101" },
      ],
      correctAnswer: "b",
      explanation:
        "FastAPI validates the parameter against the Query metadata and reports less_than_equal.",
    },
    {
      id: "runtime",
      type: "single-choice",
      prompt:
        "Plain Python calls f(limit=500) where limit is Annotated[int, Range(le=100)]. What happens?",
      options: [
        { id: "a", text: "ValueError" },
        { id: "b", text: "TypeError" },
        { id: "c", text: "It runs with 500" },
      ],
      correctAnswer: "c",
      explanation:
        "Annotated stores metadata; nothing enforces it unless a consumer such as a framework or your validator reads it.",
    },
    {
      id: "extras",
      type: "single-choice",
      prompt:
        "How does a validator get the metadata back from a function's annotations?",
      options: [
        { id: "a", text: "get_type_hints(func)" },
        { id: "b", text: "get_type_hints(func, include_extras=True)" },
        { id: "c", text: "func.__doc__" },
      ],
      correctAnswer: "b",
      explanation:
        "Without include_extras, get_type_hints strips Annotated down to the base type.",
    },
    {
      id: "boundary-tests",
      type: "multiple-choice",
      prompt:
        "Which inputs belong in the tests for a limit of 1 to 100 with default 20?",
      options: [
        { id: "a", text: "1 and 100" },
        { id: "b", text: "0 and 101" },
        { id: "c", text: "Text that isn't a number" },
        { id: "d", text: "No value at all" },
        { id: "e", text: "A random value from 1 to 100 instead of the edges" },
      ],
      correctAnswers: ["a", "b", "c", "d"],
      explanation:
        "Both sides of each bound, malformed input and the default. A random value inside the range rarely lands on an edge.",
    },
    {
      id: "status-only",
      type: "true-false",
      prompt:
        "Asserting the 422 status code is enough to test a rejected parameter.",
      correctAnswer: false,
      explanation:
        "A 422 for the wrong reason or the wrong field still passes. Check the error type and location too.",
    },
  ],
});
