import type { ActiveFault } from "../faults";
import type { ModelContext } from "../model";
import type { EventDraft } from "../scheduler";

/**
 * A hand-driven context for unit-testing one model transition at a time
 * (#103: "unit tests for every transition"). Tests set the faults and the
 * keyed draws; the context records what the model schedules and cancels.
 */
export function fakeContext<Type extends string, Payload>(now = 0) {
  const scheduled: (EventDraft<Type, Payload> & { id: string })[] = [];
  const cancelled: string[] = [];
  const faults: ActiveFault[] = [];
  const draws: Record<string, number> = {};
  let next = 0;
  const context: ModelContext<Type, Payload> & { now: number } = {
    now,
    schedule(draft) {
      const id = `t${next++}`;
      scheduled.push({ ...draft, id });
      return id;
    },
    cancel(id) {
      cancelled.push(id);
      return true;
    },
    random: () => () => 0.5,
    /** Keyed draws: a stream's value, or the stream for one key, else 0.5. */
    draw: (stream, key) => draws[`${stream}#${key}`] ?? draws[stream] ?? 0.5,
    faults: (target) => faults.filter((fault) => fault.target === target),
  };
  const fault = (
    type: string,
    target: string,
    params: ActiveFault["params"] = {},
  ): void => {
    faults.push({
      id: `${type}-${target}-${faults.length}`,
      type,
      target,
      params,
      sinceMs: 0,
      untilMs: null,
    });
  };
  return { context, scheduled, cancelled, faults, draws, fault };
}
