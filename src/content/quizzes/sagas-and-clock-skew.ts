import { QuizSchema } from "../../schemas/quiz";

/** Recovery Is the Normal Path: Sagas and Compensating Transactions (issue 337 keeps this module's IDs). */
export const sagasAndClockSkewQuiz = QuizSchema.parse({
  id: "quiz-sagas-and-clock-skew-01",
  title: "Sagas and Compensation Knowledge Check",
  description:
    "Six questions on compensation order, compensation versus rollback, uncertain outcomes, durable state and failed compensation.",
  passingScore: 80,
  questions: [
    {
      id: "saga-order",
      type: "single-choice",
      prompt:
        "A saga reserves inventory, charges payment, and schedules shipment. Shipment fails. What runs next?",
      options: [
        { id: "a", text: "Refund payment, then release inventory" },
        { id: "b", text: "Release inventory, then refund payment" },
        { id: "c", text: "A database rollback across all three services" },
      ],
      correctAnswer: "a",
      explanation:
        "Compensations run for completed steps in reverse order. There is no cross-service rollback.",
    },
    {
      id: "compensation",
      type: "true-false",
      prompt:
        "A compensating action restores the system to exactly the state before the saga started.",
      correctAnswer: false,
      explanation:
        "A refund does not erase the charge; both remain on record. Compensation reaches an acceptable business state, not the original one.",
    },
    {
      id: "uncertain",
      type: "single-choice",
      prompt:
        "The charge request times out. What should the saga do?",
      options: [
        { id: "a", text: "Refund the charge and release the stock" },
        { id: "b", text: "Retry the charge with the same operation ID, or query its status, before deciding" },
        { id: "c", text: "Mark the order failed and move on" },
      ],
      correctAnswer: "b",
      explanation:
        "A timeout says nothing about whether the charge happened. Only a definite answer moves the saga forward or into compensation.",
    },
    {
      id: "record-when",
      type: "single-choice",
      prompt:
        "When should the orchestrator record a step as completed?",
      options: [
        { id: "a", text: "Before calling the service, so a crash can't lose it" },
        { id: "b", text: "After the call returns successfully" },
        { id: "c", text: "Only when the whole saga finishes" },
      ],
      correctAnswer: "b",
      explanation:
        "Recording first would mark a step done that may never have run. Recording after means a crash repeats one call, which a stable operation ID makes harmless.",
    },
    {
      id: "stuck",
      type: "multiple-choice",
      prompt:
        "A refund has failed three times. Which responses are sound?",
      options: [
        { id: "a", text: "Mark the saga stuck and keep the compensations still to run in the durable record" },
        { id: "b", text: "Skip to releasing the stock so the order is cleaned up" },
        { id: "c", text: "Alert, and reconcile or hand the order to a person under a recovery policy" },
        { id: "d", text: "Record the order as compensated, since most of it was" },
      ],
      correctAnswers: ["a", "c"],
      explanation:
        "Don't pretend the order is clean, and don't run compensations out of order. Stop, record, alert, and recover by policy.",
    },
    {
      id: "memory",
      type: "true-false",
      prompt:
        "If the orchestrator keeps its progress in memory, idempotent services make recovery after a crash just as safe.",
      correctAnswer: false,
      explanation:
        "After a restart, memory is empty: the orchestrator can't tell which steps ran, or which compensations are pending. Idempotency makes repeats harmless; only durable state tells recovery where to resume.",
    },
  ],
});
