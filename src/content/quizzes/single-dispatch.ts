import { QuizSchema } from "../../schemas/quiz";

/** Different Signals, Different Routes: Runtime Type Dispatch with singledispatch (issue 329). Question dispatch comes from the original Atomicity Has Boundaries quiz. */
export const singleDispatchQuiz = QuizSchema.parse({
  id: "quiz-single-dispatch",
  title: "singledispatch Knowledge Check",
  description:
    "Six questions on how singledispatch chooses an implementation, how to register one, and how to test the table.",
  passingScore: 75,
  questions: [
    {
      id: "dispatch",
      type: "single-choice",
      prompt:
        "A singledispatch function has implementations registered for str and float. What does normalize(14) do?",
      options: [
        { id: "a", text: "Uses the float implementation, because 14 is numeric" },
        { id: "b", text: "Falls through to the base function, because int is not a subclass of float" },
        { id: "c", text: "Raises at registration time" },
      ],
      correctAnswer: "b",
      explanation:
        "Dispatch follows the class hierarchy of the first argument's runtime type. Register int explicitly if you need it.",
    },
    {
      id: "bool",
      type: "single-choice",
      prompt:
        "int is registered and bool isn't. What does normalize(True) use?",
      options: [
        { id: "a", text: "The base function" },
        { id: "b", text: "The int implementation" },
        { id: "c", text: "Whichever was registered last" },
      ],
      correctAnswer: "b",
      explanation:
        "bool is a subclass of int, so its MRO reaches int first. Register bool explicitly.",
    },
    {
      id: "register",
      type: "multiple-choice",
      prompt:
        "Which register an implementation for Decimal?",
      options: [
        { id: "a", text: "@normalize.register above def _(value: Decimal)" },
        { id: "b", text: "normalize.register(Decimal, convert_decimal)" },
        { id: "c", text: "@normalize.register(Decimal) above def _(value)" },
        { id: "d", text: "normalize.registry[Decimal] = convert_decimal" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation:
        "registry is a read-only mapping; registration goes through register(), by annotation, explicit type or the call form.",
    },
    {
      id: "first-argument",
      type: "single-choice",
      prompt:
        "normalize(value=7) raises TypeError. Why?",
      options: [
        { id: "a", text: "singledispatch needs the dispatch argument passed positionally" },
        { id: "b", text: "7 has no registered implementation" },
        { id: "c", text: "Keyword arguments are dispatched on their name" },
      ],
      correctAnswer: "a",
      explanation:
        "singledispatch looks at the first positional argument; with none, it raises \"requires at least 1 positional argument\".",
    },
    {
      id: "inspect",
      type: "single-choice",
      prompt:
        "How can a test check which function a bytes value would reach, without calling it?",
      options: [
        { id: "a", text: "normalize.dispatch(bytes)" },
        { id: "b", text: "normalize(bytes)" },
        { id: "c", text: "type(normalize).__mro__" },
      ],
      correctAnswer: "a",
      explanation:
        "dispatch(cls) returns the implementation for a type; compare it with normalize.registry[object] to see whether the type falls back.",
    },
    {
      id: "fallback",
      type: "true-false",
      prompt:
        "A base implementation that returns the value unchanged is the safest choice, because it never breaks the pipeline.",
      correctAnswer: false,
      explanation:
        "Passing unexpected types through lets bad data reach storage. Raise TypeError naming the type, so the problem shows up where it entered.",
    },
  ],
});
