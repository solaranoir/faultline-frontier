import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import App from "./App";

describe("Faultline Frontier", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, "", "/");
  });

  it("renders the lesson catalog as the home page", () => {
    render(<App />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Faultline Frontier",
      })
    ).toBeInTheDocument();
  });

  it("lists the lessons, linking only the ones that are ready", () => {
    render(<App />);

    for (const title of [
      "Circuit Breaker Recovery",
      "Fail Closed or Degrade Gracefully?",
      "Duplicate Writes: The Phantom POST",
      "TaskGroup: The Posse Stays Together",
      "to_thread: Don't Block the Trail",
      "ContextVars: Trace the Outlaws",
      "The Missing Supply Crate",
      "The Silent Relay",
      "The Shipment That Arrived Twice",
      "The Fractured Watch",
      "A Badge Without a Bloodline",
      "Yesterday's Weather Report",
      "When Everything Works Until It Doesn't",
      "Out of Time: Racing the Deadline",
      "Hold Your Horses: Concurrency Limits",
      "Word Travels Slow: Read-After-Write Consistency",
      "Controlled Demolition: Fault Injection",
      "Last Dispatch: Building a Resilient Async Client",
      "The Bottleneck Trail: Backpressure and Bounded Queues",
      "No Taking It Back: Cancellation, Commit, and Rollback",
      "When the Posse Falls Apart: ExceptionGroup and except*",
      "Signals on the Wind: Async Iterators and Streaming",
      "Accepting Work Isn't Finishing It: The Signal Processing Pipeline",
      "Two Clerks, One Ledger: Optimistic Concurrency Control",
      "Following the Signal: Distributed Tracing",
      "Terms of the Treaty: Service Contracts and Compatibility",
      "Carved in Stone: Dataclasses and Value Objects",
      "Tools of the Trade: Configured Callables and Exception Translation",
      "Correct at the Boundary: The Observation Correction Service",
      "Atomicity Has Boundaries: Database Isolation and Business Invariants",
      "The Dispatch That Never Left: Transactional Outboxes",
      "The Echo That Arrived Twice: Replay-Safe Consumers",
      "Different Signals, Different Routes: Runtime Type Dispatch with singledispatch",
      "The Gatekeeper: Reusable Attribute Validation with Python Descriptors",
      "Leave No Trace: pytest Fixtures and Resource Lifecycle",
      "Both Sides of the Boundary: The Radio Observation Relay",
      "When Clocks Disagree: Wall, Monotonic, and Logical Time",
      "Recovery Is the Normal Path: Sagas and Compensating Transactions",
      "Copies Have Obligations: Quorum Reads and Writes",
      "One Contract, Many Implementations: Parametrized Fixtures",
      "The Fifth Outpost: Consistent Hashing and Data Placement",
      "Redundancy Is Not Resilience: Proving Replica Recovery",
      "The Mutant in the Machine: Mutation Testing and Assertion Effectiveness",
      "Test the Assumptions: The Token-Bucket Boundary Testing Lab",
    ]) {
      expect(screen.getByRole("link", { name: title })).toBeInTheDocument();
    }
    // Held back until their refactors land (src/content/release.ts).
    for (const title of [
      "A Controlled Outcome for Every Message: Rebalancing, Poison Messages, and Load Shedding",
    ]) {
      expect(screen.getByRole("article", { name: `${title}, not ready yet` })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: title })).not.toBeInTheDocument();
    }
  });
});
