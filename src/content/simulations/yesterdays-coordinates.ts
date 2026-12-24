import { SimulationSchema } from "../../schemas/simulation";

/** Yesterday's Coordinates: Cached Properties, Derived State, and Invalidation (issue 324). */
export const yesterdaysCoordinatesSimulation = SimulationSchema.parse({
  id: "sim-yesterdays-coordinates",
  title: "The Route That Didn't Grow",
  description:
    "Cache a route's distance with cached_property, then add a waypoint, change the caller's list, fail a calculation and ask from two threads at once.",
  category: "reliability",
  initialState:
    "A route from Flagstaff to Winslow caches distance_km and bounding_box with functools.cached_property.",
  learningObjective:
    "See where cached_property stores values, why every input change must invalidate, why mutable inputs need copying, and what has no lock since Python 3.12.",
  steps: [
    {
      id: "cached",
      title: "The first read",
      description:
        "The desk reads distance_km twice.",
      systemState:
        "The method runs once. The value is now an attribute in the route's __dict__.",
      metrics: { calculations: 1, reads: 2 },
      explanation:
        "cached_property is a non-data descriptor: once the instance attribute exists, the method never runs again.",
    },
    {
      id: "stale",
      title: "A waypoint is added",
      description:
        "Gallup is appended to the waypoints, without invalidating.",
      systemState:
        "distance_km still shows the two-stop distance.",
      metrics: { waypoints: 3, cached_distance_stops: 2 },
      explanation:
        "cached_property never looks at its inputs again. Every change must forget what depended on it.",
    },
    {
      id: "shared-list",
      title: "The caller's list changes",
      description:
        "The route kept the caller's list; the caller appends a stop to it.",
      systemState:
        "No setter ran, so nothing was invalidated. Copying to a tuple on the way in would have prevented it.",
      metrics: { invalidations: 0, stale_values: 1 },
      explanation:
        "Mutable inputs held by someone else can change behind any invalidation scheme.",
    },
    {
      id: "failed",
      title: "A calculation fails",
      description:
        "An empty route's bounding_box raises ValueError; a waypoint is then added.",
      systemState:
        "The next read computes it successfully. The exception was never stored.",
      metrics: { attempts: 2, cached_failures: 0 },
      explanation:
        "Only a returned value is cached, so a failure is retried on the next access.",
    },
    {
      id: "threads",
      title: "Two threads at once",
      description:
        "Two threads read elevation_profile at the same moment.",
      systemState:
        "Both run the lookup. Since Python 3.12, cached_property has no lock.",
      metrics: { threads: 2, lookups: 2 },
      explanation:
        "For computations with side effects or a cost, add a per-instance lock and check again inside it.",
    },
  ],
});
