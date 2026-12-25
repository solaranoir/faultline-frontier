"""Grading tests for challenge-yesterdays-coordinates. Runs inside the sandbox.

Test function names are test_<testId>; the harness reports them by testId.
"""

import threading
import time

import pytest
from solution import Route, haversine_km

A, B, C, D = (36.1, -112.1), (35.2, -111.6), (34.5, -112.4), (33.4, -111.9)


def flat(points):
    return [float(len(points))] * len(points)


def test_yc_computed_once():
    route = Route([A, B, C], flat)
    expected = haversine_km(A, B) + haversine_km(B, C)
    assert route.distance_km == pytest.approx(expected)
    assert route.distance_km == pytest.approx(expected)
    assert route.calculations["distance_km"] == 1
    assert route.bounding_box == (34.5, -112.4, 36.1, -111.6)
    assert route.bounding_box == (34.5, -112.4, 36.1, -111.6)
    assert route.calculations["bounding_box"] == 1


def test_yc_invalidation():
    route = Route([A, B], flat)
    route.invalidate()  # nothing cached yet: must not fail
    first = route.distance_km
    _ = route.bounding_box
    route.add_waypoint(C)
    assert route.distance_km == pytest.approx(first + haversine_km(B, C)), (
        "a changed input invalidates"
    )
    assert route.bounding_box == (34.5, -112.4, 36.1, -111.6)
    assert route.calculations == {"distance_km": 2, "bounding_box": 2, "elevation_profile": 0}
    route.replace_waypoints([C, D])
    assert route.distance_km == pytest.approx(haversine_km(C, D))
    assert route.bounding_box == (33.4, -112.4, 34.5, -111.9)
    route.invalidate()
    _ = route.distance_km
    assert route.calculations["distance_km"] == 4
    assert route.calculations["bounding_box"] == 3


def test_yc_mutable_input():
    points = [A, B]
    route = Route(points, flat)
    before = route.distance_km
    points.append(C)
    points[0] = D
    assert route.waypoints == (A, B) and isinstance(route.waypoints, tuple)
    assert route.distance_km == before
    with pytest.raises(AttributeError):
        route.waypoints = (C, D)
    listed = Route([list(A), list(B)], flat)
    assert listed.waypoints == (A, B)


def test_yc_failed_calculation():
    route = Route([], flat)
    with pytest.raises(ValueError):
        _ = route.bounding_box
    with pytest.raises(ValueError):
        _ = route.bounding_box
    assert route.calculations["bounding_box"] == 2, "a failed calculation is never cached"
    assert route.distance_km == 0
    route.add_waypoint(A)
    assert route.bounding_box == (36.1, -112.1, 36.1, -112.1)


def test_yc_independent_instances():
    one, two = Route([A, B], flat), Route([C, D], flat)
    assert one.distance_km != two.distance_km
    one.add_waypoint(C)
    assert two.calculations["distance_km"] == 1
    _ = two.distance_km
    assert two.calculations["distance_km"] == 1
    assert one.distance_km == pytest.approx(haversine_km(A, B) + haversine_km(B, C))


def test_yc_thread_safe_profile():
    calls = []

    def slow_lookup(points):
        calls.append(points)
        time.sleep(0.05)
        return [1.0, 2.0]

    route = Route([A, B], slow_lookup)
    gate = threading.Barrier(8)
    results = []

    def worker():
        gate.wait()
        results.append(route.elevation_profile)

    threads = [threading.Thread(target=worker) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(5)
    assert len(results) == 8 and all(r is results[0] for r in results)
    assert len(calls) == 1, "eight threads at once still compute the profile once"
    assert route.calculations["elevation_profile"] == 1
    _ = route.elevation_profile
    assert len(calls) == 1
    route.add_waypoint(C)
    _ = route.elevation_profile
    assert len(calls) == 2 and calls[-1] == (A, B, C)


def test_yc_invalidate_only_cached():
    route = Route([A, B], flat)
    _ = route.distance_km
    _ = route.elevation_profile
    keep = {k: v for k, v in vars(route).items() if k not in ("distance_km", "bounding_box")}
    route.invalidate()
    assert "distance_km" not in vars(route)
    for key, value in keep.items():
        if key in vars(route):
            assert vars(route)[key] is value
    assert route.calculations["distance_km"] == 1
    assert route.waypoints == (A, B)
    _ = route.elevation_profile
    assert route.calculations["elevation_profile"] == 2, "invalidate() clears the profile too"


def test_yc_validation():
    for bad in ([(91, 0)], [(0, 181)], [(0,)], [(0, 0, 0)], [(True, 0)], [("1", 2)]):
        with pytest.raises(ValueError):
            Route(bad, flat)
    route = Route([A], flat)
    _ = route.distance_km
    with pytest.raises(ValueError):
        route.add_waypoint((0, 200))
    _ = route.distance_km
    assert route.waypoints == (A,) and route.calculations["distance_km"] == 1, (
        "a rejected change leaves the route and its cache alone"
    )
    Route([(90, 180), (-90, -180)], flat)
