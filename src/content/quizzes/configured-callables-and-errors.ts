import { QuizSchema } from "../../schemas/quiz";

/** Issue 338: two questions moved from the Service Boundaries quiz, four added. Issue 326 adds timing-outcome. */
export const configuredCallablesAndErrorsQuiz = QuizSchema.parse({
  id: "quiz-configured-callables-and-errors",
  title: "Configured Callables and Exception Translation Knowledge Check",
  description:
    "Seven questions on functools.partial, late binding, exception chaining, narrow translation, public error responses and timing every outcome.",
  passingScore: 75,
  questions: [
    {
      id: "partial",
      type: "single-choice",
      prompt:
        "`urban = partial(signal_loss, environment_factor=1.5)`. What does `urban(14.2, 100)` call?",
      options: [
        { id: "a", text: "signal_loss(14.2, 100, environment_factor=1.5)" },
        { id: "b", text: "signal_loss(1.5, 14.2, 100)" },
        { id: "c", text: "It raises, because partial needs every argument" },
      ],
      correctAnswer: "a",
      explanation:
        "partial stores the pre-filled keyword and appends the call's arguments.",
    },
    {
      id: "partial-override",
      type: "single-choice",
      prompt:
        "Given the same `urban`, what does `urban(14.2, 100, environment_factor=2.0)` do?",
      options: [
        { id: "a", text: "Raises TypeError for a repeated argument" },
        { id: "b", text: "Calls signal_loss with environment_factor=2.0 for this call only" },
        { id: "c", text: "Permanently changes urban's factor to 2.0" },
      ],
      correctAnswer: "b",
      explanation:
        "A call-time keyword overrides a bound keyword for that call. Bound positional arguments cannot be overridden this way.",
    },
    {
      id: "late-binding",
      type: "single-choice",
      prompt:
        "Lambdas are built in a loop: `{name: (lambda d: loss(d, factor)) for name, factor in factors.items()}`. What factor does each lambda use when called later?",
      options: [
        { id: "a", text: "The factor from its own iteration" },
        { id: "b", text: "The loop's last factor, because the lambda looks the variable up when it runs" },
        { id: "c", text: "None, because the loop variable no longer exists" },
      ],
      correctAnswer: "b",
      explanation:
        "Late binding: the lambda reads factor at call time. partial(loss, factor=factor) captures the value when it is created.",
    },
    {
      id: "chaining",
      type: "multiple-choice",
      prompt:
        "`raise DataProviderError(\"Unable to retrieve\") from exc` runs inside `except ConnectionError as exc`. Which statements are true?",
      options: [
        { id: "a", text: "Callers see a DataProviderError" },
        { id: "b", text: "The ConnectionError is available as __cause__" },
        { id: "c", text: "The ConnectionError is discarded" },
        { id: "d", text: "pytest.raises(ConnectionError) would catch it" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Chaining gives callers a meaningful error and keeps the technical cause for debugging.",
    },
    {
      id: "translate-narrow",
      type: "single-choice",
      prompt:
        "A provider adapter translates failures to ProviderUnavailable. Which approach is right?",
      options: [
        { id: "a", text: "Wrap the whole function in except Exception and translate everything" },
        {
          id: "b",
          text: "Catch ConnectionError and TimeoutError around the transport call only, and let bugs and cancellations propagate",
        },
        { id: "c", text: "Catch BaseException so cancellations are translated too" },
      ],
      correctAnswer: "b",
      explanation:
        "Broad translation reports bugs as outages and can swallow cancellation. Translate only what means \"unavailable\".",
    },
    {
      id: "problem-response",
      type: "multiple-choice",
      prompt: "What belongs in the public body of a 503 response for an unavailable provider?",
      options: [
        { id: "a", text: "A stable error type such as provider-unavailable" },
        { id: "b", text: "The request ID, so support can find the logs" },
        { id: "c", text: "The ConnectionError message with the provider's internal host" },
        { id: "d", text: "The full traceback" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "Clients get the kind of failure and a reference; hosts, messages and tracebacks go to the server's logs.",
    },
    {
      id: "timing-outcome",
      type: "single-choice",
      prompt:
        "A timed() decorator records each call's duration and outcome. A task is cancelled while the call awaits a thread started with to_thread. What does a 'cancelled' record tell you?",
      options: [
        { id: "a", text: "The work in the thread stopped at that moment" },
        { id: "b", text: "The caller stopped waiting; the work in the thread may still be running" },
        { id: "c", text: "Nothing: cancelled calls should not be recorded" },
      ],
      correctAnswer: "b",
      explanation:
        "Cancellation stops the awaiting coroutine, not a thread that is already running. Record it, re-raise it, and do not assume the underlying work stopped.",
    },
  ],
});
