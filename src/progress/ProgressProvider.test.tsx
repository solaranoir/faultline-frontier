
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  ProgressProvider,
  useProgress,
} from "./ProgressProvider";

import {
  loadProgress,
  PROGRESS_STORAGE_KEY,
} from "./progress-storage";

const slug = "circuit-breaker-recovery";

function TestConsumer() {
  const {
    getLessonProgress,
    completeLesson,
    completeSimulation,
    recordQuizAttempt,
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
});

