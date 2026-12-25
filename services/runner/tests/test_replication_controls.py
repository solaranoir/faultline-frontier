"""Negative controls for the issue 334 challenges.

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
        "establish_the_quorum",
        "tuple_max",
        '        newest = max(stamped.version for stamped in found)\n        values = {stamped.value for stamped in found if stamped.version == newest}\n        if len(values) > 1:\n            raise ConflictError(f"version {newest} holds {sorted(values)}")\n        return values.pop()',  # noqa: E501
        "        return max((stamped.version, stamped.value) for stamped in found)[1]",
        "eq_versions_not_payloads",
    ),
    (
        "establish_the_quorum",
        "no_conflict_check",
        '        if len(values) > 1:\n            raise ConflictError(f"version {newest} holds {sorted(values)}")\n',  # noqa: E501
        "",
        "eq_versions_not_payloads",
    ),
    (
        "establish_the_quorum",
        "reuse_failed_version",
        "        self._issued[key] = version  # used even if the write fails: never reissue it\n",
        "",
        "eq_write_acknowledgments",
    ),
    (
        "establish_the_quorum",
        "writes_down_replicas",
        "            if replica.up:\n                replica.data[key] = Stamped(version, value)\n                acks += 1",  # noqa: E501
        "            replica.data[key] = Stamped(version, value)\n            if replica.up:\n                acks += 1",  # noqa: E501
        "eq_write_acknowledgments",
    ),
    (
        "establish_the_quorum",
        "acks_count_everyone",
        "                acks += 1\n        if acks",
        "                pass\n            acks += 1\n        if acks",
        "eq_write_acknowledgments",
    ),
    (
        "establish_the_quorum",
        "rolls_back_on_failure",
        "        if acks < self.w:\n            raise",
        "        if acks < self.w:\n            for replica in self.replicas:\n                replica.data.pop(key, None)\n            raise",  # noqa: E501
        "eq_partial_failure",
    ),
    (
        "establish_the_quorum",
        "reads_every_up_replica",
        "if replica.up][: self.r]",
        "if replica.up]",
        "eq_read_quorum_rules",
    ),
    (
        "establish_the_quorum",
        "reads_down_replicas",
        "answering = [replica for replica in self.replicas if replica.up][: self.r]",
        "answering = self.replicas[: self.r]",
        "eq_read_quorum_rules",
    ),
    (
        "establish_the_quorum",
        "no_overlap_check",
        "        if r + w <= n:\n",
        "        if r + w < n:\n",
        "eq_validation",
    ),
    (
        "establish_the_quorum",
        "bool_quorum_size",
        "if type(size) is not int or",
        "if not isinstance(size, int) or",
        "eq_validation",
    ),
    (
        "establish_the_quorum",
        "duplicate_names",
        "        if len({replica.name for replica in replicas}) != n:\n",
        "        if False:\n",
        "eq_validation",
    ),
    (
        "establish_the_quorum",
        "global_versions",
        "        version = self._issued.get(key, 0) + 1\n        self._issued[key] = version",
        "        version = sum(self._issued.values()) + 1\n        self._issued[key] = version",
        "eq_write_acknowledgments",
    ),
    (
        "establish_the_quorum",
        "missing_raises",
        "        if not found:\n            return None\n",
        "",
        "eq_read_quorum_rules",
    ),
    (
        "missing_update",
        "applies_on_arrival",
        "        buffer[lsn] = (key, value)\n        while self._applied[name] + 1 in buffer:  # apply strictly in LSN order\n            k, v = buffer.pop(self._applied[name] + 1)\n            self._data[name][k] = v\n            self._applied[name] += 1",  # noqa: E501
        "        self._data[name][key] = value\n        self._applied[name] = max(self._applied[name], lsn)",  # noqa: E501
        "me_out_of_order",
    ),
    (
        "missing_update",
        "drops_late_entries",
        "        buffer[lsn] = (key, value)\n",
        "        if lsn != self._applied[name] + 1:\n            return\n        buffer[lsn] = (key, value)\n",  # noqa: E501
        "me_out_of_order",
    ),
    (
        "missing_update",
        "shared_replica_copy",
        "        self._data: dict[str, dict[str, str]] = {name: {} for name in replica_names}",
        "        shared: dict[str, str] = {}\n        self._data: dict[str, dict[str, str]] = {name: shared for name in replica_names}",  # noqa: E501
        "me_replicas_are_independent",
    ),
    (
        "missing_update",
        "returns_stale_on_timeout",
        '                self.scheduler.run_until(deadline)\n                raise StaleReadError(f"{name} at LSN {self._applied[name]}, needed {min_lsn}")',  # noqa: E501
        "                self.scheduler.run_until(deadline)\n                return self._data[name].get(key)",  # noqa: E501
        "me_barrier_timeout",
    ),
    (
        "missing_update",
        "waits_past_deadline",
        "            if nxt is None or nxt > deadline:",
        "            if nxt is None:",
        "me_barrier_timeout",
    ),
    (
        "missing_update",
        "jumps_to_deadline",
        "            self.scheduler.run_until(nxt)\n        return",
        "            self.scheduler.run_until(deadline)\n        return",
        "me_barrier_waits_only_as_long_as_needed",
    ),
    (
        "missing_update",
        "strict_deadline",
        "            if nxt is None or nxt > deadline:",
        "            if nxt is None or nxt >= deadline:",
        "me_barrier_timeout",
    ),
    (
        "missing_update",
        "timeout_leaves_time",
        "                self.scheduler.run_until(deadline)\n                raise",
        "                raise",
        "me_barrier_timeout",
    ),
    (
        "missing_update",
        "future_lsn_waits",
        "not 0 <= min_lsn <= self.lsn:",
        "not 0 <= min_lsn:",
        "me_validation",
    ),
    (
        "missing_update",
        "bool_lsn",
        "if type(min_lsn) is not int or",
        "if not isinstance(min_lsn, int) or",
        "me_validation",
    ),
    (
        "missing_update",
        "negative_delay_commits",
        '        delays = {name: self.delay(name, self.lsn + 1) for name in self._applied}\n        if any(d < 0 for d in delays.values()):\n            raise ValueError("delays must not be negative")\n        self.lsn += 1',  # noqa: E501
        '        self.lsn += 1\n        delays = {name: self.delay(name, self.lsn) for name in self._applied}\n        if any(d < 0 for d in delays.values()):\n            raise ValueError("delays must not be negative")',  # noqa: E501
        "me_validation",
    ),
    (
        "missing_update",
        "primary_waits_too",
        "        self._primary[key] = value\n",
        "",
        "me_stale_then_applied",
    ),
    (
        "audit_the_register",
        "ignores_real_time",
        "            if any(other.end < op.start for other in remaining if other is not op):\n                continue  # something still unplaced finished before op began\n",  # noqa: E501
        "",
        "ar_stale_read_is_illegal",
    ),
    (
        "audit_the_register",
        "non_strict_precedence",
        "if any(other.end < op.start for",
        "if any(other.end <= op.start for",
        "ar_stale_read_is_illegal",
    ),
    (
        "audit_the_register",
        "reads_not_checked",
        '            if op.kind == "read" and op.value != current:\n                continue\n',
        "",
        "ar_overlapping_histories_are_legal",
    ),
    (
        "audit_the_register",
        "first_order_only",
        "            if search(op.value):\n                return True\n            order.pop()\n            remaining.insert(i, op)\n        return False",  # noqa: E501
        "            return search(op.value)\n        return False",
        "ar_overlapping_histories_are_legal",
    ),
    (
        "audit_the_register",
        "no_kind_check",
        '        if op.kind not in ("read", "write"):\n            raise ValueError(f"unknown operation kind {op.kind!r}")\n        if op.start',  # noqa: E501
        "        if op.start",
        "ar_validation",
    ),
    (
        "audit_the_register",
        "no_interval_check",
        '        if op.start > op.end:\n            raise ValueError(f"{op} responds before it was invoked")\n',  # noqa: E501
        "",
        "ar_validation",
    ),
    (
        "audit_the_register",
        "checker_skips_validation",
        "    validate(history)\n    remaining",
        "    remaining",
        "ar_validation",
    ),
    (
        "audit_the_register",
        "pending_in_history",
        '            for op in self._ops.values()\n            if op["end"] is not None\n        ]',
        "            for op in self._ops.values()\n        ]",
        "ar_recorder_intervals",
    ),
    (
        "audit_the_register",
        "history_by_response",
        '            for op in self._ops.values()\n            if op["end"] is not None\n        ]',
        '            for op in sorted(self._ops.values(), key=lambda o: o["end"] or 0)\n            if op["end"] is not None\n        ]',  # noqa: E501
        "ar_recorder_intervals",
    ),
    (
        "audit_the_register",
        "client_concurrency_allowed",
        "        if client in self._busy:\n            raise",
        "        if False:\n            raise",
        "ar_recorder_rules",
    ),
    (
        "audit_the_register",
        "zero_read_is_none",
        '        if (op["kind"] == "read") != (value is not None):',
        '        if (op["kind"] == "read") != bool(value):',
        "ar_recorder_rules",
    ),
    (
        "audit_the_register",
        "double_complete",
        '        if op is None or op["end"] is not None:',
        "        if op is None:",
        "ar_recorder_rules",
    ),
    (
        "audit_the_register",
        "start_at_complete",
        '        op["end"] = self.clock()',
        '        op["start"] = op["end"] = self.clock()',
        "ar_recorder_intervals",
    ),
    (
        "wait_for_the_signal",
        "counts_reports",
        "            if name not in self._healthy:\n                self._healthy.add(name)\n                self.changed.notify_all()",  # noqa: E501
        '            self._healthy.add(name if name not in self._healthy else name + "#again")\n            self.changed.notify_all()',  # noqa: E501
        "ws_identity",
    ),
    (
        "wait_for_the_signal",
        "wakes_once",
        "                    await self.changed.wait_for(check)",
        "                    if not check():\n                        await self.changed.wait()",
        "ws_unsatisfying_notification",
    ),
    (
        "wait_for_the_signal",
        "notify_one",
        "                self._healthy.add(name)\n                self.changed.notify_all()",
        "                self._healthy.add(name)\n                self.changed.notify()",
        "ws_unsatisfying_notification",
    ),
    (
        "wait_for_the_signal",
        "waiting_not_restored",
        "                    self.waiting -= 1  # the lock is held again here, even on cancel\n",
        "                    pass\n",
        "ws_identity",
    ),
    (
        "wait_for_the_signal",
        "live_view",
        "    def healthy(self) -> frozenset[str]:\n        return frozenset(self._healthy)",
        "    def healthy(self) -> frozenset[str]:\n        return self._healthy",
        "ws_snapshot",
    ),
    (
        "wait_for_the_signal",
        "returns_live_set",
        "                    return frozenset(self._healthy)\n                finally",
        "                    return self._healthy\n                finally",
        "ws_snapshot",
    ),
    (
        "wait_for_the_signal",
        "no_timeout",
        "        async with asyncio.timeout(timeout):\n            async with self.changed:",
        "        if True:\n            async with self.changed:",
        "ws_timeout",
    ),
    (
        "wait_for_the_signal",
        "bool_needed",
        "        if type(needed) is not int or needed < 1:",
        "        if not isinstance(needed, int) or needed < 1:",
        "ws_validation",
    ),
    (
        "wait_for_the_signal",
        "timeout_unchecked",
        '        if timeout < 0:\n            raise ValueError("timeout must not be negative")\n',
        "",
        "ws_validation",
    ),
    (
        "wait_for_the_signal",
        "names_unchecked",
        "        if type(name) is not str or not name:\n",
        "        if False:\n",
        "ws_validation",
    ),
    (
        "wait_for_the_signal",
        "checks_not_counted",
        "            self.checks += 1\n",
        "",
        "ws_identity",
    ),
    (
        "wait_for_the_signal",
        "any_second_replica",
        "lambda: name in self._healthy",
        "lambda: len(self._healthy) >= 2",
        "ws_multiple_waiters",
    ),
    (
        "wait_for_the_signal",
        "unhealthy_not_removed",
        "            self._healthy.discard(name)  # can't satisfy",
        "            pass  # can't satisfy",
        "ws_unhealthy",
    ),
    (
        "ghosts_in_the_registry",
        "strong_dict",
        "        self._entries: weakref.WeakValueDictionary[str, object] = weakref.WeakValueDictionary()",  # noqa: E501
        "        self._entries: weakref.WeakValueDictionary[str, object] = {}",
        "gr_negative_ownership",
    ),
    (
        "ghosts_in_the_registry",
        "keeps_last",
        "        self._entries[name] = connection\n",
        "        self._entries[name] = connection\n        self._last = connection\n",
        "gr_negative_ownership",
    ),
    (
        "ghosts_in_the_registry",
        "get_raises",
        "        return self._entries.get(name)",
        "        return self._entries[name]",
        "gr_negative_ownership",
    ),
    (
        "ghosts_in_the_registry",
        "eligibility_as_value_error",
        '            raise TypeError(\n                f"{type(connection).__name__} objects',
        '            raise ValueError(\n                f"{type(connection).__name__} objects',
        "gr_eligibility",
    ),
    (
        "ghosts_in_the_registry",
        "names_unchecked",
        "        if type(name) is not str or not name:\n",
        "        if False:\n",
        "gr_eligibility",
    ),
    (
        "ghosts_in_the_registry",
        "names_unsorted",
        "        return sorted(self._entries.keys())",
        "        return list(self._entries.keys())",
        "gr_names_skip_the_dead",
    ),
    (
        "ghosts_in_the_registry",
        "close_all_forgets_only",
        "        for connection in live:\n            connection.close()\n",
        "",
        "gr_close_all",
    ),
    (
        "ghosts_in_the_registry",
        "close_all_keeps_entries",
        "        self._entries.clear()\n",
        "",
        "gr_close_all",
    ),
    (
        "ghosts_in_the_registry",
        "close_all_counts_registered",
        "        return len(live)",
        "        return len(live) + 1",
        "gr_close_all",
    ),
    (
        "ghosts_in_the_registry",
        "cache_names",
        "        return sorted(self._entries.keys())  # keys() copies under the hood, safe during GC",  # noqa: E501
        "        self._seen = list(self._entries.values())\n        return sorted(self._entries.keys())",  # noqa: E501
        "gr_negative_ownership",
    ),
    (
        "one_contract",
        "shares_one_repository",
        "    def make() -> object:\n        repo = factory()\n        repos.append(repo)\n        return repo",  # noqa: E501
        "    def make() -> object:\n        if not repos:\n            repos.append(factory())\n        return repos[0]",  # noqa: E501
        "oc_correct_repositories_pass",
    ),
    (
        "one_contract",
        "no_close",
        "        for repo in repos:  # teardown even when the check failed\n            try:\n                repo.close()\n            except Exception:\n                passed = False",  # noqa: E501
        "        pass",
        "oc_teardown",
    ),
    (
        "one_contract",
        "close_on_success_only",
        "    finally:\n        for repo in repos:",
        "    if passed:\n        for repo in repos:",
        "oc_teardown",
    ),
    (
        "one_contract",
        "close_first_only",
        "        for repo in repos:  # teardown",
        "        for repo in repos[:1]:  # teardown",
        "oc_teardown",
    ),
    (
        "one_contract",
        "exceptions_escape",
        "    try:\n        passed = check()\n    except Exception:\n        passed = False\n    finally:",  # noqa: E501
        "    try:\n        passed = check()\n    finally:",
        "oc_exceptions_are_failures",
    ),
    (
        "one_contract",
        "close_errors_ignored",
        "            except Exception:\n                passed = False\n    return passed",
        "            except Exception:\n                pass\n    return passed",
        "oc_close_failures",
    ),
    (
        "one_contract",
        "empty_is_none_ok",
        '    return repo.get("obs") == ""',
        '    return not repo.get("obs")',
        "oc_value_defects",
    ),
    (
        "one_contract",
        "whitespace_trimmed_ok",
        '    return repo.get("obs") == "  padded  "',
        '    return (repo.get("obs") or "").strip() == "padded"',
        "oc_value_defects",
    ),
    (
        "one_contract",
        "unicode_value_only",
        "    repo.put(text, text)\n    return repo.get(text) == text",
        '    repo.put("obs", text)\n    return repo.get("obs") == text',
        "oc_value_defects",
    ),
    (
        "one_contract",
        "independent_checks_last_only",
        '    return repo.get("obs-18") == "kp 6.1" and repo.get("obs-17") == "kp 5.0"',
        '    return repo.get("obs-17") == "kp 5.0"',
        "oc_key_defects",
    ),
    (
        "one_contract",
        "missing_key_truthy",
        '    return repo.get("never-stored") is None',
        '    return not repo.get("never-stored")',
        "oc_exceptions_are_failures",
    ),
    (
        "one_contract",
        "fresh_same_repo",
        '            make().put("obs-17", "kp 4.3")\n            return make().get("obs-17") is None',  # noqa: E501
        '            repo = make()\n            repo.put("obs-17", "kp 4.3")\n            return True',  # noqa: E501
        "oc_exceptions_are_failures",
    ),
    (
        "one_contract",
        "special_last_only",
        '    return all(repo.get(text) == text for text in ("\'; DROP TABLE kv; --", "50% _off_"))',
        '    return repo.get("50% _off_") == "50% _off_"',
        "oc_value_defects",
    ),
    (
        "one_contract",
        "unsorted_failures",
        "    return [name for name in CHECKS if not _check(name, factory)]",
        "    return sorted(name for name in CHECKS if not _check(name, factory))",
        "oc_key_defects",
    ),
]


def flawed_source(module, old, new):
    source = (REFERENCES / f"{module}.py").read_text()
    assert source.count(old) == 1, f"{module}: the reference changed; update this control"
    return source.replace(old, new)


@pytest.mark.parametrize(
    ("module", "name", "old", "new", "catcher"), FLAWS, ids=[f"{f[0]}:{f[1]}" for f in FLAWS]
)
def test_each_flaw_is_rejected_by_its_test(tmp_path, module, name, old, new, catcher):
    challenge = CHALLENGES["challenge-" + module.replace("_", "-")]
    graded = grade(challenge, run_harness(tmp_path, challenge, flawed_source(module, old, new)))
    outcomes = {t.test_id: t.outcome for t in graded.tests}
    assert graded.verdict == "rejected", name
    assert outcomes[catcher] in {"failed", "error"}, f"{name} should fail {catcher}: {outcomes}"
