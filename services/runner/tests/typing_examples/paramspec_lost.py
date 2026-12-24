"""A decorator typed with Callable[..., Any] hides the wrapped signature."""

from collections.abc import Callable
from typing import Any


def logged(func: Callable[..., Any]) -> Callable[..., Any]:
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        print(f"calling {func.__name__}")
        return func(*args, **kwargs)

    return wrapper


@logged
def calculate_total(price: float, quantity: int) -> float:
    return price * quantity


calculate_total(9.99, "3")  # no error reported: the checker sees Callable[..., Any]
total = calculate_total(9.99, 3)
total.upper()  # no error either: the return type became Any
