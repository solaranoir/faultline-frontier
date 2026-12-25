"""Negative controls for the issue 343 challenges.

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
        "split_the_claim",
        "arrival_salt",
        'return f"{key}#{point(event_id) % salts}"',
        'return f"{key}#{len(event_id) % salts}"',
        "sc_stable_routing",
    ),
    (
        "split_the_claim",
        "builtin_hash",
        "return point(self.salted_key(key, event_id)) % self.partitions",
        "return hash(self.salted_key(key, event_id)) % self.partitions",
        "sc_normal_keys",
    ),
    (
        "split_the_claim",
        "salt_everything",
        "        if salts is None:\n            return key\n",
        "        if salts is None:\n            salts = 2\n",
        "sc_normal_keys",
    ),
    (
        "split_the_claim",
        "workers_floor",
        "    return max(per_worker.values(), default=0) / rate",
        "    return sum(per_worker.values()) / min(workers, max(len(loads), 1)) / rate",
        "sc_model",
    ),
    (
        "split_the_claim",
        "no_ceiling",
        "per_worker[partition % workers] = per_worker.get(partition % workers, 0) + events",
        "per_worker[partition] = per_worker.get(partition, 0) + events / max(1, workers // max(len(loads), 1))",  # noqa: E501
        "sc_model",
    ),
    (
        "split_the_claim",
        "fan_out_dupes",
        "return sorted({point(k) % self.partitions for k in self.read_keys(key)})",
        "return sorted(point(k) % self.partitions for k in self.read_keys(key))",
        "sc_fan_out",
    ),
    (
        "split_the_claim",
        "salts_count",
        "        return len(self.read_partitions(key))",
        "        return len(self.read_keys(key))",
        "sc_fan_out",
    ),
    (
        "split_the_claim",
        "read_one",
        'return [key] if salts is None else [f"{key}#{i}" for i in range(salts)]',
        "return [key]",
        "sc_salt_spread",
    ),
    (
        "split_the_claim",
        "order_kept",
        "        return key not in self._hot",
        "        return True",
        "sc_normal_keys",
    ),
    (
        "split_the_claim",
        "share_strict",
        "if n / total >= share]",
        "if n / total > share]",
        "sc_hot_detection",
    ),
    (
        "split_the_claim",
        "hot_unsorted",
        "    return sorted(found, key=lambda key: (-counts[key], key))",
        "    return sorted(found)",
        "sc_hot_detection",
    ),
    (
        "split_the_claim",
        "bool_partitions",
        "    return type(value) is int and value >= minimum",
        "    return isinstance(value, int) and value >= minimum",
        "sc_validation",
    ),
    (
        "split_the_claim",
        "one_salt_ok",
        "            if not _count(salts, 2):",
        "            if not _count(salts, 1):",
        "sc_validation",
    ),
    (
        "split_the_claim",
        "empty_loads",
        "    return max(per_worker.values(), default=0) / rate",
        "    return max(per_worker.values()) / rate",
        "sc_model",
    ),
    (
        "cross_the_bridge",
        "backfill_nulls_only",
        'WHERE signal_strength_db IS NOT signal_db"\n    ).rowcount',
        'WHERE signal_strength_db IS NULL"\n    ).rowcount',
        "cb_backfill",
    ),
    (
        "cross_the_bridge",
        "v2_reads_new",
        '    @staticmethod\n    def load(db, obs_id):\n        return _one(db, "SELECT signal_db FROM observations WHERE id = ?", obs_id)\n\n\nclass V3(V2):',  # noqa: E501
        '    @staticmethod\n    def load(db, obs_id):\n        return _one(db, "SELECT COALESCE(signal_strength_db, signal_db) FROM observations WHERE id = ?", obs_id)\n\n\nclass V3(V2):',  # noqa: E501
        "cb_versions",
    ),
    (
        "cross_the_bridge",
        "v2_update_old_only",
        '"UPDATE observations SET signal_db = ?, signal_strength_db = ? WHERE id = ?",\n            (value, value, obs_id),',  # noqa: E501
        '"UPDATE observations SET signal_db = ? WHERE id = ?",\n            (value, obs_id),',
        "cb_versions",
    ),
    (
        "cross_the_bridge",
        "v4_dual_write",
        '            "INSERT INTO observations (id, signal_strength_db) VALUES (?, ?)", (obs_id, value)',  # noqa: E501
        '            "INSERT INTO observations (id, signal_db, signal_strength_db) VALUES (?, ?, ?)", (obs_id, value, value)',  # noqa: E501
        "cb_versions",
    ),
    (
        "cross_the_bridge",
        "v1_allowed_reconciled",
        '    "reconciled": {"v2", "v3"},',
        '    "reconciled": {"v1", "v2", "v3"},',
        "cb_matrix",
    ),
    (
        "cross_the_bridge",
        "v2_after_write_cutover",
        '    "writes-cut-over": {"v3", "v4"},',
        '    "writes-cut-over": {"v2", "v3", "v4"},',
        "cb_matrix",
    ),
    (
        "cross_the_bridge",
        "no_gate",
        '        blocking = sorted(self.live - COMPATIBLE[target])\n        if blocking:\n            raise MigrationError(f"retire {blocking} before {target}")\n',  # noqa: E501
        "",
        "cb_gates",
    ),
    (
        "cross_the_bridge",
        "no_reconcile_check",
        'if target in ("reconciled", "reads-cut-over") and mismatches',
        'if target == "reads-cut-over" and mismatches',
        "cb_legacy_update_defect",
    ),
    (
        "cross_the_bridge",
        "no_cutover_check",
        'if target in ("reconciled", "reads-cut-over") and mismatches',
        'if target == "reconciled" and mismatches',
        "cb_gates",
    ),
    (
        "cross_the_bridge",
        "advance_backfills",
        '        if target in ("reconciled", "reads-cut-over") and mismatches(self.db):',
        '        if target in ("reconciled", "reads-cut-over"):\n            backfill(self.db)\n        if target in ("reconciled", "reads-cut-over") and mismatches(self.db):',  # noqa: E501
        "cb_legacy_update_defect",
    ),
    (
        "cross_the_bridge",
        "rollback_no_copy",
        '                self.db.execute(\n                    "UPDATE observations SET signal_db = signal_strength_db "\n                    "WHERE signal_db IS NOT signal_strength_db"\n                )\n',  # noqa: E501
        "                pass\n",
        "cb_rollback",
    ),
    (
        "cross_the_bridge",
        "rollback_contracted",
        '        if self.phase == "contracted":\n            raise MigrationError("signal_db is gone; restore from backup instead")\n',  # noqa: E501
        "",
        "cb_rollback",
    ),
    (
        "cross_the_bridge",
        "rollback_no_gate",
        '        blocking = sorted(self.live - COMPATIBLE[target])\n        if blocking:\n            raise MigrationError(f"retire {blocking} before rolling back to {target}")\n',  # noqa: E501
        "",
        "cb_rollback",
    ),
    (
        "cross_the_bridge",
        "deploy_anything",
        '        if version not in COMPATIBLE[self.phase]:\n            raise IncompatibleError(f"{version} can\'t run in phase {self.phase}")\n',  # noqa: E501
        "",
        "cb_matrix",
    ),
    (
        "cross_the_bridge",
        "retire_last",
        '        if len(self.live) == 1:\n            raise MigrationError("retiring the last running version would leave no application")\n',  # noqa: E501
        "",
        "cb_gates",
    ),
    (
        "cross_the_bridge",
        "expand_twice",
        '    if "signal_strength_db" not in columns(db):\n        db.execute',
        "    if True:\n        db.execute",
        "cb_versions",
    ),
    (
        "cross_the_bridge",
        "no_shape_check",
        '        if columns(db) != ["id", "signal_db"]:\n            raise ValueError("expected observations(id, signal_db)")\n',  # noqa: E501
        "",
        "cb_validation",
    ),
    (
        "cross_the_bridge",
        "keep_old_column",
        '                self.db.execute("ALTER TABLE observations DROP COLUMN signal_db")',
        "                pass",
        "cb_full_migration",
    ),
    (
        "check_the_papers",
        "loose_int",
        'return (int(text), None) if _INT.fullmatch(text) else (None, "int_parsing")',
        'return (int(float(text)), None) if text.strip() else (None, "int_parsing")',
        "te_conversion",
    ),
    (
        "check_the_papers",
        "nan_ok",
        'return (value, None) if math.isfinite(value) else (None, "float_parsing")',
        "return value, None",
        "te_conversion",
    ),
    (
        "check_the_papers",
        "truthy_bool",
        '        if text in ("true", "false"):\n            return text == "true", None',
        '        if text:\n            return text.lower() in ("true", "1", "yes"), None',
        "te_conversion",
    ),
    (
        "check_the_papers",
        "exclusive_ge",
        "if item.ge is not None and value < item.ge:",
        "if item.ge is not None and value <= item.ge:",
        "te_boundaries",
    ),
    (
        "check_the_papers",
        "exclusive_le",
        "if item.le is not None and value > item.le:",
        "if item.le is not None and value >= item.le:",
        "te_boundaries",
    ),
    (
        "check_the_papers",
        "search_not_full",
        "and not re.fullmatch(item.regex, value):",
        "and not re.search(item.regex, value):",
        "te_boundaries",
    ),
    (
        "check_the_papers",
        "validate_defaults",
        "                values[name] = default  # defaults are trusted, not validated",
        '                for problem in _check(default, metadata):\n                    errors.append({"loc": name, "type": problem, "input": None})\n                values[name] = default',  # noqa: E501
        "te_defaults",
    ),
    (
        "check_the_papers",
        "first_error_only",
        "        raise BoundaryError(errors)",
        "        raise BoundaryError(errors[:1])",
        "te_boundaries",
    ),
    (
        "check_the_papers",
        "extras_allowed",
        "    for extra in sorted(set(raw) - known):\n        errors.append",
        "    for extra in []:\n        errors.append",
        "te_errors_collected",
    ),
    (
        "check_the_papers",
        "extras_unsorted",
        "    for extra in sorted(set(raw) - known):",
        "    for extra in [k for k in raw if k not in known]:",
        "te_errors_collected",
    ),
    (
        "check_the_papers",
        "check_after_bad_parse",
        '            errors.append({"loc": name, "type": problem, "input": raw[name]})\n            continue\n',  # noqa: E501
        '            errors.append({"loc": name, "type": problem, "input": raw[name]})\n            value = 0 if base is not str else ""\n',  # noqa: E501
        "te_conversion",
    ),
    (
        "check_the_papers",
        "no_extras_meta",
        "hints = get_type_hints(func, include_extras=True)",
        "hints = get_type_hints(func)",
        "te_boundaries",
    ),
    (
        "check_the_papers",
        "first_meta_only",
        "            metadata = tuple(rest)",
        "            metadata = tuple(rest[:1])",
        "te_boundaries",
    ),
    (
        "check_the_papers",
        "bug_is_422",
        '    except BoundaryError as error:\n        return {"status": 422, "body": {"detail": error.errors}}\n    return {"status": 200, "body": func(**arguments)}',  # noqa: E501
        '        return {"status": 200, "body": func(**arguments)}\n    except BoundaryError as error:\n        return {"status": 422, "body": {"detail": error.errors}}\n    except Exception as error:\n        return {"status": 422, "body": {"detail": [{"loc": "", "type": "error", "input": str(error)}]}}',  # noqa: E501
        "te_response",
    ),
    (
        "check_the_papers",
        "describe_no_doc",
        '            elif isinstance(item, Doc):\n                entry["description"] = item.text\n',  # noqa: E501
        "",
        "te_describe",
    ),
    (
        "check_the_papers",
        "describe_required_default",
        '        if default is not inspect.Parameter.empty:\n            entry["default"] = default\n',  # noqa: E501
        "",
        "te_describe",
    ),
    (
        "check_the_papers",
        "unsupported_ok",
        '        if hint not in NAMES:\n            raise TypeError(f"{name}: unsupported type {hint!r}")\n',  # noqa: E501
        "        if hint not in NAMES:\n            hint = str\n",
        "te_validation",
    ),
    (
        "check_the_papers",
        "range_unchecked",
        '        if self.ge is not None and self.le is not None and self.ge > self.le:\n            raise ValueError("ge must not exceed le")',  # noqa: E501
        "        pass",
        "te_validation",
    ),
    (
        "check_the_papers",
        "length_unchecked",
        "        if self.min < 0 or (self.max is not None and self.max < self.min):",
        "        if self.min < 0:",
        "te_validation",
    ),
    (
        "kill_the_mutants",
        "first_op_only",
        "            for k, op in enumerate(node.ops):",
        "            for k, op in list(enumerate(node.ops))[:1]:",
        "km_comparison",
    ),
    (
        "kill_the_mutants",
        "bools_as_ints",
        "            if type(node.value) is bool:",
        "            if False:",
        "km_operators",
    ),
    (
        "kill_the_mutants",
        "floats_too",
        "            elif type(node.value) is int:",
        "            elif type(node.value) in (int, float):",
        "km_operators",
    ),
    (
        "kill_the_mutants",
        "no_boolean",
        "        elif isinstance(node, ast.BoolOp):\n            yield",
        "        elif False:\n            yield",
        "km_operators",
    ),
    (
        "kill_the_mutants",
        "walk_order",
        "key=lambda s: (s[0].lineno, s[0].col_offset, s[1], s[2])",
        "key=lambda s: (s[1], s[2])",
        "km_operators",
    ),
    (
        "kill_the_mutants",
        "ids_from_zero",
        "enumerate(found, start=1)",
        "enumerate(found)",
        "km_operators",
    ),
    (
        "kill_the_mutants",
        "apply_all_ops",
        "        node.ops[k] = COMPARISON[type(node.ops[k])]()",
        "        node.ops = [COMPARISON[type(op)]() for op in node.ops]",
        "km_apply",
    ),
    (
        "kill_the_mutants",
        "apply_wrong_value",
        "        node.value = node.value + 1",
        "        node.value = node.value - 1",
        "km_apply",
    ),
    (
        "kill_the_mutants",
        "assertions_only",
        "    except Exception:  # an assertion or any error: the suite noticed\n        return False",  # noqa: E501
        "    except AssertionError:\n        return False",
        "km_errors_kill",
    ),
    (
        "kill_the_mutants",
        "no_original_check",
        '    if not _passes(suite, _load(source, name)):\n        raise SuiteError("the suite fails on the original code")\n',  # noqa: E501
        "    _load(source, name)\n",
        "km_errors_kill",
    ),
    (
        "kill_the_mutants",
        "ignore_chosen",
        "    for mutant in mutants(source) if chosen is None else chosen:",
        "    for mutant in mutants(source):",
        "km_kill_and_survive",
    ),
    (
        "kill_the_mutants",
        "score_counts_equivalent_kills",
        "        judged = self.total - len(equivalent)",
        "        judged = self.total",
        "km_score",
    ),
    (
        "kill_the_mutants",
        "equivalent_unchecked",
        '        if not equivalent <= set(self.survived):\n            raise ValueError("only surviving mutants can be marked equivalent")\n',  # noqa: E501
        "",
        "km_score",
    ),
    (
        "kill_the_mutants",
        "score_zero",
        "        return None if judged == 0 else len(self.killed) / judged",
        "        return 0.0 if judged == 0 else len(self.killed) / judged",
        "km_score",
    ),
    (
        "kill_the_mutants",
        "missing_name_ok",
        '    if not callable(namespace.get(name)):\n        raise ValueError(f"source defines no function {name!r}")\n    return namespace[name]',  # noqa: E501
        "    return namespace.get(name, lambda *a: None)",
        "km_validation",
    ),
    (
        "kill_the_mutants",
        "eq_to_lt",
        "    ast.Eq: ast.NotEq,\n",
        "    ast.Eq: ast.Lt,\n",
        "km_comparison",
    ),
    (
        "test_the_bucket",
        "drop_cap",
        "    check_capacity_cap,\n",
        "",
        "tb_capacity_cap",
    ),
    (
        "test_the_bucket",
        "drop_recovery",
        "    check_recovery_after_regression,\n",
        "",
        "tb_clock_recovery",
    ),
    (
        "test_the_bucket",
        "drop_independent",
        "    check_independent_instances,\n",
        "",
        "tb_independent_instances",
    ),
    (
        "test_the_bucket",
        "drop_backward_and_recovery",
        "    check_backward_clock,\n    check_recovery_after_regression,\n",
        "",
        "tb_backward_clock",
    ),
    (
        "test_the_bucket",
        "drop_boundary_family",
        "    check_exact_boundary,\n    check_refill_rate,\n    check_fractional_refill,\n    check_capacity_cap,\n    check_zero_elapsed,\n",  # noqa: E501
        "",
        "tb_capacity_cap",
    ),
    (
        "test_the_bucket",
        "peek_tokens",
        "    bucket = make()\n    assert [bucket.allow() for _ in range(10)] == [True] * 10\n",
        "    bucket = make()\n    assert bucket.tokens == 10\n    assert [bucket.allow() for _ in range(10)] == [True] * 10\n",  # noqa: E501
        "tb_correct_passes",
    ),
    (
        "test_the_bucket",
        "placeholder_left",
        "    bucket = make()\n    for _ in range(10):\n        bucket.allow()\n    assert bucket.allow() is False\n",  # noqa: E501
        '    raise NotImplementedError("write this check")\n',
        "tb_correct_passes",
    ),
    (
        "test_the_bucket",
        "empty_checks",
        "CHECKS = [\n",
        "CHECKS = [][:0] and [\n",
        "tb_correct_passes",
    ),
    (
        "test_the_bucket",
        "wrong_expectation",
        "    assert sum(bucket.allow() for _ in range(20)) == 10",
        "    assert sum(bucket.allow() for _ in range(20)) == 11",
        "tb_correct_passes",
    ),
    (
        "test_the_bucket",
        "only_capacity",
        "CHECKS = [\n    check_capacity,\n",
        "CHECKS = [check_capacity] or [\n    check_capacity,\n",
        "tb_refill_rate",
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
