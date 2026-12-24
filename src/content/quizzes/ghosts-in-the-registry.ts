import { QuizSchema } from "../../schemas/quiz";

/** Ghosts in the Registry: Weak References and Object Ownership (issue 334). */
export const ghostsInTheRegistryQuiz = QuizSchema.parse({
  id: "quiz-ghosts-in-the-registry",
  title: "Ghosts in the Registry Knowledge Check",
  description:
    "Five questions on ownership, WeakValueDictionary, safe dereferencing, eligibility and cleanup.",
  passingScore: 80,
  questions: [
    {
      id: "owner",
      type: "single-choice",
      prompt:
        "A registry stores connections in an ordinary dict. The code that opened a connection drops its last reference. What happens?",
      options: [
        { id: "a", text: "The connection is collected" },
        { id: "b", text: "The connection stays alive, because the dict holds a strong reference" },
        { id: "c", text: "The dict entry is removed automatically" },
      ],
      correctAnswer: "b",
      explanation:
        "Values in an ordinary dict are strong references; the registry is an owner.",
    },
    {
      id: "weakref",
      type: "single-choice",
      prompt:
        "Which statement about WeakValueDictionary is true?",
      options: [
        { id: "a", text: "It keeps its values alive until they are removed" },
        { id: "b", text: "It drops an entry once nothing else holds the value" },
        { id: "c", text: "It closes values when it drops them" },
      ],
      correctAnswer: "b",
      explanation:
        "It never keeps values alive, and it never calls close() on anything.",
    },
    {
      id: "deref",
      type: "single-choice",
      prompt:
        "What is the safe way to use a weakref.ref r?",
      options: [
        { id: "a", text: "if r() is not None: r().send()" },
        { id: "b", text: "conn = r(); if conn is not None: conn.send()" },
        { id: "c", text: "r.send()" },
      ],
      correctAnswer: "b",
      explanation:
        "Calling r() twice can race the collector. The local variable is the strong reference that keeps the object alive while you use it.",
    },
    {
      id: "eligibility",
      type: "multiple-choice",
      prompt:
        "Which can be weakly referenced?",
      options: [
        { id: "a", text: "An instance of an ordinary class" },
        { id: "b", text: "An int" },
        { id: "c", text: "A tuple" },
        { id: "d", text: "An instance of a __slots__ class that lists __weakref__" },
      ],
      correctAnswers: ["a", "d"],
      explanation:
        "int, str, tuple, list and dict instances can't be; __slots__ classes must ask for __weakref__.",
    },
    {
      id: "cache",
      type: "true-false",
      prompt:
        "A WeakValueDictionary of computed results is a good substitute for an LRU cache.",
      correctAnswer: false,
      explanation:
        "Results that nobody else holds vanish at once. TTL and LRU caches own their entries for a time or up to a size.",
    },
  ],
});
