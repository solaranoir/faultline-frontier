import { QuizSchema } from "../../schemas/quiz";

export const phantomCommitQuiz = QuizSchema.parse({
  id: "quiz-phantom-commit-01",
  title: "Ambiguous Outcomes Knowledge Check",
  description: "Five questions on timeouts, idempotency keys, fingerprints, and read-after-write.",
  passingScore: 80,
  questions: [
    {
      id: "timeout",
      type: "single-choice",
      prompt: "A POST /orders request times out on the client. What do you know about the order?",
      options: [
        { id: "a", text: "It was not created" },
        { id: "b", text: "It was created" },
        { id: "c", text: "Nothing yet: it may or may not exist" },
      ],
      correctAnswer: "c",
      explanation: "The server may have failed, still be working, or have committed and lost the reply.",
    },
    {
      id: "reuse",
      type: "single-choice",
      prompt:
        "A request arrives with a key already used for an order of 1 kit, but this request asks for 5. What should the server do?",
      options: [
        { id: "a", text: "Return the stored 1-kit order" },
        { id: "b", text: "Reject it, for example with 409 Conflict" },
        { id: "c", text: "Create a second order" },
      ],
      correctAnswer: "b",
      explanation: "A key identifies one request; a fingerprint mismatch means it is being reused.",
    },
    {
      id: "fingerprint",
      type: "true-false",
      prompt:
        "repr(payload) is a reliable fingerprint, because the same JSON request always produces the same dict.",
      correctAnswer: false,
      explanation: "Field order can differ. Serialize canonically, for example json.dumps with sort_keys=True.",
    },
    {
      id: "transaction",
      type: "multiple-choice",
      prompt: "Which should commit in the same transaction as the new order?",
      options: [
        { id: "a", text: "The idempotency key and its fingerprint" },
        { id: "b", text: "The outbox event announcing the order" },
        { id: "c", text: "The email confirmation" },
        { id: "d", text: "Nothing else: commit the order first, then the key" },
      ],
      correctAnswers: ["a", "b"],
      explanation: "External effects like email go through the outbox, after the commit.",
    },
    {
      id: "read-after-write",
      type: "single-choice",
      prompt:
        "POST /profiles succeeds, and an immediate GET returns 404 because the replica lags by 2 s. When is that acceptable?",
      options: [
        { id: "a", text: "Never" },
        { id: "b", text: "When the API documents eventual consistency for reads" },
        { id: "c", text: "Always, replicas are eventually consistent" },
      ],
      correctAnswer: "b",
      explanation: "Test against the documented contract: primary reads, version-aware routing, or explicit eventual consistency.",
    },
  ],
});
