import { LessonSchema } from "../../schemas/lesson";

/** Recovery Is the Normal Path (issue 337): sagas, compensating transactions, uncertain outcomes, durable workflow state and recovery. */
export const sagasAndClockSkewLesson = LessonSchema.parse({
  id: "lesson-sagas-and-clock-skew-01",
  slug: "sagas-and-clock-skew",
  title: "Recovery Is the Normal Path: Sagas and Compensating Transactions",
  summary:
    "An order spans inventory, payment and shipping, each with its own database. Coordinate it as a saga: compensate definite failures, wait out uncertain ones, keep progress durable, and plan for the compensation that fails too.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-order-saga",
  estimatedMinutes: 40,
  learningObjectives: [
    "Explain why a business operation across services needs compensation instead of a shared rollback, and what a compensation does and doesn't restore.",
    "Tell a definite failure from an uncertain outcome, and respond to each without assuming a failed call means a failed operation.",
    "Keep saga progress in durable state with stable operation IDs, so recovery after a crash neither skips nor repeats a business effect.",
    "Plan for failed compensation with retries, a stuck state, reconciliation and a recovery policy.",
  ],
  prerequisites: [
    "When Everything Works Until It Doesn't",
    "The Dispatch That Never Left: Transactional Outboxes",
    "When Clocks Disagree: Wall, Monotonic, and Logical Time",
    "The Dispatch Manifest: TypedDict and Boundary Validation",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: Yesterday's outbox kept one service's database and its events consistent. Today the business operation spans several services, each with its own database, and no single transaction can protect it. A workflow is not finished when the happy path works; it is finished when you can say what happens after every meaningful failure, including failures during recovery.",
    },
    {
      type: "text",
      content:
        "1. No rollback across services. An order reserves stock in Inventory, charges the customer in Payments and creates a shipment in Shipping. Each service commits its own local transaction; there is no transaction that spans all three. If Shipping refuses the address after the charge committed, nothing can roll the charge back. A saga coordinates the steps instead: run each forward step, and when one fails definitely, run compensating actions for the steps that completed, newest first: refund, then release. Two-phase commit can make some multi-resource transactions atomic, but it needs every participant to support it and holds locks while a coordinator decides; external services such as payment providers rarely offer it.",
    },
    {
      type: "text",
      content:
        "2. Compensation is not rollback. A rollback makes it as if the change never happened. A compensation is a new business action that reaches an acceptable state: the refund restores the balance, but the charge and the refund both stay on the customer's statement, a confirmation email may already be out, and a released item may have been sold to someone else meanwhile. Design each compensation as a real operation with its own rules, and make each forward step and compensation idempotent with a stable operation ID, so a retry can't apply it twice.",
    },
    {
      type: "code",
      language: "python",
      code: `"""A compensation is a new business action, not an undo of history."""


class Payments:
    def __init__(self) -> None:
        self.ledger: list[tuple[str, str, int]] = []  # what the customer's statement shows

    def charge(self, op_id: str, cents: int) -> None:
        if not any(entry[0] == op_id for entry in self.ledger):  # idempotent by op_id
            self.ledger.append((op_id, "charge", cents))

    def refund(self, op_id: str, cents: int) -> None:
        if not any(entry[0] == op_id for entry in self.ledger):
            self.ledger.append((op_id, "refund", -cents))


def test_a_refund_leaves_both_entries_on_the_statement():
    p = Payments()
    p.charge("A:charge", 4_500)
    p.refund("A:charge:undo", 4_500)
    assert sum(c for _, _, c in p.ledger) == 0  # the balance is restored...
    assert [kind for _, kind, _ in p.ledger] == ["charge", "refund"]  # ...the history is not


def test_stable_operation_ids_make_retries_safe():
    p = Payments()
    for _ in range(3):  # a retry after every lost reply
        p.charge("A:charge", 4_500)
    assert p.ledger == [("A:charge", "charge", 4_500)]`,
      explanation:
        "The ledger is restored to a zero balance, and both entries remain. Three retries of one charge with one operation ID make one entry.",
    },
    {
      type: "text",
      content:
        "3. Definite failure or uncertain outcome. A service that answers 'declined' has told you the operation didn't happen: compensate the completed steps. A timeout, a dropped connection or a 502 tells you nothing about the operation: the charge may have gone through and only the reply was lost. Treating that as a failure and refunding could refund a charge that never happened, or compensate while the charge lands a moment later. Treat it as uncertain: record that the step is in doubt, retry with the same operation ID (the service returns the original outcome if it already applied it), or ask the service for the operation's status. Only a definite answer moves the saga forward or into compensation.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "A failed remote call is not a failed business operation. Retry with the same operation ID or query the outcome before you compensate.",
    },
    {
      type: "text",
      content:
        "4. Durable progress, stable IDs. An orchestrator that keeps the saga's progress in memory forgets everything when it crashes: after a restart it can't tell whether the charge ran. Write the saga's state to a durable store (the order's status, the steps completed, the compensations still to run), and write each step after its call returns. A crash between the call and the write repeats one call on recovery, and the stable operation ID makes that repeat harmless. Writing before the call would be worse: a crash would record a step that never ran, and recovery would skip it.",
    },
    {
      type: "code",
      language: "python",
      code: `"""Progress held in memory dies with the process; progress in a store does not."""

import json


class Crash(Exception):
    pass


def run(store: dict, order_id: str, steps: dict, crash_after: str | None = None) -> None:
    record = store.setdefault(order_id, {"completed": []})
    for name, action in steps.items():
        if name in record["completed"]:
            continue  # the store says it's done: don't call it again
        action(f"{order_id}:{name}")
        record["completed"].append(name)  # written after the call succeeds
        if name == crash_after:
            raise Crash(name)


def test_recovery_resumes_from_the_store():
    calls: list[str] = []
    steps = {name: calls.append for name in ("reserve", "charge", "ship")}
    store: dict = {}
    try:
        run(store, "A", steps, crash_after="charge")
    except Crash:
        pass
    store = json.loads(json.dumps(store))  # a restart sees only what was saved
    run(store, "A", steps)
    assert calls == ["A:reserve", "A:charge", "A:ship"]


def test_a_crash_between_call_and_record_repeats_one_call():
    # If the process dies after the service acted but before the record was
    # written, recovery calls that step again, with the same op_id. Only an
    # idempotent service makes that repeat harmless.
    applied: set[str] = set()
    calls: list[str] = []

    def charge(op_id: str) -> None:
        calls.append(op_id)
        applied.add(op_id)  # idempotent: a set

    def dies_after_acting(op_id: str) -> None:
        charge(op_id)
        raise Crash(op_id)

    store: dict = {}
    try:
        run(store, "A", {"charge": dies_after_acting})
    except Crash:
        pass
    run(store, "A", {"charge": charge})
    assert calls == ["A:charge", "A:charge"] and applied == {"A:charge"}`,
      explanation:
        "The restart reads only what survives a JSON round trip. Completed steps are skipped; the step that crashed after acting is called once more with the same ID, and the idempotent service applies it once.",
    },
    {
      type: "text",
      content:
        "5. When compensation fails too. A refund can time out or be refused like any other call. Retry it with its own stable ID, a bounded number of times. If it still fails, don't skip ahead to the next compensation and don't pretend the order is clean: mark the saga stuck, keep the list of compensations still to run, and alert. Recovery is a policy, decided in advance: retry later, reconcile (compare the saga's records with each service's records and repair the difference), or hand the order to a person. In-memory retries can't survive a restart, so every policy starts from the durable record. Wall timestamps from different services can't establish the order of these steps; the saga's own record of each step can.",
    },
    {
      type: "text",
      content:
        "25-MINUTE LAB: Recovery Is the Normal Path, a graded challenge in the Proving Grounds. Implement OrderSaga with run() and recover() over a durable store and fake services: compensate declines newest first, return 'uncertain' without compensating when a reply is lost, retry compensations and stop as 'stuck', and recover after a crash from a JSON copy of the store without repeating recorded steps. Hidden tests generate three hundred failure scripts and check the business invariants at every step: nothing ships unpaid, a compensated order leaves no effect behind, and no operation applies twice.",
    },
    {
      type: "text",
      content:
        "6. Debrief. A saga trades atomicity for explicit recovery. Compensate definite failures in reverse; treat lost replies as uncertain and resolve them with the same operation ID; keep progress in durable state written after each step; and decide in advance what happens when a compensation fails. Every forward step and compensation is idempotent, so recovery may repeat a call but never an effect.",
    },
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
  tags: ["sagas", "compensation", "idempotency", "recovery", "distributed-systems"],
  published: true,
  version: 2,
});
