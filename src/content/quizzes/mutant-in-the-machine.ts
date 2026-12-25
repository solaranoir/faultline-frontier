import { QuizSchema } from "../../schemas/quiz";

/** The Mutant in the Machine: Mutation Testing and Assertion Effectiveness (issue 343). */
export const mutantInTheMachineQuiz = QuizSchema.parse({
  id: "quiz-mutant-in-the-machine",
  title: "Mutation Testing Knowledge Check",
  description:
    "Five questions on mutants, survivors, equivalent mutants and what scores mean.",
  passingScore: 80,
  questions: [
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
        "Coverage can be 100% while no assertion depends on the boundary. Occasionally a mutant is equivalent and harmless.",
    },
    {
      id: "killed",
      type: "single-choice",
      prompt:
        "A mutant makes the suite raise TypeError instead of failing an assertion. Is it killed?",
      options: [
        { id: "a", text: "Yes: any failure means the suite noticed" },
        { id: "b", text: "No: only assertion failures count" },
        { id: "c", text: "Only if the error is expected" },
      ],
      correctAnswer: "a",
      explanation:
        "Mutation testing asks whether the suite notices the change, and a crash is noticing.",
    },
    {
      id: "equivalent",
      type: "single-choice",
      prompt:
        "In clamp, if x > 10: return 10 becomes if x >= 10: return 10. What kind of mutant is it?",
      options: [
        { id: "a", text: "A missing assertion" },
        { id: "b", text: "Equivalent: no input behaves differently" },
        { id: "c", text: "A killed mutant" },
      ],
      correctAnswer: "b",
      explanation:
        "At x == 10 both versions return 10. Document it and exclude it from the score.",
    },
    {
      id: "score",
      type: "single-choice",
      prompt:
        "3 mutants are killed and 1 survives, and the survivor is equivalent. What is the mutation score?",
      options: [
        { id: "a", text: "75%" },
        { id: "b", text: "100%" },
        { id: "c", text: "Undefined" },
      ],
      correctAnswer: "b",
      explanation:
        "killed / (mutants - equivalent) = 3 / 3.",
    },
    {
      id: "coverage",
      type: "true-false",
      prompt:
        "A suite with 100% line coverage kills every mutant.",
      correctAnswer: false,
      explanation:
        "Coverage shows lines ran. Only assertions that depend on the behaviour kill mutants.",
    },
  ],
});
