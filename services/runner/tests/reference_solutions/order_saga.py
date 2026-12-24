from typing import Any


class ServiceError(Exception):
    """A service answered with a failure, or didn't answer."""


class Declined(ServiceError):
    """A definite failure: the operation did not happen."""


class Uncertain(ServiceError):
    """No usable answer (a timeout, a dropped connection): it may have happened."""


COMPENSATION_ATTEMPTS = 3


class OrderSaga:
    def __init__(self, store: dict[str, Any], inventory: Any, payments: Any, shipping: Any) -> None:
        self.store = store
        self.steps = [
            ("reserve", inventory.reserve, inventory.release),
            ("charge", payments.charge, payments.refund),
            ("ship", shipping.create, None),
        ]

    def run(self, order_id: str) -> str:
        if order_id in self.store:
            return self.recover(order_id)
        self.store[order_id] = {"status": "running", "completed": [], "compensating": []}
        return self._forward(order_id)

    def recover(self, order_id: str) -> str:
        status = self.store[order_id]["status"]
        if status in ("running", "uncertain"):
            return self._forward(order_id)
        if status in ("compensating", "stuck"):
            return self._compensate(order_id)
        return status

    def _forward(self, order_id: str) -> str:
        record = self.store[order_id]
        record["status"] = "running"
        for name, forward, _ in self.steps:
            if name in record["completed"]:
                continue
            try:
                forward(f"{order_id}:{name}", order_id)
            except Declined:
                record["compensating"] = [
                    n
                    for n, _, undo in reversed(self.steps)
                    if undo is not None and n in record["completed"]
                ]
                record["status"] = "compensating"
                return self._compensate(order_id)
            except Uncertain:
                record["status"] = "uncertain"
                return "uncertain"
            record["completed"].append(name)
        record["status"] = "completed"
        return "completed"

    def _compensate(self, order_id: str) -> str:
        record = self.store[order_id]
        record["status"] = "compensating"
        undo_for = {name: undo for name, _, undo in self.steps}
        while record["compensating"]:
            name = record["compensating"][0]
            for attempt in range(1, COMPENSATION_ATTEMPTS + 1):
                try:
                    undo_for[name](f"{order_id}:{name}:undo", order_id)
                    break
                except ServiceError:
                    if attempt == COMPENSATION_ATTEMPTS:
                        record["status"] = "stuck"
                        return "stuck"
            record["compensating"].pop(0)
        record["status"] = "compensated"
        return "compensated"
