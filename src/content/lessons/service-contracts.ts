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
  estimatedMinutes: 35,
  learningObjectives: [
    "Describe a service contract as fields, types, units, meaning and error behavior, not only a schema",
    "Validate provider responses at the boundary, and choose strict or tolerant reader policies and explicit coercion rules",
    "Classify schema changes as additive or breaking, including semantic and unit changes that keep the same shape",
    "Distinguish runtime validation, recorded fixture tests, sandbox verification, consumer-driven contracts and end-to-end tests by what each can detect",
    "Write parametrized compatibility tests with complete fixtures, and explain provider verification and Pact conceptually",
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
        "9. Debrief. A contract is fields, types, units, meaning and change rules, so write all of them down. Validate responses at the boundary, be tolerant of additions and strict about what you use, and decide coercion explicitly. A semantic or unit change keeps the same shape and slips past schema checks, so name units in fields and test the cases that matter. A recorded fixture cannot see the provider's next release. Sandbox verification sees changes that reach the sandbox, and consumer-driven contracts let the provider catch a break before shipping it. Carved in Stone turns from data crossing the boundary to the objects your own code builds from it.",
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
  version: 1,
});
