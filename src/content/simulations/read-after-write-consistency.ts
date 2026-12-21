import { SimulationSchema } from "../../schemas/simulation";

/** Issue 325: Out of Time's stale-replica step, expanded. */
export const readAfterWriteConsistencySimulation = SimulationSchema.parse({
  id: "sim-read-after-write-consistency",
  title: "The Name That Didn't Stick",
  description:
    "Follow one profile update through a primary and a lagging replica: the stale read, a test that passed by accident, the read-your-writes repair, and the readers who may still see old news.",
  category: "database",
  initialState:
    "The registry writes to a primary and serves most reads from a replica that applies changes asynchronously, usually within 100 ms and sometimes 300 ms behind.",
  learningObjective:
    "See why a successful write may not be visible, how read-your-writes is implemented and tested, and where eventual consistency is acceptable.",
  steps: [
    {
      id: "stale-replica",
      title: "Incident 1: The write that vanished",
      description: "POST /profile commits on the primary and returns 200. An immediate GET is routed to a replica that is 300 ms behind.",
      systemState: "OBSERVED: GET returns the old name; the rider saves again; the replica catches up 300 ms later.",
      metrics: { replication_lag_ms: 300, stale_reads: 1, duplicate_saves: 1 },
      explanation:
        "Successful persistence is not immediate visibility. The registry never said which reads see which writes.",
    },
    {
      id: "accidental-pass",
      title: "Incident 2: The test that couldn't fail",
      description:
        "The profile test writes \"Wyatt\" and polls until a read says \"Wyatt\". The fixture's profile was already named Wyatt, and the POST returned 500.",
      systemState: "BROKEN: the test passed on the first read; the write never happened.",
      metrics: { post_status: 500, polls: 1, test_result: 1 },
      explanation:
        "Check every response and write a value that can't already be stored, such as one with a random suffix. A test that can pass without the behaviour proves nothing.",
    },
    {
      id: "read-your-writes",
      title: "Repair: Read your own writes",
      description:
        "Each write returns a version. The session remembers it and reads from the replica only when the replica has at least that version; otherwise it reads the primary.",
      systemState: "FIXED: the rider sees her new name immediately; 1 read went to the primary, all others stayed on the replica.",
      metrics: { stale_reads: 0, primary_reads: 1, replica_reads: 41 },
      explanation:
        "Read-your-writes is a session guarantee: it costs a primary read only for the session that wrote, and only until the replica catches up.",
    },
    {
      id: "polling-hides-bug",
      title: "Incident 3: Polling hid a broken promise",
      description:
        "A refactor drops the session's version tracking. The read-your-writes test polls for up to 2 seconds, so it still passes once replication catches up.",
      systemState: "BROKEN in production: riders see stale names again. The test stayed green.",
      metrics: { guarantee: 0, test_polls: 6, test_result: 1 },
      explanation:
        "Match the test to the guarantee. Read-your-writes is immediate, so assert at once; polling belongs only to tests of eventual visibility.",
    },
    {
      id: "eventual-for-others",
      title: "Eventual, and fine: other riders' views",
      description:
        "Another rider views Calamity Jane's profile 50 ms after her update. The test for this view polls the normal read path every 10 ms with a 1-second bound.",
      systemState: "EXPECTED: the first two reads show the old name; the third shows the new one. The test finishes in about 30 ms.",
      metrics: { stale_reads: 2, polls: 3, test_ms: 30, bound_ms: 1000 },
      explanation:
        "Bounded polling is fast when replication is fast and fails clearly when it never arrives, unlike a fixed sleep, which is slow and still flaky.",
    },
  ],
});
