import { afterEach, describe, expect, it, vi } from "vitest";

import { getLab } from "../../content/labs";
import { getModel } from "../registry";
import { SimulationRun } from "../run";
import { CommandRejected, LabController } from "./controller";
import { EngineHost } from "./host";
import type { HostMessage, LabRunConfig } from "./protocol";
import {
  inProcessTransport,
  type TransportFactory,
  type TransportHandlers,
} from "./transport";

const lab = getLab("overloaded-outpost")!;
const model = getModel(lab.model.id, lab.model.version);

const config: LabRunConfig = {
  modelId: lab.model.id,
  modelVersion: lab.model.version,
  seed: lab.seed,
  durationMs: lab.durationMs,
  controls: lab.initialControls,
};

/** A host whose batches run only when the test says so. */
function harness(batchEvents = 500) {
  const messages: HostMessage[] = [];
  const queued: (() => void)[] = [];
  const host = new EngineHost(
    (message) => messages.push(message),
    (next) => queued.push(next),
    batchEvents,
  );
  let id = 0;
  const send = (body: object, runGeneration = 0) => {
    const commandId = `t${++id}`;
    host.receive({ runGeneration, commandId, ...body });
    return commandId;
  };
  const acks = (commandId: string) =>
    messages.filter(
      (message) => message.kind === "ack" && message.commandId === commandId,
    );
  const ack = (commandId: string) => {
    const found = acks(commandId);
    expect(found, `acks for ${commandId}`).toHaveLength(1);
    return found[0] as Extract<HostMessage, { kind: "ack" }>;
  };
  const drain = () => {
    let batches = 0;
    while (queued.length > 0) {
      queued.shift()!();
      batches++;
    }
    return batches;
  };
  const last = () => {
    const snapshots = messages.flatMap((message) =>
      message.kind === "snapshot"
        ? [message.snapshot]
        : message.ok && message.snapshot
          ? [message.snapshot]
          : [],
    );
    return snapshots.at(-1)!;
  };
  return { host, messages, queued, send, acks, ack, drain, last };
}

