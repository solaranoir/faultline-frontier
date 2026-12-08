import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { expeditionLinks } from "../../content/expeditions/catalog";
import { getExpedition } from "../../content/expeditions";
import { createFakeExpeditionRunner, type ExpeditionRunner } from "../../runner/expedition-runner";
import type { RunnerConfig } from "../../runner/config";
import { RunnerError } from "../../runner/runner";
import { draftKey } from "./expedition-drafts";
import { ExpeditionResults } from "./ExpeditionResults";
import { ExpeditionWorkspace } from "./ExpeditionWorkspace";

// Monaco cannot run in jsdom; Playwright covers the real editor.
vi.mock("../challenges/MonacoCodeEditor", () => ({
  default: ({
    value,
    onChange,
    label,
    readOnly,
  }: {
    value: string;
    onChange: (value: string) => void;
    label: string;
    readOnly?: boolean;
  }) => <textarea aria-label={label} value={value} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />,
}));

const land = getExpedition("expedition-land-office")!;

/** Completes on start so tests don't wait on poll delays. */
function instantRunner(): ExpeditionRunner {
  const fake = createFakeExpeditionRunner(getExpedition);
  return {
    async start(request) {
      const queued = await fake.start(request);
      await fake.get(queued.runId);
      return fake.get(queued.runId);
    },
    get: fake.get,
  };
}

const config = (expeditions: ExpeditionRunner | null = instantRunner()): RunnerConfig => ({
  mode: "fake",
  runner: null,
  expeditions,
});

function renderWorkspace(runnerConfig = config()) {
  return render(
    <MemoryRouter>
      <ExpeditionWorkspace expedition={land} runnerConfig={runnerConfig} />
    </MemoryRouter>
  );
}

const editor = (path: string) => screen.findByRole("textbox", { name: new RegExp(`^${path}`) });

beforeEach(() => localStorage.clear());

