import { QuizSchema } from "../../schemas/quiz";

export const yesterdaysWeatherQuiz = QuizSchema.parse({
  id: "quiz-yesterdays-weather",
  title: "Weather Station Knowledge Check",
  description: "Memoization, hashable arguments, eviction, stale state and async caching.",
  passingScore: 75,
  questions: [
    {
      id: "good-candidate",
      type: "multiple-choice",
      prompt: "Which functions are good candidates for @lru_cache?",
      options: [
        { id: "a", text: "fastest(start, end) over a trail map that never changes while the process runs" },
        { id: "b", text: "relay_is_healthy(relay), which pings the relay" },
        { id: "c", text: "parse_coordinates(text), a pure function of its string argument" },
        { id: "d", text: "latest_orders(customer_id), which queries the database" },
      ],
      correctAnswers: ["a", "c"],
      explanation:
        "Memoization is only correct for deterministic functions whose result depends only on their arguments. A health check and a database query read changing external state, so a cached result goes stale.",
      points: 10,
    },
    {
      id: "trace-hits",
      type: "single-choice",
      prompt: "A fresh cached function is called with ('a', 'b'), ('a', 'b'), ('b', 'a'), ('a', 'b'). What does cache_info() report?",
      options: [
        { id: "a", text: "hits=2, misses=2" },
        { id: "b", text: "hits=3, misses=1" },
        { id: "c", text: "hits=1, misses=3" },
      ],
      correctAnswer: "a",
      explanation: "('a', 'b') misses once and then hits twice. ('b', 'a') is a different key, so it is a miss even if the answer would be the same.",
      points: 10,
    },
    {
      id: "unhashable",
      type: "single-choice",
      prompt: "journey(stops) is decorated with @lru_cache and called as journey(['mesa', 'fort']). What happens?",
      options: [
        { id: "a", text: "It works, and the list is copied into the cache" },
        { id: "b", text: "TypeError: unhashable type: 'list'" },
        { id: "c", text: "It works but never caches" },
      ],
      correctAnswer: "b",
      explanation: "Cache keys must be hashable and lists aren't. Convert to a tuple in a wrapper and cache the helper that takes the tuple.",
      points: 10,
    },
    {
      id: "stale-diagnosis",
      type: "single-choice",
      prompt: "After a storm, the advisory page still shows 'clear'. forecast(town) is decorated with @lru_cache and calls the weather service. What is the cause?",
      options: [
        { id: "a", text: "The weather service is down" },
        { id: "b", text: "Every call is a cache hit, so the service is never asked again; lru_cache entries don't expire" },
        { id: "c", text: "The cache's maxsize is too small" },
      ],
      correctAnswer: "b",
      explanation:
        "lru_cache has no time-to-live. An entry stays until evicted or cleared, so a function that reads the outside world keeps returning its first answer. A larger maxsize would make it worse, not better.",
      points: 10,
    },
    {
      id: "process-local",
      type: "single-choice",
      prompt: "A service runs four worker processes. An admin endpoint calls fastest.cache_clear() after reloading the map. What happens?",
      options: [
        { id: "a", text: "All four workers forget their cached routes" },
        { id: "b", text: "Only the worker that handled the admin request clears its cache; the others keep stale routes" },
        { id: "c", text: "The call raises an error in a multi-process service" },
      ],
      correctAnswer: "b",
      explanation: "Each process has its own lru_cache in its own memory. Clearing it in one process doesn't touch the others, so they can disagree until each is cleared or restarted.",
      points: 10,
    },
    {
      id: "async-cache",
      type: "single-choice",
      prompt: "async def relay_status(relay) is decorated with @lru_cache. It is awaited once successfully, then called and awaited again with the same relay. What happens the second time?",
      options: [
        { id: "a", text: "It returns the cached string at once" },
        { id: "b", text: "RuntimeError: cannot reuse already awaited coroutine" },
        { id: "c", text: "It runs the function again" },
      ],
      correctAnswer: "b",
      explanation:
        "Calling an async function returns a coroutine, and lru_cache caches that object. The second caller gets the coroutine that already ran, and awaiting it again raises RuntimeError.",
      points: 10,
    },
  ],
});