describe("engine host (worker protocol)", () => {
  it("initializes once per generation", () => {
    const h = harness();
    const first = h.ack(h.send({ type: "initialize", config }));
    expect(first).toMatchObject({
      ok: true,
      eventOrdinal: 0,
      snapshot: { status: "ready", nowMs: 0 },
    });
    expect(h.ack(h.send({ type: "initialize", config }))).toMatchObject({
      ok: false,
      reason: "illegal",
    });
  });

  it("acknowledges every command exactly once, including the ones it rejects", () => {
    const h = harness();
    const ids = [
      h.send({ type: "inspect" }),
      h.send({ type: "initialize", config }),
      h.send({ type: "step" }),
      h.send({
        type: "inject",
        change: { kind: "controls", controls: { workers: 7 } },
      }),
      h.send({ type: "run", untilMs: 3_000 }),
      h.send({ type: "pause" }),
      h.send({ type: "step" }, 9),
      h.send({ type: "teleport" }),
      h.send({
        type: "inject",
        change: { kind: "controls", controls: { workers: 999 } },
      }),
      h.send({ type: "export" }),
      h.send({ type: "cancel" }),
      h.send({ type: "run" }),
    ];
    h.drain();
    for (const id of ids) expect(h.acks(id), id).toHaveLength(1);
  });

  it("rejects malformed, stale, illegal and invalid commands without applying them", () => {
    const h = harness();
    h.send({ type: "initialize", config });
    const before = h.last().eventOrdinal;

    h.host.receive("not an object");
    expect(h.messages.at(-1)).toMatchObject({
      ok: false,
      reason: "malformed",
      commandId: null,
    });
    expect(h.ack(h.send({ type: "step", extra: true }))).toMatchObject({
      ok: false,
      reason: "malformed",
    });
    expect(h.ack(h.send({ type: "step" }, 1))).toMatchObject({
      ok: false,
      reason: "stale-generation",
    });
    expect(h.ack(h.send({ type: "pause" }))).toMatchObject({ ok: true });
    expect(
      h.ack(
        h.send({
          type: "inject",
          change: { kind: "controls", controls: { workers: 0 } },
        }),
      ),
    ).toMatchObject({ ok: false, reason: "invalid" });
    expect(
      h.ack(
        h.send({
          type: "inject",
          change: { kind: "controls", controls: { lasers: 1 } },
        }),
      ),
    ).toMatchObject({ ok: false, reason: "invalid" });

    expect(h.ack(h.send({ type: "inspect" })).ok).toBe(true);
    expect(h.last().eventOrdinal).toBe(before);
    expect(h.last().applied).toEqual(lab.initialControls);
  });

  it("rejects an unknown model and budgets looser than the defaults", () => {
    const h = harness();
    expect(
      h.ack(
        h.send({ type: "initialize", config: { ...config, modelVersion: 99 } }),
      ),
    ).toMatchObject({
      ok: false,
      reason: "invalid",
    });
    expect(
      h.ack(
        h.send({
          type: "initialize",
          config: { ...config, budgets: { maxProcessedEvents: 10 ** 9 } },
        }),
      ),
    ).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("schedules faults from the config and injects them at runtime; bad faults change nothing", () => {
    const service: LabRunConfig = {
      modelId: "service-call",
      modelVersion: 1,
      seed: 5,
      durationMs: 10_000,
      controls: {},
    };
    const h = harness();
    expect(
      h.ack(
        h.send({
          type: "initialize",
          config: {
            ...service,
            faults: [
              {
                id: "slow",
                type: "latency",
                target: "alpha",
                atMs: 1_000,
                durationMs: 1_000,
                params: {},
              },
            ],
          },
        }),
      ),
    ).toMatchObject({
      ok: true,
      snapshot: {
        record: { faults: [{ id: "slow", params: { extraMs: 500 } }] },
      },
    });

    h.send({ type: "run", untilMs: 3_000 });
    h.drain();
    const outage = {
      id: "down",
      type: "outage",
      target: "bravo",
      atMs: 3_000,
      durationMs: 2_000,
      params: {},
    };
    const ack = h.ack(
      h.send({ type: "inject", change: { kind: "fault", fault: outage } }),
    );
    expect(ack).toMatchObject({
      ok: true,
      snapshot: { record: { commands: [{ fault: { id: "down" } }] } },
    });

    const commands = h.last().record.commands.length;
    for (const bad of [
      { ...outage, id: "again", target: "nowhere" },
      { ...outage, id: "down" },
      { ...outage, id: "late", atMs: 1_000 },
    ]) {
      expect(
        h.ack(
          h.send({ type: "inject", change: { kind: "fault", fault: bad } }),
        ),
      ).toMatchObject({ ok: false, reason: "invalid" });
    }
    expect(
      h.ack(
        h.send({
          type: "inject",
          change: { kind: "fault", fault: { ...outage, script: "x" } },
        }),
      ),
    ).toMatchObject({
      ok: false,
      reason: "malformed",
    });
    expect(h.last().record.commands).toHaveLength(commands);

    h.send({ type: "run" });
    h.drain();
    expect(h.last()).toMatchObject({ status: "completed" });
    expect(h.last().metrics.bravoRejected).toBeGreaterThan(0);
  });

  it("refuses a fault type the lab doesn't offer", () => {
    const h = harness();
    const ack = h.ack(
      h.send({
        type: "initialize",
        config: {
          modelId: "service-call",
          modelVersion: 1,
          seed: 5,
          durationMs: 10_000,
          controls: {},
          allowedFaultTypes: ["latency"],
          faults: [
            {
              id: "down",
              type: "outage",
              target: "alpha",
              atMs: 0,
              durationMs: null,
              params: {},
            },
          ],
        },
      }),
    );
    expect(ack).toMatchObject({
      ok: false,
      reason: "invalid",
      message: "this lab doesn't offer outage",
    });
  });

  it("step processes exactly one event", () => {
    const h = harness();
    h.send({ type: "initialize", config });
    for (let n = 1; n <= 5; n++) {
      const ack = h.ack(h.send({ type: "step" }));
      expect(ack).toMatchObject({
        ok: true,
        eventOrdinal: n,
        snapshot: { status: "paused" },
      });
    }
  });

  it("runs in bounded batches, yielding between them, and pauses at an event boundary", () => {
    const h = harness(200);
    h.send({ type: "initialize", config });
    const run = h.ack(h.send({ type: "run" }));
    expect(run).toMatchObject({ ok: true, eventOrdinal: 0 });
    expect(h.queued).toHaveLength(1); // nothing ran yet: the host yielded first

    h.queued.shift()!();
    expect(h.last()).toMatchObject({ status: "running", eventOrdinal: 200 });
    h.queued.shift()!();
    expect(h.last()).toMatchObject({ status: "running", eventOrdinal: 400 });

    const pause = h.ack(h.send({ type: "pause" }));
    expect(pause).toMatchObject({
      ok: true,
      eventOrdinal: 400,
      snapshot: { status: "paused" },
    });
    h.drain(); // the batch already queued sees the pause and does nothing
    expect(h.last().eventOrdinal).toBe(400);
  });

  it("runs to a target and pauses there; a run to the end completes", () => {
    const h = harness();
    h.send({ type: "initialize", config });
    h.send({ type: "run", untilMs: 5_000 });
    h.drain();
    expect(h.last()).toMatchObject({ status: "paused" });
    expect(h.last().nowMs).toBeLessThanOrEqual(5_000);
    h.send({ type: "run" });
    h.drain();
    expect(h.last()).toMatchObject({
      status: "completed",
      nowMs: lab.durationMs,
    });
    expect(h.ack(h.send({ type: "run" }))).toMatchObject({
      ok: false,
      reason: "illegal",
    });
  });

  it("cancel is final", () => {
    const h = harness();
    h.send({ type: "initialize", config });
    h.send({ type: "run" });
    expect(h.ack(h.send({ type: "cancel" }))).toMatchObject({
      ok: true,
      snapshot: { status: "cancelled" },
    });
    expect(h.drain()).toBe(1);
    expect(h.last().status).toBe("cancelled");
    expect(h.ack(h.send({ type: "step" }))).toMatchObject({
      ok: false,
      reason: "illegal",
    });
  });

  it("stops explicitly when a budget runs out, with nothing left running", () => {
    const h = harness();
    h.send({
      type: "initialize",
      config: { ...config, budgets: { maxProcessedEvents: 700 } },
    });
    h.send({ type: "run" });
    h.drain();
    expect(h.last()).toMatchObject({
      status: "budget-exhausted",
      eventOrdinal: 700,
    });
    expect(h.last().error).toMatch(/maxProcessedEvents/);
    expect(h.queued).toHaveLength(0);
  });

  it("says nothing after it is terminated", () => {
    const h = harness();
    h.send({ type: "initialize", config });
    h.send({ type: "run" });
    h.host.terminate();
    const count = h.messages.length;
    h.drain();
    h.send({ type: "inspect" });
    expect(h.messages).toHaveLength(count);
  });

  it("gives the same run as the core called directly, commands at the same boundaries", () => {
    const h = harness(97);
    h.send({ type: "initialize", config });
    h.send({ type: "run", untilMs: 7_000 });
    h.drain();
    h.send({ type: "step" });
    h.send({ type: "step" });
    const change = h.ack(
      h.send({
        type: "inject",
        change: { kind: "controls", controls: { workers: 9 } },
      }),
    );
    h.send({ type: "run", untilMs: 20_000 });
    h.queued.shift()!();
    h.send({ type: "pause" });
    const second = h.ack(
      h.send({
        type: "inject",
        change: { kind: "controls", controls: { queueCapacity: 10 } },
      }),
    );
    h.send({ type: "run" });
    h.drain();
    const viaHost = h.last();

    const direct = new SimulationRun(model, {
      seed: config.seed,
      durationMs: config.durationMs,
      controls: config.controls,
    });
    const until = (ordinal: number) => {
      while (direct.scheduler.processed < ordinal) direct.step();
    };
    until(change.ok ? change.eventOrdinal : -1);
    direct.setControls({ workers: 9 });
    until(second.ok ? second.eventOrdinal : -1);
    direct.setControls({ queueCapacity: 10 });
    direct.runToEnd();

    expect(viaHost.status).toBe("completed");
    expect(viaHost.record).toEqual(direct.record());
    expect(viaHost.samples).toEqual(direct.samples);
    expect(viaHost.metrics).toEqual(direct.metrics());
  });
});

/** A transport the test answers by hand. */
function scripted() {
  const posted: Record<string, unknown>[] = [];
  let handlers: TransportHandlers | null = null;
  const terminate = vi.fn();
  const factory: TransportFactory = (next) => {
    handlers = next;
    return {
      post: (command) => posted.push(command as Record<string, unknown>),
      terminate,
    };
  };
  const reply = (message: HostMessage) => handlers!.onMessage(message);
  return {
    factory,
    posted,
    reply,
    terminate,
    fatal: (text: string) => handlers!.onFatal(text),
  };
}

describe("lab controller", () => {
  afterEach(() => vi.useRealTimers());

  it("stamps commands with the generation and a fresh id, and resolves each once", async () => {
    const t = scripted();
    const controller = new LabController({ transport: t.factory });
    const result = controller.inspect();
    const sent = t.posted[0];
    expect(sent).toMatchObject({ type: "inspect", runGeneration: 0 });
    const ack = {
      kind: "ack",
      runGeneration: 0,
      commandId: sent.commandId as string,
      ok: true,
      eventOrdinal: 0,
    } as const;
    t.reply(ack);
    t.reply(ack); // a duplicate never resolves anything twice
    await expect(result).resolves.toMatchObject({ ok: true });
    expect(controller.unmatchedAcknowledgements).toBe(1);
    controller.dispose();
  });

  it("turns a rejection into CommandRejected with its reason", async () => {
    const t = scripted();
    const controller = new LabController({ transport: t.factory });
    const result = controller.step();
    t.reply({
      kind: "ack",
      runGeneration: 0,
      commandId: t.posted[0].commandId as string,
      ok: false,
      reason: "illegal",
      message: "no",
    });
    await expect(result).rejects.toMatchObject({
      reason: "illegal",
      command: "step",
    });
    controller.dispose();
  });

  it("reset terminates the engine, bumps the generation and discards late messages", async () => {
    const t = scripted();
    const onSnapshot = vi.fn();
    const controller = new LabController({ transport: t.factory, onSnapshot });
    const before = controller.inspect();
    const oldId = t.posted[0].commandId as string;
    controller.reset();
    await expect(before).rejects.toBeInstanceOf(CommandRejected);
    expect(t.terminate).toHaveBeenCalledTimes(1);
    expect(controller.runGeneration).toBe(1);

    // The old engine's late answer is ignored, whatever it says.
    t.reply({
      kind: "ack",
      runGeneration: 0,
      commandId: oldId,
      ok: true,
      eventOrdinal: 3,
    });
    controller.inspect().catch(() => undefined); // closed below, unanswered
    expect(t.posted[1]).toMatchObject({ runGeneration: 1 });
    t.reply({
      kind: "snapshot",
      runGeneration: 0,
      snapshot: { status: "running" } as never,
    });
    expect(onSnapshot).not.toHaveBeenCalled();
    expect(controller.unmatchedAcknowledgements).toBe(0);
    controller.dispose();
  });

  it("the watchdog stops an engine that owes an answer and stays silent, as an external stop", async () => {
    vi.useFakeTimers();
    const t = scripted();
    const controller = new LabController({
      transport: t.factory,
      watchdogMs: 1_000,
    });
    const result = controller.run();
    vi.advanceTimersByTime(999);
    expect(t.terminate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    await expect(result).rejects.toMatchObject({ reason: "watchdog" });
    expect(t.terminate).toHaveBeenCalledTimes(1);
    expect(controller.externalStop).toBe("watchdog");
    await expect(controller.inspect()).rejects.toMatchObject({
      reason: "terminated",
    });

    controller.reset();
    expect(controller.externalStop).toBeNull();
    controller.dispose();
  });

  it("the watchdog stays quiet when nothing is owed", () => {
    vi.useFakeTimers();
    const t = scripted();
    const controller = new LabController({
      transport: t.factory,
      watchdogMs: 1_000,
    });
    controller.inspect();
    t.reply({
      kind: "ack",
      runGeneration: 0,
      commandId: t.posted[0].commandId as string,
      ok: true,
      eventOrdinal: 0,
    });
    vi.advanceTimersByTime(10_000);
    expect(t.terminate).not.toHaveBeenCalled();
    controller.dispose();
  });

  it("a fatal transport error stops the engine from outside", async () => {
    const t = scripted();
    const controller = new LabController({ transport: t.factory });
    const result = controller.inspect();
    t.fatal("worker failed to load");
    await expect(result).rejects.toBeInstanceOf(CommandRejected);
    expect(controller.externalStop).toBe("fatal");
    controller.dispose();
  });

  it("over the in-process transport, gives the same run as the core called directly", async () => {
    const snapshots: string[] = [];
    const controller = new LabController({
      transport: inProcessTransport,
      onSnapshot: (snapshot) => snapshots.push(snapshot.status),
    });
    await controller.initialize(config);
    const paused = await controller.advance(10_000);
    expect(paused.status).toBe("paused");
    await controller.setControls({ workers: 10 });
    const done = await controller.advance();
    expect(done.status).toBe("completed");

    const direct = new SimulationRun(model, {
      seed: config.seed,
      durationMs: config.durationMs,
      controls: config.controls,
    });
    direct.advanceTo(10_000, 1_000_000);
    direct.setControls({ workers: 10 });
    direct.runToEnd();
    expect(done.record).toEqual(direct.record());
    expect(snapshots.at(-1)).toBe("completed");
    expect(controller.unmatchedAcknowledgements).toBe(0);
    controller.dispose();
  });

  it("one active run: a second initialize in the same generation is refused", async () => {
    const controller = new LabController({ transport: inProcessTransport });
    await controller.initialize(config);
    await expect(controller.initialize(config)).rejects.toMatchObject({
      reason: "illegal",
    });
    controller.reset();
    await expect(controller.initialize(config)).resolves.toMatchObject({
      ok: true,
    });
    controller.dispose();
  });
});
