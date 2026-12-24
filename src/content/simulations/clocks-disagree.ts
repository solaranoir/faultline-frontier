import { SimulationSchema } from "../../schemas/simulation";

/** When Clocks Disagree: Wall, Monotonic, and Logical Time (issue 337). */
export const clocksDisagreeSimulation = SimulationSchema.parse({
  id: "sim-clocks-disagree",
  title: "The Reply Before the Request",
  description:
    "Follow one payment request between two servers whose clocks disagree, then order it with Lamport and vector clocks, and watch two deadlines when NTP steps the clock.",
  category: "network",
  initialState:
    "Payments (server A) runs 0.5 s fast; Shipping (server B) runs 0.5 s slow. A sends a request to B, which replies. Each server also keeps a Lamport counter and a vector clock.",
  learningObjective:
    "See why wall timestamps can't order events across machines, what Lamport and vector clocks can and can't say, and why deadlines belong on the monotonic clock.",
  steps: [
    {
      id: "wall",
      title: "The logs disagree",
      description:
        "A logs 'request sent' at 10:00:00.500. B logs 'reply sent' at 09:59:59.520, twenty milliseconds of real time later.",
      systemState:
        "CONTRADICTION: sorted by wall time, B replied 980 ms before A asked.",
      metrics: { skew_ms: 1000, real_gap_ms: 20, logged_gap_ms: -980 },
      explanation:
        "Each clock is fine on its own machine. Across machines, skew larger than the gap between events reverses them.",
    },
    {
      id: "lamport",
      title: "Lamport times",
      description:
        "A's send is Lamport time 3. B, at time 1, receives it and sets max(1, 3) + 1 = 4, then replies at 5.",
      systemState:
        "ORDERED: send 3 < receive 4 < reply 5, whatever the wall clocks say.",
      metrics: { a_send: 3, b_receive: 4, b_reply: 5 },
      explanation:
        "A message carries the sender's counter, so its receipt always gets a larger number than its send.",
    },
    {
      id: "concurrent",
      title: "A smaller number is not a cause",
      description:
        "Before the message, B logged a local event at Lamport time 1, while A's first event also had time 1, then A's second had time 2.",
      systemState:
        "MISLEADING: A's event at 2 sorts after B's event at 1, but neither could have caused the other.",
      metrics: { a_event: 2, b_event: 1, connected_by_message: 0 },
      explanation:
        "Happened-before implies a smaller Lamport time. The converse is false: unconnected events still get ordered numbers.",
    },
    {
      id: "vector",
      title: "Vector clocks say concurrent",
      description:
        "The same events stamped with vector clocks: A's event is {A: 2}, B's local event is {B: 1}.",
      systemState:
        "CONCURRENT: neither vector is at most the other.",
      metrics: { a_vector_a: 2, b_vector_b: 1, verdict_concurrent: 1 },
      explanation:
        "One counter per process costs more, but it tells 'before' from 'concurrent'.",
    },
    {
      id: "deadline",
      title: "NTP steps the clock",
      description:
        "A starts a 2-second deadline. One second later NTP steps A's wall clock back an hour. One more second passes.",
      systemState:
        "SPLIT: the monotonic deadline has expired; the wall-clock deadline thinks it has an hour left.",
      metrics: { real_elapsed_s: 2, monotonic_remaining_s: 0, wall_remaining_s: 3600 },
      explanation:
        "Measure durations on the monotonic clock. Test that by moving the wall clock on its own.",
    },
  ],
});
