import { SimulationSchema } from "../../schemas/simulation";

export const yesterdaysWeatherSimulation = SimulationSchema.parse({
  id: "sim-yesterdays-weather",
  title: "The Forecast That Never Changed",
  description:
    "The Mesa station caches two functions with lru_cache: a route calculation over a fixed map, and a forecast fetched from a live service. Follow hits, misses and what happens when the world changes. An illustration of cache behaviour, not running Python.",
  category: "reliability",
  initialState: "fastest(start, end): cached, deterministic over the trail map; forecast(town): cached, reads the live weather service (currently 'clear')",
  learningObjective:
    "See a cache hit save real work for a deterministic function, then serve a stale answer for a function that depends on external state.",
  steps: [
    {
      id: "route-miss",
      title: "First route request: a miss",
      description: "An advisory asks fastest('mesa', 'sage'). Nothing is cached, so the route is computed: 95 minutes.",
      systemState: "fastest cache: {('mesa','sage'): 95}; hits=0, misses=1",
      metrics: { routeHits: 0, routeMisses: 1, forecastCalls: 0, staleAnswers: 0 },
      explanation: "A miss does the full work and stores the result under the arguments, which must be hashable to be stored.",
    },
    {
      id: "route-hits",
      title: "Thousands of repeats: hits",
      description: "The same route is asked for 999 more times during the morning.",
      systemState: "fastest cache unchanged; hits=999, misses=1; each hit costs a dictionary lookup",
      metrics: { routeHits: 999, routeMisses: 1, forecastCalls: 0, staleAnswers: 0 },
      explanation: "The function is deterministic: over a fixed map, the same towns always give the same answer, so every hit is correct. This is what lru_cache is for.",
    },
    {
      id: "forecast-cached",
      title: "The forecast is cached too",
      description: "forecast('mesa') calls the weather service once and stores 'clear'.",
      systemState: "forecast cache: {('mesa',): 'clear'}; weather service: 'clear'",
      metrics: { routeHits: 999, routeMisses: 1, forecastCalls: 1, staleAnswers: 0 },
      explanation: "Right now the cached answer matches the world, so nothing looks wrong. The function's result depends on the service, not only on its argument.",
    },
    {
      id: "storm-arrives",
      title: "A dust storm arrives",
      description: "The weather service now reports 'dust storm' for mesa. Advisories call forecast('mesa') 200 more times.",
      systemState: "weather service: 'dust storm'; forecast cache still 'clear'; 200 hits, 0 calls to the service",
      metrics: { routeHits: 999, routeMisses: 1, forecastCalls: 1, staleAnswers: 200 },
      explanation: "Every call is a cache hit, so the service is never asked again. lru_cache has no expiry: the entry lives until evicted or cleared. Stale external state produces no error at all.",
    },
    {
      id: "map-reload",
      title: "The trail map is reloaded",
      description: "The storm closes the gulch-sage trail, and the map is reloaded with the new times. Without cache_clear(), fastest('mesa','sage') still returns 95.",
      systemState: "map changed; fastest cache still holds 95; after fastest.cache_clear(): recomputed as 110",
      metrics: { routeHits: 1000, routeMisses: 2, forecastCalls: 1, staleAnswers: 201 },
      explanation: "Even a deterministic function goes stale when its inputs change outside its arguments. Invalidate the cache when the data behind it changes. The forecast should never have been cached.",
    },
  ],
});
