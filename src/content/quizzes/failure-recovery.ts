import { QuizSchema } from "../../schemas/quiz";

/**
 * The capstone's cumulative Knowledge Check (issue 287). Its original six
 * questions (race, jitter, idempotency, taskgroup, cache, protocol) moved,
 * rewritten, into the six lessons before it.
 */
export const failureRecoveryQuiz = QuizSchema.parse({
  id: "quiz-failure-recovery-01",
  title: "Recovery Coordinator Knowledge Check",
  description: "How retries, TaskGroup, protocols and cancellation combine, and what a green report proves.",
  passingScore: 80,
  questions: [
    {
      id: "retry-placement",
      type: "single-choice",
      prompt:
        "The broker drops two calls before answering, while the API and database answer at once. Where should the retry go so the round is fastest and healthy services aren't asked again?",
      options: [
        { id: "a", text: "Inside each concurrent task, around that one service's check" },
        { id: "b", text: "Around the whole check_all round" },
        { id: "c", text: "In the caller, by running the deploy step again" },
      ],
      correctAnswer: "a",
      explanation:
        "Retrying inside each task lets the broker retry on its own while the other answers are already in, so the round lasts as long as the slowest service's retries. Retrying the whole round re-checks healthy services and multiplies their load.",
      points: 10,
    },
    {
      id: "trace-round",
      type: "single-choice",
      prompt:
        "check_all runs with max_attempts=3. The API returns True. The database raises ConnectionError twice, then returns True. The broker always raises TimeoutError. The cache returns False. What is the report?",
      options: [
        { id: "a", text: "api True, database True, broker False, cache False" },
        { id: "b", text: "api True, database False, broker False, cache False" },
        { id: "c", text: "An ExceptionGroup containing TimeoutError" },
      ],
      correctAnswer: "a",
      explanation:
        "The database recovers on its third attempt. The broker exhausts its attempts, and check_with_retry turns that into False rather than letting TimeoutError escape. The cache's False is an answer and isn't retried.",
      points: 10,
    },
    {
      id: "bug-mid-backoff",
      type: "single-choice",
      prompt: "The database checker raises KeyError while the broker's check is waiting out a 0.2 s backoff with await sleep(...). What happens to the broker's check?",
      options: [
        { id: "a", text: "It finishes its wait, retries, and its answer is added to the report" },
        { id: "b", text: "The TaskGroup cancels it during the sleep, and the caller receives an ExceptionGroup with the KeyError" },
        { id: "c", text: "The KeyError is retried along with the broker" },
      ],
      correctAnswer: "b",
      explanation:
        "KeyError isn't retryable, so it escapes its task and the group cancels the siblings. The backoff sleep is an await point, so CancelledError arrives there at once.",
      points: 10,
    },
    {
      id: "cancel-through-retry",
      type: "single-choice",
      prompt: "Why must check_with_retry catch only ConnectionError and TimeoutError, never BaseException?",
      options: [
        { id: "a", text: "Because BaseException includes CancelledError, and a retry loop that catches it would keep checking after the coordinator was told to stop" },
        { id: "b", text: "Because catching BaseException is slower" },
        { id: "c", text: "Because TaskGroup forbids it" },
      ],
      correctAnswer: "a",
      explanation:
        "Cancellation is delivered as CancelledError, a BaseException. Swallowing it turns 'stop now' into 'try again', so shutdown and deadlines stop working.",
      points: 10,
    },
    {
      id: "round-time",
      type: "single-choice",
      prompt:
        "Each check uses max_attempts=3, base 0.1 s and cap 1 s, and calls return instantly. Three services all fail every attempt. Roughly how long do the backoff waits make the round take?",
      options: [
        { id: "a", text: "About 0.3 s, because the services back off concurrently" },
        { id: "b", text: "About 0.9 s, three services times 0.3 s" },
        { id: "c", text: "About 0.6 s" },
      ],
      correctAnswer: "a",
      explanation:
        "Each service waits 0.1 + 0.2 = 0.3 s between its three attempts, and the tasks run concurrently, so the round's worst case is one service's worst case, not the sum.",
      points: 10,
    },
    {
      id: "cached-readiness",
      type: "single-choice",
      prompt: "A teammate proposes @lru_cache on ready_for_traffic() so repeated deploy steps are faster. What do you say?",
      options: [
        { id: "a", text: "No: readiness is a live observation, so a cached answer goes stale, and on an async function lru_cache caches a coroutine that fails when awaited again" },
        { id: "b", text: "Yes, if maxsize is small" },
        { id: "c", text: "Yes, as long as cache_clear() is called once a day" },
      ],
      correctAnswer: "a",
      explanation:
        "lru_cache has no expiry and suits deterministic functions only. The coordinator exists to notice change, and the async form would raise RuntimeError on the second await.",
      points: 10,
    },
    {
      id: "green-means",
      type: "multiple-choice",
      prompt: "The coordinator reports every dependency healthy. Which problems could still be happening?",
      options: [
        { id: "a", text: "Two concurrent orders losing an update in a read-then-write handler" },
        { id: "b", text: "A redelivered message being applied twice by a non-idempotent worker" },
        { id: "c", text: "The broker refusing every connection at the moment the report was made" },
      ],
      correctAnswers: ["a", "b"],
      explanation:
        "A green report establishes availability at that moment. Lost updates are shared-state correctness and duplicate effects are message-processing correctness; neither shows up in a health check. A broker refusing every connection would have been reported unhealthy.",
      points: 10,
    },
  ],
});
