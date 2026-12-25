import { LessonSchema } from "../../schemas/lesson";

/** Issue 324: the cached_property section of Redundancy Is Not Resilience, expanded into its own lesson. */
export const yesterdaysCoordinatesLesson = LessonSchema.parse({
  id: "lesson-yesterdays-coordinates",
  slug: "yesterdays-coordinates",
  title: "Yesterday's Coordinates: Cached Properties, Derived State, and Invalidation",
  summary:
    "A route's distance is cached the first time it's read, and stays the same after a waypoint is added. Learn exactly what cached_property stores and where, invalidate derived state when inputs change, protect it from mutable inputs, and handle the cases it can't: slots, threads and failed calculations.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-yesterdays-coordinates",
  estimatedMinutes: 25,
  learningObjectives: [
    "Explain how cached_property computes lazily and stores the result in the instance __dict__, and why that needs an instance dictionary.",
    "Invalidate derived values whenever an input changes, and protect them from mutable inputs changed behind the object's back.",
    "Show that a failed calculation isn't cached and that instances cache independently.",
    "Explain why cached_property has no lock since Python 3.12, and protect a computation that must run once.",
    "Compare cached_property with property, lru_cache and an external cache.",
  ],
  prerequisites: [
    "Carved in Stone: Dataclasses and Value Objects",
    "The Gatekeeper: Reusable Attribute Validation with Python Descriptors",
    "Yesterday's Orders: Version-Aware Caching",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The dispatch desk shows each route's total distance and bounding box. Computing them means walking every leg, so the code caches them with functools.cached_property, and they stay correct right up until someone adds a waypoint. Yesterday's Orders covered caches shared across requests. This lesson is the smallest cache there is, one value on one object, and it goes stale for the same reasons.",
    },
    {
      type: "text",
      content:
        "1. What cached_property stores. cached_property is a non-data descriptor (The Gatekeeper). On first access it runs the method and stores the result in the instance's __dict__ under the same name. From then on, normal attribute lookup finds the instance attribute first and the method never runs again. That's lazy evaluation and per-instance caching in one line. It also explains the rules: del obj.name removes the stored value so the next access recomputes, each instance has its own value, and an exception during the calculation stores nothing.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import cached_property


class PropagationPath:
    def __init__(self, distance_km: float):
        self._distance_km = distance_km
        self.calculations = 0

    @property
    def distance_km(self) -> float:
        return self._distance_km

    @distance_km.setter
    def distance_km(self, value: float) -> None:
        self._distance_km = value
        self.__dict__.pop("distance_miles", None)    # the input changed: drop what depends on it

    @cached_property
    def distance_miles(self) -> float:
        self.calculations += 1
        return self._distance_km * 0.621371`,
      explanation:
        "distance_miles is cached. distance_km is a property with a setter, and the setter invalidates by popping the cached name from __dict__, which works whether or not the value has been computed yet (del would raise AttributeError if it hadn't).",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import cached_property

import pytest
from path import PropagationPath


def test_computed_once_and_stored_on_the_instance():
    path = PropagationPath(1500)
    assert path.distance_miles == path.distance_miles
    assert path.calculations == 1
    assert "distance_miles" in vars(path)            # the cache is just an instance attribute
    del path.distance_miles                          # deleting it forces a recompute
    path.distance_miles
    assert path.calculations == 2


def test_each_instance_has_its_own_value():
    near, far = PropagationPath(100), PropagationPath(9000)
    assert near.distance_miles != far.distance_miles
    assert near.calculations == far.calculations == 1


def test_a_failed_calculation_is_not_cached():
    class Station:
        def __init__(self):
            self.attempts, self.ready = 0, False

        @cached_property
        def calibration(self):
            self.attempts += 1
            if not self.ready:
                raise RuntimeError("sensor warming up")
            return 0.98

    station = Station()
    with pytest.raises(RuntimeError):
        station.calibration
    station.ready = True
    assert station.calibration == 0.98
    assert station.attempts == 2                     # the exception left nothing behind`,
      explanation:
        "The cache is visible in vars(path): it really is just an instance attribute. The failed-calculation test shows the other half: the exception left nothing behind, so the second access tried again.",
    },
    {
      type: "text",
      content:
        "2. Invalidation, and inputs you don't control. A cached value is correct only while its inputs are unchanged, and cached_property never checks them. Every way of changing an input has to invalidate what depends on it. That's easy when the inputs are attributes behind setters or methods. It's impossible when an input is a mutable object someone else holds: if the constructor keeps the caller's list, appending to that list changes the inputs with no code of yours running. Copy inputs into immutable values on the way in (a tuple, or a frozen dataclass from Carved in Stone), and keep the only ways to change them inside the class.",
    },
    {
      type: "code",
      language: "python",
      code: `from functools import cached_property

from path import PropagationPath


def test_without_invalidation_the_value_goes_stale():
    class Naive:
        def __init__(self, km):
            self.distance_km = km

        @cached_property
        def distance_miles(self):
            return self.distance_km * 0.621371

    path = Naive(1500)
    before = path.distance_miles
    path.distance_km = 3000
    assert path.distance_miles == before             # stale: nothing told the cache


def test_a_setter_invalidates():
    path = PropagationPath(1500)
    path.distance_miles
    path.distance_km = 3000
    assert path.distance_miles == 3000 * 0.621371
    assert path.calculations == 2


def test_a_mutable_input_changes_behind_your_back():
    class Leg:
        def __init__(self, waypoints):
            self.waypoints = waypoints               # the caller's list, not a copy

        @cached_property
        def stops(self):
            return len(self.waypoints)

    points = ["Flagstaff", "Winslow"]
    leg = Leg(points)
    assert leg.stops == 2
    points.append("Gallup")                          # no setter runs: no invalidation
    assert leg.stops == 2 and len(leg.waypoints) == 3
    # Copy inputs to a tuple on the way in, or don't cache values derived from them.`,
      explanation:
        "The naive class goes stale after distance_km changes. The setter version recomputes. The last test is the trap that setters can't fix: the caller's list grows to three stops while the cached count stays at two.",
    },
    {
      type: "text",
      content:
        "3. Limits. cached_property needs an instance __dict__, so a class with __slots__ and no __dict__ slot raises TypeError on first access. Since Python 3.12 it has no lock: two threads that read the attribute at the same moment can both run the method, and the last one to finish wins. For a pure calculation that wastes work. For a method that opens a connection or calls a paid API, it does the side effect twice. A value that must be computed once per instance under threads needs its own lock, with a second check inside it. Two alternatives are often reached for and differ: property recomputes on every access, which is fine for cheap values and never stale. lru_cache on a method caches at class level, keyed by self, so the cache keeps every instance alive (Ghosts in the Registry) until it's cleared.",
    },
    {
      type: "code",
      language: "python",
      code: `import threading
from functools import cached_property, lru_cache

import pytest


def test_slots_leave_nowhere_to_cache():
    class Compact:
        __slots__ = ("km",)

        def __init__(self, km):
            self.km = km

        @cached_property
        def miles(self):
            return self.km * 0.621371

    with pytest.raises(TypeError):                   # no instance __dict__ to store it in
        Compact(10).miles


def test_two_threads_can_both_compute_it():
    both_inside = threading.Barrier(2, timeout=2)

    class Expensive:
        def __init__(self):
            self.runs = 0

        @cached_property
        def profile(self):
            self.runs += 1
            both_inside.wait()                       # passes only if two threads are in here at once
            return [1.0, 2.0]

    shared = Expensive()
    threads = [threading.Thread(target=lambda: shared.profile) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert shared.runs == 2                          # Python 3.12 removed the lock


def test_lru_cache_on_a_method_keeps_instances_alive():
    import gc
    import weakref

    class Report:
        @lru_cache(maxsize=None)
        def total(self):
            return 42

    report = Report()
    report.total()
    ref = weakref.ref(report)
    del report
    gc.collect()
    assert ref() is not None                         # the class-level cache still holds self
    Report.total.cache_clear()
    gc.collect()
    assert ref() is None`,
      explanation:
        "The barrier inside the method only opens when two threads are in it at once, which proves both computed the value. With a lock around the calculation, the barrier would time out instead. The lru_cache test uses a weak reference to show the instance surviving del until cache_clear().",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Python 3.12 removed cached_property's internal lock, which had serialized every instance of a class behind one lock. If you need exactly-once computation under threads, protect it yourself: take a per-instance lock, check again for a stored value, and only then compute.",
    },
    {
      type: "text",
      content:
        "15-MINUTE LAB: Yesterday's Coordinates, a graded challenge in the Proving Grounds. Build Route: an immutable copy of validated waypoints, cached distance_km and bounding_box, invalidation on every change (and none when a change is rejected), a failed bounding box that's never cached, and an elevation profile computed once even when eight threads ask at the same moment.",
    },
    {
      type: "text",
      content:
        "4. Debrief. cached_property is a fast, honest cache with no opinion about freshness: it remembers until you tell it to forget. List every input a cached value depends on, make each one change only through code that invalidates, copy mutable inputs on the way in, and choose a lock or a different tool when the calculation has side effects. The next lesson brings the replication ideas from this module back together and asks whether the cluster can prove it recovered.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: What's the difference between @property and @functools.cached_property? A property runs its method on every access. cached_property runs it once per instance and stores the result in the instance __dict__, so later reads are plain attribute lookups. Follow-up: when does that go wrong? When an input changes without invalidating (del obj.attr or pop it from __dict__), when an input is a mutable object shared with the caller, when the class uses __slots__, and under threads, since it has no lock in Python 3.12 and later.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A cached value is a copy of a conclusion. Know every input it was drawn from, and make changing any of them also forget the conclusion.",
    },
  ],
  simulationId: "sim-yesterdays-coordinates",
  quizId: "quiz-yesterdays-coordinates",
  tags: ["functools", "caching", "invalidation", "descriptors", "python"],
  published: true,
  version: 1,
});
