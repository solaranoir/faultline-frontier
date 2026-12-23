import { QuizSchema } from "../../schemas/quiz";

export const badgeWithoutBloodlineQuiz = QuizSchema.parse({
  id: "quiz-badge-without-bloodline",
  title: "Badge Office Knowledge Check",
  description: "Coupling, Protocols, static and runtime checks, test doubles, and behavioural contracts for fakes.",
  passingScore: 75,
  questions: [
    {
      id: "coupling",
      type: "single-choice",
      prompt: "The watch calls only check_health(), but accepts checkers only if they inherit from BaseChecker. What is the cost?",
      options: [
        { id: "a", text: "Classes that already have check_health(), such as a vendor client or a test fake, are rejected unless wrapped or rewritten" },
        { id: "b", text: "check_health() runs more slowly" },
        { id: "c", text: "There is no cost, because inheritance guarantees the method is correct" },
      ],
      correctAnswer: "a",
      explanation:
        "The watch depends on an ancestor it doesn't use, so code that can't or shouldn't inherit from it needs adapters. Inheriting an abstract method doesn't make the implementation correct either.",
      points: 10,
    },
    {
      id: "protocol-fit",
      type: "single-choice",
      prompt: "HealthChecker is a Protocol with async def check_health(self) -> bool. VendorClient defines the same async method and inherits only from object. Does a type checker accept VendorClient where a HealthChecker is expected?",
      options: [
        { id: "a", text: "Yes: it has the required member with a matching signature" },
        { id: "b", text: "No: it must inherit from HealthChecker" },
        { id: "c", text: "Only if it is registered with HealthChecker.register()" },
      ],
      correctAnswer: "a",
      explanation: "Protocols are structural: matching members are enough, and no inheritance or registration is needed.",
      points: 10,
    },
    {
      id: "runtime-checkable-limit",
      type: "single-choice",
      prompt: "HealthChecker is decorated with @runtime_checkable. SyncChecker has a plain def check_health(self) -> bool. What does isinstance(SyncChecker(), HealthChecker) return?",
      options: [
        { id: "a", text: "True, because the runtime check only looks for a member with that name" },
        { id: "b", text: "False, because the method isn't async" },
        { id: "c", text: "It raises TypeError" },
      ],
      correctAnswer: "a",
      explanation:
        "Runtime-checkable protocols check that members exist, not their signatures, async-ness or return types. A static type checker would report the mismatch; awaiting the result at runtime would fail.",
      points: 10,
    },
    {
      id: "static-guarantee",
      type: "single-choice",
      prompt: "Your CI runs a type checker, and it passes. A plugin class is loaded by name from a configuration file at runtime. What has the type checker guaranteed about that plugin?",
      options: [
        { id: "a", text: "That it satisfies HealthChecker" },
        { id: "b", text: "Nothing: it never saw the class the configuration will name" },
        { id: "c", text: "That Python will check the annotation when the plugin is passed in" },
      ],
      correctAnswer: "b",
      explanation:
        "Static checking covers the code it analyzed. A class chosen at runtime is outside that, and Python doesn't enforce annotations while running, so validate at the boundary and test the plugin.",
      points: 10,
    },
    {
      id: "test-double",
      type: "single-choice",
      prompt: "Which test double best tests the watch's handling of a down dependency?",
      options: [
        { id: "a", text: "A small FakeChecker class whose async check_health() returns False, used through the HealthChecker protocol" },
        { id: "b", text: "A bare AsyncMock(), configured with mock.check_heath.return_value = False" },
        { id: "c", text: "The real broker, stopped before the test" },
      ],
      correctAnswer: "a",
      explanation:
        "The fake satisfies the protocol, so a type checker can check it, and the test controls the outcome. The bare AsyncMock accepts the typo check_heath, so the test may not test anything. A real stopped broker makes the test slow and environment-dependent.",
      points: 10,
    },
    {
      id: "fake-contract",
      type: "multiple-choice",
      prompt: "An in-memory fake and a SQLite store both satisfy the EventStore protocol. Which steps make the fake trustworthy in tests?",
      options: [
        { id: "a", text: "Run the same contract tests against the fake and the real store" },
        { id: "b", text: "Include a deliberately wrong fake and assert that the contract catches it" },
        { id: "c", text: "Rely on the type checker, since both match the protocol's signatures" },
        { id: "d", text: "Return the fake's stored dict directly, so tests run faster" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "A protocol checks shape, not behaviour: a store that saves only one field still type-checks. One contract run against every implementation, plus a fake that is wrong on purpose, shows the tests can tell the difference. Returning stored objects lets callers change history.",
      points: 10,
    },
  ],
});
