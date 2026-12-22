import { QuizSchema } from "../../schemas/quiz";

/** The Gatekeeper: Reusable Attribute Validation with Python Descriptors (issue 329). */
export const descriptorsQuiz = QuizSchema.parse({
  id: "quiz-descriptors",
  title: "Descriptors Knowledge Check",
  description:
    "Six questions on attribute lookup, data and non-data descriptors, per-instance storage and the validation contract.",
  passingScore: 75,
  questions: [
    {
      id: "precedence",
      type: "single-choice",
      prompt:
        "A class attribute is a descriptor that defines __get__ and __set__. The instance's __dict__ also has an entry with the same name. What does reading the attribute return?",
      options: [
        { id: "a", text: "The instance's __dict__ entry" },
        { id: "b", text: "Whatever the descriptor's __get__ returns" },
        { id: "c", text: "An AttributeError, because the name is ambiguous" },
      ],
      correctAnswer: "b",
      explanation:
        "A data descriptor (one with __set__ or __delete__) takes precedence over the instance's __dict__.",
    },
    {
      id: "shared",
      type: "single-choice",
      prompt:
        "A validating descriptor stores the value with self.value = value. What goes wrong?",
      options: [
        { id: "a", text: "Validation is skipped" },
        { id: "b", text: "Every instance of the class shares one value" },
        { id: "c", text: "The value can't be read on the class" },
      ],
      correctAnswer: "b",
      explanation:
        "One descriptor object exists per class attribute, shared by all instances. Store each value on its instance.",
    },
    {
      id: "set-name",
      type: "single-choice",
      prompt:
        "What does __set_name__(self, owner, name) give a descriptor?",
      options: [
        { id: "a", text: "The name of the attribute it was assigned to in the class body" },
        { id: "b", text: "The instance being created" },
        { id: "c", text: "The value being assigned" },
      ],
      correctAnswer: "a",
      explanation:
        "It runs once when the class is created, so one descriptor class can guard many fields and name each in its messages.",
    },
    {
      id: "non-data",
      type: "true-false",
      prompt:
        "A descriptor that defines only __get__ still validates every assignment, as long as __get__ checks the value.",
      correctAnswer: false,
      explanation:
        "Without __set__, assignment writes to the instance's __dict__, which then outranks the descriptor on later reads.",
    },
    {
      id: "contract",
      type: "multiple-choice",
      prompt:
        "Which belong in the Bounded contract from this lesson?",
      options: [
        { id: "a", text: "Reject True, even though bool is a subclass of int" },
        { id: "b", text: "Reject NaN and infinities" },
        { id: "c", text: "Store the new value first, then validate it" },
        { id: "d", text: "Treat the bounds as inclusive, with None meaning no limit" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "Validate before storing, so a rejected assignment leaves the previous value in place.",
    },
    {
      id: "unset",
      type: "single-choice",
      prompt:
        "Reading a Bounded field that was never assigned should raise which exception?",
      options: [
        { id: "a", text: "KeyError" },
        { id: "b", text: "AttributeError" },
        { id: "c", text: "ValueError" },
      ],
      correctAnswer: "b",
      explanation:
        "hasattr() and getattr() with a default expect AttributeError. Translate the missing key.",
    },
  ],
});
