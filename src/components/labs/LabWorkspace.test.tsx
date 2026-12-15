import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { getLab } from "../../content/labs";
import { LabWorkspace, type FinishedLabRun } from "./LabWorkspace";

const lab = getLab("overloaded-outpost")!;

function goalOutcomes() {
  const goals = screen.getByRole("region", { name: "Goals" });
  return within(goals)
    .getAllByRole("listitem")
    .map((item) => item.textContent ?? "");
}

/** A run button once the engine is ready (buttons stay disabled while it starts). */
async function ready(name: string) {
  const button = screen.getByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

describe("LabWorkspace", () => {
  it("starts ready with no data rather than zeros", async () => {
    render(<LabWorkspace lab={lab} />);
    expect(
      await screen.findByText(/0\.0 s of 40\.0 s · Ready/),
    ).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Readings" })).getByRole("row", { name: /p99 latency/ })).toHaveTextContent(
      "no data",
    );
    expect(
      goalOutcomes().every((text) => text.includes("Not judged yet")),
    ).toBe(true);
  });

  it("steps one virtual second and announces the state", async () => {
    const user = userEvent.setup();
    render(<LabWorkspace lab={lab} />);
    await user.click(await ready("Step 1 s"));
    expect(await screen.findByText(/1\.0 s of 40\.0 s/)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(/Stepped at 1\.0 s/),
    );
  });

  it("distinguishes pending settings from applied ones", async () => {
    const user = userEvent.setup();
    render(<LabWorkspace lab={lab} />);
    await user.click(await ready("Step 1 s"));
    await screen.findByText(/1\.0 s of 40\.0 s/);

    fireEvent.change(screen.getByRole("slider", { name: /Workers/ }), {
      target: { value: "9" },
    });
    expect(
      screen.getByText("You have changes that are not applied yet."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Apply changes now" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Settings applied at 1.0 s.",
      ),
    );
    expect(
      screen.getByRole("button", { name: "Apply changes now" }),
    ).toBeDisabled();
  });

  it("judges goals at the end, and a restart with more workers meets them", async () => {
    const user = userEvent.setup();
    render(<LabWorkspace lab={lab} />);

    await user.click(await ready("Skip to end"));
    expect(
      await screen.findByText(/40\.0 s of 40\.0 s · Finished/),
    ).toBeInTheDocument();
    expect(
      goalOutcomes().some(
        (text) => text.includes("Met") && !text.includes("Not met"),
      ),
    ).toBe(false);

    fireEvent.change(screen.getByRole("slider", { name: /Workers/ }), {
      target: { value: "9" },
    });
    await user.click(
      screen.getByRole("button", { name: "Restart with these settings" }),
    );
    expect(
      await screen.findByText(/0\.0 s of 40\.0 s · Ready/),
    ).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /Workers/ })).toHaveValue("9");

    await user.click(await ready("Skip to end"));
    await screen.findByText(/40\.0 s of 40\.0 s · Finished/);
    expect(
      goalOutcomes().every(
        (text) => text.endsWith("Met") && !text.endsWith("Not met"),
      ),
    ).toBe(true);

    await user.click(
      screen.getByRole("button", {
        name: /Reset to the lab's starting settings/,
      }),
    );
    expect(screen.getByRole("slider", { name: /Workers/ })).toHaveValue("6");
  });

  it("reports each finished run exactly once, with its goals and settings", async () => {
    const user = userEvent.setup();
    const onRunFinished = vi.fn<(run: FinishedLabRun) => void>();
    const { rerender } = render(
      <LabWorkspace lab={lab} onRunFinished={onRunFinished} />,
    );

    await user.click(await ready("Step 1 s"));
    await screen.findByText(/1\.0 s of 40\.0 s/);
    expect(onRunFinished).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    await screen.findByText(/40\.0 s of 40\.0 s · Finished/);
    rerender(<LabWorkspace lab={lab} onRunFinished={onRunFinished} />);
    expect(onRunFinished).toHaveBeenCalledTimes(1);
    const first = onRunFinished.mock.calls[0][0];
    expect(first.record.status).toBe("completed");
    expect(Object.keys(first.goals).sort()).toEqual(
      lab.goals.map((goal) => goal.id).sort(),
    );
    expect(Object.values(first.goals)).toContain("not-met");
    // This lab has no assertions, so the run claims none.
    expect(first).not.toHaveProperty("assertions");

    fireEvent.change(screen.getByRole("slider", { name: /Workers/ }), {
      target: { value: "9" },
    });
    await user.click(
      screen.getByRole("button", { name: "Restart with these settings" }),
    );
    await screen.findByText(/0\.0 s of 40\.0 s · Ready/);
    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    await waitFor(() => expect(onRunFinished).toHaveBeenCalledTimes(2));
    const second = onRunFinished.mock.calls[1][0];
    expect(second.controls.workers).toBe(9);
    expect(
      Object.values(second.goals).every((outcome) => outcome === "met"),
    ).toBe(true);
  });

  it("reports each assertion's outcome, judged on the re-executed run (decision issue 372)", async () => {
    const user = userEvent.setup();
    const stampede = getLab("recovery-stampede")!;
    const onRunFinished = vi.fn<(run: FinishedLabRun) => void>();
    render(<LabWorkspace lab={stampede} onRunFinished={onRunFinished} />);
    await user.click(await ready("Skip to end"));
    await waitFor(() => expect(onRunFinished).toHaveBeenCalledTimes(1));
    // The lab opens on the naive half-open: probes flood the cold dependency.
    expect(onRunFinished.mock.calls[0][0].assertions).toEqual({
      "probes-within-limit": "failed",
      "closes-after-successes": "passed",
      "no-crashes": "failed",
      "ends-closed": "failed",
    });
  });

  it("shows where the engine ran and how long Skip to end took", async () => {
    const user = userEvent.setup();
    render(<LabWorkspace lab={lab} />);
    await user.click(await ready("Skip to end"));
    await screen.findByText(/40\.0 s of 40\.0 s · Finished/);
    const record = within(screen.getByText("Run record").closest("details")!);
    expect(record.getByText("Engine").nextElementSibling).toHaveTextContent(
      "In page",
    );
    expect(record.getByText("Skip time").nextElementSibling).toHaveTextContent(
      /^\d+ ms$/,
    );
  });
});
