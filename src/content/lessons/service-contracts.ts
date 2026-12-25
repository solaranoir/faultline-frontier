import { LessonSchema } from "../../schemas/lesson";

/** Issue 338: the contract testing section of Correct at the Boundary, corrected and expanded. */
export const serviceContractsLesson = LessonSchema.parse({
  id: "lesson-service-contracts",
  slug: "service-contracts",
  title: "Terms of the Treaty: Service Contracts and Compatibility",
  summary:
    "The solar data provider renamed kp_index to kp, and the forecast desk's contract test stayed green while production broke, because it checked a response recorded in September. Decide how strictly to read what a provider sends, tell additive changes from breaking ones, and pick the verification that actually sees the provider's next release.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-service-contracts",
  estimatedMinutes: 57,
  learningObjectives: [
    "Describe a service contract as fields, types, units, meaning and error behavior, not only a schema",
    "Validate provider responses at the boundary, and choose strict or tolerant reader policies and explicit coercion rules",
    "Classify schema changes as additive or breaking, including semantic and unit changes that keep the same shape",
    "Distinguish runtime validation, recorded fixture tests, sandbox verification, consumer-driven contracts and end-to-end tests by what each can detect",
    "Write parametrized compatibility tests with complete fixtures, and explain provider verification and Pact conceptually",
    "Use autospec, patch targets and side_effect so mocks reject calls the real dependency would reject, fail the way it fails, and replace only the dependency, and know when a fake or an integration test proves more",
  ],
  prerequisites: ["A Badge Without a Bloodline"],
  content: [
    {
      type: "text",
      content:
        "Every morning the forecast desk pulls space-weather readings from an outside solar data provider. On Tuesday the provider shipped a release that renamed kp_index to kp. The desk's backend started failing on every reading. Its test suite was green the whole time, including a test named test_provider_matches_our_contract. That test validated a provider response recorded in September against the desk's model. The recording still said kp_index, and it always would. The test checked the desk's model against the desk's own memory of the provider, not against the provider.",
    },
    {
      type: "text",
      content:
        "1. What a contract is. A contract between services is everything each side relies on the other to do. The schema is part of it: field names, types, which fields are required. So are the units (is speed in km/s or m/s?), the meaning (kp_index is the planetary K index, on a scale of 0 to 9), the error responses and status codes, and the rules for changing any of it. Independently deployed services can only change safely if both sides agree on what may change without notice, and on how breaking changes are announced. Most production incidents at service boundaries come from a part of the contract nobody wrote down.",
    },
    {
      type: "text",
      content:
        "2. Validate at the boundary. Validate a provider's response where it enters your system, before any of it reaches business logic or storage. A Pydantic model states what your code relies on and rejects anything else with a precise error, so a provider change fails loudly at the boundary instead of storing a reading with a missing value. Runtime validation runs in production, on real traffic, so it always sees the provider's current behavior. But it reports problems only after the provider has shipped them, when users are already affected. It is a safety net, not an early warning.",
    },
    {
      type: "text",
      content:
        "3. Strict and tolerant readers. How should your model treat fields it does not know? A strict reader (extra=\"forbid\" in Pydantic) rejects them, so any change the provider makes, even adding a field, breaks you. A tolerant reader (extra=\"ignore\", Pydantic's default) ignores unknown fields, so the provider can add fields freely. Be tolerant of additions and strict about what you use: ignore fields you don't read, and validate every field you do read exactly. A tolerant reader still catches the rename, because the field it needs is missing.",
    },
    {
      type: "code",
      language: "python",
      code: `from datetime import datetime

from pydantic import BaseModel, ConfigDict, ValidationError


class StrictReader(BaseModel):
    model_config = ConfigDict(extra="forbid")
    timestamp: datetime
    kp_index: float


class TolerantReader(BaseModel):
    model_config = ConfigDict(extra="ignore")   # Pydantic's default
    timestamp: datetime
    kp_index: float


grown = '{"timestamp": "2026-10-19T12:00:00Z", "kp_index": 4.3, "source": "DSCOVR"}'
renamed = '{"timestamp": "2026-10-19T12:00:00Z", "kp": 4.3}'

for reader in (StrictReader, TolerantReader):
    for name, payload in (("grown", grown), ("renamed", renamed)):
        try:
            reader.model_validate_json(payload)
            print(f"{reader.__name__:14} {name:8} accepted")
        except ValidationError as error:
            problem = error.errors()[0]
            print(f"{reader.__name__:14} {name:8} rejected: {problem['type']} {problem['loc']}")`,
      explanation:
        "Executable with Pydantic v2. The strict reader rejects both payloads: the added source field (extra_forbidden) and the rename (missing kp_index). The tolerant reader accepts the added field and still rejects the rename. A strict reader is reasonable for requests your own service receives, where you want to reject typos; for a provider you don't control, it turns every harmless addition into an outage.",
    },
    {
      type: "text",
      content:
        "4. Coercion, meaning and units. By default Pydantic validates in lax mode, converting values where it reasonably can. For a provider contract, some of those conversions hide real changes. The string \"4.3\" becomes the float 4.3, true becomes 1.0, and a Unix timestamp in seconds becomes a datetime. A time with no UTC offset is accepted as a naive datetime. Decide coercion explicitly for each field you use. Field(strict=True) refuses conversions, AwareDatetime requires an offset, and ge and le encode the semantic range. Strict mode is applied to the parsed JSON, so validate the raw response with model_validate_json: strict datetime fields accept ISO 8601 strings from JSON, but not from Python strings. Put units in field names, such as speed_km_s. A unit that lives only in documentation will eventually change without anyone noticing.",
    },
    {
      type: "code",
      language: "python",
      code: `from datetime import datetime

from pydantic import AwareDatetime, BaseModel, Field, ValidationError


class LaxReading(BaseModel):
    timestamp: datetime
    kp_index: float


class SolarReading(BaseModel):
    timestamp: AwareDatetime = Field(strict=True)            # ISO 8601 with an offset
    kp_index: float = Field(strict=True, ge=0, le=9)         # planetary K index
    speed_km_s: float | None = Field(default=None, strict=True, ge=0)


payload = '{"timestamp": 1792000000, "kp_index": "4.3", "speed_km_s": true}'
print(LaxReading.model_validate_json(payload))   # accepted, every field converted

try:
    SolarReading.model_validate_json(payload)
except ValidationError as error:
    for problem in error.errors():
        print(problem["loc"][0], problem["type"])`,
      explanation:
        "Executable with Pydantic v2. The lax model accepts a payload in which every field changed type. The explicit model reports all three: timestamp datetime_type, kp_index float_type, speed_km_s float_type. Strict float fields still accept a JSON integer such as 4, because that loses nothing.",
    },
    {
      type: "text",
      content:
        "5. Additive and breaking changes. From a tolerant consumer's point of view, some response changes are additive: a new field, a new optional field, or a field the consumer never reads changing or disappearing. Others are breaking. A field the consumer uses can be removed or renamed. Its type can change (a number becomes a string). It can go from always present to sometimes missing. Its unit or meaning can change while the shape stays the same: speed moves from km/s to m/s, or kp switches to a 0 to 90 scale. Semantic changes are the most dangerous, because no schema check notices them. Requests have the mirror-image rules: a new required request field breaks every existing client, while a new optional one does not. A provider can only ship breaking changes safely by versioning (a new endpoint or version header), running old and new side by side, and retiring the old one after consumers move.",
    },
    {
      type: "text",
      content:
        "6. What each kind of test can see. Five techniques verify a contract, and they detect different things. Runtime validation runs in production and sees the provider's real, current behavior, but only after a change ships. A recorded fixture test validates a response saved earlier against your model. It is fast and deterministic, and it catches changes to your own model: if you rename a field in your code, it fails. It cannot detect a future provider change, because the fixture never changes on its own. This is the test the forecast desk had. Sandbox verification calls the provider's test environment in CI, so it sees a provider change once it reaches the sandbox, if the sandbox runs the same release as production. A consumer-driven contract test lets the provider run your expectations against its own code before it releases, which is the only one of these that can stop the provider from shipping the break. An end-to-end test runs both systems together. It is the most realistic and the slowest and most fragile, so keep end-to-end tests few.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "A recorded fixture is a snapshot of the past. Refresh fixtures from the sandbox on a schedule, and pair them with a check that does see the provider's next release: sandbox verification or a consumer-driven contract.",
    },
    {
      type: "text",
      content:
        "7. Compatibility tests with complete fixtures. Write down the cases your reader must handle and the outcome for each, then run them as one parametrized test. Each fixture is a complete response body, so the test reads like a specification of your policy. Include the changes you expect to be harmless and the ones that must be rejected. The last test below records a known gap instead of hiding it: a provider that renames speed_km_s to speed_m_s passes validation, because the tolerant reader ignores the new field and speed is optional.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest
from pydantic import ValidationError

from contracts import SolarReading   # the explicit model from section 4

CURRENT = '{"timestamp": "2026-10-19T12:00:00Z", "kp_index": 4.3, "speed_km_s": 420}'

COMPATIBILITY = [
    # (case, provider payload, field we expect to reject, or None)
    ("current", CURRENT, None),
    ("added field", '{"timestamp": "2026-10-19T12:00:00Z", "kp_index": 4.3, "bz_nt": -3.1}', None),
    ("optional field absent", '{"timestamp": "2026-10-19T12:00:00Z", "kp_index": 4.3}', None),
    ("renamed field", '{"timestamp": "2026-10-19T12:00:00Z", "kp": 4.3}', "kp_index"),
    ("number as string", '{"timestamp": "2026-10-19T12:00:00Z", "kp_index": "4.3"}', "kp_index"),
    ("out of range", '{"timestamp": "2026-10-19T12:00:00Z", "kp_index": 12}', "kp_index"),
    ("no UTC offset", '{"timestamp": "2026-10-19T12:00:00", "kp_index": 4.3}', "timestamp"),
]


@pytest.mark.parametrize(("case", "payload", "rejected"), COMPATIBILITY, ids=[c[0] for c in COMPATIBILITY])
def test_compatibility(case, payload, rejected):
    if rejected is None:
        SolarReading.model_validate_json(payload)
    else:
        with pytest.raises(ValidationError) as caught:
            SolarReading.model_validate_json(payload)
        assert {problem["loc"][0] for problem in caught.value.errors()} == {rejected}


def test_a_renamed_unit_passes_silently():
    # The provider now sends speed_m_s. The tolerant reader ignores it, and
    # the optional speed_km_s is simply missing: valid, and wrong.
    reading = SolarReading.model_validate_json(
        '{"timestamp": "2026-10-19T12:00:00Z", "kp_index": 4.3, "speed_m_s": 420000}'
    )
    assert reading.speed_km_s is None`,
      explanation:
        "Executable with pytest and Pydantic v2, with section 4's SolarReading saved as contracts.py. Every case runs and reports separately. The last test documents a limit of schema validation: if a missing speed matters, make the field required, or have the provider verify a contract that names it.",
    },
    {
      type: "text",
      content:
        "8. Provider verification and Pact. In consumer-driven contract testing, each consumer publishes what it needs from the provider: example requests and the parts of each response it relies on. With Pact, the consumer's tests run against a mock provider that records those interactions into a contract file. The provider's CI then replays every consumer's contract against the real provider code, and fails the provider's build before release if any consumer would break. A broker shares contracts between teams and records which versions are compatible, so a team can check whether it is safe to deploy. This course doesn't require any of that infrastructure. The idea is what matters: the provider learns about a break before shipping it, instead of the consumer learning about it afterwards.",
    },
    {
      type: "code",
      language: "json",
      code: `{
  "consumer": { "name": "forecast-desk" },
  "provider": { "name": "solar-data-api" },
  "interactions": [
    {
      "description": "the latest reading",
      "request": { "method": "GET", "path": "/readings/latest" },
      "response": {
        "status": 200,
        "body": { "timestamp": "2026-10-19T12:00:00Z", "kp_index": 4.3 },
        "matchingRules": { "$.body.kp_index": { "match": "type" } }
      }
    }
  ]
}`,
      explanation:
        "Illustrative, simplified from the Pact file format. The contract lists only what the forecast desk reads, so the provider can add fields freely. Renaming kp_index fails the provider's own build.",
    },
    {
      type: "text",
      content:
        "9. The Mock That Lied. Mocks are contracts too, and a careless one claims a contract that does not exist. PaymentGateway.charge takes an account and an amount in cents. A refactor of checkout drops the amount, and a test that patches the gateway with a plain mock still passes, because a plain mock accepts any call: the first time anyone hears of the bug is production's TypeError. Python offers three levels of strictness. spec=SomeClass restricts which attribute names exist, and turns async methods into AsyncMocks, but does not check call arguments. spec_set also refuses assignment to names the class does not have. autospec (in patch, or create_autospec) copies each method's signature, so a call the real method would reject raises TypeError, and an async method must be awaited: assert_awaited_once_with checks that it was. Three limits remain. Patching a method on the class with autospec includes self in the recorded call. Attributes created in __init__, such as api_key, are not on the class, so a class-based spec does not know them. And autospec checks the shape of a call, not its types or meaning: it accepts 'five dollars' or a negative amount without complaint. Give mocks realistic return values (a Receipt, not another mock), patch the name where the code under test looks it up (checkout.PaymentGateway, not gateway.PaymentGateway), and keep the contract tests from the earlier sections for what mocks cannot know.",
    },
    {
      type: "code",
      language: "python",
      code: `# gateway.py
from dataclasses import dataclass


@dataclass(frozen=True)
class Receipt:
    charge_id: str
    amount_cents: int


class PaymentGateway:
    def __init__(self, api_key: str):
        self.api_key = api_key           # set in __init__: not visible on the class

    async def charge(self, account_id: str, amount_cents: int) -> Receipt:
        raise RuntimeError("would call the real payment provider")


# checkout.py
from gateway import PaymentGateway  # checkout looks it up here


async def checkout(account_id: str, amount_cents: int) -> str:
    gateway = PaymentGateway(api_key="live-key")
    receipt = await gateway.charge(account_id, amount_cents)
    return receipt.charge_id


async def checkout_after_refactor(account_id: str, amount_cents: int) -> str:
    gateway = PaymentGateway(api_key="live-key")
    receipt = await gateway.charge(account_id)        # the amount was dropped
    return receipt.charge_id`,
      explanation:
        "Two small modules. checkout() calls the gateway correctly; checkout_after_refactor() is the deliberately defective version that drops the amount. checkout imports PaymentGateway into its own namespace, which is why the tests patch checkout.PaymentGateway.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio
from unittest.mock import AsyncMock, MagicMock, create_autospec, patch

import pytest

import checkout
from gateway import PaymentGateway, Receipt


def test_a_plain_mock_passes_the_broken_refactor():
    with patch("checkout.PaymentGateway") as gateway_class:   # patched where checkout looks it up
        gateway_class.return_value.charge = AsyncMock(return_value=Receipt("ch-1", 500))
        assert asyncio.run(checkout.checkout_after_refactor("acct-1", 500)) == "ch-1"   # the lie


def test_autospec_rejects_the_call_the_real_method_would_reject():
    with patch("checkout.PaymentGateway", autospec=True) as gateway_class:
        gateway_class.return_value.charge.return_value = Receipt("ch-1", 500)
        with pytest.raises(TypeError, match="amount_cents"):
            asyncio.run(checkout.checkout_after_refactor("acct-1", 500))


def test_autospec_checks_the_call_and_the_await():
    with patch("checkout.PaymentGateway", autospec=True) as gateway_class:
        charge = gateway_class.return_value.charge
        charge.return_value = Receipt("ch-1", 500)            # a realistic return value
        assert asyncio.run(checkout.checkout("acct-1", 500)) == "ch-1"
        gateway_class.assert_called_once_with(api_key="live-key")
        charge.assert_awaited_once_with("acct-1", 500)        # awaited, not just called


def test_patching_the_method_on_the_class_includes_self():
    with patch.object(PaymentGateway, "charge", autospec=True) as charge:
        charge.return_value = Receipt("ch-1", 500)
        gateway = PaymentGateway(api_key="test")
        asyncio.run(gateway.charge("acct-1", 500))
        charge.assert_awaited_once_with(gateway, "acct-1", 500)   # unbound: self comes first


def test_spec_and_spec_set_check_names_not_calls():
    loose = MagicMock(spec=PaymentGateway)
    asyncio.run(loose.charge("acct-1"))       # an AsyncMock, but the wrong arguments pass
    with pytest.raises(AttributeError):
        loose.refund                          # but unknown attributes fail
    loose.status = "anything"                 # and assigning new attributes is allowed
    strict = MagicMock(spec_set=PaymentGateway)
    with pytest.raises(AttributeError):
        strict.status = "anything"            # spec_set refuses that too


def test_attributes_set_in_init_are_invisible_to_a_class_spec():
    mock = create_autospec(PaymentGateway, instance=True)
    with pytest.raises(AttributeError):
        mock.api_key                          # only an attribute of instances, not of the class


def test_annotations_and_meaning_are_not_checked():
    with patch.object(PaymentGateway, "charge", autospec=True) as charge:
        charge.return_value = Receipt("ch-1", 500)
        asyncio.run(PaymentGateway("test").charge("acct-1", "five dollars"))   # wrong type: accepted
        asyncio.run(PaymentGateway("test").charge("acct-1", -500))             # a refund by accident: accepted
        assert charge.await_count == 2`,
      explanation:
        "The first test is the negative control: with a plain mock, the broken refactor passes. With autospec, the same scenario fails with the TypeError production would raise. The remaining tests pin down what each tool checks: autospec checks arguments and awaiting; patching on the class records self; spec and spec_set check names, not calls; attributes set in __init__ are invisible to a class spec; and neither checks types or business meaning, which is the job of the contract tests above.",
    },
    {
      type: "text",
      content:
        "10. Patching without lying. Section 9 made mocks honest about call shapes. The next mistakes are about where a patch lands and what it proves. A patch replaces one name in one namespace, so the target depends on how the code under test imported the dependency. from weather_api import fetch_kp_sync copies a reference into the importing module: patch alerts_from_import.fetch_kp_sync, because patching weather_api.fetch_kp_sync leaves that copy pointing at the real function. import weather_api looks the attribute up on the module at every call: patch weather_api.fetch_kp_sync (or the same object through alerts_module_import.weather_api), and every caller that imported the module sees it.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Imports the function: this module holds its own reference to it."""

from weather_api import fetch_kp_sync


def storm_warning(station: str) -> bool:
    return fetch_kp_sync(station) >= 5.0`,
      explanation:
        "from-import: this module holds its own name for the function.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Imports the module: the function is looked up on weather_api at call time."""

import weather_api


def storm_warning(station: str) -> bool:
    return weather_api.fetch_kp_sync(station) >= 5.0`,
      explanation:
        "Module import: the function is looked up on weather_api when storm_warning runs.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Patch the name the code under test looks up, which depends on how it imported."""

from unittest import mock

import pytest

import alerts_from_import
import alerts_module_import


def test_from_import_needs_the_importing_module_patched():
    with mock.patch("weather_api.fetch_kp_sync", return_value=7.0):
        with pytest.raises(RuntimeError):  # the patch missed: the real call ran
            alerts_from_import.storm_warning("FAIRBANKS")
    with mock.patch("alerts_from_import.fetch_kp_sync", return_value=7.0):
        assert alerts_from_import.storm_warning("FAIRBANKS")


def test_module_import_needs_the_defining_module_patched():
    with mock.patch("alerts_module_import.weather_api.fetch_kp_sync", return_value=7.0):
        assert alerts_module_import.storm_warning("FAIRBANKS")
    with mock.patch("weather_api.fetch_kp_sync", return_value=2.0):  # same object
        assert not alerts_module_import.storm_warning("FAIRBANKS")`,
      explanation:
        "The first test proves the miss: with the defining module patched, the from-import still calls the real function, which raises because tests have no network.",
    },
    {
      type: "text",
      content:
        "Script failures with side_effect. return_value gives the same answer every time. side_effect given a list returns or raises its items in order, so [ProviderDown(), ProviderDown(), 6.3] is a transient failure that clears on the third try; side_effect given one exception raises it on every call, a persistent failure. Combine either with autospec=True, so the mock keeps the real function's signature and, for an async function, must be awaited, and assert on what was awaited: await_count and assert_awaited_with. Keep the code under test real: here latest_kp's retry policy and deadline run unpatched, and only the network call is replaced.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Business logic with a retry policy and a deadline. This stays real in tests."""

import asyncio

import weather_api


async def latest_kp(station: str, attempts: int = 3, timeout: float = 2.0) -> float | None:
    for attempt in range(1, attempts + 1):
        try:
            return await asyncio.wait_for(weather_api.fetch_kp(station), timeout)
        except weather_api.ProviderDown:
            if attempt == attempts:
                return None
        except TimeoutError:
            return None  # a slow provider is not retried: the caller's budget is spent
    return None`,
      explanation:
        "The business logic under test: retry ProviderDown up to three attempts; give up at once on a timeout, because the caller's time budget is already spent.",
    },
    {
      type: "code",
      language: "python",
      code: `"""side_effect scripts a sequence: transient failures, then success; or none at all."""

import asyncio
from unittest import mock

import pytest

import forecaster
import weather_api

TARGET = "forecaster.weather_api.fetch_kp"  # the name forecaster looks up


def test_transient_failure_is_retried():
    script = [weather_api.ProviderDown(), weather_api.ProviderDown(), 6.3]
    with mock.patch(TARGET, autospec=True, side_effect=script) as fetch:
        assert asyncio.run(forecaster.latest_kp("FAIRBANKS")) == 6.3
    assert fetch.await_count == 3
    fetch.assert_awaited_with("FAIRBANKS")


def test_persistent_failure_gives_up_after_three():
    with mock.patch(TARGET, autospec=True, side_effect=weather_api.ProviderDown()) as fetch:
        assert asyncio.run(forecaster.latest_kp("FAIRBANKS")) is None
    assert fetch.await_count == 3  # an exception instance is raised on every call


def test_autospec_rejects_a_call_the_real_function_would_reject():
    with mock.patch(TARGET, autospec=True, return_value=1.0) as fetch:
        with pytest.raises(TypeError):
            asyncio.run(fetch("FAIRBANKS", "extra"))  # fetch_kp takes one argument
    plain = mock.AsyncMock(return_value=1.0)
    assert asyncio.run(plain("FAIRBANKS", "extra")) == 1.0  # a plain mock accepts anything`,
      explanation:
        "Transient and persistent failures from one patch target. The last test shows why autospec matters for AsyncMock too: a plain AsyncMock accepts a call the real function would reject.",
    },
    {
      type: "text",
      content:
        "Exception tests are not timeout tests. A mock that raises TimeoutError checks what your code does when a timeout arrives. It doesn't check that your code enforces a timeout: it would pass even if wait_for were deleted. To test the deadline itself, replace the dependency with a fake that is actually slow, and check that the call returns within the budget.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Raising TimeoutError tests the handler. Only a slow fake tests the deadline."""

import asyncio
import time
from unittest import mock

import forecaster


def test_handler_for_a_timeout_error():
    # This checks what latest_kp does when a TimeoutError arrives. It would pass
    # even if latest_kp had no wait_for at all and the provider raised it itself.
    with mock.patch(
        "forecaster.weather_api.fetch_kp", autospec=True, side_effect=TimeoutError
    ) as fetch:
        assert asyncio.run(forecaster.latest_kp("FAIRBANKS")) is None
    assert fetch.await_count == 1  # not retried


def test_deadline_is_enforced_against_a_slow_provider():
    async def hangs(station: str) -> float:
        await asyncio.sleep(3600)  # never answers in time
        return 9.0

    with mock.patch("forecaster.weather_api.fetch_kp", new=hangs):
        start = time.monotonic()
        assert asyncio.run(forecaster.latest_kp("FAIRBANKS", timeout=0.05)) is None
        assert time.monotonic() - start < 1.0  # wait_for cancelled it`,
      explanation:
        "The first test still passes with asyncio.wait_for removed from latest_kp; the second would hang for an hour. Each test proves a different claim.",
    },
    {
      type: "text",
      content:
        "When not to patch. A patch couples the test to an import path and a call sequence. Prefer passing the dependency in (dependency injection) when you own the code: no patch target to get wrong. When the test needs state across calls, a small stateful fake that keeps the real system's rules, such as a unique key, reads better than a mock with a scripted side_effect and catches more. And when the question is whether your code and the real provider agree, no mock can answer it: that's the contract and integration tests from sections 6 to 8.",
    },
    {
      type: "code",
      language: "python",
      code: `"""When a test needs state across calls, a small fake reads better than a mock."""

import pytest


class Ledger:
    def __init__(self, store) -> None:
        self.store = store  # injected: no patching needed

    def charge(self, order_id: str, cents: int) -> str:
        existing = self.store.find(order_id)
        if existing is not None:
            return existing  # a repeated charge returns the first receipt
        return self.store.save(order_id, cents)


class FakeStore:
    def __init__(self) -> None:
        self.rows: dict[str, tuple[str, int]] = {}

    def find(self, order_id: str) -> str | None:
        row = self.rows.get(order_id)
        return row[0] if row else None

    def save(self, order_id: str, cents: int) -> str:
        if order_id in self.rows:
            raise ValueError("duplicate order")  # the real table's unique key
        receipt = f"r-{len(self.rows) + 1}"
        self.rows[order_id] = (receipt, cents)
        return receipt


def test_a_repeated_charge_is_idempotent():
    store = FakeStore()
    ledger = Ledger(store)
    assert ledger.charge("A-1", 500) == ledger.charge("A-1", 500) == "r-1"
    assert store.rows == {"A-1": ("r-1", 500)}  # assert on state, not on calls


def test_the_fake_keeps_the_real_constraint():
    store = FakeStore()
    store.save("A-1", 1)
    with pytest.raises(ValueError):
        store.save("A-1", 1)  # a bug that skips find() fails here, as it would in production`,
      explanation:
        "Ledger takes its store as a parameter. The fake keeps the real table's unique constraint, so a bug that skipped the existing-receipt check would fail here as it would in production; the test asserts on the resulting state, not on calls.",
    },
    {
      type: "text",
      content:
        "11. Debrief. A contract is fields, types, units, meaning and change rules, so write all of them down. Validate responses at the boundary, be tolerant of additions and strict about what you use, and decide coercion explicitly. A semantic or unit change keeps the same shape and slips past schema checks, so name units in fields and test the cases that matter. A recorded fixture cannot see the provider's next release. Sandbox verification sees changes that reach the sandbox, and consumer-driven contracts let the provider catch a break before shipping it. Carved in Stone turns from data crossing the boundary to the objects your own code builds from it. A mock is a contract claim as well: autospec makes it check call shapes, and contract tests check the rest. Patch the name the code under test looks up, script transient and persistent failures with side_effect, test a deadline with a slow fake rather than a raised TimeoutError, and reach for injection, fakes or integration tests when a patch would prove nothing.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A contract test is only as current as the thing it checks against. Know whether yours checks the provider, or only your memory of it.",
    },
  ],
  simulationId: "sim-service-contracts",
  quizId: "quiz-service-contracts",
  tags: ["contract-testing", "pydantic", "compatibility", "api-design", "validation"],
  published: true,
  version: 2,
});
