import { QuizSchema } from "../../schemas/quiz";

/** Follow the Freight: Trace Context Across Queues (issue 326). */
export const queueTracingQuiz = QuizSchema.parse({
  id: "quiz-queue-tracing",
  title: "Follow the Freight Knowledge Check",
  description:
    "Six questions on carrying trace context through messages, explicit parents, batch links, message identity and what may be exported.",
  passingScore: 75,
  questions: [
    {
      id: "trace",
      type: "multiple-choice",
      prompt:
        "A request publishes an event that a worker processes later. What keeps the trace connected and safe?",
      options: [
        { id: "a", text: "A traceparent header carried in the message" },
        { id: "b", text: "The worker continuing the trace from that header" },
        { id: "c", text: "Copying the customer's email onto every span for searchability" },
        { id: "d", text: "Copying the order ID onto spans" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "Context crosses only in the message. An order ID usually identifies freight rather than a person, so it is a reasonable approved attribute; an email address is personal data and never belongs on a span.",
    },
    {
      id: "boundary",
      type: "single-choice",
      prompt:
        "A test passes trace context through Python's queue.Queue in one process. What does it prove?",
      options: [
        { id: "a", text: "That the context survives the real broker" },
        { id: "b", text: "That the context crosses a process boundary" },
        { id: "c", text: "Little about serialization: the same Python objects come out that went in" },
      ],
      correctAnswer: "c",
      explanation:
        "Round-trip the message through bytes to test serialization, and test the real broker client to test the real boundary.",
    },
    {
      id: "malformed",
      type: "single-choice",
      prompt:
        "A message arrives with a malformed traceparent. What should the consumer do?",
      options: [
        { id: "a", text: "Reject the message" },
        { id: "b", text: "Process it under a new trace" },
        { id: "c", text: "Process it as a child of whatever span is current" },
      ],
      correctAnswer: "b",
      explanation:
        "Tracing headers never decide whether work is done, and an ambient parent would attach the work to an unrelated trace.",
    },
    {
      id: "links",
      type: "multiple-choice",
      prompt:
        "A batch span processes three messages from two traces. Which are right?",
      options: [
        { id: "a", text: "Give it no parent and one link per message" },
        { id: "b", text: "Each link holds the producer's trace id and span id" },
        { id: "c", text: "A link holding only the trace id is enough" },
        { id: "d", text: "Assert the links' identities, not just their count" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "A trace id points at a whole trace, not at the producer span, and three wrong links still count to three.",
    },
    {
      id: "dedupe",
      type: "true-false",
      prompt:
        "Because a redelivered message continues the same trace, consumers can deduplicate by trace id.",
      correctAnswer: false,
      explanation:
        "One trace can carry many messages, and the same message processed twice makes two spans in one trace. Deduplicate by message id.",
    },
    {
      id: "export",
      type: "multiple-choice",
      prompt:
        "Which belong in an approved-attribute export policy?",
      options: [
        { id: "a", text: "Export only listed keys with flat values" },
        { id: "b", text: "Record an exception's type rather than its message" },
        { id: "c", text: "Put the customer id in baggage so every service has it" },
        { id: "d", text: "Trust an incoming traceparent as proof the caller is internal" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Baggage reaches every downstream service, possibly third parties, and any caller can send any traceparent.",
    },
  ],
});
