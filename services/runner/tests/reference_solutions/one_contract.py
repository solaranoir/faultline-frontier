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


def _round_trip(repo) -> bool:
    repo.put("obs-17", "kp 4.3")
    return repo.get("obs-17") == "kp 4.3"


def _missing_key(repo) -> bool:
    return repo.get("never-stored") is None


def _overwrite(repo) -> bool:
    repo.put("obs-17", "kp 4.3")
    repo.put("obs-17", "kp 5.0")
    return repo.get("obs-17") == "kp 5.0"


def _independent_keys(repo) -> bool:
    repo.put("obs-17", "kp 4.3")
    repo.put("obs-18", "kp 6.1")
    repo.put("obs-17", "kp 5.0")
    return repo.get("obs-18") == "kp 6.1" and repo.get("obs-17") == "kp 5.0"


def _empty_string(repo) -> bool:
    repo.put("obs", "")
    return repo.get("obs") == ""


def _whitespace(repo) -> bool:
    repo.put("obs", "  padded  ")
    return repo.get("obs") == "  padded  "


def _unicode(repo) -> bool:
    text = "été 日本 —"
    repo.put(text, text)
    return repo.get(text) == text


def _special_characters(repo) -> bool:
    for text in ("'; DROP TABLE kv; --", "50% _off_"):
        repo.put(text, text)
    return all(repo.get(text) == text for text in ("'; DROP TABLE kv; --", "50% _off_"))


SINGLE = {
    "round_trip": _round_trip,
    "missing_key": _missing_key,
    "overwrite": _overwrite,
    "independent_keys": _independent_keys,
    "empty_string": _empty_string,
    "whitespace": _whitespace,
    "unicode": _unicode,
    "special_characters": _special_characters,
}


def _run(check: Callable[[], bool], repos: list) -> bool:
    try:
        passed = check()
    except Exception:
        passed = False
    finally:
        for repo in repos:  # teardown even when the check failed
            try:
                repo.close()
            except Exception:
                passed = False
    return passed


def _check(name: str, factory: Callable[[], object]) -> bool:
    repos: list = []  # every repository this check creates, for teardown

    def make() -> object:
        repo = factory()
        repos.append(repo)
        return repo

    if name == "fresh_instance":

        def check() -> bool:
            make().put("obs-17", "kp 4.3")
            return make().get("obs-17") is None
    else:

        def check() -> bool:
            return SINGLE[name](make())

    return _run(check, repos)


def check_contract(factory: Callable[[], object]) -> list[str]:
    return [name for name in CHECKS if not _check(name, factory)]
