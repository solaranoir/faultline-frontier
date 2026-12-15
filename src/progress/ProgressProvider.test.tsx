
import { beforeEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  ProgressProvider,
  useProgress,
} from "./ProgressProvider";

import {
  loadProgress,
  PROGRESS_STORAGE_KEY,
} from "./progress-storage";

import { MAX_LAB_RUNS } from "./progress-schema";

const slug = "circuit-breaker-recovery";

function TestConsumer() {
  const {
    getLessonProgress,
    completeLesson,
    completeSimulation,
    recordQuizAttempt,
    recordLabRun,
  } = useProgress();

  const progress = getLessonProgress(slug);

  return (
    <div>
      <span data-testid="lesson-status">
        {progress?.lessonCompletedAt ? "complete" : "incomplete"}
      </span>

      <span data-testid="simulation-status">
        {progress?.simulationCompletedAt
          ? "complete"
          : "incomplete"}
      </span>

      <span data-testid="attempt-count">
        {progress?.quizAttempts.length ?? 0}
      </span>

      <button onClick={() => completeLesson(slug)}>
        Complete lesson
      </button>

      <button onClick={() => completeSimulation(slug)}>
        Complete simulation
      </button>

      <button
        onClick={() =>
          recordQuizAttempt(slug, {
            score: 100,
            passed: true,
            completedAt: new Date().toISOString(),
          })
        }
      >
        Record attempt
      </button>

      <button
        onClick={() =>
          recordLabRun(slug, {
            labId: "lab",
            model: { id: "model", version: 1 },
            seed: 1,
            controls: {},
            status: "completed",
            goals: { goal: "met" },
            traceHash: "0000abcd",
            completedAt: new Date().toISOString(),
          })
        }
      >
        Record lab run
      </button>
    </div>
  );
}

describe("ProgressProvider", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("marks a lesson complete", async () => {
    const user = userEvent.setup();

    render(
      <ProgressProvider>
        <TestConsumer />
      </ProgressProvider>
    );

    await user.click(
      screen.getByRole("button", { name: "Complete lesson" })
    );

    expect(
      screen.getByTestId("lesson-status")
    ).toHaveTextContent(/^complete$/);

    expect(
      loadProgress().lessons[slug].lessonCompletedAt
    ).toBeDefined();
  });

  it("records simulation completion", async () => {
    const user = userEvent.setup();

    render(
      <ProgressProvider>
        <TestConsumer />
      </ProgressProvider>
    );

    await user.click(
      screen.getByRole("button", {
        name: "Complete simulation",
      })
    );

    expect(
      screen.getByTestId("simulation-status")
    ).toHaveTextContent(/^complete$/);
  });

  it("records quiz attempts", async () => {
    const user = userEvent.setup();

    render(
      <ProgressProvider>
        <TestConsumer />
      </ProgressProvider>
    );

    await user.click(
      screen.getByRole("button", { name: "Record attempt" })
    );

    expect(
      screen.getByTestId("attempt-count")
    ).toHaveTextContent("1");

    expect(
      loadProgress().lessons[slug].quizAttempts
    ).toHaveLength(1);
  });

  it("restores previously saved progress", () => {
    localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        lessons: {
          [slug]: {
            quizAttempts: [
              {
                score: 80,
                passed: true,
                completedAt: "2026-11-12T02:00:00.000Z",
              },
            ],
          },
        },
      })
    );

    render(
      <ProgressProvider>
        <TestConsumer />
      </ProgressProvider>
    );

    expect(
      screen.getByTestId("attempt-count")
    ).toHaveTextContent("1");
  });

  it("records lab runs, keeping the most recent ones only", async () => {
    const user = userEvent.setup();

    render(
      <ProgressProvider>
        <TestConsumer />
      </ProgressProvider>
    );

    const button = screen.getByRole("button", { name: "Record lab run" });
    for (let i = 0; i < MAX_LAB_RUNS + 3; i++) await user.click(button);

    const saved = loadProgress().lessons[slug];
    expect(saved.labRuns).toHaveLength(MAX_LAB_RUNS);
    expect(saved.lessonCompletedAt).toBeUndefined(); // lab runs never complete a lesson
  });

  describe("load status (#348)", () => {
    function StatusConsumer() {
      const { loadStatus, resetProgress } = useProgress();
      return (
        <div>
          <span data-testid="load-status">{loadStatus}</span>
          <button onClick={resetProgress}>Reset</button>
        </div>
      );
    }
    const renderStatus = () =>
      render(
        <ProgressProvider>
          <StatusConsumer />
        </ProgressProvider>
      );

    it("is loaded on a first visit", () => {
      renderStatus();
      expect(screen.getByTestId("load-status")).toHaveTextContent("loaded");
    });

    it("is unavailable when the saved progress can't be read, and loaded again after a reset", async () => {
      localStorage.setItem(PROGRESS_STORAGE_KEY, "{broken-json");
      renderStatus();
      expect(screen.getByTestId("load-status")).toHaveTextContent("unavailable");

      await userEvent.setup().click(screen.getByRole("button", { name: "Reset" }));
      expect(screen.getByTestId("load-status")).toHaveTextContent("loaded");
    });

    it("follows another tab's save", () => {
      localStorage.setItem(PROGRESS_STORAGE_KEY, "{broken-json");
      renderStatus();
      expect(screen.getByTestId("load-status")).toHaveTextContent("unavailable");

      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ version: 1, lessons: {} }));
      act(() => {
        window.dispatchEvent(new StorageEvent("storage", { key: PROGRESS_STORAGE_KEY }));
      });
      expect(screen.getByTestId("load-status")).toHaveTextContent("loaded");
    });
  });
});
