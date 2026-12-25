"""Check the Papers: validate query parameters from Annotated metadata, without a framework."""

import inspect
import math
import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Annotated, Any, get_args, get_origin, get_type_hints


@dataclass(frozen=True)
class Range:
    ge: float | None = None
    le: float | None = None

    def __post_init__(self):
        if self.ge is not None and self.le is not None and self.ge > self.le:
            raise ValueError("ge must not exceed le")


@dataclass(frozen=True)
class Length:
    min: int = 0
    max: int | None = None

    def __post_init__(self):
        if self.min < 0 or (self.max is not None and self.max < self.min):
            raise ValueError("need 0 <= min <= max")


@dataclass(frozen=True)
class Pattern:
    regex: str


@dataclass(frozen=True)
class Doc:
    text: str


class BoundaryError(Exception):
    def __init__(self, errors: list[dict]) -> None:
        super().__init__(f"{len(errors)} invalid parameter(s)")
        self.errors = errors


NAMES = {int: "integer", float: "number", str: "string", bool: "boolean"}
_INT = re.compile(r"[+-]?\d+")


def _split(func: Callable) -> list[tuple[str, type, tuple, Any]]:
    hints = get_type_hints(func, include_extras=True)
    found = []
    for name, parameter in inspect.signature(func).parameters.items():
        hint = hints.get(name, str)
        metadata: tuple = ()
        if get_origin(hint) is Annotated:
            hint, *rest = get_args(hint)
            metadata = tuple(rest)
        if hint not in NAMES:
            raise TypeError(f"{name}: unsupported type {hint!r}")
        found.append((name, hint, metadata, parameter.default))
    return found


def _convert(base: type, text: str):
    if base is str:
        return text, None
    if base is bool:
        if text in ("true", "false"):
            return text == "true", None
        return None, "bool_parsing"
    if base is int:
        return (int(text), None) if _INT.fullmatch(text) else (None, "int_parsing")
    try:
        value = float(text)
    except ValueError:
        return None, "float_parsing"
    return (value, None) if math.isfinite(value) else (None, "float_parsing")


def _check(value, metadata: tuple) -> list[str]:
    problems = []
    for item in metadata:
        if isinstance(item, Range):
            if item.ge is not None and value < item.ge:
                problems.append("greater_than_equal")
            if item.le is not None and value > item.le:
                problems.append("less_than_equal")
        elif isinstance(item, Length):
            if len(value) < item.min:
                problems.append("too_short")
            if item.max is not None and len(value) > item.max:
                problems.append("too_long")
        elif isinstance(item, Pattern) and not re.fullmatch(item.regex, value):
            problems.append("pattern_mismatch")
    return problems


def parse(func: Callable, raw: Mapping[str, str]) -> dict:
    """Convert and check raw text parameters; raise BoundaryError listing every problem."""
    values, errors = {}, []
    params = _split(func)
    for name, base, metadata, default in params:
        if name not in raw:
            if default is inspect.Parameter.empty:
                errors.append({"loc": name, "type": "missing", "input": None})
            else:
                values[name] = default  # defaults are trusted, not validated
            continue
        value, problem = _convert(base, raw[name])
        if problem:
            errors.append({"loc": name, "type": problem, "input": raw[name]})
            continue
        for problem in _check(value, metadata):
            errors.append({"loc": name, "type": problem, "input": raw[name]})
        values[name] = value
    known = {name for name, *_ in params}
    for extra in sorted(set(raw) - known):
        errors.append({"loc": extra, "type": "extra_forbidden", "input": raw[extra]})
    if errors:
        raise BoundaryError(errors)
    return values


def call(func: Callable, raw: Mapping[str, str]) -> dict:
    try:
        arguments = parse(func, raw)
    except BoundaryError as error:
        return {"status": 422, "body": {"detail": error.errors}}
    return {"status": 200, "body": func(**arguments)}


def describe(func: Callable) -> list[dict]:
    """An OpenAPI-style description of each parameter, from the same metadata."""
    described = []
    for name, base, metadata, default in _split(func):
        entry: dict = {
            "name": name,
            "type": NAMES[base],
            "required": default is inspect.Parameter.empty,
        }
        if default is not inspect.Parameter.empty:
            entry["default"] = default
        for item in metadata:
            if isinstance(item, Range):
                if item.ge is not None:
                    entry["minimum"] = item.ge
                if item.le is not None:
                    entry["maximum"] = item.le
            elif isinstance(item, Length):
                entry["minLength"] = item.min
                if item.max is not None:
                    entry["maxLength"] = item.max
            elif isinstance(item, Pattern):
                entry["pattern"] = item.regex
            elif isinstance(item, Doc):
                entry["description"] = item.text
        described.append(entry)
    return described
