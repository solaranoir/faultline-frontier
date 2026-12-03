import { QuizSchema } from "../../schemas/quiz";

export const contextVarsQuiz = QuizSchema.parse({
  id: "quiz-context-vars",
  title: "Tracker's Knowledge Check",
  description: "Request-scoped context in concurrent Python.",
  passingScore: 75,
  questions: [
    {
      id: "network-boundary",
      type: "single-choice",
      prompt: "Do ContextVars automatically propagate across network service boundaries?",
      options: [
        { id: "a", text: "Yes, including HTTP and message brokers" },
        { id: "b", text: "No, headers or message metadata must carry trace context" },
        { id: "c", text: "Only when using PostgreSQL" },
      ],
      correctAnswer: "b",
      explanation:
        "ContextVars manage local execution context; cross-service propagation needs an explicit protocol.",
      points: 10,
    },
    {
      id: "isolation",
      type: "true-false",
      prompt: "Two concurrent asyncio tasks that each set the same ContextVar see their own values.",
      correctAnswer: true,
      explanation: "Each task runs in its own copy of the context.",
      points: 10,
    },
    {
      id: "child-to-parent",
      type: "true-false",
      prompt: "A value set inside a child task is automatically visible to the parent task afterward.",
      correctAnswer: false,
      explanation: "The child works on a copy; its changes do not flow back to the parent.",
      points: 10,
    },
    {
      id: "safe-usage",
      type: "multiple-choice",
      prompt: "Which practices keep ContextVar usage safe?",
      options: [
        { id: "a", text: "Keep the token from set() and reset it in finally" },
        { id: "b", text: "Set the value at the request boundary" },
        { id: "c", text: "Store per-request data in a module-level global instead" },
      ],
      correctAnswers: ["a", "b"],
      explanation: "Set at the boundary, reset in finally. Globals are shared across requests.",
      points: 10,
    },
  ],
});
