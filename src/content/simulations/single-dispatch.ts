import { SimulationSchema } from "../../schemas/simulation";

/** Different Signals, Different Routes: Runtime Type Dispatch with singledispatch (issue 329). */
export const singleDispatchSimulation = SimulationSchema.parse({
  id: "sim-single-dispatch",
  title: "The Sorting Chute",
  description:
    "Send five raw field values through a normalizer and watch which implementation each one reaches.",
  category: "reliability",
  initialState:
    "normalize() has implementations for str, int and float, and a base function that raises TypeError. A stuck sensor is about to send True.",
  learningObjective:
    "Predict singledispatch's choice from the runtime type and its MRO, and see why bool needs its own registration.",
  steps: [
    {
      id: "exact-match",
      title: "Exact matches",
      description:
        "\"  KX-7 \" and -14.074 arrive. str and float each have a registration.",
      systemState:
        "ROUTED: \"KX-7\" and -14.07.",
      metrics: { values: 2, routed: 2, fell_back: 0 },
      explanation:
        "singledispatch looks at the runtime type of the first positional argument and finds an exact registration.",
    },
    {
      id: "bool-trap",
      title: "Incident: True becomes a reading",
      description:
        "The stuck sensor sends True. There is no bool registration; bool's MRO is (bool, int, object).",
      systemState:
        "BROKEN: True took int's route and was stored as 1.0 dB.",
      metrics: { values: 1, routed_wrongly: 1 },
      explanation:
        "With no exact match, the most specific registered class in the MRO wins. For bool that's int.",
    },
    {
      id: "register-bool",
      title: "Repair: register bool itself",
      description:
        "A bool implementation that raises TypeError is registered. True arrives again.",
      systemState:
        "REFUSED: TypeError, bool is not a reading.",
      metrics: { values: 1, refused: 1 },
      explanation:
        "bool is more specific than int, so its registration takes precedence.",
    },
    {
      id: "subclass",
      title: "A subclass shares a route",
      description:
        "StationCode(\"  KX-9\"), a str subclass, arrives.",
      systemState:
        "ROUTED: \"KX-9\" through the str implementation.",
      metrics: { values: 1, routed: 1 },
      explanation:
        "Subclasses follow the MRO to the nearest registration, which is usually what you want.",
    },
    {
      id: "fallback",
      title: "Nobody planned for bytes",
      description:
        "b\"KX-7\" arrives from an old relay.",
      systemState:
        "REFUSED: the base function raises TypeError naming bytes.",
      metrics: { values: 1, fell_back: 1 },
      explanation:
        "The base function is the route for every unregistered type, so it should fail loudly instead of passing the value through.",
    },
  ],
});
