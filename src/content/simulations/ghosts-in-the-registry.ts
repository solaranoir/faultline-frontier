import { SimulationSchema } from "../../schemas/simulation";

/** Ghosts in the Registry: Weak References and Object Ownership (issue 334). */
export const ghostsInTheRegistrySimulation = SimulationSchema.parse({
  id: "sim-ghosts-in-the-registry",
  title: "The Registry That Wouldn't Let Go",
  description:
    "Follow three connections through a dict registry, a weak-value registry, a reference cycle, an implicit 'cleanup' that never closes anything, and an explicit close_all.",
  category: "reliability",
  initialState:
    "The replica pool opens connections and registers each by name for diagnostics. Requests own the connections they use and drop them when done.",
  learningObjective:
    "See who owns an object, when a weak registry forgets it, and why forgetting is not closing.",
  steps: [
    {
      id: "owner",
      title: "A dict registry",
      description:
        "Three requests finish and drop their connections. The registry is a plain dict.",
      systemState:
        "LEAK: all three connections stay alive, sockets open, because the registry holds strong references.",
      metrics: { connections_alive: 3, sockets_open: 3 },
      explanation:
        "An ordinary dict is an owner. Decide whether the registry should be one.",
    },
    {
      id: "weak",
      title: "A weak-value registry",
      description:
        "The registry becomes a WeakValueDictionary, and the requests finish again.",
      systemState:
        "FORGOTTEN: after collection the registry is empty.",
      metrics: { connections_alive: 0, registry_entries: 0 },
      explanation:
        "Weak references index objects others own, without extending their lives.",
    },
    {
      id: "cycle",
      title: "A connection in a reference cycle",
      description:
        "One connection and its retry helper refer to each other. The request drops both.",
      systemState:
        "DELAYED: the entry lingers until the cycle collector runs.",
      metrics: { registry_entries: 1, gc_runs_needed: 1 },
      explanation:
        "Collection timing depends on the runtime and on cycles. Never depend on it.",
    },
    {
      id: "not-closed",
      title: "Forgotten, never closed",
      description:
        "The connections were collected, but nothing called close().",
      systemState:
        "OPEN: the server still counts three sessions until its idle timeout.",
      metrics: { registry_entries: 0, server_sessions: 3 },
      explanation:
        "Reclamation frees memory; it doesn't release resources.",
    },
    {
      id: "explicit",
      title: "Close explicitly",
      description:
        "Requests now use with closing(...), and shutdown calls close_all() on the live entries.",
      systemState:
        "CLEAN: every session is closed when its owner finishes or at shutdown, and the registry forgets them afterwards.",
      metrics: { server_sessions: 0, closed_explicitly: 3 },
      explanation:
        "Make cleanup the owner's explicit act; let the weak registry merely follow.",
    },
  ],
});
