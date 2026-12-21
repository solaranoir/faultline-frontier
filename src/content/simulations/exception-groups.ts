import { SimulationSchema } from "../../schemas/simulation";

/** Issue 322: new simulation for the ExceptionGroup lesson. */
export const exceptionGroupsSimulation = SimulationSchema.parse({
  id: "sim-exception-groups",
  title: "Forty Records, Nine Problems",
  description:
    "The land office's survey import goes from one error per run to a full report, then learns to tell bad records from real bugs.",
  category: "reliability",
  initialState:
    "A batch of 40 survey records arrives. Nine are invalid; one exposes a bug in the upstream parser.",
  learningObjective:
    "Use ExceptionGroup and except* to report every failure at once, count leaves correctly, and keep unexpected failures from being reported as bad data.",
  steps: [
    {
      id: "first-error-only",
      title: "Incident: Ten runs for nine records",
      description:
        "The validator raises on the first bad record. The surveyor fixes it, reruns, and meets the next one.",
      systemState:
        "SLOW: 10 runs to find 9 problems; each run reports exactly one.",
      metrics: { invalid_records: 9, runs_needed: 10 },
      explanation:
        "Each error was real and clear. The code could only report one exception at a time.",
    },
    {
      id: "collect-all",
      title: "Repair: Collect every failure",
      description:
        'check_all() validates every record, collects each Exception, and raises one ExceptionGroup: "9 of 40 records invalid".',
      systemState: "FIXED: one run reports all nine problems.",
      metrics: { runs_needed: 1, reported: 9 },
      explanation:
        "ExceptionGroup needs no event loop. Use it whenever independent failures are worth reporting together.",
    },
    {
      id: "nested",
      title: "Discovery: One record, two problems",
      description:
        "Record 17 raises its own group (missing station, missing time). The batch group has 9 members, but 10 individual failures.",
      systemState:
        "MISCOUNTED: len(group.exceptions) says 9; the leaves say 10.",
      metrics: { top_level: 9, leaves: 10 },
      explanation:
        "Count leaves, not top-level members. except* and split() match leaves at any depth.",
    },
    {
      id: "except-star",
      title: "Policy: Handle the expected kind",
      description:
        "import_batch() handles except* ValueError, rejecting the batch with every reason. A TypeError from a parser bug is not handled and propagates.",
      systemState:
        "SEPARATED: 10 validation reasons reported; 1 TypeError raised to the on-call engineer.",
      metrics: { reasons_reported: 10, bugs_propagated: 1 },
      explanation:
        "except* Exception would have turned the parser bug into a validation message. Handle only what you expect.",
    },
    {
      id: "taskgroup-subset",
      title: "Async: How many failures arrive?",
      description:
        "The import moves to concurrent checks in a TaskGroup. Two checks fail in the same event-loop step; a third would have failed one await later but is cancelled first.",
      systemState:
        "PARTIAL: the group holds 2 failures; the third never happened.",
      metrics: { failures_raised: 2, cancelled_before_failing: 1 },
      explanation:
        "A TaskGroup collects the failures that happened before it cancelled the rest. Handle any subset, and don't test for an exact count.",
    },
  ],
});
