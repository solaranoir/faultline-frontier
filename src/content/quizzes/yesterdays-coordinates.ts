import { QuizSchema } from "../../schemas/quiz";

/** Yesterday's Coordinates: Cached Properties, Derived State, and Invalidation (issue 324). */
export const yesterdaysCoordinatesQuiz = QuizSchema.parse({
  id: "quiz-yesterdays-coordinates",
  title: "Cached Properties Knowledge Check",
  description:
    "Five questions on where cached values live, invalidation, mutable inputs, failures and threads.",
  passingScore: 80,
  questions: [
    {
      id: "storage",
      type: "single-choice",
      prompt:
        "Where does functools.cached_property store a computed value?",
      options: [
        { id: "a", text: "In a class-level dictionary keyed by instance" },
        { id: "b", text: "In the instance's __dict__, under the property's name" },
        { id: "c", text: "In a global LRU cache" },
      ],
      correctAnswer: "b",
      explanation:
        "That's why it needs an instance __dict__ (no __slots__ without one) and why del obj.name forces a recompute.",
    },
    {
      id: "invalidation",
      type: "single-choice",
      prompt:
        "A cached total depends on self.items. What keeps it correct when items change?",
      options: [
        { id: "a", text: "Nothing extra: cached_property notices" },
        { id: "b", text: "Changing items only through methods that also pop the cached name from __dict__" },
        { id: "c", text: "Reading the property twice" },
      ],
      correctAnswer: "b",
      explanation:
        "cached_property never checks its inputs. Invalidation has to happen wherever an input changes.",
    },
    {
      id: "mutable-input",
      type: "single-choice",
      prompt:
        "A constructor stores the caller's list and a cached property counts its items. The caller appends to the list. What happens?",
      options: [
        { id: "a", text: "The count updates" },
        { id: "b", text: "The count goes stale: no code of the object ran" },
        { id: "c", text: "A TypeError is raised" },
      ],
      correctAnswer: "b",
      explanation:
        "Copy mutable inputs into immutable values (such as a tuple) on the way in.",
    },
    {
      id: "failed-calculation",
      type: "true-false",
      prompt:
        "If a cached_property method raises, the exception is cached and raised again on every later access.",
      correctAnswer: false,
      explanation:
        "Nothing is stored when the method raises, so the next access runs it again.",
    },
    {
      id: "threads",
      type: "single-choice",
      prompt:
        "Two threads read a cached_property for the first time at the same moment on Python 3.12. What can happen?",
      options: [
        { id: "a", text: "One waits on an internal lock" },
        { id: "b", text: "Both run the method; the last result stored wins" },
        { id: "c", text: "One gets AttributeError" },
      ],
      correctAnswer: "b",
      explanation:
        "Python 3.12 removed the lock. Protect side-effecting or expensive computations with your own per-instance lock.",
    },
  ],
});
