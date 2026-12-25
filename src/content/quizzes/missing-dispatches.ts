import { QuizSchema } from "../../schemas/quiz";

/** The Missing Dispatches: Anti-Entropy, Replica Divergence, and Repair (issue 324; read repair added in issue 343). */
export const missingDispatchesQuiz = QuizSchema.parse({
  id: "quiz-missing-dispatches",
  title: "Anti-Entropy Knowledge Check",
  description:
    "Six questions on digests, serialization, repair policy, tombstones and read repair.",
  passingScore: 80,
  questions: [
    {
      id: "anti-entropy",
      type: "multiple-choice",
      prompt:
        "Which should a test of an anti-entropy process check?",
      options: [
        { id: "a", text: "Divergent records are detected" },
        { id: "b", text: "Running the repair twice changes nothing the second time" },
        { id: "c", text: "Conflicting updates at the same version follow a defined policy" },
        { id: "d", text: "The highest version always wins, without exception" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation:
        "Highest-version-wins is one possible policy, not a guarantee; same-version conflicts need an explicit rule.",
    },
    {
      id: "digests",
      type: "single-choice",
      prompt:
        "What do bucket digests save?",
      options: [
        { id: "a", text: "Reading records from disk on each replica" },
        { id: "b", text: "Network transfer: only records in mismatched buckets are exchanged" },
        { id: "c", text: "The need to compare versions" },
      ],
      correctAnswer: "b",
      explanation:
        "Each replica still hashes every record locally. The saving is on the wire, which is why digests are compared first.",
    },
    {
      id: "serialization",
      type: "single-choice",
      prompt:
        "A digest hashes f\"{key}={value}\" for each record. What can go wrong?",
      options: [
        { id: "a", text: "Nothing, as long as keys are sorted" },
        { id: "b", text: "Different records can produce the same bytes, such as 'obs=1' + 'kp 4.3' and 'obs' + '1=kp 4.3'" },
        { id: "c", text: "The digest becomes too long" },
      ],
      correctAnswer: "b",
      explanation:
        "An ambiguous encoding can hide a difference. Use a canonical encoding such as JSON of [key, version, value].",
    },
    {
      id: "tombstone",
      type: "single-choice",
      prompt:
        "Replica A deletes obs-7 by removing the key while B is offline. What does repair do when B returns?",
      options: [
        { id: "a", text: "Deletes obs-7 on B" },
        { id: "b", text: "Copies obs-7 back to A: the deletion is lost" },
        { id: "c", text: "Reports a conflict" },
      ],
      correctAnswer: "b",
      explanation:
        "To repair, absent looks like missing. Record deletes as versioned tombstones so they spread like writes.",
    },
    {
      id: "purge",
      type: "true-false",
      prompt:
        "A tombstone can be purged as soon as the replicas that are up have it.",
      correctAnswer: false,
      explanation:
        "A replica that is offline still holds the old value. Purge only after a grace period longer than any replica can be away.",
    },
    {
      id: "repair",
      type: "single-choice",
      prompt:
        "A stale record is never read. Which mechanism will eventually repair it?",
      options: [
        { id: "a", text: "Read repair" },
        { id: "b", text: "Background anti-entropy" },
        { id: "c", text: "Neither" },
      ],
      correctAnswer: "b",
      explanation:
        "Read repair only fixes what reads touch, on the replicas that answered. The background sweep reaches everything else.",
    },
  ],
});
