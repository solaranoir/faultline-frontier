import { LessonSchema } from "../../schemas/lesson";

export const gracefulDegradationLesson = LessonSchema.parse({
  id: "lesson-graceful-degradation",
  slug: "graceful-degradation",
  title: "Fail Closed or Degrade Gracefully?",
  summary:
    "Decide when a stale fallback keeps the town running and when it quietly corrupts the ledger.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 20,
  learningObjectives: [
    "Distinguish optional data from correctness-critical decisions",
    "Serve a cached fallback that is clearly labeled as stale",
    "Explain why authorization and balance checks should fail closed",
    "Test both the degraded path and the fail-closed path",
  ],
  content: [
    {
      type: "text",
      content:
        "When a dependency fails, every caller must choose: return something useful but possibly outdated, or refuse the request. Neither is universally right. The correct choice depends on what goes wrong if the answer is stale.",
    },
    {
      type: "text",
      content:
        "Frontier scenario: the forecast API is down. A radio dashboard and a payment authorization endpoint both depend on upstream data. The dashboard can show yesterday's forecast with a warning. The payment endpoint cannot approve a charge against a balance it cannot verify.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class Forecast:
    data: dict
    fetched_at: datetime
    stale: bool


def get_forecast(cache, provider) -> Forecast:
    try:
        fresh = provider.fetch()
        cache.store(fresh)
        return Forecast(fresh, datetime.now(), stale=False)
    except TimeoutError:
        cached = cache.load()
        if cached is None:
            raise
        return Forecast(cached.data, cached.fetched_at, stale=True)`,
      explanation:
        "The fallback carries its age and a stale flag so the UI can tell the user. If there is no cached value, the error propagates rather than inventing data.",
    },
    {
      type: "code",
      language: "python",
      code: `class AuthorizationUnavailable(Exception):
    pass


def authorize_payment(ledger, account_id: str, amount: int) -> bool:
    try:
        balance = ledger.fetch_balance(account_id)
    except TimeoutError as exc:
        # Fail closed: never approve against an unknown balance.
        raise AuthorizationUnavailable(account_id) from exc
    return balance >= amount`,
      explanation:
        "Fail closed means an outage produces a refusal the caller can retry, never a silent approval.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "A generic 'fallback to cache on any error' wrapper is dangerous when applied blindly. Decide degradation per operation, not per HTTP client.",
    },
    {
      type: "text",
      content:
        "Testing both paths: inject a TimeoutError into the provider and assert that the dashboard returns stale=True with the cached timestamp. Inject the same failure into the ledger and assert that authorize_payment raises instead of returning True.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Degradation must preserve the correctness requirements of the operation. If a stale answer could move money, grant access, or violate an invariant, fail closed.",
    },
  ],
  simulationId: "sim-graceful-degradation",
  quizId: "quiz-graceful-degradation",
  tags: ["degradation", "caching", "fail-closed", "reliability"],
  published: true,
});
