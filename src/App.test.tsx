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
    ]) {
      expect(screen.getByRole("link", { name: title })).toBeInTheDocument();
    }
    // Held back until their refactors land (src/content/release.ts).
    for (const title of [
      "Accepting Work Isn't Finishing It: Breakers, Backpressure, and Concurrent Failures",
    ]) {
      expect(screen.getByRole("article", { name: `${title}, not ready yet` })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: title })).not.toBeInTheDocument();
    }
  });
});
