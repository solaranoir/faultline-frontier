import { QuizSchema } from "../../schemas/quiz";

/** Issue 322: one question moved from Accepting Work Isn't Finishing It, five added. */
export const exceptionGroupsQuiz = QuizSchema.parse({
  id: "quiz-exception-groups",
  title: "ExceptionGroup and except* Knowledge Check",
  description:
    "Six questions on exception groups, except*, leaf accounting and TaskGroup failures.",
  passingScore: 75,
  questions: [
    {
      id: "eg-without-async",
      type: "true-false",
      prompt:
        "ExceptionGroup can only be used with asyncio code such as TaskGroup.",
      correctAnswer: false,
      explanation:
        "ExceptionGroup is an ordinary exception. Any code reporting several independent failures can raise one.",
    },
    {
      id: "except-star",
      type: "multiple-choice",
      prompt:
        "An ExceptionGroup contains a ConnectionError and a TimeoutError. The code has `except* ConnectionError` and `except* TimeoutError` clauses. Which statements are true?",
      options: [
        { id: "a", text: "Both clauses run, each with its matching subgroup" },
        { id: "b", text: "Only the first matching clause runs" },
        {
          id: "c",
          text: "An exception type with no matching clause is re-raised",
        },
        { id: "d", text: "except* retries the failed tasks" },
      ],
      correctAnswers: ["a", "c"],
      explanation:
        "except* splits the group by type, so several clauses can run. Anything left unmatched propagates; nothing is retried automatically.",
    },
    {
      id: "leaf-count",
      type: "single-choice",
      prompt:
        'ExceptionGroup("batch", [ValueError("a"), ExceptionGroup("record 7", [ValueError("b"), TypeError("c")])]): how many individual failures does it carry?',
      options: [
        { id: "a", text: "2, the length of .exceptions" },
        { id: "b", text: "3 leaves" },
        { id: "c", text: "4, counting the inner group" },
      ],
      correctAnswer: "b",
      explanation:
        "Count leaves: walk nested groups to the non-group exceptions. .exceptions only counts the top level.",
    },
    {
      id: "expected-vs-unexpected",
      type: "single-choice",
      prompt:
        "A batch import should report invalid records (ValueError) and treat anything else as a bug. Which handler fits?",
      options: [
        {
          id: "a",
          text: "except* Exception, reporting every failure as an invalid record",
        },
        {
          id: "b",
          text: "except* ValueError, letting every other failure propagate",
        },
        { id: "c", text: "except ValueError" },
      ],
      correctAnswer: "b",
      explanation:
        "Handle the expected kind; the rest propagates automatically. except* Exception hides bugs, and plain except ValueError never matches a group.",
    },
    {
      id: "taskgroup-count",
      type: "single-choice",
      prompt:
        "Three tasks in a TaskGroup will each fail. How many exceptions will the resulting group contain?",
      options: [
        { id: "a", text: "Always 3" },
        { id: "b", text: "Always 1, the first failure" },
        {
          id: "c",
          text: "Those that happened before TaskGroup cancelled the rest: it depends on scheduling",
        },
      ],
      correctAnswer: "c",
      explanation:
        "After the first failure the others are cancelled. A sibling that would have failed one await later never gets to. Handle any subset.",
    },
    {
      id: "except-star-rules",
      type: "single-choice",
      prompt: "Which of these is allowed?",
      options: [
        { id: "a", text: "return inside an except* block" },
        { id: "b", text: "Mixing except and except* clauses on the same try" },
        {
          id: "c",
          text: "Setting a variable in an except* block and returning it after the try",
        },
        { id: "d", text: "except* ExceptionGroup" },
      ],
      correctAnswer: "c",
      explanation:
        "return, break and continue are not allowed in except*, the two clause kinds can't be mixed, and except* ExceptionGroup raises TypeError.",
    },
  ],
});
