import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { getLab } from "../../content/labs";
import { LabPlayer, type FinishedLabRun } from "./LabPlayer";

const lab = getLab("overloaded-outpost")!;

function goalOutcomes() {
  const goals = screen.getByRole("region", { name: "Goals" });
  return within(goals)
    .getAllByRole("listitem")
    .map((item) => item.textContent ?? "");
}

describe("LabPlayer", () => {
  it("starts ready with no data rather than zeros", () => {
    render(<LabPlayer lab={lab} />);
    expect(screen.getByText(/0\.0 s of 40\.0 s · Ready/)).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /p99 latency/ })).toHaveTextContent("no data");
    expect(goalOutcomes().every((text) => text.includes("Not judged yet"))).toBe(true);
  });

  it("steps one virtual second and announces the state", async () => {
    const user = userEvent.setup();
    render(<LabPlayer lab={lab} />);
    await user.click(screen.getByRole("button", { name: "Step 1 s" }));
    expect(screen.getByText(/1\.0 s of 40\.0 s/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/Stepped at 1\.0 s/);
  });

  it("distinguishes pending settings from applied ones", async () => {
    const user = userEvent.setup();
    render(<LabPlayer lab={lab} />);
    await user.click(screen.getByRole("button", { name: "Step 1 s" }));

    fireEvent.change(screen.getByRole("slider", { name: /Workers/ }), { target: { value: "9" } });
    expect(screen.getByText("You have changes that are not applied yet.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Apply changes now" }));
    expect(screen.getByRole("status")).toHaveTextContent("Settings applied at 1.0 s.");
    expect(screen.getByRole("button", { name: "Apply changes now" })).toBeDisabled();
  });

  it("judges goals at the end, and a restart with more workers meets them", async () => {
    const user = userEvent.setup();
    render(<LabPlayer lab={lab} />);

    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    expect(screen.getByText(/40\.0 s of 40\.0 s · Finished/)).toBeInTheDocument();
    expect(goalOutcomes().some((text) => text.includes("Met") && !text.includes("Not met"))).toBe(false);

    fireEvent.change(screen.getByRole("slider", { name: /Workers/ }), { target: { value: "9" } });
    await user.click(screen.getByRole("button", { name: "Restart with these settings" }));
    expect(screen.getByText(/0\.0 s of 40\.0 s · Ready/)).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /Workers/ })).toHaveValue("9");

    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    expect(goalOutcomes().every((text) => text.endsWith("Met") && !text.endsWith("Not met"))).toBe(true);

    await user.click(screen.getByRole("button", { name: /Reset to the lab's starting settings/ }));
    expect(screen.getByRole("slider", { name: /Workers/ })).toHaveValue("6");
  });

  it("reports each finished run exactly once, with its goals and settings", async () => {
    const user = userEvent.setup();
    const onRunFinished = vi.fn<(run: FinishedLabRun) => void>();
    const { rerender } = render(<LabPlayer lab={lab} onRunFinished={onRunFinished} />);

    await user.click(screen.getByRole("button", { name: "Step 1 s" }));
    expect(onRunFinished).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    rerender(<LabPlayer lab={lab} onRunFinished={onRunFinished} />);
    expect(onRunFinished).toHaveBeenCalledTimes(1);
    const first = onRunFinished.mock.calls[0][0];
    expect(first.record.status).toBe("completed");
    expect(Object.keys(first.goals).sort()).toEqual(lab.goals.map((goal) => goal.id).sort());
    expect(Object.values(first.goals)).toContain("not-met");

    fireEvent.change(screen.getByRole("slider", { name: /Workers/ }), { target: { value: "9" } });
    await user.click(screen.getByRole("button", { name: "Restart with these settings" }));
    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    expect(onRunFinished).toHaveBeenCalledTimes(2);
    const second = onRunFinished.mock.calls[1][0];
    expect(second.controls.workers).toBe(9);
    expect(Object.values(second.goals).every((outcome) => outcome === "met")).toBe(true);
  });
});
