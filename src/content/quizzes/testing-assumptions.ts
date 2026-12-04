import { QuizSchema } from "../../schemas/quiz";

export const testingAssumptionsQuiz = QuizSchema.parse({
  id: "quiz-testing-assumptions-01",
  title: "Testing Assumptions Knowledge Check",
  description:
    "Seven questions on hot partitions, read repair, migrations, TaskGroup cancellation, Annotated, and mutation testing.",
  passingScore: 80,
  questions: [
    {
      id: "hot-workers",
      type: "single-choice",
      prompt:
        "One partition holds 48% of the events. Consumers go from 8 to 16 for 8 partitions. What happens to drain time?",
      options: [
        { id: "a", text: "It roughly halves" },
        { id: "b", text: "It stays about the same" },
        { id: "c", text: "It doubles" },
      ],
      correctAnswer: "b",
      explanation:
        "Each partition is consumed by one worker, so the hot partition sets the floor. Change the key instead.",
    },
    {
      id: "salting",
      type: "single-choice",
      prompt: "What do you give up by salting a hot key into KEY#0 to KEY#7?",
      options: [
        { id: "a", text: "Durability" },
        { id: "b", text: "Ordering between events for that key" },
        { id: "c", text: "Nothing" },
      ],
      correctAnswer: "b",
      explanation: "Sub-keys land on different partitions and are consumed independently.",
    },
    {
      id: "repair",
      type: "single-choice",
      prompt: "A stale record is never read. Which mechanism will eventually repair it?",
      options: [
        { id: "a", text: "Read repair" },
        { id: "b", text: "Background anti-entropy" },
        { id: "c", text: "Neither" },
      ],
      correctAnswer: "b",
      explanation: "Read repair only fixes what reads touch.",
    },
    {
      id: "migration",
      type: "single-choice",
      prompt:
        "During a column rename with expand-contract, when is it safe to drop the old column?",
      options: [
        { id: "a", text: "Right after adding the new column" },
        { id: "b", text: "Right after the backfill" },
        { id: "c", text: "After every application version that reads or writes it is retired" },
      ],
      correctAnswer: "c",
      explanation: "Old pods still use the old column until the rollout completes.",
    },
    {
      id: "swallow",
      type: "true-false",
      prompt:
        "If a TaskGroup child catches CancelledError and keeps working, the group still finishes immediately after the first failure.",
      correctAnswer: false,
      explanation:
        "The group waits for every child, so the stubborn task delays it and may perform side effects after the failure.",
    },
    {
      id: "annotated",
      type: "single-choice",
      prompt: "limit: Annotated[int, Query(ge=1, le=100)] = 20. What does GET /observations?limit=101 return?",
      options: [
        { id: "a", text: "200 with limit 100" },
        { id: "b", text: "422 Unprocessable Entity" },
        { id: "c", text: "200 with limit 101" },
      ],
      correctAnswer: "b",
      explanation: "FastAPI validates the parameter against the Query metadata.",
    },
    {
      id: "mutation",
      type: "single-choice",
      prompt:
        "A mutation tool changes > to >= and every test still passes. What does that most likely mean?",
      options: [
        { id: "a", text: "The tests are missing a boundary case" },
        { id: "b", text: "Coverage is too low" },
        { id: "c", text: "The mutation tool is broken" },
      ],
      correctAnswer: "a",
      explanation:
        "Coverage can be 100% while no assertion depends on the boundary. (Occasionally a mutant is equivalent and harmless.)",
    },
  ],
});
