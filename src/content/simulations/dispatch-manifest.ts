import { SimulationSchema } from "../../schemas/simulation";

/** The Dispatch Manifest: TypedDict and Boundary Validation (issue 337). */
export const dispatchManifestSimulation = SimulationSchema.parse({
  id: "sim-dispatch-manifest",
  title: "The Report That Hit a Missing Key",
  description:
    "Follow three radio observations, one complete, one without a signal strength and one with a null note, through code that confuses absent with null, then through a validator.",
  category: "reliability",
  initialState:
    "Observations arrive as JSON. signal_db may be absent; operator_note is always present but may be null. The overnight report averages signal strength and counts notes.",
  learningObjective:
    "See how absent and null differ, what TypedDict and mypy catch, and why the boundary still needs runtime validation.",
  steps: [
    {
      id: "crash",
      title: "The overnight report",
      description:
        "The report reads obs['signal_db'] for every observation. The second one has no signal_db.",
      systemState:
        "CRASH: KeyError: 'signal_db'. mypy had accepted the line.",
      metrics: { observations: 3, processed: 1, mypy_errors: 0 },
      explanation:
        "mypy doesn't flag indexing a NotRequired key. Use .get() or an in check.",
    },
    {
      id: "null",
      title: "Null is a value",
      description:
        "The note counter calls len(obs['operator_note']). The third observation's note is null.",
      systemState:
        "CAUGHT EARLY: mypy reports len() on str | None [arg-type].",
      metrics: { mypy_errors: 1, runtime_errors_avoided: 1 },
      explanation:
        "A nullable value is a type mypy can see. Check for None before use.",
    },
    {
      id: "erased",
      title: "A wrong dict, annotated",
      description:
        "A provider sends frequency_khz as the string '7074' and the code annotates the parsed JSON as an Observation.",
      systemState:
        "ACCEPTED: at runtime a TypedDict is a plain dict, and nothing checked it.",
      metrics: { runtime_checks: 0, bad_values_stored: 1 },
      explanation:
        "Type annotations on parsed JSON are a promise nobody verified.",
    },
    {
      id: "validate",
      title: "Validate at the boundary",
      description:
        "parse_observation checks keys and types as the JSON arrives, using the TypedDict's required and optional key sets.",
      systemState:
        "REJECTED: frequency_khz must be a positive number. Valid observations pass with absent keys left absent.",
      metrics: { rejected: 1, accepted: 3, invented_defaults: 0 },
      explanation:
        "Check once where data enters; then the TypedDict describes what the rest of the code may rely on.",
    },
  ],
});
