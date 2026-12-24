"""Negative controls for the issue 337 challenges.

Each deliberately flawed solution, derived from a reference by one edit, must be
rejected, and the named test must be among those that fail. If a reference
changes, the edit no longer applies and the control says so.
"""

import pytest
from test_harness import REFERENCES, run_harness

from faultline_runner.challenges import CHALLENGES
from faultline_runner.grading import grade

# (challenge module, flaw name, text in the reference, replacement, test that must fail)
FLAWS = [
    (
        "clocks_disagree",
        "receive_without_plus_one",
        "self.time = max(self.time, message_time) + 1",
        "self.time = max(self.time, message_time)",
        "cd_lamport_rules",
    ),
    (
        "clocks_disagree",
        "receive_adopts_remote",
        "self.time = max(self.time, message_time) + 1",
        "self.time = message_time + 1",
        "cd_lamport_rules",
    ),
    (
        "clocks_disagree",
        "accepts_bool",
        "if type(message_time) is not int or message_time < 1:",
        "if not isinstance(message_time, int) or message_time < 1:",
        "cd_lamport_rules",
    ),
    (
        "clocks_disagree",
        "send_not_an_event",
        "    def send(self) -> int:\n        return self.local()",
        "    def send(self) -> int:\n        return self.time",
        "cd_lamport_rules",
    ),
    (
        "clocks_disagree",
        "stamp_shares_state",
        "        self.clock[self.name] = self.clock.get(self.name, 0) + 1\n        return dict(self.clock)",  # noqa: E501
        "        self.clock[self.name] = self.clock.get(self.name, 0) + 1\n        return self.clock",  # noqa: E501
        "cd_vector_clocks",
    ),
    (
        "clocks_disagree",
        "receive_without_merge",
        "        for name, count in stamp.items():\n            self.clock[name] = max(self.clock.get(name, 0), count)\n",  # noqa: E501
        "",
        "cd_vector_clocks",
    ),
    (
        "clocks_disagree",
        "compare_never_concurrent",
        '    if ge:\n        return "after"\n    return "concurrent"',
        '    return "after"',
        "cd_compare",
    ),
    (
        "clocks_disagree",
        "compare_by_sums",
        "    names = x.keys() | y.keys()\n",
        '    names = x.keys() | y.keys()\n    sx, sy = sum(x.values()), sum(y.values())\n    if sx != sy:\n        return "before" if sx < sy else "after"\n',  # noqa: E501
        "cd_randomized_causality",
    ),
    (
        "clocks_disagree",
        "deadline_on_wall_clock",
        "        self._monotonic = monotonic\n",
        "        self._monotonic = wall\n",
        "cd_deadline_ignores_wall_jumps",
    ),
    (
        "clocks_disagree",
        "deadline_strict_boundary",
        "return self._monotonic() >= self._expires_at",
        "return self._monotonic() > self._expires_at",
        "cd_deadline_ignores_wall_jumps",
    ),
    (
        "clocks_disagree",
        "remaining_goes_negative",
        "return max(0.0, self._expires_at - self._monotonic())",
        "return self._expires_at - self._monotonic()",
        "cd_deadline_boundary",
    ),
    (
        "find_the_counterexample",
        "model_without_cap",
        "tokens = min(capacity, tokens + seconds * rate)",
        "tokens = tokens + seconds * rate",
        "fc_model",
    ),
    (
        "find_the_counterexample",
        "model_grants_at_zero",
        "            granted = tokens >= 1\n            tokens -= granted",
        "            granted = True\n            tokens -= 1",
        "fc_model",
    ),
    (
        "find_the_counterexample",
        "compares_answers_only",
        "if got != granted or bucket.tokens != tokens:",
        "if got != granted:",
        "fc_first_mismatch",
    ),
    (
        "find_the_counterexample",
        "compares_tokens_only",
        "if got != granted or bucket.tokens != tokens:",
        "if bucket.tokens != tokens:",
        "fc_first_mismatch",
    ),
    (
        "find_the_counterexample",
        "shrink_one_pass",
        "            if still_fails(candidate):\n                current = candidate\n                break\n        else:\n            return current",  # noqa: E501
        "            if still_fails(candidate):\n                return candidate\n        return current",  # noqa: E501
        "fc_shrink",
    ),
    (
        "find_the_counterexample",
        "global_random",
        "    rng = random.Random(seed)  # noqa: S311 (the seed makes every failure reproducible)",
        "    random.seed(seed)\n    rng = random",
        "fc_reproducible",
    ),
    (
        "find_the_counterexample",
        "seconds_from_one",
        '("advance", rng.randint(0, 10))',
        '("advance", rng.randint(1, 10))',
        "fc_generate_ops",
    ),
    (
        "find_the_counterexample",
        "never_empty",
        "    for _ in range(rng.randint(0, max_len)):",
        "    for _ in range(rng.randint(1, max_len)):",
        "fc_generate_ops",
    ),
    (
        "preserve_the_contract",
        "retry_without_wraps",
        "        @wraps(func)\n        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:\n            for attempt",  # noqa: E501
        "        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:\n            for attempt",
        "ptc_metadata",
    ),
    (
        "preserve_the_contract",
        "audit_without_wraps",
        "        @wraps(func)\n        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:\n            log.append",  # noqa: E501
        "        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:\n            log.append",
        "ptc_metadata",
    ),
    (
        "preserve_the_contract",
        "drops_kwargs",
        "                    return func(*args, **kwargs)",
        "                    return func(*args)",
        "ptc_retries",
    ),
    (
        "preserve_the_contract",
        "retries_everything",
        "                except on:",
        "                except Exception:",
        "ptc_other_errors_not_retried",
    ),
    (
        "preserve_the_contract",
        "one_extra_attempt",
        "            for attempt in range(1, times + 1):",
        "            for attempt in range(0, times + 1):",
        "ptc_gives_up",
    ),
    (
        "preserve_the_contract",
        "accepts_bool",
        "    if type(times) is not int or times < 1:",
        "    if not isinstance(times, int) or times < 1:",
        "ptc_validation",
    ),
    (
        "preserve_the_contract",
        "logs_after_call",
        "            log.append((func.__name__, tuple(args), dict(kwargs)))\n            return func(*args, **kwargs)",  # noqa: E501
        "            result = func(*args, **kwargs)\n            log.append((func.__name__, tuple(args), dict(kwargs)))\n            return result",  # noqa: E501
        "ptc_audit_copies",
    ),
    (
        "preserve_the_contract",
        "logs_args_as_list",
        "log.append((func.__name__, tuple(args), dict(kwargs)))",
        "log.append((func.__name__, list(args), dict(kwargs)))",
        "ptc_arguments_and_result",
    ),
    (
        "dispatch_manifest",
        "eta_defaults_to_zero",
        '        entry["eta_minutes"] = raw["eta_minutes"]\n    return entry',
        '        entry["eta_minutes"] = raw["eta_minutes"]\n    else:\n        entry["eta_minutes"] = 0\n    return entry',  # noqa: E501
        "dm_valid",
    ),
    (
        "dispatch_manifest",
        "null_eta_accepted",
        '    if "eta_minutes" in raw:\n',
        '    if raw.get("eta_minutes") is not None:\n',
        "dm_null_is_not_absent",
    ),
    (
        "dispatch_manifest",
        "bool_is_a_count",
        "    return type(value) is int and value >= 0",
        "    return isinstance(value, int) and value >= 0",
        "dm_types",
    ),
    (
        "dispatch_manifest",
        "unknown_keys_ignored",
        '            raise InvalidEntry(key, f"unknown key {key!r}")',
        "            pass",
        "dm_missing_and_unknown",
    ),
    (
        "dispatch_manifest",
        "total_zero_when_none",
        "    return sum(etas) if etas else None",
        "    return sum(etas)",
        "dm_summaries",
    ),
    (
        "dispatch_manifest",
        "total_none_when_zero",
        "    return sum(etas) if etas else None",
        "    return sum(etas) or None",
        "dm_summaries",
    ),
    (
        "dispatch_manifest",
        "blank_carrier_unassigned",
        'if e["carrier"] is None]',
        'if not e["carrier"]]',
        "dm_summaries",
    ),
    (
        "dispatch_manifest",
        "missing_key_unnamed",
        '            raise InvalidEntry(key, f"missing key {key!r}")',
        '            raise InvalidEntry(None, f"missing key {key!r}")',
        "dm_missing_and_unknown",
    ),
    (
        "order_saga",
        "uncertain_compensates",
        "            except Declined:\n",
        "            except (Declined, Uncertain):\n",
        "os_uncertain_is_not_failure",
    ),
    (
        "order_saga",
        "undo_oldest_first",
        "for n, _, undo in reversed(self.steps)",
        "for n, _, undo in self.steps",
        "os_declined_compensates",
    ),
    (
        "order_saga",
        "undo_everything",
        'if undo is not None and n in record["completed"]',
        "if undo is not None",
        "os_declined_compensates",
    ),
    (
        "order_saga",
        "one_compensation_attempt",
        "COMPENSATION_ATTEMPTS = 3",
        "COMPENSATION_ATTEMPTS = 1",
        "os_compensation_failure",
    ),
    (
        "order_saga",
        "run_restarts_known_order",
        "        if order_id in self.store:\n            return self.recover(order_id)\n",
        "",
        "os_run_is_idempotent",
    ),
    (
        "order_saga",
        "recover_restarts",
        '        if status in ("running", "uncertain"):\n            return self._forward(order_id)',  # noqa: E501
        '        if status in ("running", "uncertain"):\n            self.store[order_id]["completed"] = []\n            return self._forward(order_id)',  # noqa: E501
        "os_uncertain_is_not_failure",
    ),
]


