import { EngineHost } from "./host";
import type { HostMessage } from "./protocol";

export type TransportHandlers = {
  onMessage: (message: HostMessage) => void;
  /** The engine died outside the protocol, such as a worker load error. */
  onFatal: (message: string) => void;
};

/** One generation's connection to an engine host. */
export type Transport = {
  post(command: unknown): void;
  terminate(): void;
};

export type TransportFactory = (handlers: TransportHandlers) => Transport;

/**
 * The engine in a dedicated Web Worker: the browser default (#242), so a
 * long batch never blocks the page.
 */
export const workerTransport: TransportFactory = ({ onMessage, onFatal }) => {
  const worker = new Worker(new URL("./engine.worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onmessage = (event: MessageEvent<HostMessage>) =>
    onMessage(event.data);
  worker.onerror = (event) => {
    event.preventDefault();
    onFatal(event.message || "the simulation worker failed");
  };
  worker.onmessageerror = () =>
    onFatal("a message from the simulation worker could not be read");
  return {
    post: (command) => worker.postMessage(command),
    terminate: () => worker.terminate(),
  };
};

/**
 * The same host in-process, for tests and browsers without workers. Messages
 * are copied with structuredClone and delivered asynchronously, as a worker
 * would, so nothing can share state across the boundary by accident.
 */
export const inProcessTransport: TransportFactory = ({ onMessage }) => {
  let open = true;
  const host = new EngineHost((message) => {
    const copy = structuredClone(message);
    queueMicrotask(() => {
      if (open) onMessage(copy);
    });
  });
  return {
    post: (command) => {
      const copy = structuredClone(command);
      queueMicrotask(() => {
        if (open) host.receive(copy);
      });
    },
    terminate: () => {
      open = false;
      host.terminate();
    },
  };
};

export function defaultTransport(): TransportFactory {
  return typeof Worker === "function" ? workerTransport : inProcessTransport;
}
