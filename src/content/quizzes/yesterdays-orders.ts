import { QuizSchema } from "../../schemas/quiz";

/** Yesterday's Orders: Version-Aware Caching (issue 330). */
export const yesterdaysOrdersQuiz = QuizSchema.parse({
  id: "quiz-yesterdays-orders",
  title: "Yesterday's Orders Knowledge Check",
  description:
    "Six questions on when caching is safe, mutable cached values, current-version lookups, eviction and scope, async caching, and test isolation.",
  passingScore: 75,
  questions: [
    {
      id: "cache",
      type: "single-choice",
      prompt:
        "Which is a safe use of functools.lru_cache?",
      options: [
        { id: "a", text: "get_policy(policy_version), returning a frozen value" },
        { id: "b", text: "get_account_status(account_id)" },
        { id: "c", text: "get_latest_event(entity_id)" },
      ],
      correctAnswer: "a",
      explanation:
        "A policy version's contents never change, and a frozen value can't be altered by callers. An account's status and an entity's latest event change behind the same key.",
    },
    {
      id: "versioned-mutation",
      type: "true-false",
      prompt:
        "If a cache key includes a version, the cached value is safe even if it is a dict that callers can modify.",
      correctAnswer: false,
      explanation:
        "lru_cache hands every caller the same object. A versioned key protects the lookup, not the object: return frozen values, or copies.",
    },
    {
      id: "discovery",
      type: "single-choice",
      prompt:
        "Policies are cached forever by (name, version). How should the code find which version is current?",
      options: [
        { id: "a", text: "Cache the current version forever too" },
        { id: "b", text: "Look it up every time, or cache it only briefly" },
        { id: "c", text: "Use the highest version that happens to be in the cache" },
      ],
      correctAnswer: "b",
      explanation:
        "The current version changes when a new one is published. It is small and cheap to read, so read it often; the large, immutable policy is what gets cached.",
    },
    {
      id: "scope",
      type: "multiple-choice",
      prompt:
        "Which statements about lru_cache are true?",
      options: [
        { id: "a", text: "maxsize=None never evicts, which can leak memory for ever-changing keys" },
        { id: "b", text: "Each worker process has its own cache" },
        { id: "c", text: "cache_clear() in one process clears every worker's cache" },
        { id: "d", text: "cache_info() reports hits, misses and the current size" },
      ],
      correctAnswers: ["a", "b", "d"],
      explanation:
        "The cache lives in one process's memory, so clearing it affects only that process.",
    },
    {
      id: "async",
      type: "single-choice",
      prompt:
        "What goes wrong when lru_cache decorates an async def?",
      options: [
        { id: "a", text: "Nothing; it caches the awaited result" },
        { id: "b", text: "It caches the coroutine object, and awaiting it a second time raises RuntimeError" },
        { id: "c", text: "It makes the function run in a thread" },
      ],
      correctAnswer: "b",
      explanation:
        "Calling an async function returns a coroutine, and that is what gets cached. Use single flight: share an in-flight Task per key, and cache only successful results.",
    },
    {
      id: "test-isolation",
      type: "single-choice",
      prompt:
        "A test passes alone but fails after another test that calls the same cached function. What fixes it?",
      options: [
        { id: "a", text: "Run the tests in a fixed order" },
        { id: "b", text: "A fixture that calls cache_clear() before and after each test" },
        { id: "c", text: "A larger maxsize" },
      ],
      correctAnswer: "b",
      explanation:
        "A module-level cache is global state that outlives each test. Clear it around every test, or let tests pass in their own cache.",
    },
  ],
});
