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
    kind: str          # "write" or "read"
    value: int         # the value written, or the value the read returned
    start: float       # invocation time
    end: float         # response time


def validate(history: list[Op]) -> None:
    # TODO: ValueError for an unknown kind or an operation that ends before it starts.
    raise NotImplementedError


class Recorder:
    def __init__(self, clock: Callable[[], float]) -> None:
        self.clock = clock

    def invoke(self, client: str, kind: str, value: int | None = None) -> int:
        raise NotImplementedError

    def complete(self, op_id: int, value: int | None = None) -> None:
        raise NotImplementedError

    def pending(self) -> list[int]:
        raise NotImplementedError

    def history(self) -> list[Op]:
        raise NotImplementedError


def linearization(history: list[Op], initial: int) -> list[Op] | None:
    # TODO: one order of the operations that respects real time and the register
    # specification (each read returns the latest preceding write, or initial), or None.
    raise NotImplementedError
