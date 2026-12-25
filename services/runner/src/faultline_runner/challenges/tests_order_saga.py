"""Grading tests for challenge-order-saga. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import json

import pytest
from solution import Declined, OrderSaga, ServiceError, Uncertain


class Crash(Exception):
    """The coordinator process dies here. Not a ServiceError."""


class Service:
    """An idempotent fake: an operation ID applies at most once.

    script maps an operation ID to a list of outcomes for successive calls:
    "ok", "declined", "uncertain" (nothing happened), "lost" (it happened, but
    the reply was lost), "crash" (it happened, then the coordinator died).
    Once an operation has taken effect, every later call with its ID succeeds.
    """

    def __init__(self, name, log, script=None):
        self.name, self.log, self.script = name, log, script or {}
        self.applied = []  # operation IDs that took effect, in order
        self.calls = []

    def _do(self, op_id):
        self.calls.append(op_id)
        if op_id in self.applied:
            return  # already applied: the original outcome, success, is replayed
        outcomes = self.script.get(op_id, [])
        outcome = outcomes.pop(0) if outcomes else "ok"
        if outcome == "declined":
            raise Declined(op_id)
        if outcome == "uncertain":
            raise Uncertain(op_id)
        if op_id not in self.applied:
            self.applied.append(op_id)
            self.log.append(op_id)
        if outcome == "lost":
            raise Uncertain(op_id)
        if outcome == "crash":
            raise Crash(op_id)

    reserve = release = charge = refund = create = lambda self, op_id, order_id: self._do(op_id)


def world(**scripts):
    log = []
    services = {n: Service(n, log, scripts.get(n)) for n in ("inventory", "payments", "shipping")}
    return services, log


def saga(store, services):
    return OrderSaga(store, services["inventory"], services["payments"], services["shipping"])


def net_effects(log, order="A"):
    log = [op for op in log if op.startswith(f"{order}:")]
    done = {op for op in log if not op.endswith(":undo")}
    undone = {op[: -len(":undo")] for op in log if op.endswith(":undo")}
    return done - undone


def check_invariants(log, status, order="A"):
    effects = net_effects(log, order)
    if f"{order}:ship" in effects:
        assert {f"{order}:reserve", f"{order}:charge"} <= effects, (
            "shipped without stock or payment"
        )
    if status == "completed":
        assert effects == {f"{order}:reserve", f"{order}:charge", f"{order}:ship"}
    if status == "compensated":
        assert effects == set(), f"compensated but still in effect: {effects}"
    assert len(log) == len(set(log)), "an operation took effect twice"


def test_os_success():
    services, log = world()
    store = {}
    assert saga(store, services).run("A") == "completed"
    assert log == ["A:reserve", "A:charge", "A:ship"]
    assert store["A"]["status"] == "completed"
    check_invariants(log, "completed")


def test_os_declined_compensates():
    for step, op, expected_log in (
        ("inventory", "A:reserve", []),
        ("payments", "A:charge", ["A:reserve", "A:reserve:undo"]),
        ("shipping", "A:ship", ["A:reserve", "A:charge", "A:charge:undo", "A:reserve:undo"]),
    ):
        services, log = world(**{step: {op: ["declined"]}})
        assert saga({}, services).run("A") == "compensated", f"{op} declined"
        assert log == expected_log, f"{op} declined: undo completed steps only, newest first"
        check_invariants(log, "compensated")


def test_os_uncertain_is_not_failure():
    services, log = world(payments={"A:charge": ["lost"]})
    store = {}
    assert saga(store, services).run("A") == "uncertain", (
        "an unanswered call didn't necessarily fail"
    )
    assert log == ["A:reserve", "A:charge"] and store["A"]["status"] == "uncertain"
    assert services["inventory"].calls == ["A:reserve"], "nothing compensated on an unknown outcome"
    assert saga(store, services).recover("A") == "completed"
    assert services["payments"].calls == ["A:charge", "A:charge"], "the same operation ID again"
    assert services["inventory"].calls == ["A:reserve"], "a recorded step is not called again"
    assert log == ["A:reserve", "A:charge", "A:ship"], "charged once"
    check_invariants(log, "completed")


def test_os_uncertain_then_declined():
    services, log = world(shipping={"A:ship": ["uncertain", "declined"]})
    store = {}
    assert saga(store, services).run("A") == "uncertain"
    assert saga(store, services).recover("A") == "compensated"
    check_invariants(log, "compensated")


def test_os_compensation_failure():
    services, log = world(
        shipping={"A:ship": ["declined"]},
        payments={"A:charge:undo": ["uncertain", "uncertain", "uncertain"]},
    )
    store = {}
    assert saga(store, services).run("A") == "stuck", "three failed refunds: a person must look"
    assert store["A"]["status"] == "stuck"
    assert "A:reserve:undo" not in log, "compensate in order; don't skip a stuck step"
    assert saga(store, services).recover("A") == "compensated"
    check_invariants(log, "compensated")


def test_os_compensation_retries():
    services, log = world(
        payments={"A:charge": ["declined"]},
        inventory={"A:reserve:undo": ["uncertain", "lost"]},
    )
    assert saga({}, services).run("A") == "compensated", "a compensation is retried up to 3 times"
    assert (
        services["inventory"].calls == ["A:reserve", "A:reserve:undo"] * 1 + ["A:reserve:undo"] * 2
    )
    check_invariants(log, "compensated")


def test_os_crash_recovery():
    owner = {"A:reserve": "inventory", "A:charge": "payments", "A:ship": "shipping"}
    steps = ["A:reserve", "A:charge", "A:ship"]
    for op in steps:
        service = owner[op]
        services, log = world(**{service: {op: ["crash"]}})
        store = {}
        with pytest.raises(Crash):
            saga(store, services).run("A")
        durable = json.loads(json.dumps(store))  # only what was written survives
        assert saga(durable, services).recover("A") == "completed", f"crash at {op}"
        for earlier in steps[: steps.index(op)]:
            assert services[owner[earlier]].calls == [earlier], (
                f"{earlier} was recorded; don't repeat it"
            )
        assert services[service].calls == [op, op], "the crashed step is retried with its ID"
        check_invariants(log, "completed")


def test_os_crash_during_compensation():
    services, log = world(shipping={"A:ship": ["declined"]}, payments={"A:charge:undo": ["crash"]})
    store = {}
    with pytest.raises(Crash):
        saga(store, services).run("A")
    durable = json.loads(json.dumps(store))
    assert durable["A"]["status"] == "compensating"
    assert saga(durable, services).recover("A") == "compensated"
    check_invariants(log, "compensated")


def test_os_run_is_idempotent():
    services, log = world()
    store = {}
    s = saga(store, services)
    assert s.run("A") == "completed"
    assert s.run("A") == "completed" and s.recover("A") == "completed"
    assert sum(len(v.calls) for v in services.values()) == 3, "finished orders call nothing"
    assert saga(store, services).run("B") == "completed", "orders are independent"
    check_invariants(log, "completed", "B")


def test_os_unknown_order():
    services, _ = world()
    with pytest.raises(KeyError):
        saga({}, services).recover("missing")


def test_os_other_errors_propagate():
    class Boom(Exception):
        pass

    services, log = world()

    def broken(op_id, order_id):
        raise Boom()

    services["payments"].charge = broken
    store = {}
    with pytest.raises(Boom):
        saga(store, services).run("A")
    assert store["A"]["status"] == "running" and log == ["A:reserve"]
    assert not issubclass(Boom, ServiceError)


def test_os_randomized_recovery():
    import random

    ops = {
        "inventory": ["A:reserve", "A:reserve:undo"],
        "payments": ["A:charge", "A:charge:undo"],
        "shipping": ["A:ship"],
    }
    outcomes = ["ok", "declined", "uncertain", "lost", "crash"]
    for seed in range(300):
        rng = random.Random(9100 + seed)  # noqa: S311 (test data)
        scripts = {}
        for svc, names in ops.items():
            scripts[svc] = {}
            for op in names:
                choices = (
                    outcomes if not op.endswith(":undo") else ["ok", "uncertain", "lost", "crash"]
                )
                scripts[svc][op] = [rng.choice(choices) for _ in range(rng.randint(0, 3))]
        services, log = world(**scripts)
        store = {}
        status = None
        for attempt in range(30):
            try:
                s = saga(store, services)
                status = s.run("A") if attempt == 0 else s.recover("A")
            except Crash:
                status = None
            store = json.loads(json.dumps(store))
            if status is not None:
                check_invariants(log, status)
            if status in ("completed", "compensated"):
                break
        assert status in ("completed", "compensated"), f"seed {seed}: never settled ({status})"
