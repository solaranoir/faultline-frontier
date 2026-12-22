import { SimulationSchema } from "../../schemas/simulation";

/** Issue 338: a new simulation for the dataclasses section of Correct at the Boundary. */
export const dataclassesAndValueObjectsSimulation = SimulationSchema.parse({
  id: "sim-dataclasses-and-value-objects",
  title: "The Audit Trail That Rewrote Itself",
  description:
    "Follow the correction tool's audit trail through a shared mutable reading, a frozen fix, a list hiding inside it, a shared default, and readings that should never have existed.",
  category: "concurrency",
  initialState:
    "Observation 42's reading is -15 dB from receiver KK7QEA. Before each correction, the tool appends the current reading to the observation's history.",
  learningObjective:
    "See how value objects that are frozen, hold immutable fields and validate themselves keep shared data trustworthy.",
  steps: [
    {
      id: "shared-mutable",
      title: "Incident: History shows only the corrected value",
      description:
        "The tool appends the reading object to history, then sets reading.signal_db = -12. History and observation hold the same object, so the history entry now says -12 too.",
      systemState: "BROKEN: the audit trail has no record of the original -15 dB reading.",
      metrics: { history_entries: 1, original_values_kept: 0, objects: 1 },
      explanation:
        "A value that can be changed after it is shared is a hidden shared variable.",
    },
    {
      id: "frozen",
      title: "Repair: Freeze the reading, replace to correct",
      description:
        "SignalReading becomes @dataclass(frozen=True, slots=True). Assigning signal_db raises FrozenInstanceError; the tool builds the corrected reading with dataclasses.replace.",
      systemState: "FIXED: history keeps the -15 dB object; the observation holds a new -12 dB object.",
      metrics: { history_entries: 1, original_values_kept: 1, objects: 2 },
      explanation:
        "To change a value object, make a new one. Everything holding the old one still sees the old value.",
    },
    {
      id: "shallow",
      title: "Incident: Tags change in the history",
      description:
        "Readings carry tags: list[str]. A tagging script appends \"interference\" to the current reading's tags, and the history entry, which shares the list after replace copied the field, shows it too. Hashing the reading also fails.",
      systemState: "FIXED: tags become tuple[str, ...], converted from any iterable in __post_init__.",
      metrics: { frozen_fields: 4, mutable_fields_before: 1, mutable_fields_after: 0 },
      explanation:
        "frozen stops assignment, not mutation of the objects inside. Hold tuples, frozensets and other frozen values.",
    },
    {
      id: "shared-default",
      title: "Incident: Every logbook has the same notes",
      description:
        "A hand-written Logbook class has def __init__(self, station, notes=[]). The default list is created once, so a note added at the north station appears in the south station's logbook.",
      systemState: "FIXED: the dataclass uses field(default_factory=list), so each logbook gets its own list.",
      metrics: { logbooks: 2, lists_before: 1, lists_after: 2 },
      explanation:
        "A default is created once and shared. default_factory creates a new one per instance; dataclasses refuse list, dict and set defaults outright.",
    },
    {
      id: "invariants",
      title: "Incident: Readings that can't exist",
      description:
        "An import script creates SignalReading(\"fast\", 999, \"\"). The dataclass accepts it, because annotations are not checked, and a 999 dB reading reaches a forecast.",
      systemState: "FIXED: __post_init__ rejects signals outside -200 to 50 dB, non-numbers and empty receivers with ValueError.",
      metrics: { invalid_created_before: 3, invalid_created_after: 0 },
      explanation:
        "Dataclasses structure data but do not validate it. Enforce invariants explicitly so an invalid value can never be constructed.",
    },
  ],
});
