import { QuizSchema } from "../../schemas/quiz";

/** Issue 325: one question kept (reworded) from Out of Time, five added. */
export const faultInjectionQuiz = QuizSchema.parse({
  id: "quiz-fault-injection",
  title: "Fault Injection Knowledge Check",
  description: "Six questions on fault injection, chaos engineering, experiment design and degradation.",
  passingScore: 75,
  questions: [
    {
      id: "fi-vs-chaos",
      type: "single-choice",
      prompt: "Which description of chaos engineering is accurate?",
      options: [
        { id: "a", text: "Fault injection at a larger scale" },
        { id: "b", text: "Breaking random components in production to see what happens" },
        { id: "c", text: "Controlled experiments on a running system, starting from a hypothesis about its steady state and limiting the blast radius" },
      ],
      correctAnswer: "c",
      explanation:
        "Chaos engineering is an experimental practice built on hypotheses and steady-state metrics. It uses fault injection as a tool, but it is neither just bigger fault injection nor random breakage.",
    },
    {
      id: "fault-injection-first",
      type: "single-choice",
      prompt: "Your service depends on Redis. What should come before chaos experiments in staging?",
      options: [
        { id: "a", text: "Nothing; chaos experiments are the first step" },
        { id: "b", text: "Deterministic fault-injection tests that assert degradation and recovery" },
        { id: "c", text: "Removing Redis so it cannot fail" },
      ],
      correctAnswer: "b",
      explanation: "Deterministic fault injection gives repeatable, precise assertions. Chaos experiments build on that foundation.",
    },
    {
      id: "experiment-parts",
      type: "multiple-choice",
      prompt: "Which belong in the design of a fault experiment?",
      options: [
        { id: "a", text: "A hypothesis about how the system behaves during the fault" },
        { id: "b", text: "A baseline measured with no fault injected" },
        { id: "c", text: "A check that the system returns to the baseline after the fault is removed" },
        { id: "d", text: "A random choice of which dependency to break" },
      ],
      correctAnswers: ["a", "b", "c"],
      explanation: "Hypothesis, baseline, the fault, invariants and recovery. Random selection makes results unrepeatable.",
    },
    {
      id: "deterministic",
      type: "single-choice",
      prompt: "Why script faults on a fake dependency instead of stopping a real Redis container in tests?",
      options: [
        { id: "a", text: "Containers can't be stopped from tests" },
        { id: "b", text: "The test fails the same way every run and can choose exactly which call fails and how" },
        { id: "c", text: "Fakes are always faster than real services" },
      ],
      correctAnswer: "b",
      explanation: "Repeatability is the point: a red test should mean the code changed, not that the outage happened differently.",
    },
    {
      id: "hang-policy",
      type: "single-choice",
      prompt: "The cache code catches ConnectionError and falls back to the database. Redis starts accepting connections and never answering. What happens?",
      options: [
        { id: "a", text: "The fallback handles it, because a hang raises ConnectionError" },
        { id: "b", text: "Requests wait indefinitely unless each cache call has a timeout" },
        { id: "c", text: "Python cancels the call after the default socket timeout of one second" },
      ],
      correctAnswer: "b",
      explanation: "A hang raises nothing. Only a timeout turns it into an error the degradation policy can handle.",
    },
    {
      id: "source-of-truth",
      type: "true-false",
      prompt: "When PostgreSQL, the source of truth, fails, the service should return an empty profile so the page still renders.",
      correctAnswer: false,
      explanation:
        "Optional dependencies can be bypassed; the source of truth can't. Returning invented data hides the outage and misleads users: return a controlled error instead.",
    },
  ],
});
