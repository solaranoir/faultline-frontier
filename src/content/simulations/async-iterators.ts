import { SimulationSchema } from "../../schemas/simulation";

/** Issue 322: new simulation for the async-iterator lesson. */
export const asyncIteratorsSimulation = SimulationSchema.parse({
  id: "sim-async-iterators",
  title: "The Night the Link Dropped",
  description:
    "Radio observations arrive in pages all night. Move from download-then-process to streaming, survive a dropped link, stop early cleanly, and resume without double counting.",
  category: "network",
  initialState:
    "The radio link delivers 4,800 observations overnight in pages of 3. The link drops at 3 a.m.",
  learningObjective:
    "Use async generators to process data as it arrives, keep partial results, release resources on early exit, and resume from a checkpoint.",
  steps: [
    {
      id: "download-then-process",
      title: "Incident: Four hours lost",
      description:
        "The collector downloads everything into a list before processing. At 3 a.m. the link drops; the exception discards the list.",
      systemState:
        "BROKEN: 0 observations processed; 2,400 received and thrown away.",
      metrics: { received: 2400, processed: 0 },
      explanation:
        "Data that arrives over time should be handled as it arrives, not after the last item.",
    },
    {
      id: "stream",
      title: "Repair: Stream with an async generator",
      description:
        "readings() fetches a page only when the consumer asks for more and yields one observation at a time; async for processes each as it comes.",
      systemState:
        "STREAMING: at most one page in memory; processing starts with the first observation.",
      metrics: { pages_in_memory: 1, first_processed_after_ms: 40 },
      explanation:
        "Async generators are pull-based: the consumer sets the pace, and the generator never runs ahead.",
    },
    {
      id: "partial-delivery",
      title: "Failure: The link drops mid-stream",
      description:
        "The ConnectionError surfaces inside async for at page 801. Everything before it was already processed.",
      systemState:
        "PARTIAL: 2,400 observations processed and kept; the error reaches the consumer.",
      metrics: { processed: 2400, lost: 0 },
      explanation:
        "Streaming keeps the work done before a failure. A test should check the order and what was kept.",
    },
    {
      id: "early-exit",
      title: "Leak: Stopping early",
      description:
        "A dashboard reads only the first 10 observations and breaks. The generator's finally hasn't run, so the radio connection stays open until garbage collection.",
      systemState:
        "FIXED with aclosing(): the connection closes as soon as the dashboard stops reading.",
      metrics: {
        open_connections_before_fix: 37,
        open_connections_after_fix: 0,
      },
      explanation:
        "break suspends an async generator; it doesn't close it. aclosing() runs its cleanup immediately.",
    },
    {
      id: "resume",
      title: "Recovery: Resume from the checkpoint",
      description:
        "After reconnecting, the collector asks to start at the checkpoint (id 2400). The station resends ids 2398 and 2399; the collector discards them.",
      systemState:
        "RESUMED: every observation processed exactly once; reconnects bounded at 3.",
      metrics: {
        checkpoint: 2400,
        duplicates_discarded: 2,
        processed_twice: 0,
      },
      explanation:
        "Advance the checkpoint after handling a record, discard anything below it, and give up loudly after a bounded number of reconnects.",
    },
  ],
});
