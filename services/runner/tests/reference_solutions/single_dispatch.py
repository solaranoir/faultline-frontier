import math
from decimal import Decimal
from functools import singledispatch


@singledispatch
def normalize(value):
    raise TypeError(f"cannot normalize {type(value).__name__}")


@normalize.register
def _(value: str) -> str:
    return value.strip()


@normalize.register
def _(value: bool):
    raise TypeError("bool is not a reading")


@normalize.register
def _(value: int) -> float:
    return float(value)


@normalize.register
def _(value: float) -> float:
    if not math.isfinite(value):
        raise ValueError(f"reading must be finite, got {value}")
    return round(value, 2)


def _normalize_decimal(value: Decimal) -> float:
    if not value.is_finite():
        raise ValueError(f"reading must be finite, got {value}")
    return round(float(value), 2)


normalize.register(Decimal, _normalize_decimal)


@normalize.register
def _(value: None) -> None:
    return None


@normalize.register(list)
@normalize.register(tuple)
def _(value) -> list:
    return [normalize(item) for item in value]


def supported_types() -> set[type]:
    return set(normalize.registry) - {object}
