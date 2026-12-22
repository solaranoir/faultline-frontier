import { SimulationSchema } from "../../schemas/simulation";

/** The Gatekeeper: Reusable Attribute Validation with Python Descriptors (issue 329). */
export const descriptorsSimulation = SimulationSchema.parse({
  id: "sim-descriptors",
  title: "The Gate Every Value Passes",
  description:
    "Watch three versions of a receiver's gain setting handle a late NaN, two receivers, and a rejected value.",
  category: "reliability",
  initialState:
    "Receiver.gain_db must be a finite number from -20 to 60 dB. Two receivers, A and B, are configured at 12 and -3.",
  learningObjective:
    "See how lookup precedence and per-instance storage decide whether validation holds.",
  steps: [
    {
      id: "init-only",
      title: "Incident: validated once",
      description:
        "The check lives in __init__. Later, a tuning script runs a.gain_db = float(\"nan\").",
      systemState:
        "BROKEN: A's gain is NaN; nothing checked the later assignment.",
      metrics: { assignments: 2, validated: 1 },
      explanation:
        "A plain attribute assignment writes straight to the instance's __dict__.",
    },
    {
      id: "shared-slot",
      title: "Incident: one value for everyone",
      description:
        "A validating descriptor stores the value on itself. a.gain_db = 30, then b.gain_db = 40.",
      systemState:
        "BROKEN: A now reports 40; both receivers share one slot on the class-level descriptor.",
      metrics: { receivers: 2, distinct_values: 1 },
      explanation:
        "The descriptor object belongs to the class, so anything stored on it is shared by every instance.",
    },
    {
      id: "non-data",
      title: "Incident: the descriptor stops being asked",
      description:
        "Another version defines only __get__ and validates in a helper. a.gain_db = 75 is assigned directly.",
      systemState:
        "BROKEN: 75 lands in A's __dict__, which now outranks the descriptor.",
      metrics: { assignments: 1, validated: 0 },
      explanation:
        "Without __set__, it's a non-data descriptor, and the instance's __dict__ takes precedence.",
    },
    {
      id: "data-descriptor",
      title: "Repair: a data descriptor with per-instance storage",
      description:
        "Bounded defines __set_name__, __get__ and __set__, validates first and stores float(value) in instance.__dict__[self.name].",
      systemState:
        "CORRECT: A is 12.0, B is -3.0, and every assignment is checked.",
      metrics: { receivers: 2, distinct_values: 2 },
      explanation:
        "A data descriptor outranks the instance's __dict__, so it sees every write, while the value itself lives on the instance.",
    },
    {
      id: "rejected",
      title: "A rejected value changes nothing",
      description:
        "a.gain_db = True, then a.gain_db = 61.",
      systemState:
        "REFUSED: TypeError, then ValueError naming gain_db; A is still 12.0.",
      metrics: { rejected: 2, gain_db: 12 },
      explanation:
        "Check everything before storing anything, and reject bool explicitly.",
    },
  ],
});
