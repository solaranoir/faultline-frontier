from typing import Any


class ServiceError(Exception):
    """A service answered with a failure, or didn't answer."""


class Declined(ServiceError):
    """A definite failure: the operation did not happen."""


class Uncertain(ServiceError):
    """No usable answer (a timeout, a dropped connection): it may have happened."""


COMPENSATION_ATTEMPTS = 3


class OrderSaga:
    """Reserve stock, charge payment, create a shipment; undo on a definite failure.

    Services: inventory.reserve / inventory.release, payments.charge /
    payments.refund, shipping.create (no undo: the last step). Each is called
    as method(operation_id, order_id). Operation IDs are stable, so a retry
    can't apply twice: f"{order_id}:{step}" forward and f"{order_id}:{step}:undo"
    for a compensation, with step one of "reserve", "charge", "ship".

    The store is the only memory that survives a crash: keep all progress in
    store[order_id] as JSON-safe data (dicts, lists, strings), written as you
    go, never in attributes of this object. A status is one of "running",
    "uncertain", "compensating", "stuck", "completed", "compensated".

    - Declined: undo the steps already completed, newest first, then
      "compensated".
    - Uncertain: stop and return "uncertain". Don't compensate: it may have
      happened. recover() retries the same operation ID.
    - A compensation that raises a ServiceError is retried, up to
      COMPENSATION_ATTEMPTS attempts in all; after that return "stuck" and stop
      (don't skip ahead to the next undo). recover() resumes from that undo.
    - Any other exception propagates unchanged and leaves the store as it is,
      so recover() can continue after a crash.
    """

    def __init__(self, store: dict[str, Any], inventory: Any, payments: Any, shipping: Any) -> None:
        pass

    def run(self, order_id: str) -> str:
        """Start the order and return its status. If the order is already in the
        store, behave exactly like recover(order_id)."""
        pass

    def recover(self, order_id: str) -> str:
        """Continue an order from the store and return its status. Finished
        orders ("completed", "compensated") call no service. KeyError if the
        order is unknown."""
        pass
