import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { getLab } from "../../content/labs";
import type { RangeControl } from "../../engine/model";
import { getModel } from "../../engine/registry";
import { inProcessTransport } from "../../engine/worker/transport";
import { LabSchema, type Lab } from "../../schemas/lab";
import { ControlInput } from "./ControlPanel";
import { visibleFaultTypes } from "./lab-faults";
import { labModes } from "./lab-modes";
import { LabWorkspace } from "./LabWorkspace";

const outpost = getLab("overloaded-outpost")!;

/** A test-only Phantom POST lab: the pilot's real lab definition is content (#90). */
const phantom: Lab = LabSchema.parse({
  id: "phantom-post-test",
  lessonSlug: "duplicate-writes",
  title: "Phantom POST (test)",
  summary: "A test lab on the Phantom POST model.",
  model: { id: "phantom-post", version: 1 },
  seed: 7,
  durationMs: 30_000,
  highlights: ["duplicateRows", "succeeded"],
});

function renderLab(lab: Lab, props: Partial<Parameters<typeof LabWorkspace>[0]> = {}) {
  return render(
    <MemoryRouter>
      <LabWorkspace lab={lab} transport={inProcessTransport} {...props} />
    </MemoryRouter>,
  );
}

const ready = (lab: Lab) => screen.findByText(new RegExp(`0\\.0 s of ${(lab.durationMs / 1000).toFixed(1)} s · Ready`));

describe("lab modes (P4-04-02)", () => {
  it("shows only the modes a lesson has", () => {
    expect(labModes("/lessons/x", true, undefined).map((m) => m.id)).toEqual(["guided"]);
    expect(labModes("/lessons/x", false, undefined)).toEqual([]);
    expect(labModes("/lessons/x", true, outpost).map((m) => m.id)).toEqual(["guided", "experimental"]);
    expect(labModes("/lessons/x", false, outpost).map((m) => m.id)).toEqual(["experimental"]);
  });

  it("names The Silent Outpost's lab the Incident Drill, and no other", () => {
    const silent = { ...outpost, model: { id: "silent-outpost", version: 1 } };
    expect(labModes("/lessons/green-dashboard", true, silent).map((m) => m.label)).toEqual(["Guided", "Incident Drill"]);
  });

  it("draws mode tabs only when there is more than one mode", async () => {
    const { unmount } = renderLab(outpost, { modes: labModes("/lessons/overloaded-outpost", true, outpost) });
    await ready(outpost);
    const nav = screen.getByRole("navigation", { name: "Lab modes" });
    expect(within(nav).getByRole("link", { name: "Guided" })).toHaveAttribute("href", "/lessons/overloaded-outpost/simulation");
    expect(within(nav).getByRole("link", { name: "Experimental" })).toHaveAttribute("aria-current", "page");
    unmount();
    renderLab(outpost, { modes: labModes("/lessons/overloaded-outpost", false, outpost) });
    await ready(outpost);
    expect(screen.queryByRole("navigation", { name: "Lab modes" })).toBeNull();
  });
});

describe("controls (P4-04-06, P4-04-07)", () => {
  it("are labelled native controls with units, bounds and a reason when disabled", async () => {
    const spec: RangeControl = { id: "workers", label: "Workers", kind: "range", min: 1, max: 20, step: 1, unit: "workers", default: 6 };
    render(<ControlInput spec={spec} value={6} applied={6} disabledReason="The lab is starting." onChange={() => undefined} />);
    const slider = screen.getByRole("slider", { name: "Workers" });
    expect(slider).toBeDisabled();
    expect(slider).toHaveAttribute("aria-valuetext", "6 workers");
    expect(slider).toHaveAccessibleDescription(/Range 1 workers to 20 workers, in steps of 1\..*The lab is starting\./);
  });

  it("show a pending value apart from the applied one", async () => {
    renderLab(outpost);
    await ready(outpost);
    fireEvent.change(screen.getByRole("slider", { name: /Workers/ }), { target: { value: "9" } });
    expect(screen.getByRole("slider", { name: /Workers/ })).toHaveAccessibleDescription(/Pending\. The run is using 6 workers\./);
  });

  it("say when a change waits for a restart", () => {
    const spec: RangeControl = { id: "n", label: "Shards", kind: "range", min: 1, max: 8, step: 1, unit: "shards", default: 2, applies: "restart" };
    render(<ControlInput spec={spec} value={4} applied={2} disabledReason={null} onChange={() => undefined} />);
    expect(screen.getByRole("slider", { name: "Shards" })).toHaveAccessibleDescription(/Applies on restart\..*Pending\. The run is using 2 shards\./);
  });
});

