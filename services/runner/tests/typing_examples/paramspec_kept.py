"""ParamSpec carries the parameters through; TypeVar carries the return type."""

from collections.abc import Callable
from functools import wraps
from typing import ParamSpec, TypeVar

P = ParamSpec("P")
R = TypeVar("R")


def logged(func: Callable[P, R]) -> Callable[P, R]:
    @wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        print(f"calling {func.__name__}")
        return func(*args, **kwargs)

    return wrapper


@logged
def calculate_total(price: float, quantity: int, *, currency: str = "USD") -> float:
    return price * quantity


calculate_total(9.99, 3)
calculate_total(9.99, quantity=3, currency="EUR")
calculate_total(9.99, "3")  # mypy error: [arg-type]
calculate_total(9.99)  # mypy error: [call-arg]
calculate_total(9.99, 3, "EUR")  # mypy error: [call-arg]
calculate_total(9.99, 3, region="EU")  # mypy error: [call-arg]
total = calculate_total(9.99, 3)
total.upper()  # mypy error: [attr-defined]
