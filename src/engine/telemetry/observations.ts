import type { LogEntry } from "../run";

/**
 * A learner's observation (ticket 104, P4-05-10): what they saw, at which
 * event, citing the events that show it. Kept for the session and put in the
 * report; never judged and never part of completion.
 */
export type Observation = {
  id: string;
  text: string;
  /** The event ordinal and time the learner was looking at. */
  ordinal: number;
  atMs: number;
  /** Event ids from the log that support it: at least one. */
  evidence: string[];
};

export const MAX_OBSERVATION_LENGTH = 500;
export const MAX_EVIDENCE = 10;

/** Problems with an observation against the log it cites: empty when it is fine. */
export function checkObservation(observation: Omit<Observation, "id">, log: LogEntry[]): string[] {
  const problems: string[] = [];
  const text = observation.text.trim();
  if (!text) problems.push("Write what you observed.");
  if (text.length > MAX_OBSERVATION_LENGTH) problems.push(`Keep it under ${MAX_OBSERVATION_LENGTH} characters.`);
  if (observation.evidence.length === 0) problems.push("Cite at least one event from the log.");
  if (observation.evidence.length > MAX_EVIDENCE) problems.push(`Cite at most ${MAX_EVIDENCE} events.`);
  const seen = new Map(log.map((entry) => [entry.id, entry]));
  for (const id of observation.evidence) {
    const entry = seen.get(id);
    if (!entry) problems.push(`Event ${id} isn't in the log.`);
    else if (entry.ordinal > observation.ordinal) problems.push(`Event ${id} happens after the moment you're observing.`);
  }
  return problems;
}
