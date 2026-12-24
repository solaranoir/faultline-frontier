import { QuizSchema } from "../../schemas/quiz";

/** One Truth, Many Copies: Testing Linearizability (issue 334). */
export const oneTruthManyCopiesQuiz = QuizSchema.parse({
  id: "quiz-one-truth-many-copies",
  title: "One Truth, Many Copies Knowledge Check",
  description:
    "Six questions on real-time precedence, new-old inversions, checker cost, consistency models, Knossos and Elle, and what passing histories prove.",
  passingScore: 80,
  questions: [
    {
      id: "linearizable-history",
      type: "single-choice",
      prompt:
        "A register holds 10. write(20) runs from t = 0 to t = 1. A read runs from t = 2 to t = 3. Which results are linearizable?",
      options: [
        { id: "a", text: "Only 20" },
        { id: "b", text: "10 or 20" },
        { id: "c", text: "Only 10" },
      ],
      correctAnswer: "a",
      explanation:
        "The read began after the write completed, so it must see 20. If they overlapped, either value would be allowed.",
    },
    {
      id: "inversion",
      type: "single-choice",
      prompt:
        "A slow write of 20 spans t = 0 to 10 over an initial 10. One read returns 20 from t = 1 to 2; a later read returns 10 from t = 3 to 4. Is the history linearizable?",
      options: [
        { id: "a", text: "Yes: both reads overlap the write" },
        { id: "b", text: "No: the first read needs the write before t = 2, the second needs it after t = 3" },
        { id: "c", text: "Yes, if the clocks were skewed" },
      ],
      correctAnswer: "b",
      explanation:
        "Each read is legal with the write alone. Together they need one write to happen at two different times.",
    },
    {
      id: "complexity",
      type: "single-choice",
      prompt:
        "How does a brute-force checker's work grow with the number of operations n?",
      options: [
        { id: "a", text: "Linearly" },
        { id: "b", text: "Quadratically" },
        { id: "c", text: "Factorially: it may try every order" },
      ],
      correctAnswer: "c",
      explanation:
        "n! orders: 120 for 5 operations, 40,320 for 8. Real checkers prune and partition by key.",
    },
    {
      id: "models",
      type: "single-choice",
      prompt:
        "Which model is about multi-object transactions rather than single operations?",
      options: [
        { id: "a", text: "Linearizability" },
        { id: "b", text: "Serializability" },
        { id: "c", text: "Sequential consistency" },
      ],
      correctAnswer: "b",
      explanation:
        "Serializability says transactions behave as if run one at a time in some order; on its own it has no real-time requirement.",
    },
    {
      id: "knossos-elle",
      type: "single-choice",
      prompt:
        "Which pairing is right?",
      options: [
        { id: "a", text: "Knossos checks single-object histories for linearizability; Elle checks transactional histories for isolation anomalies" },
        { id: "b", text: "Both check transactions for write skew" },
        { id: "c", text: "Elle checks registers; Knossos checks SQL" },
      ],
      correctAnswer: "a",
      explanation:
        "Both come from Jepsen. Elle infers dependencies between transactions and looks for cycles.",
    },
    {
      id: "evidence",
      type: "true-false",
      prompt:
        "If a checker accepts every history recorded from a store, the store is linearizable.",
      correctAnswer: false,
      explanation:
        "Accepted histories are evidence about those runs. One rejected history is a definite bug.",
    },
  ],
});
