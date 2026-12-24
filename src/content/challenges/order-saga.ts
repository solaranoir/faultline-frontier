import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Recovery Is the Normal Path: Sagas and Compensating Transactions (issue 337): a durable order saga with stable operation IDs, uncertain outcomes, compensation failure and crash recovery. */
export const orderSagaChallenge = CodingChallengeSchema.parse({
  "id": "challenge-order-saga",
  "title": "Recovery Is the Normal Path: The Order Saga",
  "description": "Coordinate reserve, charge and ship with a durable step log: compensate definite failures, wait out uncertain ones, retry compensations, and recover after a crash.",
  "difficulty": "advanced",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "from typing import Any\n\n\nclass ServiceError(Exception):\n    \"\"\"A service answered with a failure, or didn't answer.\"\"\"\n\n\nclass Declined(ServiceError):\n    \"\"\"A definite failure: the operation did not happen.\"\"\"\n\n\nclass Uncertain(ServiceError):\n    \"\"\"No usable answer (a timeout, a dropped connection): it may have happened.\"\"\"\n\n\nCOMPENSATION_ATTEMPTS = 3\n\n\nclass OrderSaga:\n    \"\"\"Reserve stock, charge payment, create a shipment; undo on a definite failure.\n\n    Services: inventory.reserve / inventory.release, payments.charge /\n    payments.refund, shipping.create (no undo: the last step). Each is called\n    as method(operation_id, order_id). Operation IDs are stable, so a retry\n    can't apply twice: f\"{order_id}:{step}\" forward and f\"{order_id}:{step}:undo\"\n    for a compensation, with step one of \"reserve\", \"charge\", \"ship\".\n\n    The store is the only memory that survives a crash: keep all progress in\n    store[order_id] as JSON-safe data (dicts, lists, strings), written as you\n    go, never in attributes of this object. A status is one of \"running\",\n    \"uncertain\", \"compensating\", \"stuck\", \"completed\", \"compensated\".\n\n    - Declined: undo the steps already completed, newest first, then\n      \"compensated\".\n    - Uncertain: stop and return \"uncertain\". Don't compensate: it may have\n      happened. recover() retries the same operation ID.\n    - A compensation that raises a ServiceError is retried, up to\n      COMPENSATION_ATTEMPTS attempts in all; after that return \"stuck\" and stop\n      (don't skip ahead to the next undo). recover() resumes from that undo.\n    - Any other exception propagates unchanged and leaves the store as it is,\n      so recover() can continue after a crash.\n    \"\"\"\n\n    def __init__(self, store: dict[str, Any], inventory: Any, payments: Any, shipping: Any) -> None:\n        pass\n\n    def run(self, order_id: str) -> str:\n        \"\"\"Start the order and return its status. If the order is already in the\n        store, behave exactly like recover(order_id).\"\"\"\n        pass\n\n    def recover(self, order_id: str) -> str:\n        \"\"\"Continue an order from the store and return its status. Finished\n        orders (\"completed\", \"compensated\") call no service. KeyError if the\n        order is unknown.\"\"\"\n        pass\n",
  "instructions": "Implement OrderSaga(store, inventory, payments, shipping) with run(order_id) and recover(order_id), both returning a status. Steps run in order: inventory.reserve, payments.charge, shipping.create, each called as method(operation_id, order_id) with stable IDs f\"{order_id}:{step}\" (step reserve, charge or ship) and f\"{order_id}:{step}:undo\" for inventory.release and payments.refund. Keep all progress in store[order_id] as JSON-safe data, written as you go: a recorded step is never called again. Declined: undo completed steps newest first, then \"compensated\". Uncertain: return \"uncertain\" without compensating; recover() retries the same operation ID. A compensation raising a ServiceError is attempted up to COMPENSATION_ATTEMPTS times in all, then the saga returns \"stuck\" without skipping ahead; recover() resumes there. Other exceptions propagate and leave the store for recover(). run on a known order behaves like recover; recover on an unknown order raises KeyError; finished orders call nothing.",
  "expectedFunction": "OrderSaga",
  "hints": [
    "Write the step into the store after the call returns, not before: a crash in between repeats one idempotent call instead of skipping a step that never happened.",
    "An Uncertain charge may have taken the money. Compensating it now could refund a charge that never happened, or miss one that did. Wait and retry the same ID.",
    "Save the list of compensations still to run, so recovery knows exactly where it stopped.",
    "Anything kept on self disappears with the process. The tests restart from a JSON copy of the store."
  ],
  "timeLimitSeconds": 15,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "success",
      "name": "Happy path",
      "description": "All three steps run once, in order, and the order completes.",
      "visibility": "public",
      "testId": "os_success",
      "points": 5
    },
    {
      "id": "declined",
      "name": "Definite failures",
      "description": "A decline at each step undoes only completed steps, newest first.",
      "visibility": "public",
      "testId": "os_declined_compensates",
      "points": 10
    },
    {
      "id": "uncertain",
      "name": "Uncertain is not failure",
      "description": "An unanswered call stops without compensating; recovery retries the same ID and charges once.",
      "visibility": "public",
      "testId": "os_uncertain_is_not_failure",
      "points": 10
    },
    {
      "id": "uncertain-declined",
      "name": "Uncertain, then declined",
      "description": "A retried step that is then declined is compensated.",
      "visibility": "public",
      "testId": "os_uncertain_then_declined",
      "points": 5
    },
    {
      "id": "stuck",
      "name": "Compensation fails",
      "description": "Three failed refunds leave the order stuck in place; recovery finishes the job.",
      "visibility": "public",
      "testId": "os_compensation_failure",
      "points": 10
    },
    {
      "id": "comp-retry",
      "name": "Compensation retries",
      "description": "A compensation is retried within its attempts.",
      "visibility": "hidden",
      "testId": "os_compensation_retries",
      "points": 5
    },
    {
      "id": "crash",
      "name": "Crash recovery",
      "description": "After a crash at each step, recovery from a JSON copy of the store finishes without repeating recorded steps.",
      "visibility": "hidden",
      "testId": "os_crash_recovery",
      "points": 15
    },
    {
      "id": "crash-compensating",
      "name": "Crash while compensating",
      "description": "A crash during a refund resumes compensation, not the forward path.",
      "visibility": "hidden",
      "testId": "os_crash_during_compensation",
      "points": 10
    },
    {
      "id": "idempotent-run",
      "name": "Repeated runs",
      "description": "Finished orders call nothing, and orders are independent.",
      "visibility": "hidden",
      "testId": "os_run_is_idempotent",
      "points": 5
    },
    {
      "id": "unknown",
      "name": "Unknown order",
      "description": "recover on an unknown order raises KeyError.",
      "visibility": "hidden",
      "testId": "os_unknown_order",
      "points": 5
    },
    {
      "id": "propagate",
      "name": "Other errors",
      "description": "A non-service exception propagates and leaves the order recoverable.",
      "visibility": "hidden",
      "testId": "os_other_errors_propagate",
      "points": 5
    },
    {
      "id": "randomized",
      "name": "Generated recovery sequences",
      "description": "300 generated failure scripts settle, and the business invariants hold at every step.",
      "visibility": "hidden",
      "testId": "os_randomized_recovery",
      "points": 15
    }
  ],
  "tags": [
    "sagas",
    "compensation",
    "idempotency",
    "recovery",
    "distributed-systems"
  ]
});
