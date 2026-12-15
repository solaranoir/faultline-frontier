import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { evaluateGoal, type GoalOutcome } from "../../engine/goals";
import { judgeAssertions, type AssertionOutcome } from "../../engine/records/execute";
import type { FaultPolicy } from "../../engine/faults";
import { controlApplies, type AnyModel, type ControlValues, type MetricSpec } from "../../engine/model";
import type { RunRecord } from "../../engine/run";
import { CommandRejected, LabController } from "../../engine/worker/controller";
import { TERMINAL_STATUSES, type HostStatus, type LabRunConfig, type RunSnapshot } from "../../engine/worker/protocol";
import type { TransportFactory } from "../../engine/worker/transport";
import type { Lab } from "../../schemas/lab";
import { describe, seconds, STATUS_TEXT } from "./lab-format";

const TICK_MS = 100;
export const SPEEDS = [1, 4, 10] as const;
export type Speed = (typeof SPEEDS)[number];

/** Saved outcomes: the run's own ending. Cancelled and stopped-from-outside runs aren't saved. */
const SAVED_STATUSES = new Set(["completed", "budget-exhausted", "error"]);

/** What a finished run reports to its host page. */
export type FinishedLabRun = {
  record: RunRecord;
  controls: ControlValues;
  goals: Record<string, GoalOutcome>;
  /** Each assertion's outcome, by id, judged on the re-executed run. Absent if the lab has none. */
  assertions?: Record<string, AssertionOutcome>;
};

/** A rejection because the run was reset or the lab closed is expected, not an error. */
function expected(error: unknown): boolean {
  return error instanceof CommandRejected && (error.reason === "terminated" || error.reason === "stale-generation");
}

/**
 * The lab's run, behind the engine controller (ticket 102): snapshots are what React
 * renders, and every button maps to one engine command. Extracted from the
 * 7.4 Gate B LabPlayer so the workspace's panels share one run (ticket 87).
 */
