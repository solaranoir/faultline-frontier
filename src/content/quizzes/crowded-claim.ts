import { QuizSchema } from "../../schemas/quiz";

/** The Crowded Claim: Hot Partitions, Workload Skew, and Key Salting (issue 343). */
export const crowdedClaimQuiz = QuizSchema.parse({
  id: "quiz-crowded-claim",
  title: "Hot Partitions Knowledge Check",
  description:
    "Six questions on scaling ceilings, salting, routing, ordering and the drain model.",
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
        "Each partition is consumed by one worker, so the hot partition sets the floor and eight workers sit idle.",
    },
    {
      id: "salting",
      type: "single-choice",
      prompt:
        "What do you give up by salting a hot key into KEY#0 to KEY#7?",
      options: [
        { id: "a", text: "Durability" },
        { id: "b", text: "Ordering between events for that key" },
        { id: "c", text: "Nothing" },
      ],
      correctAnswer: "b",
      explanation:
        "Salted keys land on different partitions and are consumed independently. Readers must also visit all eight.",
    },
    {
      id: "salt-source",
      type: "single-choice",
      prompt:
        "Why choose the salt from the event's ID rather than its arrival position?",
      options: [
        { id: "a", text: "It is faster to compute" },
        { id: "b", text: "A retried or replayed event then routes to the same place" },
        { id: "c", text: "It avoids salt collisions" },
      ],
      correctAnswer: "b",
      explanation:
        "Arrival position changes on redelivery, so the same event would land on a different partition and dodge deduplication.",
    },
    {
      id: "collisions",
      type: "single-choice",
      prompt:
        "Eight salts cut the drain time from 48 s to 28 s, not to 12.5 s. Why?",
      options: [
        { id: "a", text: "The model is wrong" },
        { id: "b", text: "Several salted keys hash to the same partition" },
        { id: "c", text: "Salting adds overhead per event" },
      ],
      correctAnswer: "b",
      explanation:
        "Here the eight salted keys land on only four partitions, four of them on partition 0.",
    },
    {
      id: "model",
      type: "true-false",
      prompt:
        "The drain-time function is a measurement of how long the real consumers will take.",
      correctAnswer: false,
      explanation:
        "It is an analytical model with one worker per partition and a fixed rate. It ignores batching, network and rebalancing, so use it for ceilings and comparisons, then measure.",
    },
    {
      id: "partitions",
      type: "single-choice",
      prompt:
        "Would 16 partitions fix a single key that carries 40% of traffic?",
      options: [
        { id: "a", text: "Yes, it halves the load per partition" },
        { id: "b", text: "Barely: one key still maps to one partition" },
        { id: "c", text: "Only with 16 workers" },
      ],
      correctAnswer: "b",
      explanation:
        "The model drops only from 48 s to 44 s. Splitting one key needs salting, a different key or dedicated capacity.",
    },
  ],
});
