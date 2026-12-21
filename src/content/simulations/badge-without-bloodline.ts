import { SimulationSchema } from "../../schemas/simulation";

export const badgeWithoutBloodlineSimulation = SimulationSchema.parse({
  id: "sim-badge-without-bloodline",
  title: "Who Gets a Badge?",
  description:
    "Four candidates apply to join the watch. See how an inheritance check, a static type checker against a Protocol, and a runtime isinstance check each judge them. An illustration of what each check reports, not running Python or a type checker.",
  category: "reliability",
  initialState: "the watch needs: async check_health() -> bool; candidates: VendorBrokerClient, FakeChecker, Lantern, SyncChecker",
  learningObjective:
    "Compare nominal, structural and runtime checks on compatible and incompatible implementations, and see which mistakes each one catches.",
  steps: [
    {
      id: "bloodline-check",
      title: "The bloodline check",
      description: "The old watch requires isinstance(candidate, BaseChecker). Only classes that inherit from BaseChecker pass.",
      systemState: "VendorBrokerClient: rejected; FakeChecker: rejected; Lantern: rejected; SyncChecker: rejected",
      metrics: { accepted: 0, rejected: 4, wronglyRejected: 2, wronglyAccepted: 0 },
      explanation: "The vendor client and the fake both have exactly the method the watch calls, yet both are turned away. Nominal typing ties the watch to an ancestor it doesn't need.",
    },
    {
      id: "protocol-static",
      title: "A Protocol, checked statically",
      description: "The watch now takes a HealthChecker Protocol. A type checker compares each candidate's members and signatures with it before the program runs.",
      systemState: "VendorBrokerClient: fits; FakeChecker: fits; Lantern: error, no check_health; SyncChecker: error, check_health isn't async",
      metrics: { accepted: 2, rejected: 2, wronglyRejected: 0, wronglyAccepted: 0 },
      explanation: "Structural typing accepts by shape. The type checker gets all four right, but only for code it analyzed, and only if it runs in your editor or CI.",
    },
    {
      id: "runtime-isinstance",
      title: "A runtime isinstance check",
      description: "A plugin is loaded from configuration at runtime, so the watch checks isinstance(candidate, HealthChecker) using @runtime_checkable.",
      systemState: "VendorBrokerClient: True; FakeChecker: True; Lantern: False; SyncChecker: True",
      metrics: { accepted: 3, rejected: 1, wronglyRejected: 0, wronglyAccepted: 1 },
      explanation: "The runtime check only verifies that a member called check_health exists. It can't see that SyncChecker's method isn't async, so SyncChecker gets a badge it shouldn't.",
    },
    {
      id: "sync-fails-late",
      title: "SyncChecker on duty",
      description: "At the next round the watch runs await checker.check_health() on SyncChecker. check_health() returns a plain bool, and awaiting a bool raises TypeError.",
      systemState: "round fails at runtime: TypeError, object bool can't be used in 'await' expression",
      metrics: { accepted: 3, rejected: 1, wronglyRejected: 0, wronglyAccepted: 1 },
      explanation: "A wrong signature that slips past the runtime check fails later, in production. That is why the static check matters, and why tests should exercise each real implementation.",
    },
  ],
});
