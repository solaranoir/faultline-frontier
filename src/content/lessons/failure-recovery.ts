import { LessonSchema } from "../../schemas/lesson";

export const failureRecoveryLesson = LessonSchema.parse({
  id: "lesson-failure-recovery-01",
  slug: "distributed-systems-failure-recovery-01",
  title: "When Everything Works Until It Doesn't",
  summary: "October 16 engineering lab: concurrency, retries, duplicate delivery, and Python reliability patterns.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 55,
  codingChallengeId: "challenge-warmup-backoff",
  learningObjectives: [
    "Detect lost updates caused by concurrent requests",
    "Test bounded exponential backoff and transient failures",
    "Explain at-least-once delivery and atomic idempotency",
    "Use TaskGroup, Protocol, and lru_cache appropriately",
    "Write deterministic tests for recovery and cancellation",
  ],
  prerequisites: ["Python async/await fundamentals", "Basic pytest usage"],
  content: [
    { type: "text", content: "MISSION: Three dependencies (API, database, and broker) must be checked concurrently. Inject failures, inspect state, then implement a safe recovery coordinator. The simulation illustrates failure traces rather than executing Python." },
    { type: "callout", variant: "important", content: "Race conditions: two purchases both read inventory 10 and write 9. The correct final inventory is 8. Test concurrent requests against a real shared-state boundary and assert the final state." },
    { type: "text", content: "Retry logic: simulate HTTP 503, 503, 200. Verify three attempts, bounded delays, and permanent-failure behavior. Add jitter in production to avoid synchronized retry storms; mock sleep in tests." },
    { type: "callout", variant: "warning", content: "Message redelivery: a worker commits an update but crashes before acknowledgment. At-least-once delivery can repeat the message. Record the idempotency key and business effect in the same atomic transaction." },
    { type: "text", content: "Python concepts: TaskGroup cancels unfinished sibling tasks when a child raises an unhandled ordinary exception. Protocol supports structural interfaces without inheritance. lru_cache memoizes deterministic functions, but its cache is process-local and unsuitable for live health status." },
    { type: "code", language: "python", code: `import asyncio
from typing import Protocol

class HealthChecker(Protocol):
    async def check_health(self) -> bool: ...

async def check_with_retry(service: HealthChecker, max_attempts: int = 3) -> bool:
    # TODO: Retry transient ConnectionError with bounded backoff.
    # Return False after the final unsuccessful attempt.
    raise NotImplementedError

async def check_all(services: dict[str, HealthChecker]) -> dict[str, bool]:
    # TODO: Use asyncio.TaskGroup for concurrent checks.
    raise NotImplementedError`, explanation: "Coding lab: implement both functions, preserving cancellation and avoiding retry of unrelated programming errors." },
    { type: "code", language: "python", code: `import asyncio
import pytest
from unittest.mock import AsyncMock

@pytest.mark.asyncio
async def test_transient_failure_recovers():
    service = AsyncMock()
    service.check_health.side_effect = [ConnectionError(), ConnectionError(), True]
    assert await check_with_retry(service) is True
    assert service.check_health.await_count == 3

# Also test: three failures -> False; sibling cancellation;
# duplicate event -> one database effect; concurrent stock -> 8.`, explanation: "Testing prompt: install pytest-asyncio, patch sleep to keep tests fast, and assert actual call counts. This is starter test code, not an executable browser runner." },
    { type: "callout", variant: "tip", content: "Debrief: distinguish preventing an incorrect side effect (atomic updates/idempotency) from recovering after a failure (retry/TaskGroup). Verify both outcomes and observable failure metrics." },
  ],
  simulationId: "sim-failure-recovery-01",
  quizId: "quiz-failure-recovery-01",
  tags: ["concurrency", "retries", "idempotency", "taskgroup", "protocol", "lru-cache", "pytest"],
  published: true,
  version: 1,
});
