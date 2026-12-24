"""One Contract, Many Implementations: a contract checker for repositories (issue 334).

The contract: put(key, value) stores a string under a string key, replacing any
earlier value; get(key) returns exactly the string stored last, or None if the
key was never stored. Keys are independent, and so are repositories. Empty
strings, whitespace, Unicode and punctuation are ordinary data. close() releases
resources. Passing every check is evidence of equivalence, not proof.
"""
from collections.abc import Callable

CHECKS = [
    "round_trip",
    "missing_key",
    "overwrite",
    "independent_keys",
    "empty_string",
    "whitespace",
    "unicode",
    "special_characters",
    "fresh_instance",
]


def check_contract(factory: Callable[[], object]) -> list[str]:
    """Run every check in CHECKS on fresh repositories from factory(); return the
    names of the checks that failed, in CHECKS order. Close every repository."""
    raise NotImplementedError
