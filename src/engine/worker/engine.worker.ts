/**
 * The Web Worker entry. All logic lives in EngineHost, which tests drive
 * in-process; this file only connects it to the worker's message port.
 */
import { EngineHost } from "./host";

// The app compiles against the DOM library, which can't be mixed with the
// WebWorker one, so describe just the part of the worker scope used here.
type WorkerScope = {
  postMessage(message: unknown): void;
  onmessage: ((event: MessageEvent) => void) | null;
};

const scope = self as unknown as WorkerScope;
const host = new EngineHost((message) => scope.postMessage(message));
scope.onmessage = (event) => host.receive(event.data);
