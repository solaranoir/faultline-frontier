import { QuizSchema } from "../../schemas/quiz";

/** The Fifth Outpost: Consistent Hashing and Data Placement (issue 324). */
export const fifthOutpostQuiz = QuizSchema.parse({
  id: "quiz-fifth-outpost",
  title: "Consistent Hashing Knowledge Check",
  description:
    "Six questions on key movement, stable hashing, exact matches, balance, invariants and outages.",
  passingScore: 80,
  questions: [
    {
      id: "ring-moves",
      type: "single-choice",
      prompt:
        "A cluster grows from 4 to 5 nodes. Roughly what fraction of keys should move with a well-balanced consistent-hash ring?",
      options: [
        { id: "a", text: "About 1/5" },
        { id: "b", text: "About 4/5" },
        { id: "c", text: "None" },
      ],
      correctAnswer: "a",
      explanation:
        "The new node takes over its share of the ring. Modulo placement would move about 4/5.",
    },
    {
      id: "builtin-hash",
      type: "single-choice",
      prompt:
        "Why should a partitioner not use Python's built-in hash() on string keys?",
      options: [
        { id: "a", text: "It is too slow" },
        { id: "b", text: "String hashes are randomized per process, so servers would disagree about ownership" },
        { id: "c", text: "It only returns positive numbers" },
      ],
      correctAnswer: "b",
      explanation:
        "Hash randomization (PYTHONHASHSEED) changes str hashes between processes. Use a stable hash such as SHA-256.",
    },
    {
      id: "vnodes",
      type: "true-false",
      prompt:
        "Basic consistent hashing with one point per node guarantees evenly sized partitions.",
      correctAnswer: false,
      explanation:
        "With one point per node the arcs can differ wildly: 758 to 3,627 keys here. Virtual nodes or weights smooth the distribution.",
    },
    {
      id: "exact-match",
      type: "single-choice",
      prompt:
        "A key's position equals one of n2's points exactly. With bisect_left over the sorted points, who owns it?",
      options: [
        { id: "a", text: "n2" },
        { id: "b", text: "The node of the next point clockwise" },
        { id: "c", text: "It depends on the order nodes were configured" },
      ],
      correctAnswer: "a",
      explanation:
        "bisect_left finds the first point at or after the position, so an exact match belongs to that point. bisect_right would skip it.",
    },
    {
      id: "invariant",
      type: "single-choice",
      prompt:
        "Which test best checks a ring's movement guarantee?",
      options: [
        { id: "a", text: "Five keys, each asserted to land on a named node" },
        { id: "b", text: "For 10,000 keys, after adding n5, every key's owner is its old owner or n5" },
        { id: "c", text: "The ring returns a node name for any key" },
      ],
      correctAnswer: "b",
      explanation:
        "Movement is an invariant over every key. Hand-picked examples pass for implementations that move keys between old nodes.",
    },
    {
      id: "outage",
      type: "single-choice",
      prompt:
        "One node stops answering for two minutes. What should happen to the ring?",
      options: [
        { id: "a", text: "Rebuild it without the node, then again when it returns" },
        { id: "b", text: "Nothing: the node still owns its keys, and requests use the next nodes on the preference list meanwhile" },
        { id: "c", text: "Move its data to its neighbours permanently" },
      ],
      correctAnswer: "b",
      explanation:
        "Temporary unavailability isn't a membership change. Logical ownership, physical migration and outages are three different events.",
    },
  ],
});