describe("topology (P4-04-04, P4-04-05)", () => {
  it("draws the system and gives its state as text", async () => {
    renderLab(outpost);
    await ready(outpost);
    const topology = screen.getByRole("region", { name: "Topology" });
    expect(within(topology).getByRole("img", { name: "System" })).toBeInTheDocument();
    const table = within(topology).getByRole("table", { name: "System state as text" });
    expect(within(table).getByRole("row", { name: /^Bounded queue Queue depth/ })).toHaveTextContent("Queue depth: 0 requests");
    expect(within(table).getByRole("row", { name: /Clients → Bounded queue/ })).toHaveTextContent("request");
    expect(within(table).getByRole("row", { name: /Answers → Clients/ })).toHaveTextContent("(retry path)");
  });
});

describe("execution and lifecycle (P4-04-08, P4-04-09)", () => {
  it("steps exactly one event", async () => {
    const user = userEvent.setup();
    renderLab(outpost);
    await ready(outpost);
    await user.click(screen.getByRole("button", { name: "Step 1 event" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/^Event 1 at /));
  });

  it("cancels for good, doesn't save the run, and restarts", async () => {
    const user = userEvent.setup();
    const onRunFinished = vi.fn();
    renderLab(outpost, { onRunFinished });
    await ready(outpost);
    await user.click(screen.getByRole("button", { name: "Step 1 s" }));
    await screen.findByText(/1\.0 s of 40\.0 s · Paused/);
    await user.click(screen.getByRole("button", { name: "Cancel run" }));
    await screen.findByText(/1\.0 s of 40\.0 s · Cancelled/);
    expect(screen.getByText(/This run was cancelled at 1\.0 s and isn't saved/)).toBeInTheDocument();
    for (const name of ["Run", "Step 1 event", "Step 1 s", "Skip to end", "Cancel run"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(onRunFinished).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Restart" }));
    await ready(outpost);
  });

  it("has one polite live region", async () => {
    renderLab(outpost);
    await ready(outpost);
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });
});

describe("report (P4-04-12)", () => {
  it("appears only when the run ends, from the run's own record", async () => {
    const user = userEvent.setup();
    renderLab(outpost);
    await ready(outpost);
    expect(screen.queryByRole("region", { name: "Run report" })).toBeNull();
    fireEvent.change(screen.getByRole("slider", { name: /Workers/ }), { target: { value: "9" } });
    await user.click(screen.getByRole("button", { name: "Step 1 s" }));
    await screen.findByText(/1\.0 s of 40\.0 s · Paused/);
    await user.click(screen.getByRole("button", { name: "Apply changes now" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Settings applied at 1.0 s."));
    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    const report = await screen.findByRole("region", { name: "Run report" });
    expect(report).toHaveTextContent("Finished. It ran to its horizon, 40.0 s of simulated time.");
    expect(report).toHaveTextContent("1.0 s: changed Workers to 9.");
    expect(report).toHaveTextContent(/seed 40/);
    expect(report).toHaveTextContent("never mark it complete");
  });
});

describe("faults", () => {
  it("never offers a concealed scenario fault", () => {
    const silent = getModel("silent-outpost", 1);
    expect(silent.faultTypes!.some((type) => type.concealed)).toBe(true);
    expect(visibleFaultTypes(silent).some((type) => type.concealed)).toBe(false);
  });

  it("shows no fault panel for a model without faults", async () => {
    renderLab(outpost);
    await ready(outpost);
    expect(screen.queryByRole("region", { name: "Faults" })).toBeNull();
  });

  it("plans a fault as pending, applies it on restart, and shows it active on the topology", async () => {
    const user = userEvent.setup();
    renderLab(phantom);
    await ready(phantom);
    const faults = screen.getByRole("region", { name: "Faults" });
    await user.selectOptions(within(faults).getByRole("combobox", { name: "Fault" }), "Lost responses");
    fireEvent.change(within(faults).getByRole("spinbutton", { name: "Starts at (planned)" }), { target: { value: "5" } });
    await user.click(within(faults).getByRole("button", { name: "Plan for the next restart" }));
    expect(within(faults).getByRole("row", { name: /Lost responses on Network: API to station/ })).toHaveTextContent("Planned: applies on restart");

    await user.click(screen.getByRole("button", { name: "Restart with these settings" }));
    await waitFor(() => expect(within(faults).getByRole("row", { name: /Lost responses/ })).toHaveTextContent("Scheduled"));

    for (let i = 0; i < 6; i++) await user.click(screen.getByRole("button", { name: "Step 1 s" }));
    await screen.findByText(/6\.0 s of 30\.0 s/);
    expect(within(faults).getByRole("row", { name: /Lost responses/ })).toHaveTextContent("Active");
    const state = screen.getByRole("table", { name: "System state as text" });
    expect(within(state).getByRole("row", { name: /API → Field station/ })).toHaveTextContent("Fault active: Lost responses since 5.0 s");
  });

  it("injects a fault now, at an event boundary, and records it", async () => {
    const user = userEvent.setup();
    renderLab(phantom);
    await ready(phantom);
    const faults = screen.getByRole("region", { name: "Faults" });
    expect(within(faults).getByRole("button", { name: "Inject now" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Step 1 s" }));
    await screen.findByText(/1\.0 s of 30\.0 s · Paused/);
    await user.click(within(faults).getByRole("button", { name: "Inject now" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Fault injected at 1.0 s."));
    expect(within(faults).getByRole("row", { name: /Added latency on Network: station to API/ })).toHaveTextContent(/Active.*Injected during the run/);

    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    const report = await screen.findByRole("region", { name: "Run report" });
    expect(report).toHaveTextContent("1.0 s: injected Added latency on Network: station to API, 1.0 s to 11.0 s.");
    expect(within(faults).getByRole("button", { name: "Inject now" })).toBeDisabled();
    expect(within(faults).getByRole("button", { name: "Inject now" })).toHaveAccessibleDescription("The run has ended. Restart to inject faults.");
  });
});

describe("scenarios (ticket 90)", () => {
  it("loads a scenario: its controls and fault plan, then a fresh run", async () => {
    const user = userEvent.setup();
    const lab = getLab("duplicate-writes")!;
    renderLab(lab);
    await ready(lab);
    const scenarios = screen.getByRole("region", { name: "Scenarios" });
    expect(within(scenarios).getAllByRole("listitem").map((item) => item.querySelector("p")?.textContent)).toEqual([
      "Baseline",
      "Failure",
      "Mitigation",
    ]);

    await user.click(within(scenarios).getByRole("button", { name: "Load and restart: Lose the first answer, unprotected" }));
    await ready(lab);
    const faults = screen.getByRole("region", { name: "Faults" });
    await waitFor(() => expect(within(faults).getByRole("row", { name: /Lost responses/ })).toHaveTextContent("0.0 s to 0.5 sActive"));
    expect(within(scenarios).getByRole("button", { name: "Load and restart: Lose the first answer, unprotected" })).toHaveTextContent(
      "Loaded: restart again",
    );

    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    const report = await screen.findByRole("region", { name: "Run report" });
    expect(within(report).getByText("At most one committed row per logical operation").closest("li")).toHaveTextContent("Failed");
  });

  it("can't load a scenario while you inspect history", async () => {
    const lab = getLab("duplicate-writes")!;
    renderLab(lab);
    await ready(lab);
    await userEvent.setup().click(screen.getByRole("button", { name: "Skip to end" }));
    await screen.findByRole("region", { name: "Run report" });
    fireEvent.click(screen.getByRole("button", { name: "Back 1 event" }));
    const scenarios = screen.getByRole("region", { name: "Scenarios" });
    expect(within(scenarios).getByRole("button", { name: /Healthy network/ })).toBeDisabled();
    expect(within(scenarios).getByText(/inspecting history/)).toBeInTheDocument();
  });
});

describe("the Incident Drill's reveal (ticket 90)", () => {
  const drill = () => getLab("green-dashboard")!;

  it("keeps the cause out of every panel until it's revealed", async () => {
    const user = userEvent.setup();
    const lab = drill();
    const { container } = renderLab(lab, { modes: labModes("/lessons/green-dashboard", true, lab) });
    await ready(lab);
    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    await screen.findByRole("region", { name: "Run report" });

    expect(container).not.toHaveTextContent(/slow tail/i);
    expect(within(screen.getByRole("region", { name: "Faults" })).queryAllByRole("row").filter((row) => /ledger/i.test(row.textContent ?? ""))).toEqual([]);
    const scenarios = screen.getByRole("region", { name: "Scenarios" });
    expect(within(scenarios).queryByText(/fallback on ledger/i)).toBeNull();
    expect(within(screen.getByRole("region", { name: "The cause" })).getByRole("button", { name: "Reveal the cause" })).toBeEnabled();
  });

  it("reveals the cause, with its numbers, and the fix scenario that names it", async () => {
    const user = userEvent.setup();
    const lab = drill();
    renderLab(lab);
    await ready(lab);
    await user.click(screen.getByRole("button", { name: "Reveal the cause" }));
    const cause = screen.getByRole("region", { name: "The cause" });
    expect(cause).toHaveTextContent("Slow tail on Ledger");
    expect(cause).toHaveTextContent(/3%.*800 ms.*from 0\.0 s to the end/);
    expect(within(screen.getByRole("region", { name: "Scenarios" })).getByText("The incident, with a fallback on ledger")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Faults" })).getByRole("row", { name: /Slow tail on Ledger/ })).toBeInTheDocument();
  });

  it("doesn't offer a reveal in a lab without a hidden cause", async () => {
    renderLab(phantom);
    await ready(phantom);
    expect(screen.queryByRole("region", { name: "The cause" })).toBeNull();
  });
});
