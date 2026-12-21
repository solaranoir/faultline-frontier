import { SimulationSchema } from "../../schemas/simulation";

export const silentRelaySimulation = SimulationSchema.parse({
  id: "sim-silent-relay",
  title: "Three Calls to Dry Gulch",
  description:
    "A watchdog checks a restarting relay with max_attempts=3 and capped exponential backoff (base 0.2 s, cap 1 s). Follow the attempts, the waits, and what happens when the relay stays down. An illustration with fixed timings, not running Python.",
  category: "network",
  initialState: "relay restarting; watchdog policy: max_attempts=3, base=0.2 s, cap=1 s, retry on ConnectionError and TimeoutError",
  learningObjective:
    "Trace attempt counts and backoff delays through recovery and through exhaustion, and see which failures are retried.",
  steps: [
    {
      id: "attempt-1",
      title: "Attempt 1: connection refused",
      description: "The first ping raises ConnectionError. It is on the retryable list, and two attempts remain, so the watchdog waits min(1, 0.2 * 2**0) = 0.2 s.",
      systemState: "attempt 1 of 3 failed (ConnectionError); waiting 0.2 s",
      metrics: { attempts: 1, totalWaitMs: 200, nextDelayMs: 200 },
      explanation: "A refused connection during a restart is transient: the next try may well succeed. A one-try watchdog would already have paged someone.",
    },
    {
      id: "attempt-2",
      title: "Attempt 2: timeout",
      description: "The second ping raises TimeoutError, also retryable. The wait doubles to min(1, 0.2 * 2**1) = 0.4 s.",
      systemState: "attempt 2 of 3 failed (TimeoutError); waiting 0.4 s",
      metrics: { attempts: 2, totalWaitMs: 600, nextDelayMs: 400 },
      explanation: "Exponential backoff gives the relay more room each time. With jitter, each real watchdog would wait a random part of 0.4 s, so a fleet of them wouldn't retry in step.",
    },
    {
      id: "attempt-3-recovers",
      title: "Attempt 3: healthy",
      description: "The third ping returns True. The watchdog returns True at once and reports the relay up.",
      systemState: "attempt 3 of 3 succeeded; relay healthy; total wait 0.6 s",
      metrics: { attempts: 3, totalWaitMs: 600, nextDelayMs: 0 },
      explanation: "Recovery costs 0.6 s of waiting instead of a false outage. Three attempts with two waits: max_attempts counts calls, not retries.",
    },
    {
      id: "exhausted",
      title: "Replay: the relay stays down",
      description: "Same policy, but every ping is refused. After attempt 3 fails there is no fourth, and no wait after the last attempt: the watchdog returns False.",
      systemState: "attempts 1, 2 and 3 failed; waits 0.2 s and 0.4 s; result False",
      metrics: { attempts: 3, totalWaitMs: 600, nextDelayMs: 0 },
      explanation: "Exhaustion is a definite outcome. For a yes-or-no health check, the contract returns False: the relay didn't answer within the policy. The worst case is known in advance: three calls and 0.6 s of waiting.",
    },
    {
      id: "not-retried",
      title: "Replay: a bug and an unhealthy answer",
      description: "First the ping raises TypeError from a programming mistake: it goes straight to the caller after one call. Then the relay answers False (unhealthy): the watchdog returns False after one call, without retrying.",
      systemState: "TypeError: 1 attempt, raised; unhealthy answer: 1 attempt, False; no waits",
      metrics: { attempts: 1, totalWaitMs: 0, nextDelayMs: 0 },
      explanation: "Only listed transient errors are retried. A bug will fail the same way every time, and an unhealthy answer is a response, not a lost call. Retrying either would only delay the truth.",
    },
  ],
});
