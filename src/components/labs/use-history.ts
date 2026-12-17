import { useMemo, useState } from "react";

import type { RunRecord } from "../../engine/run";
import { inputsOf, RunHistory, type HistoryView } from "../../engine/telemetry/history";
import type { Observation } from "../../engine/telemetry/observations";

/**
 * The workspace's history (ticket 104): a read-only replay of the live run's
 * inputs. The cursor is an event ordinal; null means "live". While the run is
 * playing nothing is replayed, so inspection costs nothing until it's used,
 * and it never reads or writes the live engine.
 */
export function useHistory(record: RunRecord | undefined, playing: boolean) {
  const [cursor, setCursor] = useState<number | null>(null);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [cited, setCited] = useState<string[]>([]);

  const liveOrdinal = record?.processedEvents ?? 0;
  const inputsKey = record ? JSON.stringify(inputsOf(record)) : "";
  const inspecting = cursor !== null && cursor !== liveOrdinal;

  // One replay per set of inputs. The record object changes with every
  // snapshot; only its inputs (and below, its ordinal) matter.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const history = useMemo(() => (record ? new RunHistory(inputsOf(record)) : null), [inputsKey]);

  // The replay keeps its own position, so moving forward continues it; the
  // view it returns is a fresh copy each time.
  const view: HistoryView | null = useMemo(
    () => (history && !playing ? history.at(cursor ?? liveOrdinal) : null),
    [history, cursor, liveOrdinal, playing],
  );

  return {
    cursor: cursor ?? liveOrdinal,
    liveOrdinal,
    inspecting,
    /** The replayed moment: the cursor's, or the live run's own while paused or finished. */
    view,
    observations,
    cited,
    inputsKey,
    moveTo(ordinal: number) {
      const clamped = Math.min(Math.max(0, ordinal), liveOrdinal);
      setCursor(clamped === liveOrdinal ? null : clamped);
    },
    returnToLive() {
      setCursor(null);
    },
    toggleCited(id: string) {
      setCited((current) => (current.includes(id) ? current.filter((c) => c !== id) : [...current, id]));
    },
    addObservation(observation: Omit<Observation, "id">) {
      setObservations((current) => [...current, { ...observation, id: `observation-${current.length + 1}` }]);
      setCited([]);
    },
    /** A new run starts with no history, no observations and nothing cited. */
    clear() {
      setCursor(null);
      setObservations([]);
      setCited([]);
    },
  };
}

export type LabHistory = ReturnType<typeof useHistory>;
