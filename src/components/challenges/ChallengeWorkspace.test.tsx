import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { staleMarshalChallenge } from "../../content/challenges/stale-marshal";
import type { RunnerConfig } from "../../runner/config";
import { createFakeRunner } from "../../runner/fake-runner";
import { RunnerError, type CodeRunner } from "../../runner/runner";
import { ChallengeWorkspace } from "./ChallengeWorkspace";

// Monaco cannot run in jsdom; Playwright covers the real editor.
vi.mock("./MonacoCodeEditor", () => ({
  default: ({
    value,
    onChange,
    label,
  }: {
    value: string;
    onChange: (value: string) => void;
    label: string;
  }) => (
    <textarea
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const challenge = staleMarshalChallenge;
const editorName = `Solution code for ${challenge.title}`;

/** Completes on submit so tests don't wait on poll delays. */
function instantRunner(): CodeRunner {
  const fake = createFakeRunner(() => challenge);
  return {
    async submit(request) {
      const queued = await fake.submit(request);
      await fake.get(queued.submissionId);
      return fake.get(queued.submissionId);
    },
    get: fake.get,
  };
}

function renderWorkspace(config: RunnerConfig) {
  return render(<ChallengeWorkspace challenge={challenge} runnerConfig={config} />);
}

describe("ChallengeWorkspace", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("shows instructions, public tests, and a hidden test count", async () => {
    renderWorkspace({ mode: "disabled", runner: null });

    expect(screen.getByRole("heading", { level: 1, name: challenge.title })).toBeInTheDocument();
    expect(screen.getByText("Reject stale token")).toBeInTheDocument();
    expect(screen.queryByText("Concurrent write safety")).not.toBeInTheDocument();
    expect(screen.getByText(/Plus 1 hidden test\./)).toBeInTheDocument();
    expect(await screen.findByRole("textbox", { name: editorName })).toHaveValue(
      challenge.starterCode
    );
  });

  it("disables submission when no grader is configured", async () => {
    renderWorkspace({ mode: "disabled", runner: null });
    expect(screen.getByRole("button", { name: "Submit solution" })).toBeDisabled();
    expect(screen.getByText(/grader isn't connected yet/)).toBeInTheDocument();
  });

  it("saves drafts and restores them", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWorkspace({ mode: "disabled", runner: null });

    const editor = await screen.findByRole("textbox", { name: editorName });
    await user.clear(editor);
    await user.type(editor, "print('draft')");
    unmount();

    renderWorkspace({ mode: "disabled", runner: null });
    expect(await screen.findByRole("textbox", { name: editorName })).toHaveValue(
      "print('draft')"
    );
  });

  it("resets to the starter code after confirmation", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderWorkspace({ mode: "disabled", runner: null });

    const editor = await screen.findByRole("textbox", { name: editorName });
    await user.type(editor, "x");
    await user.click(screen.getByRole("button", { name: "Reset to starter code" }));

    expect(editor).toHaveValue(challenge.starterCode);
  });

  it("labels the simulated grader and shows results", async () => {
    const user = userEvent.setup();
    renderWorkspace({ mode: "fake", runner: instantRunner() });

    expect(screen.getByRole("note")).toHaveTextContent("Simulated grader");

    await screen.findByRole("textbox", { name: editorName });
    await user.click(screen.getByRole("button", { name: "Submit solution" }));

    expect(
      await screen.findByRole("heading", { name: "Not yet: some tests failed" })
    ).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Test results" })).toHaveTextContent(
      "Hidden test"
    );
  });

  it("reports each graded submission once", async () => {
    const user = userEvent.setup();
    const onGraded = vi.fn();
    render(
      <ChallengeWorkspace
        challenge={challenge}
        runnerConfig={{ mode: "fake", runner: instantRunner() }}
        onGraded={onGraded}
      />
    );

    await screen.findByRole("textbox", { name: editorName });
    await user.click(screen.getByRole("button", { name: "Submit solution" }));
    await screen.findByRole("heading", { name: "Not yet: some tests failed" });
    expect(onGraded).toHaveBeenCalledTimes(1);
    expect(onGraded.mock.calls[0][0]).toMatchObject({ verdict: "rejected" });

    await user.click(screen.getByRole("button", { name: "Submit solution" }));
    await vi.waitFor(() => expect(onGraded).toHaveBeenCalledTimes(2));
    expect(onGraded.mock.calls[1][0].submissionId).not.toBe(
      onGraded.mock.calls[0][0].submissionId
    );
  });

  it("shows a friendly message when the grader refuses", async () => {
    const user = userEvent.setup();
    const runner: CodeRunner = {
      submit: () =>
        Promise.reject(
          new RunnerError("problem", "Too many", {
            type: "rate-limited",
            title: "Too many",
            status: 429,
            retryAfterSeconds: 9,
          })
        ),
      get: vi.fn(),
    };
    renderWorkspace({ mode: "http", runner });

    await user.click(screen.getByRole("button", { name: "Submit solution" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many submissions. Try again in 9 seconds."
    );
  });
});
