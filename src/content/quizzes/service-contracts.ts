import { QuizSchema } from "../../schemas/quiz";

/** Issue 338: one question moved from the Service Boundaries quiz, five added. Issue 326 moves autospec here from The Green Dashboard Incident. */
export const serviceContractsQuiz = QuizSchema.parse({
  id: "quiz-service-contracts",
  title: "Service Contracts Knowledge Check",
  description:
    "Eight questions on reader policies, coercion, breaking changes, what each kind of contract test can detect, honest mocks, and patch targets.",
  passingScore: 75,
  questions: [
    {
      id: "contract",
      type: "true-false",
      prompt:
        "Contract tests need a complete end-to-end environment with every service running.",
      correctAnswer: false,
      explanation:
        "They check the agreed interface, for example a provider response against your Pydantic model, or a consumer's expectations against the provider's code, without the full environment.",
    },
    {
      id: "contract-fixture",
      type: "single-choice",
      prompt:
        "A test validates a provider response recorded last month against your Pydantic model. What can it detect?",
      options: [
        { id: "a", text: "Any change the provider ships next week" },
        { id: "b", text: "A change to your own model that no longer accepts the recorded response" },
        { id: "c", text: "Whether the provider's production service is up" },
      ],
      correctAnswer: "b",
      explanation:
        "The recording never changes on its own, so it cannot see the provider's future releases. Pair it with sandbox verification or a consumer-driven contract.",
    },
    {
      id: "contract-tolerant",
      type: "single-choice",
      prompt:
        "The provider adds a new field your service doesn't use. Which reader policy keeps working without a change?",
      options: [
        { id: "a", text: "A strict reader with extra=\"forbid\"" },
        { id: "b", text: "A tolerant reader that ignores unknown fields and validates the fields it uses" },
        { id: "c", text: "Neither; any change requires a new model" },
      ],
      correctAnswer: "b",
      explanation:
        "Be tolerant of additions and strict about what you use. A tolerant reader still rejects a renamed field it depends on.",
    },
    {
      id: "contract-coercion",
      type: "single-choice",
      prompt:
        "A Pydantic model declares `kp_index: float` in the default lax mode. The provider starts sending `\"kp_index\": \"4.3\"`. What happens?",
      options: [
        { id: "a", text: "It is accepted as 4.3, so the type change goes unnoticed" },
        { id: "b", text: "ValidationError, because a string is not a float" },
        { id: "c", text: "kp_index is set to None" },
      ],
      correctAnswer: "a",
      explanation:
        "Lax mode converts numeric strings. Field(strict=True) makes the change visible as a float_type error.",
    },
    {
      id: "contract-breaking",
      type: "multiple-choice",
      prompt: "Which provider changes break a tolerant consumer that reads timestamp, kp_index and speed_km_s?",
      options: [
        { id: "a", text: "Adding a new field bz_nt" },
        { id: "b", text: "Renaming kp_index to kp" },
        { id: "c", text: "Sending speed_km_s in metres per second under the same name" },
        { id: "d", text: "Removing a source field the consumer never reads" },
      ],
      correctAnswers: ["b", "c"],
      explanation:
        "Removing or renaming a used field breaks it, and so does changing its unit, even though the shape stays the same. Additions and changes to unused fields are safe.",
    },
    {
      id: "contract-provider-verification",
      type: "single-choice",
      prompt: "In consumer-driven contract testing with Pact, who runs the consumer's contract against the real provider code?",
      options: [
        { id: "a", text: "The consumer, in production" },
        { id: "b", text: "The provider, in its own CI before it releases" },
        { id: "c", text: "Nobody; the contract file is documentation only" },
      ],
      correctAnswer: "b",
      explanation:
        "Provider verification replays every consumer's expectations in the provider's build, so a break fails there before it ships.",
    },
    {
      id: "autospec",
      type: "single-choice",
      prompt:
        "Code calls gateway.charge(\"acct-123\") but the real method needs an amount. With patch.object(..., autospec=True), the test:",
      options: [
        { id: "a", text: "Passes, because the mock accepts any call" },
        { id: "b", text: "Fails with TypeError, as production would" },
        { id: "c", text: "Calls the real gateway" },
      ],
      correctAnswer: "b",
      explanation:
        "autospec copies the real signature onto the mock, so a call the real method would reject fails in the test too. It checks the call's shape, not its types or meaning.",
    },
    {
      id: "patch-where",
      type: "single-choice",
      prompt:
        "service.py does from external_api import fetch_data. Which patch target makes get_observations() use the mock?",
      options: [
        { id: "a", text: "patch(\"external_api.fetch_data\")" },
        { id: "b", text: "patch(\"service.fetch_data\")" },
        { id: "c", text: "Either; they refer to the same function" },
      ],
      correctAnswer: "b",
      explanation:
        "The import created a separate name in service. Patch the name where the code under test looks it up.",
    },
  ],
});