describe("ExpeditionWorkspace", () => {
  it("shows the briefing, every stage with its status, and the first stage", async () => {
    renderWorkspace();
    expect(screen.getByRole("heading", { level: 1, name: land.title })).toBeInTheDocument();
    const stages = within(screen.getByRole("navigation", { name: "Stages" })).getAllByRole("button");
    expect(stages).toHaveLength(4);
    expect(stages[0]).toHaveAttribute("aria-current", "step");
    expect(stages[0]).toHaveTextContent("In progress");
    expect(stages[1]).toHaveTextContent("Not started");
    expect(screen.getByRole("heading", { level: 2, name: /Stage 1: Open the office/ })).toBeInTheDocument();
    expect(screen.getByText("Filing a claim")).toBeInTheDocument();
    expect(screen.getByText(/Plus 1 hidden test/)).toBeInTheDocument();
  });

  it("locks read-only files and says so to screen readers", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    const tab = screen.getByRole("tab", { name: "app/__init__.py (read-only)" });
    await user.click(tab);
    expect(tab).toHaveAttribute("aria-selected", "true");
    expect(await editor("app/__init__.py")).toHaveAttribute("readonly");
    expect(screen.getByText(/Read-only: supplied by the expedition/)).toBeInTheDocument();
  });

  it("switches files with the arrow keys", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    const tabs = screen.getAllByRole("tab");
    // The read-only file carries a decorative lock icon and says so in its name.
    expect(tabs.map((t) => t.textContent)).toEqual(["app/__init__.py", "app/models.py", "app/main.py"]);
    expect(tabs[0]).toHaveAccessibleName("app/__init__.py (read-only)");
    expect(tabs[0].querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(tabs[1]).toHaveAttribute("aria-selected", "true"); // the stage's first editable file
    tabs[1].focus();
    await user.keyboard("{ArrowRight}");
    expect(tabs[2]).toHaveFocus();
    expect(tabs[2]).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Home}");
    expect(tabs[0]).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(tabs[2]).toHaveFocus();
  });

  it("saves edits and restores them on reload", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWorkspace();
    await user.click(screen.getByRole("tab", { name: "app/main.py" }));
    const main = await editor("app/main.py");
    await user.clear(main);
    await user.type(main, "# my office");
    unmount();
    expect(JSON.parse(localStorage.getItem(draftKey(land.id))!).files["app/main.py"]).toBe("# my office");

    renderWorkspace();
    await user.click(screen.getByRole("tab", { name: "app/main.py" }));
    expect(await editor("app/main.py")).toHaveValue("# my office");
  });

  it("verifies a stage, groups results by stage, and opens the walkthrough on a pass", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    expect(screen.getByText("The walkthrough opens once this stage passes.")).toBeInTheDocument();
    await user.type(await editor("app/models.py"), "\n# done");
    await user.click(screen.getByRole("button", { name: "Verify stage 1" }));

    expect(await screen.findByRole("heading", { name: /Stage 1 passed/ })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Stage 1 test results" })).toBeInTheDocument();
    expect(screen.getByText("A hidden test")).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Stages" })).getAllByRole("button")[0]).toHaveTextContent("Passed");
    expect(screen.getByText("How the reference solves stage 1")).toBeInTheDocument();
  });

  it("carries code into the next stage and verifies earlier stages too", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await user.type(await editor("app/models.py"), "\n# kept");
    await user.click(screen.getByRole("button", { name: /Stage 2: Keep the ledger/ }));
    expect(screen.getByRole("tab", { name: "app/store.py" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "app/db.py (read-only)" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "app/models.py" }));
    expect(((await editor("app/models.py")) as HTMLTextAreaElement).value).toContain("# kept");
    expect(screen.getByText(/also runs every test of stages 1 to 1/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Verify stage 2" }));
    expect(await screen.findByRole("list", { name: "Stage 1 test results" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Stage 2 test results" })).toBeInTheDocument();
  });

  it("reveals hints one at a time and remembers them", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWorkspace();
    await user.click(screen.getByRole("button", { name: "Show a hint (1 of 3)" }));
    expect(screen.getByText(land.stages[0].hints[0])).toBeInTheDocument();
    expect(screen.queryByText(land.stages[0].hints[1])).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show the next hint (2 of 3)" }));
    unmount();
    renderWorkspace();
    expect(screen.getByText(land.stages[0].hints[1])).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show the next hint (3 of 3)" })).toBeInTheDocument();
  });

  it("resets the stage after confirming", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm");
    renderWorkspace();
    const models = await editor("app/models.py");
    const starter = (models as HTMLTextAreaElement).value;
    await user.type(models, "\n# oops");

    confirm.mockReturnValueOnce(false);
    await user.click(screen.getByRole("button", { name: "Reset this stage" }));
    expect(await editor("app/models.py")).toHaveValue(starter + "\n# oops");

    confirm.mockReturnValueOnce(true);
    await user.click(screen.getByRole("button", { name: "Reset this stage" }));
    expect(await editor("app/models.py")).toHaveValue(starter);
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("explains a disconnected grader", () => {
    renderWorkspace(config(null));
    expect(screen.getByRole("button", { name: "Verify stage 1" })).toBeDisabled();
    expect(screen.getByText(/grader isn't connected yet/)).toBeInTheDocument();
  });

  it("explains a refused workspace", async () => {
    const user = userEvent.setup();
    const refusing: ExpeditionRunner = {
      start: async () => {
        throw new RunnerError("problem", "Invalid workspace", {
          type: "invalid-workspace",
          title: "Invalid workspace",
          status: 422,
          detail: "app/main.py is over 65536 bytes",
        });
      },
      get: vi.fn(),
    };
    renderWorkspace(config(refusing));
    await user.click(screen.getByRole("button", { name: "Verify stage 1" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("app/main.py is over 65536 bytes");
  });

  it("calls regressions in earlier stages out", () => {
    const run = {
      runId: "00000000-0000-4000-9000-000000000001",
      expeditionId: land.id,
      stageId: "stage-2-ledger",
      expeditionVersion: 1,
      createdAt: "2026-12-03T18:00:00Z",
      completedAt: "2026-12-03T18:00:02Z",
      status: "completed" as const,
      verdict: "rejected" as const,
      tests: [
        { testId: "office_files_a_claim", stageId: "stage-1-office", visibility: "public" as const, outcome: "failed" as const, durationMs: 1, message: "Filing a claim on plot 7 answered 500" },
        { testId: "ledger_keeps_claims", stageId: "stage-2-ledger", visibility: "public" as const, outcome: "passed" as const, durationMs: 1 },
      ],
      output: { stdout: "", stderr: "", truncated: false },
      limits: { timeLimitSeconds: 20, memoryLimitMb: 256 },
    };
    render(<ExpeditionResults run={run} expedition={land} passedBefore={["stage-1-office"]} />);
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("Earlier work broke");
    expect(note).toHaveTextContent("Stage 1, Open the office: 1 test fails that passed before.");
    expect(screen.getByText("Filing a claim on plot 7 answered 500")).toBeInTheDocument();
  });
});

describe("expedition links", () => {
  it("match the full content", () => {
    for (const link of expeditionLinks) {
      const expedition = getExpedition(link.id)!;
      expect(link.title).toBe(expedition.title);
      expect(link.summary).toBe(expedition.summary);
      expect(link.recommendedLessons).toEqual(expedition.recommendedLessons);
    }
  });
});
