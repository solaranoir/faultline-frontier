import { QuizSchema } from "../../schemas/quiz";

export const twoVersionQuiz = QuizSchema.parse({
  id: "quiz-two-version-frontier-01",
  title: "Rolling Upgrade Knowledge Check",
  description: "Six questions on expand and contract, event evolution, rollbacks, aliases, and compatibility tests.",
  passingScore: 80,
  questions: [
    {
      id: "order",
      type: "single-choice",
      prompt: "Which order renames a column safely during a rolling deploy?",
      options: [
        { id: "a", text: "Rename the column, then deploy the new code" },
        { id: "b", text: "Add the new column, dual-write, backfill, switch reads, then drop the old column" },
        { id: "c", text: "Deploy the new code, then rename the column" },
      ],
      correctAnswer: "b",
      explanation: "Each step is safe for every version still running.",
    },
    {
      id: "compatible",
      type: "multiple-choice",
      prompt: "Which event changes are compatible with existing consumers that ignore unknown fields?",
      options: [
        { id: "a", text: "Adding an optional field" },
        { id: "b", text: "Renaming a required field" },
        { id: "c", text: "Changing id from a string to an integer" },
        { id: "d", text: "Adding a new event type consumers do not subscribe to" },
      ],
      correctAnswers: ["a", "d"],
      explanation: "Renames and type changes break readers that still use the old shape.",
    },
    {
      id: "rollback",
      type: "true-false",
      prompt: "Rolling a canary back to the previous release also undoes the rows it wrote and the messages it published.",
      correctAnswer: false,
      explanation: "The data stays. Test the previous release against it before the canary starts.",
    },
    {
      id: "alias",
      type: "single-choice",
      prompt:
        "A model has customer_id with AliasChoices(\"customer_id\", \"id\"). A payload has customer_id \"c-1\" and id \"c-2\". What happens?",
      options: [
        { id: "a", text: "Validation fails" },
        { id: "b", text: "customer_id is \"c-1\", the first matching alias, with no error" },
        { id: "c", text: "customer_id is \"c-2\"" },
      ],
      correctAnswer: "b",
      explanation: "Add a validator if conflicting values should be rejected.",
    },
    {
      id: "dispatch",
      type: "single-choice",
      prompt: "What should a singledispatch normalizer do with an event type nobody registered?",
      options: [
        { id: "a", text: "Return an empty dict" },
        { id: "b", text: "Raise an error" },
        { id: "c", text: "Skip it silently" },
      ],
      correctAnswer: "b",
      explanation: "Unknown versions should fail loudly, not disappear.",
    },
    {
      id: "xfail",
      type: "single-choice",
      prompt: "Why mark unsupported pairs in a compatibility matrix with xfail(strict=True)?",
      options: [
        { id: "a", text: "To hide failures from CI" },
        { id: "b", text: "So the expected failure is documented, and the test fails if the pair unexpectedly starts working" },
        { id: "c", text: "Because xfail tests run faster" },
      ],
      correctAnswer: "b",
      explanation: "The matrix stays an accurate record of what is and is not supported.",
    },
  ],
});
