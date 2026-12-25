"""Audit the Register: stage 3 of the replicated store (issue 334).

Scope: completed, successful operations on one read-write register, with every
timestamp from the one injected clock. Pending operations are recorded but left
out of history(); an unfinished write might or might not have taken effect, which
this checker does not model. Passing histories are evidence, not proof.
"""

from collections.abc import Callable
from typing import NamedTuple


class Op(NamedTuple):
    client: str
    kind: str  # "write" or "read"
    value: int  # the value written, or the value the read returned
    start: float  # invocation time
    end: float  # response time


def validate(history: list[Op]) -> None:
    for op in history:
        if op.kind not in ("read", "write"):
            raise ValueError(f"unknown operation kind {op.kind!r}")
        if op.start > op.end:
            raise ValueError(f"{op} responds before it was invoked")


class Recorder:
    def __init__(self, clock: Callable[[], float]) -> None:
        self.clock = clock
        self._ops: dict[int, dict] = {}
        self._busy: set[str] = set()

    def invoke(self, client: str, kind: str, value: int | None = None) -> int:
        if kind not in ("read", "write"):
            raise ValueError(f"unknown operation kind {kind!r}")
        if (kind == "write") != (value is not None):
            raise ValueError("a write carries its value; a read gets one on completion")
        if client in self._busy:
            raise ValueError(f"{client} already has an operation in flight")
        op_id = len(self._ops) + 1
        self._ops[op_id] = {
            "client": client,
            "kind": kind,
            "value": value,
            "start": self.clock(),
            "end": None,
        }
        self._busy.add(client)
        return op_id

    def complete(self, op_id: int, value: int | None = None) -> None:
        op = self._ops.get(op_id)
        if op is None or op["end"] is not None:
            raise ValueError(f"operation {op_id} is not in flight")
        if (op["kind"] == "read") != (value is not None):
            raise ValueError("a read completes with the value it returned; a write with none")
        if op["kind"] == "read":
            op["value"] = value
        op["end"] = self.clock()
        self._busy.discard(op["client"])

    def pending(self) -> list[int]:
        return [op_id for op_id, op in self._ops.items() if op["end"] is None]

    def history(self) -> list[Op]:
        return [
            Op(op["client"], op["kind"], op["value"], op["start"], op["end"])
            for op in self._ops.values()
            if op["end"] is not None
        ]


def linearization(history: list[Op], initial: int) -> list[Op] | None:
    """Return one legal order that respects real time, or None. Searches every order."""
    validate(history)
    remaining = list(history)
    order: list[Op] = []

    def search(current: int) -> bool:
        if not remaining:
            return True
        for i, op in enumerate(remaining):
            if any(other.end < op.start for other in remaining if other is not op):
                continue  # something still unplaced finished before op began
            if op.kind == "read" and op.value != current:
                continue
            remaining.pop(i)
            order.append(op)
            if search(op.value):
                return True
            order.pop()
            remaining.insert(i, op)
        return False

    return order if search(initial) else None
