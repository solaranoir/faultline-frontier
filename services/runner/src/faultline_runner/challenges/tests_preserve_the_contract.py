"""Grading tests for challenge-preserve-the-contract. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import inspect

import pytest
from solution import audited, retry


class Flaky:
    """Fails with the given exceptions, in order, then returns a value."""

    def __init__(self, *errors):
        self.errors, self.calls = list(errors), []

    def __call__(self, price: float, quantity: int, *, currency: str = "USD") -> tuple:
        """Charge price times quantity."""
        self.calls.append((price, quantity, currency))
        if self.errors:
            raise self.errors.pop(0)
        return (price * quantity, currency)


def charge(price: float, quantity: int, *, currency: str = "USD") -> float:
    """Charge price times quantity."""
    return price * quantity


def test_ptc_metadata():
    for decorator in (retry(3, (ConnectionError,)), audited([])):
        f = decorator(charge)
        assert f.__name__ == "charge" and f.__doc__ == "Charge price times quantity."
        assert f.__wrapped__ is charge
        assert inspect.signature(f) == inspect.signature(charge)
    stacked = audited([])(retry(2, (OSError,))(charge))
    assert stacked.__name__ == "charge"
    assert inspect.signature(stacked) == inspect.signature(charge), "stacking keeps it too"


def test_ptc_arguments_and_result():
    log = []
    f = audited(log)(charge)
    assert f(2.5, 4) == 10.0
    assert f(2.5, quantity=2, currency="EUR") == 5.0
    assert log == [("charge", (2.5, 4), {}), ("charge", (2.5,), {"quantity": 2, "currency": "EUR"})]
    result = object()
    assert retry(1, (OSError,))(lambda: result)() is result, "the result is returned unchanged"


def test_ptc_bad_calls_still_fail():
    f = retry(3, (ConnectionError,))(charge)
    with pytest.raises(TypeError):
        f(2.5)  # missing quantity: the original rejects it
    with pytest.raises(TypeError):
        f(2.5, 4, "EUR")  # currency is keyword-only


def test_ptc_retries():
    flaky = Flaky(ConnectionError("1"), ConnectionError("2"))
    assert retry(3, (ConnectionError,))(flaky)(2.0, 3, currency="EUR") == (6.0, "EUR")
    assert flaky.calls == [(2.0, 3, "EUR")] * 3, "the same arguments on every attempt"
    flaky = Flaky(TimeoutError("t"), ConnectionError("c"))
    assert retry(3, (ConnectionError, TimeoutError))(flaky)(1.0, 1)[0] == 1.0


def test_ptc_gives_up():
    errors = [ConnectionError(str(n)) for n in range(5)]
    flaky = Flaky(*errors)
    with pytest.raises(ConnectionError) as caught:
        retry(3, (ConnectionError,))(flaky)(1.0, 1)
    assert caught.value is errors[2], "the last attempt's exception is raised"
    assert len(flaky.calls) == 3, "exactly `times` attempts"
    flaky = Flaky(ConnectionError("x"))
    with pytest.raises(ConnectionError):
        retry(1, (ConnectionError,))(flaky)(1.0, 1)
    assert len(flaky.calls) == 1, "times=1 means no retry"


def test_ptc_other_errors_not_retried():
    flaky = Flaky(ValueError("bad input"))
    with pytest.raises(ValueError):
        retry(5, (ConnectionError,))(flaky)(1.0, 1)
    assert len(flaky.calls) == 1
    flaky = Flaky(ConnectionResetError("subclass"))
    assert retry(2, (ConnectionError,))(flaky)(1.0, 2)[0] == 2.0, "subclasses count"


def test_ptc_validation():
    for bad in (0, -1, True, 2.0, "3"):
        with pytest.raises(ValueError):
            retry(bad, (OSError,))
    with pytest.raises(ValueError):
        retry(2, ())


def test_ptc_audit_copies():
    log = []
    kwargs = {"currency": "EUR"}
    f = audited(log)(charge)
    f(1.0, 2, **kwargs)
    assert log[0] == ("charge", (1.0, 2), {"currency": "EUR"})
    assert type(log[0][1]) is tuple, "args are logged as a tuple"
    with pytest.raises(TypeError):
        f(1.0)
    assert log[1] == ("charge", (1.0,), {}), "logged before the call, even if it fails"
