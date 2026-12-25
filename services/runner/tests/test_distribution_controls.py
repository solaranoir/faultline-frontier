"""Negative controls for the issue 324 challenges.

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
        "place_the_keys",
        "bisect_right",
        "index = bisect.bisect_left(self._points, self._position(key))",
        "index = bisect.bisect_right(self._points, self._position(key))",
        "pk_exact_match_and_wraparound",
    ),
    (
        "place_the_keys",
        "no_wrap",
        "return self._ring[index % len(self._ring)][1]",
        "return self._ring[min(index, len(self._ring) - 1)][1]",
        "pk_exact_match_and_wraparound",
    ),
    (
        "place_the_keys",
        "tie_by_insertion",
        '        self._ring = sorted(\n            (position(f"{name}#{i}"), name) for name in names for i in range(vnodes)\n        )',  # noqa: E501
        '        self._ring = sorted(\n            ((position(f"{name}#{i}"), name) for name in names for i in range(vnodes)),\n            key=lambda pair: pair[0],\n        )',  # noqa: E501
        "pk_collisions",
    ),
    (
        "place_the_keys",
        "no_vnodes",
        "for name in names for i in range(vnodes)",
        "for name in names for i in range(1)",
        "pk_adding_moves_only_to_newcomer",
    ),
    (
        "place_the_keys",
        "bool_vnodes",
        "if type(vnodes) is not int or vnodes < 1:",
        "if not isinstance(vnodes, int) or vnodes < 1:",
        "pk_validation",
    ),
    (
        "place_the_keys",
        "no_duplicate_check",
        '        if len(set(names)) != len(names):\n            raise ValueError("node names must be unique")\n',  # noqa: E501
        "",
        "pk_validation",
    ),
    (
        "place_the_keys",
        "empty_name_ok",
        "if any(not isinstance(name, str) or not name for name in names):",
        "if any(not isinstance(name, str) for name in names):",
        "pk_validation",
    ),
    (
        "place_the_keys",
        "unsorted_nodes",
        "self.nodes = tuple(sorted(names))",
        "self.nodes = tuple(names)",
        "pk_validation",
    ),
    (
        "place_the_keys",
        "modulo_placement",
        "        index = bisect.bisect_left(self._points, self._position(key))\n        return self._ring[index % len(self._ring)][1]",  # noqa: E501
        "        return self.nodes[self._position(key) % len(self.nodes)]",
        "pk_exact_match_and_wraparound",
    ),
    (
        "place_the_keys",
        "prefs_repeat",
        "            if name not in chosen:\n                chosen.append(name)\n                if len(chosen) == n:\n                    break",  # noqa: E501
        "            chosen.append(name)\n            if len(chosen) == n:\n                break",
        "pk_preference_list",
    ),
    (
        "place_the_keys",
        "prefs_from_zero",
        "        start = bisect.bisect_left(self._points, self._position(key))\n        chosen",
        "        start = 0\n        chosen",
        "pk_preference_list",
    ),
    (
        "place_the_keys",
        "prefs_no_check",
        '        if type(n) is not int or not 1 <= n <= len(self.nodes):\n            raise ValueError("n must be an int between 1 and the number of nodes")\n',  # noqa: E501
        "",
        "pk_preference_list",
    ),
    (
        "place_the_keys",
        "with_node_mutates",
        "        return HashRing([*self.nodes, name], self.vnodes, self._position)",
        "        self.__init__([*self.nodes, name], self.vnodes, self._position)\n        return self",  # noqa: E501
        "pk_exact_match_and_wraparound",
    ),
    (
        "place_the_keys",
        "without_node_dup_ok",
        '        if name not in self.nodes:\n            raise ValueError(f"{name} is not in the ring")\n',  # noqa: E501
        "",
        "pk_removing_moves_only_from_departed",
    ),
    (
        "place_the_keys",
        "with_node_default_position",
        "return HashRing([*self.nodes, name], self.vnodes, self._position)",
        "return HashRing([*self.nodes, name], self.vnodes)",
        "pk_exact_match_and_wraparound",
    ),
    (
        "place_the_keys",
        "moved_includes_all",
        "        if before.owner(key) != after.owner(key)\n",
        "",
        "pk_adding_moves_only_to_newcomer",
    ),
    (
        "place_the_keys",
        "label_scheme",
        'position(f"{name}#{i}")',
        'position(f"{name}-{i}")',
        "pk_exact_match_and_wraparound",
    ),
    (
        "place_the_keys",
        "without_node_default_position",
        "return HashRing([n for n in self.nodes if n != name], self.vnodes, self._position)",
        "return HashRing([n for n in self.nodes if n != name], self.vnodes)",
        "pk_exact_match_and_wraparound",
    ),
    (
        "repair_the_dispatches",
        "ambiguous_serialize",
        '    return json.dumps(\n        [key, record.version, record.value], separators=(",", ":"), ensure_ascii=False\n    ).encode()',  # noqa: E501
        '    return f"{key}={record.version}{record.value}".encode()',
        "rd_serialization",
    ),
    (
        "repair_the_dispatches",
        "insertion_order",
        "    for key in sorted(store):\n        hashes",
        "    for key in store:\n        hashes",
        "rd_digests",
    ),
    (
        "repair_the_dispatches",
        "bool_buckets",
        "if type(buckets) is not int or buckets < 1:",
        "if not isinstance(buckets, int) or buckets < 1:",
        "rd_digests",
    ),
    (
        "repair_the_dispatches",
        "scan_everything",
        "if point(k) % buckets in suspect)",
        ")",
        "rd_scans_only_suspect_buckets",
    ),
    (
        "repair_the_dispatches",
        "count_unchanged",
        "        report.compared += 1\n        ra, rb = a.get(key), b.get(key)\n        if ra == rb:\n            continue",  # noqa: E501
        "        ra, rb = a.get(key), b.get(key)\n        if ra == rb:\n            continue\n        report.compared += 1",  # noqa: E501
        "rd_scans_only_suspect_buckets",
    ),
    (
        "repair_the_dispatches",
        "value_breaks_tie",
        "            report.conflicts.append(key)  # same version, different contents: not ours to pick\n            continue",  # noqa: E501
        '            if (ra.value or "") > (rb.value or ""):\n                b[key] = ra\n            else:\n                a[key] = rb',  # noqa: E501
        "rd_conflicts",
    ),
    (
        "repair_the_dispatches",
        "tombstone_deletes",
        "        if rb is None or (ra is not None and ra.version > rb.version):\n            b[key] = ra",  # noqa: E501
        "        if rb is None or (ra is not None and ra.version > rb.version):\n            if ra.deleted:\n                b.pop(key, None)\n            else:\n                b[key] = ra",  # noqa: E501
        "rd_tombstones",
    ),
    (
        "repair_the_dispatches",
        "missing_means_deleted",
        "        if rb is None or (ra is not None and ra.version > rb.version):\n            b[key] = ra",  # noqa: E501
        "        if rb is None:\n            a.pop(key)\n        elif ra is not None and ra.version > rb.version:\n            b[key] = ra",  # noqa: E501
        "rd_tombstones",
    ),
    (
        "repair_the_dispatches",
        "tombstone_always_wins",
        "        if ra == rb:\n            continue\n",
        "        if ra == rb:\n            continue\n        if ra is not None and rb is not None and ra.deleted != rb.deleted:\n            a[key] = b[key] = ra if ra.deleted else rb\n            report.copied += 1\n            continue\n",  # noqa: E501
        "rd_tombstones",
    ),
    (
        "repair_the_dispatches",
        "one_direction",
        "        elif ra is None or rb.version > ra.version:\n            a[key] = rb",
        "        elif ra is None or rb.version > ra.version:\n            pass",
        "rd_missing_and_stale",
    ),
    (
        "repair_the_dispatches",
        "conflict_unsorted",
        "    for key in sorted(k for k in a.keys() | b.keys() if",
        "    for key in (k for k in a.keys() | b.keys() if",
        "rd_randomized",
    ),
    (
        "repair_the_dispatches",
        "conflict_stops",
        "            report.conflicts.append(key)  # same version, different contents: not ours to pick\n            continue",  # noqa: E501
        "            report.conflicts.append(key)  # same version, different contents: not ours to pick\n            break",  # noqa: E501
        "rd_conflicts",
    ),
    (
        "repair_the_dispatches",
        "conflict_counted",
        "            report.conflicts.append(key)  # same version, different contents: not ours to pick\n            continue\n        report.copied += 1",  # noqa: E501
        "            report.conflicts.append(key)  # same version, different contents: not ours to pick\n        report.copied += 1",  # noqa: E501
        "rd_conflicts",
    ),
    (
        "repair_the_dispatches",
        "double_count",
        "        report.copied += 1\n    return report",
        "        report.copied += 2\n    return report",
        "rd_missing_and_stale",
    ),
    (
        "repair_the_dispatches",
        "hash_of_key",
        "hashes[point(key) % buckets]",
        "hashes[hash(key) % buckets]",
        "rd_digests",
    ),
    (
        "report_whats_missing",
        "configured_is_expected",
        "    tasks = {name: asyncio.create_task(call(name)) for name in names if name in providers}",  # noqa: E501
        "    names = list(dict.fromkeys([*names, *providers]))\n    tasks = {name: asyncio.create_task(call(name)) for name in names if name in providers}",  # noqa: E501
        "rw_expected_not_configured",
    ),
    (
        "report_whats_missing",
        "not_configured_dropped",
        '            missing[name] = "not-configured"',
        "            continue",
        "rw_expected_not_configured",
    ),
    (
        "report_whats_missing",
        "swallow_everything",
        "        except (ProviderError, ConnectionError):",
        "        except Exception:",
        "rw_bugs_propagate",
    ),
    (
        "report_whats_missing",
        "errors_propagate",
        '        except (ProviderError, ConnectionError):\n            return None, "error"\n',
        "",
        "rw_timeout_and_errors",
    ),
    (
        "report_whats_missing",
        "no_per_call_timeout",
        "            async with asyncio.timeout(timeout):\n                reading = await providers[name]()",  # noqa: E501
        "            reading = await providers[name]()",
        "rw_timeout_and_errors",
    ),
    (
        "report_whats_missing",
        "no_deadline",
        "tasks.values(), timeout=deadline, return_when=asyncio.FIRST_EXCEPTION",
        "tasks.values(), timeout=None, return_when=asyncio.FIRST_EXCEPTION",
        "rw_deadline",
    ),
    (
        "report_whats_missing",
        "wait_all_on_bug",
        "tasks.values(), timeout=deadline, return_when=asyncio.FIRST_EXCEPTION",
        "tasks.values(), timeout=deadline, return_when=asyncio.ALL_COMPLETED",
        "rw_bugs_propagate",
    ),
    (
        "report_whats_missing",
        "no_cleanup",
        "        for task in tasks.values():\n            task.cancel()  # a no-op for finished tasks; stops stragglers on every exit path\n",  # noqa: E501
        "",
        "rw_deadline",
    ),
    (
        "report_whats_missing",
        "stale_inclusive",
        "if clock() - reading.as_of > max_age:",
        "if clock() - reading.as_of >= max_age:",
        "rw_stale_and_invalid",
    ),
    (
        "report_whats_missing",
        "no_staleness",
        '        if clock() - reading.as_of > max_age:\n            return None, "stale"\n',
        "",
        "rw_stale_and_invalid",
    ),
    (
        "report_whats_missing",
        "clock_once",
        "    tasks = {name: asyncio.create_task(call(name))",
        "    now = clock()\n    clock = lambda: now  # noqa: E731\n    tasks = {name: asyncio.create_task(call(name))",  # noqa: E501
        "rw_stale_and_invalid",
    ),
    (
        "report_whats_missing",
        "no_validity",
        '        if not isinstance(reading, Reading):\n            return None, "invalid"\n',
        "",
        "rw_stale_and_invalid",
    ),
    (
        "report_whats_missing",
        "empty_ok",
        "    if not data:\n        raise NoSourcesError(missing)\n",
        "",
        "rw_all_failed",
    ),
    (
        "report_whats_missing",
        "deadline_called_timeout",
        '            missing[name] = "deadline"',
        '            missing[name] = "timeout"',
        "rw_deadline",
    ),
    (
        "report_whats_missing",
        "bool_timeout",
        "        if isinstance(number, bool) or not isinstance(number, int | float) or number <= low:",  # noqa: E501
        "        if not isinstance(number, int | float) or number <= low:",
        "rw_validation",
    ),
    (
        "report_whats_missing",
        "no_dup_check",
        "    if not names or len(set(names)) != len(names):",
        "    if not names:",
        "rw_validation",
    ),
    (
        "report_whats_missing",
        "alphabetical_order",
        "    for name in names:\n        if name not in tasks:",
        "    for name in sorted(names):\n        if name not in tasks:",
        "rw_complete",
    ),
    (
        "close_every_gate",
        "audit_last_registered",
        "        stack.push_async_callback(audit)  # registered first, so it runs last\n        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))\n        return await work(gates)",  # noqa: E501
        "        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))\n        stack.push_async_callback(audit)\n        return await work(gates)",  # noqa: E501
        "cg_reverse_order",
    ),
    (
        "close_every_gate",
        "audit_only_on_success",
        "        stack.push_async_callback(audit)  # registered first, so it runs last\n        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))\n        return await work(gates)",  # noqa: E501
        "        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))\n        result = await work(gates)\n    await audit()\n    return result\n    async with AsyncExitStack():\n        pass",  # noqa: E501
        "cg_failed_acquisition",
    ),
    (
        "close_every_gate",
        "close_failed_gate",
        "        stack.push_async_callback(audit)  # registered first, so it runs last\n        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))",  # noqa: E501
        "        stack.push_async_callback(audit)  # registered first, so it runs last\n        gates = {}\n        for name in names:\n            manager = opener(name)\n            stack.push_async_exit(manager.__aexit__)\n            gates[name] = await manager.__aenter__()",  # noqa: E501
        "cg_failed_acquisition",
    ),
    (
        "close_every_gate",
        "no_pop_all",
        "        return gates, stack.pop_all()",
        "        return gates, AsyncExitStack()",
        "cg_ownership_transfer",
    ),
    (
        "close_every_gate",
        "pop_all_early",
        "    async with AsyncExitStack() as stack:\n        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))\n        return gates, stack.pop_all()",  # noqa: E501
        "    async with AsyncExitStack() as outer:\n        stack = outer.pop_all()\n        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))\n        return gates, stack",  # noqa: E501
        "cg_ownership_transfer",
    ),
    (
        "close_every_gate",
        "swallow_work_error",
        "        return await work(gates)",
        "        try:\n            return await work(gates)\n        except Exception:\n            return None",  # noqa: E501
        "cg_work_failure",
    ),
    (
        "close_every_gate",
        "wrap_work_error",
        "        return await work(gates)",
        '        try:\n            return await work(gates)\n        except Exception as exc:\n            raise RuntimeError("patrol failed") from exc',  # noqa: E501
        "cg_work_failure",
    ),
    (
        "close_every_gate",
        "no_dup_check",
        '    if len(set(names)) != len(names):\n        raise ValueError("gate names must be unique")\n',  # noqa: E501
        "",
        "cg_validation",
    ),
    (
        "close_every_gate",
        "empty_name_ok",
        "if any(not isinstance(name, str) or not name for name in names):",
        "if any(not isinstance(name, str) for name in names):",
        "cg_validation",
    ),
    (
        "close_every_gate",
        "check_late",
        "    names = _check(names)\n    async with AsyncExitStack() as stack:\n        stack.push_async_callback(audit)  # registered first, so it runs last\n        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))",  # noqa: E501
        "    async with AsyncExitStack() as stack:\n        stack.push_async_callback(audit)  # registered first, so it runs last\n        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))\n        names = _check(names)",  # noqa: E501
        "cg_validation",
    ),
    (
        "close_every_gate",
        "open_gates_unchecked",
        "    names = _check(names)\n    async with AsyncExitStack() as stack:\n        gates = {}",
        "    names = list(names)\n    async with AsyncExitStack() as stack:\n        gates = {}",
        "cg_validation",
    ),
    (
        "close_every_gate",
        "shield_cancel",
        "        return await work(gates)",
        "        try:\n            return await work(gates)\n        except asyncio.CancelledError:\n            return None",  # noqa: E501
        "cg_cancellation",
    ),
    (
        "close_every_gate",
        "forward_order",
        "        stack.push_async_callback(audit)  # registered first, so it runs last\n        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))\n        return await work(gates)",  # noqa: E501
        "        stack.push_async_callback(audit)  # registered first, so it runs last\n        gates, opened = {}, []\n        try:\n            for name in names:\n                manager = opener(name)\n                gates[name] = await manager.__aenter__()\n                opened.append(manager)\n            return await work(gates)\n        finally:\n            for manager in opened:\n                await manager.__aexit__(None, None, None)",  # noqa: E501
        "cg_reverse_order",
    ),
    (
        "close_every_gate",
        "leak_on_partial",
        "        stack.push_async_callback(audit)  # registered first, so it runs last\n        gates = {}\n        for name in names:\n            gates[name] = await stack.enter_async_context(opener(name))\n        return await work(gates)",  # noqa: E501
        "        stack.push_async_callback(audit)  # registered first, so it runs last\n        managers = [opener(name) for name in names]\n        gates = {name: await m.__aenter__() for name, m in zip(names, managers)}\n        for m in managers:\n            stack.push_async_exit(m.__aexit__)\n        return await work(gates)",  # noqa: E501
        "cg_failed_acquisition",
    ),
    (
        "yesterdays_coordinates",
        "plain_property_distance",
        "    @cached_property\n    def distance_km",
        "    @property\n    def distance_km",
        "yc_computed_once",
    ),
    (
        "yesterdays_coordinates",
        "no_invalidate_on_add",
        "            self._waypoints = points\n            self.invalidate()",
        "            self._waypoints = points",
        "yc_invalidation",
    ),
    (
        "yesterdays_coordinates",
        "invalidate_distance_only",
        '    _CACHED = ("distance_km", "bounding_box", "_profile")',
        '    _CACHED = ("distance_km",)',
        "yc_invalidation",
    ),
    (
        "yesterdays_coordinates",
        "invalidate_forgets_profile",
        '    _CACHED = ("distance_km", "bounding_box", "_profile")',
        '    _CACHED = ("distance_km", "bounding_box")',
        "yc_thread_safe_profile",
    ),
    (
        "yesterdays_coordinates",
        "invalidate_with_del",
        "        for name in self._CACHED:\n            self.__dict__.pop(name, None)",
        "        for name in self._CACHED:\n            delattr(self, name)",
        "yc_invalidation",
    ),
    (
        "yesterdays_coordinates",
        "invalidate_clears_all",
        "        for name in self._CACHED:\n            self.__dict__.pop(name, None)",
        '        for name in list(self.__dict__):\n            if name not in ("_waypoints", "_lookup", "_lock"):\n                del self.__dict__[name]',  # noqa: E501
        "yc_invalidation",
    ),
    (
        "yesterdays_coordinates",
        "keeps_caller_list",
        "        points = tuple(tuple(p) for p in waypoints)  # a private, immutable copy",
        "        points = waypoints if isinstance(waypoints, list) else tuple(tuple(p) for p in waypoints)",  # noqa: E501
        "yc_mutable_input",
    ),
    (
        "yesterdays_coordinates",
        "writable_waypoints",
        "    @property\n    def waypoints(self) -> tuple[Point, ...]:\n        return self._waypoints",  # noqa: E501
        "    @property\n    def waypoints(self) -> tuple[Point, ...]:\n        return self._waypoints\n\n    @waypoints.setter\n    def waypoints(self, value) -> None:\n        self._waypoints = value",  # noqa: E501
        "yc_mutable_input",
    ),
    (
        "yesterdays_coordinates",
        "caches_failure",
        '            raise ValueError("an empty route has no bounding box")  # an exception is never cached',  # noqa: E501
        '            self.__dict__["bounding_box"] = None\n            raise ValueError("an empty route has no bounding box")',  # noqa: E501
        "yc_failed_calculation",
    ),
    (
        "yesterdays_coordinates",
        "class_level_cache",
        '        self.calculations["distance_km"] += 1\n        return sum(',
        '        self.calculations["distance_km"] += 1\n        Route.distance_km = sum(haversine_km(a, b) for a, b in zip(self._waypoints, self._waypoints[1:]))\n        return sum(',  # noqa: E501
        "yc_invalidation",
    ),
    (
        "yesterdays_coordinates",
        "profile_no_lock",
        '        with self._lock:\n            if "_profile" not in self.__dict__:',
        '        if True:\n            if "_profile" not in self.__dict__:',
        "yc_thread_safe_profile",
    ),
    (
        "yesterdays_coordinates",
        "profile_cached_property_style",
        '        profile = self.__dict__.get("_profile")\n        if profile is not None:\n            return profile\n        with self._lock:\n            if "_profile" not in self.__dict__:',  # noqa: E501
        '        with self._lock:\n            pass\n        if True:\n            if "_profile" not in self.__dict__:',  # noqa: E501
        "yc_thread_safe_profile",
    ),
    (
        "yesterdays_coordinates",
        "no_range_check",
        "                or not (-90 <= p[0] <= 90 and -180 <= p[1] <= 180)\n",
        "",
        "yc_validation",
    ),
    (
        "yesterdays_coordinates",
        "bool_coordinate",
        "    return isinstance(x, int | float) and not isinstance(x, bool)",
        "    return isinstance(x, int | float)",
        "yc_validation",
    ),
    (
        "yesterdays_coordinates",
        "invalidate_before_check",
        "        points = self._checked(waypoints)\n        with self._lock:\n            self._waypoints = points\n            self.invalidate()",  # noqa: E501
        "        self.invalidate()\n        points = self._checked(waypoints)\n        with self._lock:\n            self._waypoints = points",  # noqa: E501
        "yc_validation",
    ),
    (
        "yesterdays_coordinates",
        "box_lat_lon_swapped",
        "        return min(lats), min(lons), max(lats), max(lons)",
        "        return min(lons), min(lats), max(lons), max(lats)",
        "yc_computed_once",
    ),
    (
        "yesterdays_coordinates",
        "distance_closes_loop",
        "zip(self._waypoints, self._waypoints[1:], strict=False)",
        "zip(self._waypoints, self._waypoints[1:] + self._waypoints[:1], strict=False)",
        "yc_computed_once",
    ),
    (
        "recover_the_replicas",
        "apply_before_check",
        '        up = [rep for rep in self.replicas.values() if rep.up]\n        if len(up) < self.w:\n            raise QuorumError(f"{len(up)} of {self.w} replicas up")\n        version = self._versions.get(key, 0) + 1\n        self._versions[key] = version\n        for rep in up:\n            rep.data[key] = Record(version, value)',  # noqa: E501
        '        up = [rep for rep in self.replicas.values() if rep.up]\n        version = self._versions.get(key, 0) + 1\n        self._versions[key] = version\n        for rep in up:\n            rep.data[key] = Record(version, value)\n        if len(up) < self.w:\n            raise QuorumError(f"{len(up)} of {self.w} replicas up")',  # noqa: E501
        "rr_insufficient_replicas",
    ),
    (
        "recover_the_replicas",
        "version_used_on_refusal",
        '        up = [rep for rep in self.replicas.values() if rep.up]\n        if len(up) < self.w:\n            raise QuorumError(f"{len(up)} of {self.w} replicas up")\n        version = self._versions.get(key, 0) + 1\n        self._versions[key] = version',  # noqa: E501
        '        up = [rep for rep in self.replicas.values() if rep.up]\n        version = self._versions.get(key, 0) + 1\n        self._versions[key] = version\n        if len(up) < self.w:\n            raise QuorumError(f"{len(up)} of {self.w} replicas up")',  # noqa: E501
        "rr_insufficient_replicas",
    ),
    (
        "recover_the_replicas",
        "global_versions",
        "        version = self._versions.get(key, 0) + 1\n        self._versions[key] = version",
        "        version = sum(self._versions.values()) + 1\n        self._versions[key] = version",
        "rr_healthy",
    ),
    (
        "recover_the_replicas",
        "writes_down_replicas",
        "        for rep in up:\n            rep.data[key] = Record(version, value)",
        "        for rep in self.replicas.values():\n            rep.data[key] = Record(version, value)",  # noqa: E501
        "rr_outage",
    ),
    (
        "recover_the_replicas",
        "acks_all",
        "        return version, len(up)",
        "        return version, len(self.replicas)",
        "rr_outage",
    ),
    (
        "recover_the_replicas",
        "delete_removes",
        "    def delete(self, key: str) -> tuple[int, int]:\n        return self._write(key, None)",
        "    def delete(self, key: str) -> tuple[int, int]:\n        result = self._write(key, None)\n        for rep in self.replicas.values():\n            if rep.up:\n                rep.data.pop(key, None)\n        return result",  # noqa: E501
        "rr_tombstones",
    ),
    (
        "recover_the_replicas",
        "recover_repairs",
        "        self._replica(name).up = True",
        "        self._replica(name).up = True\n        self.anti_entropy()",
        "rr_reconnect_and_repair",
    ),
    (
        "recover_the_replicas",
        "read_down_ok",
        '        if not rep.up:\n            raise QuorumError(f"{name} is down")\n',
        "",
        "rr_outage",
    ),
    (
        "recover_the_replicas",
        "force_no_version",
        "        self._versions[key] = max(self._versions.get(key, 0), record.version)",
        "        pass",
        "rr_conflicts",
    ),
    (
        "recover_the_replicas",
        "repair_down_replicas",
        "        up = [rep for rep in self.replicas.values() if rep.up]\n        for key in sorted",
        "        up = list(self.replicas.values())\n        for key in sorted",
        "rr_down_replicas_untouched",
    ),
    (
        "recover_the_replicas",
        "value_breaks_tie",
        "            if len(winners) > 1:\n                report.conflicts.append(key)\n                continue\n            (winner,) = winners",  # noqa: E501
        '            winner = max(winners, key=lambda r: r.value or "")',
        "rr_conflicts",
    ),
    (
        "recover_the_replicas",
        "conflict_stops_repair",
        "                report.conflicts.append(key)\n                continue",
        "                report.conflicts.append(key)\n                break",
        "rr_conflicts",
    ),
    (
        "recover_the_replicas",
        "missing_counted_stale",
        "                if current is None:\n                    report.missing += 1\n                else:\n                    report.stale += 1",  # noqa: E501
        "                report.stale += 1",
        "rr_reconnect_and_repair",
    ),
    (
        "recover_the_replicas",
        "counts_unchanged",
        "                if current == winner:\n                    continue\n",
        "",
        "rr_healthy",
    ),
    (
        "recover_the_replicas",
        "converged_ignores_down",
        "        return all(rep.up for rep in replicas) and all(",
        "        return all(",
        "rr_randomized",
    ),
    (
        "recover_the_replicas",
        "converged_up_only",
        "        replicas = list(self.replicas.values())\n        return all(rep.up for rep in replicas) and all(",  # noqa: E501
        "        replicas = [rep for rep in self.replicas.values() if rep.up]\n        return all(",
        "rr_outage",
    ),
    (
        "recover_the_replicas",
        "bool_w",
        "        if type(w) is not int or not 1 <= w <= len(names):",
        "        if not isinstance(w, int) or not 1 <= w <= len(names):",
        "rr_validation",
    ),
    (
        "recover_the_replicas",
        "no_dup_names",
        "            or len(set(names)) != len(names)\n",
        "",
        "rr_validation",
    ),
    (
        "recover_the_replicas",
        "fail_unknown_ok",
        "    def fail(self, name: str) -> None:\n        self._replica(name).up = False",
        "    def fail(self, name: str) -> None:\n        if name in self.replicas:\n            self.replicas[name].up = False",  # noqa: E501
        "rr_down_replicas_untouched",
    ),
    (
        "recover_the_replicas",
        "tombstone_loses",
        "            newest = max(record.version for record in copies)",
        "            newest = max(record.version for record in copies if record.value is not None) if any(r.value is not None for r in copies) else max(record.version for record in copies)",  # noqa: E501
        "rr_tombstones",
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
