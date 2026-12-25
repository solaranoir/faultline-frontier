import { QuizSchema } from "../../schemas/quiz";

/** Redundancy Is Not Resilience: Proving Replica Recovery (issue 324 keeps this module's IDs). */
export const dataDistributionAndRepairQuiz = QuizSchema.parse({
  id: "quiz-data-distribution-and-repair-01",
  title: "Replica Recovery Knowledge Check",
  description:
    "Six questions on what recovery tests must prove: acceptance, repair counts, tombstones, conflicts, convergence and idempotence.",
  passingScore: 80,
  questions: [
    {
      id: "demo-vs-proof",
      type: "single-choice",
      prompt:
        "A replication lab passes three tests: healthy writes converge, an outage doesn't stop writes, and repair fixes a stale record. What does that prove?",
      options: [
        { id: "a", text: "That the store recovers from outages" },
        { id: "b", text: "Only those three scenarios; deletes, conflicts, refused writes and partial availability are untested" },
        { id: "c", text: "That the store is linearizable" },
      ],
      correctAnswer: "b",
      explanation:
        "The naive implementation passes all three while resurrecting deletes and settling conflicts by string order.",
    },
    {
      id: "acceptance",
      type: "single-choice",
      prompt:
        "W = 2 and only one of three replicas is up. What should a write do in this lesson's contract?",
      options: [
        { id: "a", text: "Apply to the one replica and return 1 acknowledgment" },
        { id: "b", text: "Be refused before anything is applied, using no version" },
        { id: "c", text: "Wait until another replica returns" },
      ],
      correctAnswer: "b",
      explanation:
        "The coordinator knows who is up, so it refuses up front. A refused write leaves nothing behind.",
    },
    {
      id: "repair-count",
      type: "single-choice",
      prompt:
        "c was down while obs-17 changed and obs-19 was created. How should repair count the work on c?",
      options: [
        { id: "a", text: "1 repair" },
        { id: "b", text: "1 stale and 1 missing" },
        { id: "c", text: "2 stale" },
      ],
      correctAnswer: "b",
      explanation:
        "An older copy is stale; an absent one is missing. Counting them separately makes the tests precise.",
    },
    {
      id: "tombstones",
      type: "single-choice",
      prompt:
        "obs-7 is deleted while c is down. After c recovers and repair runs, what should c hold for obs-7?",
      options: [
        { id: "a", text: "Nothing, and the old value comes back on the others" },
        { id: "b", text: "The tombstone, at the delete's version" },
        { id: "c", text: "Its old value, since c never saw the delete" },
      ],
      correctAnswer: "b",
      explanation:
        "The deletion is repaired like a write. Without a tombstone, repair would copy the old value back.",
    },
    {
      id: "convergence",
      type: "true-false",
      prompt:
        "If every replica that is up holds identical data, the cluster has converged.",
      correctAnswer: false,
      explanation:
        "A down replica can be arbitrarily behind. Convergence requires every replica up and identical.",
    },
    {
      id: "idempotence",
      type: "single-choice",
      prompt:
        "Why run anti-entropy a second time in a recovery test?",
      options: [
        { id: "a", text: "To make sure it copies nothing the second time" },
        { id: "b", text: "To speed it up" },
        { id: "c", text: "To trigger conflicts" },
      ],
      correctAnswer: "a",
      explanation:
        "A repair that keeps finding work on repaired replicas is miscounting or oscillating.",
    },
  ],
});
