import { LessonSchema } from "../../schemas/lesson";

/** Distributed Systems & Python Daily, November 21. Issue #47. */
export const twoVersionLesson = LessonSchema.parse({
  id: "lesson-two-version-frontier-01",
  slug: "two-version-frontier",
  title: "The Two-Version Frontier: Expand and Contract, Schema Evolution, and Safe Rollbacks",
  summary:
    "During a rolling deploy, old and new versions run side by side against the same database and the same event streams. Migrate in expand-and-contract steps, evolve events so old consumers tolerate new ones, make rollbacks survivable, and prove each pairing with a compatibility matrix.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 40,
  learningObjectives: [
    "Order an expand, dual-write, backfill, switch-reads, contract migration so every running version keeps working",
    "Tell additive event changes from incompatible ones, and write consumers that tolerate unknown fields",
    "Explain why rolling back code does not roll back data or messages, and test old code against new data",
    "Accept old and new field names with Pydantic AliasChoices, and reject conflicting values",
    "Normalize each event version with functools.singledispatch and fail loudly on unknown types",
    "Express a producer and consumer compatibility matrix with parametrize and strict xfail",
  ],
  prerequisites: [
    "Rebuilding the Bridge: Expand-Contract Migrations and Rolling Deployment Compatibility",
    "Terms of the Treaty: Service Contracts and Compatibility",
    "Different Signals, Different Routes: Runtime Type Dispatch with singledispatch",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The Outpost's account service is renaming name to display_name and adding a region. The new version passed every test. Ten minutes into the rolling deploy, half the old instances are throwing errors on a column that no longer exists, the canary is rolled back, and the rollback starts failing too, on a status value only the new version knew. Today: deploying in steps that keep every version that is still running working.",
    },

    // 1. Expand and contract
    {
      type: "text",
      content:
        "1. Expand and contract. During a rolling deploy, old and new code share one database. Change the schema in steps, each safe for every version still running: add the new column (expand), deploy code that writes both and reads either, backfill old rows, deploy code that reads only the new column, and only then drop the old one (contract). Test with every version that overlaps each step.",
    },
    {
      type: "code",
      language: "python",
      code: `import sqlite3

import pytest


def app_v1_read(db, account):
    return db.execute("SELECT name FROM accounts WHERE id = ?", (account,)).fetchone()[0]


def app_v1_write(db, account, name):
    db.execute("INSERT INTO accounts (id, name) VALUES (?, ?)", (account, name))


def app_v2_read(db, account):  # prefers the new column, falls back to the old one
    row = db.execute(
        "SELECT COALESCE(display_name, name) FROM accounts WHERE id = ?", (account,)
    ).fetchone()
    return row[0]


def app_v2_write(db, account, name):  # writes both while v1 may still be running
    db.execute(
        "INSERT INTO accounts (id, name, display_name) VALUES (?, ?, ?)", (account, name, name)
    )


def app_v3_read(db, account):  # the last step before contracting: new column only
    return db.execute("SELECT display_name FROM accounts WHERE id = ?", (account,)).fetchone()[0]


def make_db():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT)")
    app_v1_write(db, "A-1", "Ada")
    return db


def test_expand_backfill_then_contract():
    db = make_db()
    db.execute("ALTER TABLE accounts ADD COLUMN display_name TEXT")  # expand
    app_v2_write(db, "A-2", "Grace")  # v2 rolls out...
    app_v1_write(db, "A-3", "Lin")  # ...while v1 still writes
    assert [app_v1_read(db, a) for a in ("A-1", "A-2", "A-3")] == ["Ada", "Grace", "Lin"]
    assert [app_v2_read(db, a) for a in ("A-1", "A-2", "A-3")] == ["Ada", "Grace", "Lin"]
    db.execute("UPDATE accounts SET display_name = name WHERE display_name IS NULL")  # backfill
    assert app_v3_read(db, "A-3") == "Lin"  # v3 reads only the new column
    # only after every v1 and v2 instance is gone:
    db.execute("ALTER TABLE accounts DROP COLUMN name")  # contract
    assert app_v3_read(db, "A-3") == "Lin"
    with pytest.raises(sqlite3.OperationalError):
        app_v2_read(db, "A-3")  # v2 still mentions the old column, so it had to go first


def test_contracting_too_early_breaks_the_old_version():
    db = make_db()
    db.execute("ALTER TABLE accounts ADD COLUMN display_name TEXT")
    db.execute("UPDATE accounts SET display_name = name")
    db.execute("ALTER TABLE accounts DROP COLUMN name")  # v1 is still deployed
    with pytest.raises(sqlite3.OperationalError, match="no such column: name"):
        app_v1_read(db, "A-1")`,
      explanation:
        "v1 and v2 work side by side after the expand. The backfill fills display_name for rows v1 wrote. v3 reads only the new column, and the drop happens after v1 and v2 are gone: in the first test, v2 itself breaks after the drop because it still mentions name. The second test drops the column while v1 is still deployed, which is the outage from the mission. Rebuilding the Bridge introduced this pattern; here the focus is which versions overlap at each step.",
    },

    // 2. Event schema evolution
    {
      type: "text",
      content:
        "2. Event schema evolution. A producer upgraded first will publish new events to consumers that have not upgraded yet, and a consumer upgraded first will replay old events. Adding an optional field is compatible if old consumers ignore unknown fields (a tolerant reader). Renaming a field, changing its type, or changing its meaning is not, and needs either a new version that consumers support before producers emit it, or a producer that waits.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

V1_EVENT = {"version": 1, "id": "A-42", "name": "Ada"}
V2_EVENT = {"version": 2, "id": "A-42", "name": "Ada", "region": "west"}  # additive change
V3_EVENT = {"version": 3, "id": 42, "name": "Ada"}  # incompatible: id became an int


def old_consumer(event):
    """Written for v1. A tolerant reader: it ignores fields it does not know."""
    if not isinstance(event.get("id"), str):
        raise TypeError("id must be a string")
    return {"account_id": event["id"], "display_name": event["name"]}


def new_consumer(event):
    if event.get("version", 1) not in (1, 2):
        raise ValueError(f"unsupported version {event.get('version')!r}")
    return {**old_consumer(event), "region": event.get("region")}


@pytest.mark.parametrize(
    "consumer, event",
    [
        pytest.param(old_consumer, V1_EVENT, id="old-consumer/v1"),
        pytest.param(old_consumer, V2_EVENT, id="old-consumer/v2: extra field ignored"),
        pytest.param(new_consumer, V1_EVENT, id="new-consumer/v1: replay"),
        pytest.param(new_consumer, V2_EVENT, id="new-consumer/v2"),
        pytest.param(
            old_consumer, V3_EVENT, id="old-consumer/v3: unsupported",
            marks=pytest.mark.xfail(raises=TypeError, strict=True),
        ),
        pytest.param(
            new_consumer, V3_EVENT, id="new-consumer/v3: unsupported",
            marks=pytest.mark.xfail(raises=ValueError, strict=True),
        ),
    ],
)
def test_compatibility_matrix(consumer, event):
    assert consumer(event)["account_id"] == "A-42"`,
      explanation:
        "Each row is a consumer and event pairing. The old consumer ignores v2's region, the new consumer replays v1, and the v3 rows are expected failures because id became an integer. strict=True makes an expected failure that starts passing into a test failure, so the matrix is updated when support changes, and raises= checks that each rejection fails for the stated reason.",
    },

    // 3. Canary rollback
    {
      type: "text",
      content:
        "3. Rolling back code does not roll back data. A canary serving 5% of traffic can write rows and publish messages in a shape the previous version has never seen. When the canary is rolled back, those rows and messages stay. Before the canary starts, test the previous version against data written by the new one.",
    },
    {
      type: "code",
      language: "python",
      code: `import json

import pytest

STATUSES_V1 = {"active", "closed"}


def strict_v1_read(row):
    status = row["status"]
    if status not in STATUSES_V1:
        raise ValueError(f"unknown status {status!r}")
    return status


def tolerant_v1_read(row):
    status = row["status"]
    return status if status in STATUSES_V1 else "unknown"  # keep going, flag it


def test_rollback_leaves_v2_data_behind():
    table, outbox = [], []
    # Canary: v2 serves 5% of traffic and introduces a new status.
    for i in range(100):
        status = "on_hold" if i % 20 == 0 else "active"
        table.append({"id": i, "status": status})
        outbox.append(json.dumps({"id": i, "status": status}))
    # Error rate rises; v2 is rolled back. The rows and messages stay.
    v2_rows = [r for r in table if r["status"] == "on_hold"]
    assert len(v2_rows) == 5 and len(outbox) == 100

    with pytest.raises(ValueError, match="on_hold"):
        [strict_v1_read(r) for r in table]  # the rollback itself causes an outage
    assert [tolerant_v1_read(r) for r in v2_rows] == ["unknown"] * 5
    assert all(tolerant_v1_read(json.loads(m)) for m in outbox)  # canary messages still process`,
      explanation:
        "Five rows and five messages carry the new on_hold status. A strict v1 reader turns the rollback into a second outage; a tolerant one maps the unknown value and keeps going. A common sequence is to ship a reader that tolerates the new value first, then the writer that produces it.",
    },

    // 4. AliasChoices
    {
      type: "text",
      content:
        "4. Pydantic v2 AliasChoices accepts more than one input name for a field, which helps during a rename. Two details matter: if a payload carries both names with different values, the first matching alias wins without complaint, and input aliases do nothing for output, which old clients may still read by the old name.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest
from pydantic import AliasChoices, BaseModel, Field, ValidationError, model_validator


class Customer(BaseModel):
    customer_id: str = Field(validation_alias=AliasChoices("customer_id", "id"))


class StrictCustomer(Customer):
    @model_validator(mode="before")
    @classmethod
    def reject_conflicting_ids(cls, data):
        if (
            isinstance(data, dict)
            and {"customer_id", "id"} <= data.keys()
            and data["customer_id"] != data["id"]
        ):
            raise ValueError("customer_id and id disagree")
        return data


class LegacyOutput(BaseModel):
    customer_id: str = Field(
        validation_alias=AliasChoices("customer_id", "id"), serialization_alias="id"
    )


def test_old_and_new_input_names():
    assert Customer.model_validate({"id": "cust-42"}).customer_id == "cust-42"
    assert Customer.model_validate({"customer_id": "cust-42"}).customer_id == "cust-42"


def test_conflicting_aliases_are_silently_resolved():
    both = {"customer_id": "cust-1", "id": "cust-2"}
    assert Customer.model_validate(both).customer_id == "cust-1"  # the first choice wins
    with pytest.raises(ValidationError, match="disagree"):
        StrictCustomer.model_validate(both)


def test_input_aliases_do_not_change_the_output():
    customer = Customer.model_validate({"id": "cust-42"})
    assert customer.model_dump() == {"customer_id": "cust-42"}  # old clients expect "id"
    legacy = LegacyOutput.model_validate({"customer_id": "cust-42"})
    assert legacy.model_dump(by_alias=True) == {"id": "cust-42"}`,
      explanation:
        "Both names validate. With conflicting values the plain model quietly takes customer_id; a before validator turns the conflict into an error. serialization_alias keeps the old output name for clients that expect it. These run with Pydantic 2 (checked with 2.14); the graded challenge uses only the standard library.",
    },

    // 5. singledispatch
    {
      type: "text",
      content:
        "5. functools.singledispatch picks an implementation by the type of the first argument. Parse each payload into a dataclass per version, then register one normalizer per type, so adding a version means adding a function rather than another branch.",
    },
    {
      type: "code",
      language: "python",
      code: `from dataclasses import dataclass
from functools import singledispatch

import pytest


@dataclass
class AccountCreatedV1:
    id: str
    name: str


@dataclass
class AccountCreatedV2:
    account_id: str
    display_name: str
    region: str | None = None


@singledispatch
def normalize(event):
    raise TypeError(f"unsupported event type: {type(event).__name__}")


@normalize.register
def _(event: AccountCreatedV1):
    return {"account_id": event.id, "display_name": event.name, "region": None}


@normalize.register
def _(event: AccountCreatedV2):
    return {"account_id": event.account_id, "display_name": event.display_name,
            "region": event.region}


def test_each_version_normalizes_to_one_shape():
    v1 = normalize(AccountCreatedV1("A-42", "Ada"))
    v2 = normalize(AccountCreatedV2("A-42", "Ada", "west"))
    assert v1.keys() == v2.keys()
    assert (v1["region"], v2["region"]) == (None, "west")


def test_unknown_types_fail_loudly():
    with pytest.raises(TypeError, match="dict"):
        normalize({"account_id": "A-42"})  # a raw payload, not a parsed event`,
      explanation:
        "Both versions produce the same three keys. The default implementation raises TypeError, so an unparsed dict or a version nobody registered fails loudly instead of being skipped. Different Signals, Different Routes used singledispatch to normalize raw field values; here it separates versions.",
    },

    // Lab
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Two-Version Frontier, a graded challenge in the Proving Grounds. Implement normalize_event(payload) for v1 and v2 account events and replay(events). Public tests: both versions and legacy events without a version; unsupported versions, including \"2\" and True; missing, empty, and wrongly typed fields; conflicting identifiers when a producer sends both old and new names; and replaying an old v1 event after v2 without erasing the region v2 recorded, since a v1 event does not know the region. A hidden test compares 400 random payloads and their replay with a reference model.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): write the stretch test from the brief. Run the old consumer against every event the new producer can emit, and either show it copes, or encode in the test that v2 must not be published until all consumers are upgraded.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: You need to rename a column and a field in an event that several services consume. How do you roll it out without downtime? Expand and contract: add the new column, deploy code that writes both and reads either, backfill, switch readers to the new column, and drop the old one only when nothing running uses it. For the event, add the new field alongside the old one, make consumers tolerate unknown fields and accept both names (rejecting conflicting values), upgrade consumers before producers stop sending the old field, and test the previous release against data the new one writes so a rollback is safe. Keep a compatibility matrix of producer and consumer versions in CI.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A deployment is not safe merely because the new version works. It is safe when the transition between versions preserves the system's contracts.",
    },
  ],
  simulationId: "sim-two-version-frontier-01",
  quizId: "quiz-two-version-frontier-01",
  codingChallengeId: "challenge-two-version",
  tags: [
    "deployment",
    "schema-evolution",
    "migrations",
    "compatibility",
    "pydantic",
    "testing",
  ],
  published: true,
  version: 1,
});
