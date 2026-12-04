import { LessonSchema } from "../../schemas/lesson";

/** Daily Engineering Brief, Edition 6 (October 21, 2026). Issue #15. */
export const sagasAndClockSkewLesson = LessonSchema.parse({
  id: "lesson-sagas-and-clock-skew-01",
  slug: "sagas-and-clock-skew",
  title: "Recovery Is the Normal Path: Sagas, Clock Skew, and Type Safety",
  summary:
    "October 21 engineering lab: sagas with compensating actions, clock skew and causal order, property-based testing with Hypothesis, ParamSpec, TypedDict, and mock.patch.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 55,
  learningObjectives: [
    "Coordinate a multi-service workflow as a saga and test a failure at every step",
    "Explain why compensation is not the same as reversal",
    "Use time.monotonic() for durations and a logical clock, not wall time, for causal order",
    "Find edge cases with property-based tests that check invariants over generated inputs",
    "Keep decorator and dictionary contracts visible to type checkers with ParamSpec and TypedDict",
    "Patch dependencies where they are looked up, and simulate failures with side_effect and AsyncMock",
  ],
  prerequisites: [
    "When Everything Works Until It Doesn't",
    "Atomicity Has Boundaries: Isolation, Outboxes, and Replay Safety",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Yesterday's outbox kept one service's database and its events consistent. Today the business operation spans several services, each with its own database, and no single transaction can protect it. A workflow is not finished when the happy path works; it is finished when you can say what happens after every meaningful failure, including failures during recovery.",
    },

    // 1. Sagas
    {
      type: "text",
      content:
        "1. The saga pattern. A saga runs a sequence of local transactions, one per service. If a later step fails, the earlier steps are undone by compensating actions, not rollbacks. An order workflow reserves inventory, charges payment, and schedules shipment. If shipping fails, the saga refunds the payment and releases the inventory, in reverse order.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections.abc import Callable
from dataclasses import dataclass
import pytest

@dataclass
class Step:
    name: str
    action: Callable[[], None]
    compensate: Callable[[], None]

def run_saga(steps: list[Step]) -> str:
    completed: list[Step] = []
    for step in steps:
        try:
            step.action()
        except Exception:
            for done in reversed(completed):   # undo in reverse order
                done.compensate()
            return "compensated"
        completed.append(step)
    return "completed"

def order_steps(log: list[str], fail_at: str | None) -> list[Step]:
    def act(name):
        def run():
            if name == fail_at:
                raise RuntimeError(f"{name} failed")
            log.append(name)
        return run
    return [
        Step("reserve", act("reserve"), lambda: log.append("release")),
        Step("charge", act("charge"), lambda: log.append("refund")),
        Step("ship", act("ship"), lambda: log.append("cancel_shipment")),
    ]

@pytest.mark.parametrize("fail_at, expected_log, outcome", [
    (None,      ["reserve", "charge", "ship"],                "completed"),
    ("reserve", [],                                           "compensated"),
    ("charge",  ["reserve", "release"],                       "compensated"),
    ("ship",    ["reserve", "charge", "refund", "release"],   "compensated"),
])
def test_failure_at_every_step(fail_at, expected_log, outcome):
    log: list[str] = []
    assert run_saga(order_steps(log, fail_at)) == outcome
    assert log == expected_log`,
      explanation:
        "Parametrize over every failure point and assert both the terminal state and exactly which compensations ran. A step that failed never completed, so it is not compensated. This in-memory version shows the shape; a real orchestrator also persists which steps completed, so it can resume compensation after a crash.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "Compensation is not reversal. A refund does not erase the original charge; both appear on the customer's statement. Compensations must also be idempotent (a retried refund must not refund twice), and they can fail too, so the saga needs a documented terminal state such as \"compensation_failed: needs operator\".",
    },

    // 2. Clock skew
    {
      type: "text",
      content:
        "2. Clock skew. Every server has its own clock, and NTP keeps them only roughly together. Service A logs a request at 10:00:00.150; service B logs its response at 10:00:00.100. Sorted by timestamp, the response came first. Nothing was processed wrongly; the clocks simply disagree. Wall-clock timestamps say approximately when something happened. They cannot establish cause and effect across machines.",
    },
    {
      type: "code",
      language: "python",
      code: `class LamportClock:
    def __init__(self) -> None:
        self.time = 0

    def tick(self) -> int:                     # a local event, or sending a message
        self.time += 1
        return self.time

    def receive(self, remote_time: int) -> int:
        self.time = max(self.time, remote_time) + 1
        return self.time

def test_causal_order_survives_clock_skew():
    service_a, service_b = LamportClock(), LamportClock()
    a_wall_offset, b_wall_offset = +0.5, -0.5   # A runs 500 ms fast, B 500 ms slow

    request = {"wall": 36000.000 + a_wall_offset, "lamport": service_a.tick()}
    response = {"wall": 36000.020 + b_wall_offset,          # sent 20 ms later
                "lamport": service_b.receive(request["lamport"])}

    assert response["wall"] < request["wall"]          # wall clocks say "before"
    assert response["lamport"] > request["lamport"]    # causality says "after"`,
      explanation:
        "The test injects 500 ms of skew in each direction, as the brief suggests. A Lamport clock orders events by causality: anything that happened because of a message gets a larger number than the message. Version numbers and sequence IDs from a single writer serve the same purpose.",
    },
    {
      type: "code",
      language: "python",
      code: `import time
from collections.abc import Callable

class Deadline:
    def __init__(self, seconds: float, clock: Callable[[], float] = time.monotonic):
        self._clock = clock
        self._expires_at = clock() + seconds

    def expired(self) -> bool:
        return self._clock() >= self._expires_at

def test_deadline_ignores_wall_clock_jumps():
    now = [100.0]
    deadline = Deadline(2.0, clock=lambda: now[0])
    now[0] += 1.9
    assert not deadline.expired()
    now[0] += 0.1
    assert deadline.expired()`,
      explanation:
        "time.monotonic() never goes backwards, even when NTP adjusts the wall clock, so use it for elapsed time and local deadlines. Use wall-clock time (datetime.now(timezone.utc)) only to record when something happened. Injecting the clock makes the test instant and deterministic.",
    },

    // 3. Property-based testing
    {
      type: "text",
      content:
        "3. Property-based testing. An example test checks one scenario. A property-based test states a rule that must hold for all inputs, then lets a library generate hundreds of inputs looking for a counterexample. Hypothesis integrates with pytest. For a token-bucket rate limiter, the properties are: tokens never exceed capacity, tokens never go negative, and advancing time never reduces the token count.",
    },
    {
      type: "code",
      language: "python",
      code: `from hypothesis import given, strategies as st

class TokenBucket:
    def __init__(self, capacity: int, refill_per_second: float):
        self.capacity = capacity
        self.rate = refill_per_second
        self.tokens = float(capacity)

    def advance(self, seconds: float) -> None:
        self.tokens = min(self.capacity, self.tokens + seconds * self.rate)

    def try_take(self) -> bool:
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False

operations = st.lists(
    st.one_of(
        st.just(("take", 0.0)),
        st.tuples(st.just("advance"), st.floats(min_value=0, max_value=60)),
    ),
    max_size=200,
)

@given(
    capacity=st.integers(min_value=1, max_value=100),
    rate=st.floats(min_value=0.1, max_value=50),
    ops=operations,
)
def test_bucket_invariants(capacity, rate, ops):
    bucket = TokenBucket(capacity, rate)
    for op, seconds in ops:
        before = bucket.tokens
        if op == "take":
            bucket.try_take()
        else:
            bucket.advance(seconds)
            assert bucket.tokens >= before          # time never removes tokens
        assert 0 <= bucket.tokens <= capacity      # never negative, never over capacity`,
      explanation:
        "Hypothesis generates random sequences of takes and time advances, and checks the invariants after every operation. Delete the min() in advance() and it fails immediately; it then shrinks the failure to the simplest counterexample it can find, such as a single advance of one second.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Example tests ask \"does this scenario work?\" Property tests ask \"what input breaks this rule?\" Good properties are invariants (never negative), round trips (decode(encode(x)) == x), and comparisons with a simple reference implementation.",
    },

    // 4. ParamSpec
    {
      type: "text",
      content:
        "4. ParamSpec. A decorator typed as Callable[..., Any] erases the signature of whatever it wraps, so the type checker stops catching bad calls. ParamSpec captures the wrapped function's parameters and passes them through.",
    },
    {
      type: "code",
      language: "python",
      code: `from collections.abc import Callable
from functools import wraps
from typing import ParamSpec, TypeVar

P = ParamSpec("P")
R = TypeVar("R")

def logged(func: Callable[P, R]) -> Callable[P, R]:
    @wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        print(f"Calling {func.__name__}")
        return func(*args, **kwargs)
    return wrapper

@logged
def calculate_total(price: float, quantity: int) -> float:
    return price * quantity

calculate_total(9.99, 3)        # OK
calculate_total(9.99, "3")      # type checker error: "str" is not "int"`,
      explanation:
        "Testing tip: run mypy --strict in CI. With ParamSpec it reports: Argument 2 to \"calculate_total\" has incompatible type \"str\"; expected \"int\". Without it, the bad call type-checks and fails only at runtime.",
    },

    // 5. TypedDict
    {
      type: "text",
      content:
        "5. TypedDict. A TypedDict describes the keys and value types of a plain dictionary. NotRequired marks optional keys. It suits structured dictionaries passed between your own components.",
    },
    {
      type: "code",
      language: "python",
      code: `from typing import NotRequired, TypedDict

class Observation(TypedDict):
    timestamp: str
    frequency_mhz: float
    receiver: str
    signal_db: NotRequired[float]

def process_observation(spot: Observation) -> str:
    return spot["receiver"]

spot: Observation = {
    "timestamp": "2026-10-21T12:00:00Z",
    "frequency_mhz": 14.074,
    "receiver": "KK7QEA",
}                                         # OK: signal_db is optional

missing: Observation = {"timestamp": "2026-10-21T12:00:00Z", "frequency_mhz": 14.074}
# type checker error: missing key "receiver"

wrong: Observation = {"timestamp": "2026-10-21T12:00:00Z", "frequency_mhz": "fast",
                      "receiver": "KK7QEA"}
# type checker error: "str" is not "float"

assert type(wrong) is dict                # at runtime it is a plain dict: nothing checked`,
      explanation:
        "This file runs without error: TypedDict is static typing only. For untrusted JSON from an external API, validate at runtime with Pydantic (see Correct at the Boundary).",
    },

    // 6. mock.patch
    {
      type: "text",
      content:
        "6. unittest.mock.patch. Patching replaces a dependency during a test so you can control it or make it fail. The rule that trips everyone up: patch the name where the code under test looks it up. After from external_api import fetch_data, the service module has its own name fetch_data, so you patch service.fetch_data, not external_api.fetch_data.",
    },
    {
      type: "code",
      language: "python",
      code: `# external_api.py
def fetch_data():
    raise RuntimeError("real network call")

# service.py
from external_api import fetch_data      # service now has its own name "fetch_data"

def get_observations():
    try:
        return fetch_data()
    except ConnectionError:
        return []

# test_service.py
from unittest.mock import patch
from service import get_observations

def test_returns_data():
    with patch("service.fetch_data") as mock_fetch:   # where it is looked up
        mock_fetch.return_value = [{"id": 1}]
        assert get_observations() == [{"id": 1}]
        mock_fetch.assert_called_once()

def test_connection_error_returns_empty():
    with patch("service.fetch_data", side_effect=ConnectionError("down")):
        assert get_observations() == []`,
      explanation:
        "Three files in one listing. side_effect makes the mock raise, which is how you simulate an unavailable API, a database exception, or a timeout. Patching external_api.fetch_data instead would leave service.fetch_data pointing at the real function.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from unittest.mock import AsyncMock

async def latest_kp(client) -> float | None:
    try:
        reading = await client.fetch("kp")
    except TimeoutError:
        return None                          # degrade instead of failing the request
    return reading["kp_index"]

def test_timeout_degrades_to_none():
    client = AsyncMock()
    client.fetch.side_effect = TimeoutError
    assert asyncio.run(latest_kp(client)) is None
    client.fetch.assert_awaited_once_with("kp")

def test_value_passes_through():
    client = AsyncMock()
    client.fetch.return_value = {"kp_index": 4.3}
    assert asyncio.run(latest_kp(client)) == 4.3`,
      explanation:
        "AsyncMock returns awaitables, and assert_awaited_once_with checks that the coroutine was actually awaited, not just called. Mock at the dependency boundary and keep the business logic under test real.",
    },

    // Lab
    {
      type: "text",
      content:
        "10-MINUTE LAB: Test a distributed order workflow. Build a small service that (1) reserves inventory, (2) processes payment, and (3) schedules shipment, with each operation injected so tests can substitute fakes. Write three tests. Happy path: no failure, all operations succeed. Payment failure: the payment service raises, and the inventory reservation is released. Shipping failure: the shipping service raises, the payment is refunded, and the inventory is released.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass, field

@dataclass
class FakePayments:
    fail: bool = False
    charged: list[str] = field(default_factory=list)
    refunded: list[str] = field(default_factory=list)

    def charge(self, order_id: str) -> None:
        if self.fail:
            raise ConnectionError("payment provider unavailable")
        self.charged.append(order_id)

    def refund(self, order_id: str) -> None:
        if order_id in self.charged and order_id not in self.refunded:
            self.refunded.append(order_id)    # idempotent: a second refund is a no-op

class OrderWorkflow:
    def __init__(self, inventory, payments, shipping):
        self.inventory, self.payments, self.shipping = inventory, payments, shipping

    def place(self, order_id: str) -> str:
        ...  # TODO: reserve -> charge -> ship; on failure compensate in reverse

def test_happy_path(): ...
def test_payment_failure_releases_inventory(): ...
def test_shipping_failure_refunds_and_releases(): ...`,
      explanation:
        "Bonus: process the same failure twice and assert that the customer is refunded once and the inventory released once. Advanced bonus: use Hypothesis to pick the failure point (st.sampled_from([None, \"reserve\", \"charge\", \"ship\"])) and assert that place() never reports success unless all three forward operations completed.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: Why can't you simply use a database transaction across multiple microservices? A transaction gives atomicity within one transactional resource. When a workflow spans independently managed databases and external services, there is no shared transaction coordinator. Two-phase commit exists, but it adds coordination, availability, and operational costs: a stalled coordinator can leave participants holding locks. For most microservice workflows, prefer a saga with durable workflow state, idempotent operations, and explicit compensation. The key distinction is between database atomicity and business-level consistency.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: In distributed systems, recovery is part of the normal execution path. A workflow is not complete because the happy path works; it is complete when you can explain what happens after every meaningful failure, including failures during recovery itself.",
    },
  ],
  simulationId: "sim-sagas-and-clock-skew-01",
  quizId: "quiz-sagas-and-clock-skew-01",
  tags: [
    "sagas",
    "compensation",
    "clock-skew",
    "property-based-testing",
    "typing",
    "mocking",
  ],
  published: true,
  version: 1,
});
