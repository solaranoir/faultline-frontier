import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { getLab } from "../../content/labs";
import { getModel } from "../../engine/registry";
import { SimulationRun } from "../../engine/run";
import { inProcessTransport } from "../../engine/worker/transport";
import { LabWorkspace } from "./LabWorkspace";

const lab = getLab("overloaded-outpost")!;

async function steppedLab(seconds: number) {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <LabWorkspace lab={lab} transport={inProcessTransport} />
    </MemoryRouter>,
  );
  await screen.findByText(/0\.0 s of 40\.0 s · Ready/);
  for (let i = 0; i < seconds; i++) await user.click(screen.getByRole("button", { name: "Step 1 s" }));
  await screen.findByText(new RegExp(`${seconds}\\.0 s of 40\\.0 s · Paused`));
  return user;
}

const cursor = () => screen.getByRole("slider", { name: /Inspect event/ });

describe("timeline cursor and read-only inspection (ticket 104)", () => {
  it("inspects an earlier event without changing the live run, then returns to live", async () => {
    const user = await steppedLab(3);
    const liveEvents = Number(cursor().getAttribute("max"));
    expect(liveEvents).toBeGreaterThan(100);
    fireEvent.change(cursor(), { target: { value: "40" } });

    expect(await screen.findByText(/Inspecting history: event 40 at/)).toBeInTheDocument();
    expect(screen.getByText(/3\.0 s of 40\.0 s · Paused/)).toBeInTheDocument();
    expect(cursor()).toHaveAttribute("max", String(liveEvents));
    const log = screen.getByRole("region", { name: "Event log" });
    const rows = within(log).getAllByRole("row");
    expect(rows.at(-1)).toHaveTextContent(/^40/);

    expect(screen.getByRole("button", { name: "Apply changes now" })).toBeDisabled();
    expect(screen.getByRole("slider", { name: /Workers/ })).toHaveAccessibleDescription(/You're inspecting history/);

    await user.click(screen.getByRole("button", { name: "Back 1 event" }));
    expect(await screen.findByText(/Inspecting history: event 39 at/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Return to live" }));
    await waitFor(() => expect(screen.queryByText(/Inspecting history/)).toBeNull());
    expect(cursor()).toHaveValue(String(liveEvents));
  });

  it("returning to live resumes exactly: the finished run equals one never inspected", async () => {
    const user = await steppedLab(2);
    fireEvent.change(cursor(), { target: { value: "15" } });
    await screen.findByText(/Inspecting history: event 15/);
    // A run command returns to live first, then acts on the live run.
    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    await screen.findByText(/40\.0 s of 40\.0 s · Finished/);
    expect(screen.queryByText(/Inspecting history/)).toBeNull();

    const direct = new SimulationRun(getModel(lab.model.id, lab.model.version), { seed: lab.seed, durationMs: lab.durationMs, controls: lab.initialControls });
    direct.runToEnd();
    await user.click(screen.getByText("Run record"));
    const record = within(screen.getByText("Run record").closest("details")!);
    expect(record.getByText("Trace").nextElementSibling).toHaveTextContent(direct.record().traceHash);
  });

  it("can't move while the run plays, and says why", async () => {
    const user = await steppedLab(1);
    await user.click(screen.getByRole("button", { name: "Resume" }));
    await waitFor(() => expect(cursor()).toBeDisabled());
    expect(cursor()).toHaveAccessibleDescription("Pause to inspect the run's history.");
    await user.click(screen.getByRole("button", { name: "Pause" }));
  });
});

describe("event log and observations (ticket 104)", () => {
  it("shows causes and traces, and an observation cites events and reaches the report", async () => {
    const user = await steppedLab(2);
    const log = screen.getByRole("region", { name: "Event log" });
    const table = within(log).getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Cite", "#", "Time", "Event", "Caused by", "Trace"]);

    await user.click(within(log).getByRole("button", { name: "Add observation" }));
    expect(within(log).getByText("Write what you observed.")).toBeInTheDocument();
    expect(within(log).getByText("Cite at least one event from the log.")).toBeInTheDocument();

    const boxes = within(table).getAllByRole("checkbox");
    await user.click(boxes.at(-1)!);
    await user.type(within(log).getByRole("textbox", { name: "Observation" }), "The queue keeps growing.");
    await user.click(within(log).getByRole("button", { name: "Add observation" }));
    expect(within(log).getByText("The queue keeps growing.")).toBeInTheDocument();
    expect(within(log).getByText(/Evidence: e\d+\./)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    const report = await screen.findByRole("region", { name: "Run report" });
    expect(report).toHaveTextContent(/The queue keeps growing\. \(event \d+, 2\.0 s; evidence e\d+\)/);
  });
});

describe("readings: sources and tables (ticket 104)", () => {
  it("finds the events that changed a reading", async () => {
    const user = await steppedLab(3);
    const readings = screen.getByRole("region", { name: "Readings" });
    await user.selectOptions(within(readings).getByRole("combobox", { name: "Which events produced a reading?" }), "Queue depth");
    await user.click(within(readings).getByRole("button", { name: "Find the events" }));
    expect(within(readings).getByText(/Queue depth changed \d+ times between events \d+ and \d+\. The latest:/)).toBeInTheDocument();
    expect(within(readings).getAllByText(/^e\d+ \(/).length).toBeGreaterThan(0);
  });

  it("gives the sparklines' samples as a table with the same values and units", async () => {
    await steppedLab(3);
    const table = screen.getByRole("table", { name: "Readings over time, one row per sample" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(1 + 4); // header, then samples at 0, 1, 2 and 3 s
    expect(rows[1]).toHaveTextContent(/^0\.0 s/);
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Time", "Queue depth", "p99 latency", "Success rate"]);
    expect(rows[4]).toHaveTextContent(/requests|no data/);
  });
});