export function useLabRun({
  lab,
  model,
  highlights,
  transport,
  onRunFinished,
}: {
  lab: Lab;
  model: AnyModel;
  highlights: MetricSpec[];
  transport?: TransportFactory;
  onRunFinished?: (run: FinishedLabRun) => void;
}) {
  const configFor = useCallback(
    (controls: ControlValues, faults: FaultPolicy[]): LabRunConfig => ({
      modelId: model.id,
      modelVersion: model.version,
      seed: lab.seed,
      durationMs: lab.durationMs,
      controls,
      ...(faults.length > 0 ? { faults } : {}),
    }),
    [model, lab.seed, lab.durationMs],
  );

  const controllerRef = useRef<LabController | null>(null);
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null);
  const [pending, setPending] = useState<ControlValues>(() => ({ ...lab.initialControls }));
  /** Faults planned for the next restart: configured, not yet part of a run. */
  const [plannedFaults, setPlannedFaults] = useState<FaultPolicy[]>(() => [...lab.initialFaults]);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(4);
  const [announcement, setAnnouncement] = useState("");
  /** Set when the engine was stopped from outside (the watchdog): the run can't continue. */
  const [stoppedOutside, setStoppedOutside] = useState<string | null>(null);
  // Wall-clock time of the last "Skip to end", measured on the page, outside
  // the engine: it never feeds the run, its record or its trace (ticket 102).
  const [skipMs, setSkipMs] = useState<number | null>(null);

  // Snapshot handling runs outside React's render, so it reads these refs.
  const playingRef = useRef(playing);
  const onRunFinishedRef = useRef(onRunFinished);
  const goalsRef = useRef(lab.goals);
  const assertionsRef = useRef(lab.assertions);
  const highlightsRef = useRef(highlights);
  useEffect(() => {
    playingRef.current = playing;
    onRunFinishedRef.current = onRunFinished;
    goalsRef.current = lab.goals;
    assertionsRef.current = lab.assertions;
    highlightsRef.current = highlights;
  });

  const stopPlaying = () => {
    playingRef.current = false;
    setPlaying(false);
  };

  const handleRejection = useCallback((error: unknown, prefix: string) => {
    if (expected(error)) return;
    if (error instanceof CommandRejected && error.reason === "watchdog") {
      playingRef.current = false;
      setPlaying(false);
      setStoppedOutside("The engine stopped answering, so it was stopped. This run can't continue: restart to run again.");
      return;
    }
    setAnnouncement(`${prefix}: ${(error as Error).message}`);
  }, []);

  useEffect(() => {
    let reportedGeneration = -1;
    const controller = new LabController({
      transport,
      onSnapshot: (next) => {
        setSnapshot(next);
        if (!TERMINAL_STATUSES.has(next.status)) return;
        if (playingRef.current) {
          playingRef.current = false;
          setPlaying(false);
          setAnnouncement(describe(next, highlightsRef.current, STATUS_TEXT[next.status]));
        }
        // Report each run exactly once, however it finished (play, step or skip).
        if (SAVED_STATUSES.has(next.record.status) && reportedGeneration !== controller.runGeneration) {
          reportedGeneration = controller.runGeneration;
          const assertions = onRunFinishedRef.current ? judgeAssertions(next.record, assertionsRef.current) : undefined;
          onRunFinishedRef.current?.({
            record: next.record,
            controls: { ...next.applied },
            goals: Object.fromEntries(goalsRef.current.map((goal) => [goal.id, evaluateGoal(goal, next.metrics, next.status)])),
            ...(assertions ? { assertions } : {}),
          });
        }
      },
    });
    controllerRef.current = controller;
    controller.initialize(configFor(lab.initialControls, lab.initialFaults)).catch((error) => handleRejection(error, "The lab could not start"));
    return () => {
      controller.dispose();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [transport, configFor, lab.initialControls, lab.initialFaults, handleRejection]);

  /** Send a command; on a rejection, say why it didn't apply. */
  const command = useCallback(
    async <T>(send: (controller: LabController) => Promise<T>) => {
      const controller = controllerRef.current;
      if (!controller) return undefined;
      try {
        return await send(controller);
      } catch (error) {
        handleRejection(error, "That didn't apply");
        return undefined;
      }
    },
    [handleRejection],
  );

  // Playing advances a virtual-time target each tick. Speed only changes how
  // fast the target moves: the events and their order never depend on it.
  useEffect(() => {
    if (!playing) return;
    const controller = controllerRef.current;
    if (!controller) return;
    let target = controller.snapshot?.nowMs ?? 0;
    const timer = window.setInterval(() => {
      target = Math.min(target + TICK_MS * speed, lab.durationMs);
      controller.run(target).catch(() => undefined);
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [playing, speed, lab.durationMs]);

  const status: HostStatus = snapshot?.status ?? "idle";
  const nowMs = snapshot?.nowMs ?? 0;
  const applied = snapshot?.applied ?? lab.initialControls;

  const changes = useMemo(() => {
    const live: string[] = [];
    const restart: string[] = [];
    for (const spec of model.controls) {
      if (pending[spec.id] === applied[spec.id]) continue;
      (controlApplies(spec) === "restart" ? restart : live).push(spec.id);
    }
    return { live, restart };
  }, [model.controls, pending, applied]);

  const actions = {
    play() {
      playingRef.current = true;
      setPlaying(true);
    },

    async pause() {
      stopPlaying();
      const ack = await command((controller) => controller.pause());
      if (ack?.snapshot) setAnnouncement(describe(ack.snapshot, highlights, "Paused"));
    },

    /** Exactly one engine event (P4-02-09). */
    async stepEvent() {
      const ack = await command((controller) => controller.step());
      if (ack?.snapshot) {
        const done = TERMINAL_STATUSES.has(ack.snapshot.status);
        setAnnouncement(describe(ack.snapshot, highlights, done ? STATUS_TEXT[ack.snapshot.status] : `Event ${ack.snapshot.eventOrdinal}`));
      }
    },

    async stepSecond() {
      const next = await command((controller) => controller.advance(nowMs + 1_000));
      if (next) {
        const done = TERMINAL_STATUSES.has(next.status);
        setAnnouncement(describe(next, highlights, done ? STATUS_TEXT[next.status] : "Stepped"));
      }
    },

    async skipToEnd() {
      stopPlaying();
      const started = performance.now();
      const next = await command((controller) => controller.advance());
      if (next) {
        if (next.status === "completed" || next.status === "budget-exhausted") setSkipMs(Math.round(performance.now() - started));
        setAnnouncement(describe(next, highlights, STATUS_TEXT[next.status]));
      }
    },

    /** Cancel is final for this run; restart to run again. */
    async cancel() {
      stopPlaying();
      const ack = await command((controller) => controller.cancel());
      if (ack) setAnnouncement(`Run cancelled at ${seconds(ack.snapshot?.nowMs ?? nowMs)}. It isn't saved.`);
    },

    /** Apply the pending live controls now; restart-only changes stay pending. */
    async applyLive() {
      const values = Object.fromEntries(changes.live.map((id) => [id, pending[id]]));
      const ack = await command((controller) => controller.setControls(values));
      if (ack?.snapshot) setAnnouncement(`Settings applied at ${seconds(ack.snapshot.nowMs)}.`);
    },

    async restart(controls: ControlValues, faults: FaultPolicy[]) {
      stopPlaying();
      setPending({ ...controls });
      setPlannedFaults(faults);
      setStoppedOutside(null);
      const ack = await command((controller) => {
        controller.reset();
        return controller.initialize(configFor(controls, faults));
      });
      if (ack) setAnnouncement("Restarted from the beginning with the same random seed.");
    },

    /**
     * Inject a fault now. Playing moves the clock between ticks, so this
     * pauses first, injects at the paused instant (the engine rejects a start
     * in the past), then carries on playing if it was.
     */
    async injectNow(fault: Omit<FaultPolicy, "atMs">) {
      const wasPlaying = playingRef.current;
      stopPlaying();
      const paused = await command((controller) => controller.pause());
      const atMs = paused?.snapshot?.nowMs ?? controllerRef.current?.snapshot?.nowMs;
      if (atMs === undefined) return false;
      const ack = await command((controller) => controller.injectFault({ ...fault, atMs }));
      if (ack) setAnnouncement(`Fault injected at ${seconds(atMs)}.`);
      if (wasPlaying && ack) {
        playingRef.current = true;
        setPlaying(true);
      }
      return Boolean(ack);
    },

    setControl(id: string, value: number | string) {
      setPending((current) => ({ ...current, [id]: value }));
    },

    planFault(fault: FaultPolicy) {
      setPlannedFaults((current) => [...current, fault]);
    },

    unplanFault(id: string) {
      setPlannedFaults((current) => current.filter((fault) => fault.id !== id));
    },

    setSpeed,
  };

  return {
    snapshot,
    status,
    nowMs,
    applied,
    pending,
    changes,
    plannedFaults,
    playing,
    speed,
    announcement,
    stoppedOutside,
    skipMs,
    actions,
  };
}

export type LabRun = ReturnType<typeof useLabRun>;