def flawed_source(module, edits):
    source = (REFERENCES / f"{module}.py").read_text()
    for old, new in edits:
        assert source.count(old) == 1, f"{module}: the reference changed; update this control"
        source = source.replace(old, new)
    return source


def outcomes_for(tmp_path, module, source):
    challenge = CHALLENGES["challenge-" + module.replace("_", "-")]
    graded = grade(challenge, run_harness(tmp_path, challenge, source))
    return graded.verdict, {t.test_id: t.outcome for t in graded.tests}


@pytest.mark.parametrize(
    ("module", "name", "old", "new", "catcher"), FLAWS, ids=[f"{f[0]}:{f[1]}" for f in FLAWS]
)
def test_each_flaw_is_rejected_by_its_test(tmp_path, module, name, old, new, catcher):
    verdict, outcomes = outcomes_for(tmp_path, module, flawed_source(module, [(old, new)]))
    assert verdict == "rejected", name
    assert outcomes[catcher] in {"failed", "error"}, f"{name} should fail {catcher}: {outcomes}"


# Progress kept on the object instead of in the store: a restarted coordinator
# repeats steps that already completed. Idempotent services hide the damage, so
# the tests check that a recorded step is not called again.
SAGA_MEMORY_STATE = [
    ("        self.store = store\n", "        self.store = store\n        self.done = {}\n"),
    (
        '            if name in record["completed"]:\n',
        "            if name in self.done.get(order_id, []):\n",
    ),
    (
        '            record["completed"].append(name)\n        record["status"] = "completed"\n',
        '            record["completed"].append(name)\n'
        "            self.done.setdefault(order_id, []).append(name)\n"
        '        record["status"] = "completed"\n',
    ),
]


def test_saga_progress_kept_in_memory_is_rejected(tmp_path):
    source = flawed_source("order_saga", SAGA_MEMORY_STATE)
    verdict, outcomes = outcomes_for(tmp_path, "order_saga", source)
    assert verdict == "rejected"
    assert outcomes["os_crash_recovery"] == "failed", outcomes
