
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { LearningRoutes } from "./LearningRoutes";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { ThemeProvider } from "../../theme/ThemeProvider";

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <ProgressProvider>
        <MemoryRouter initialEntries={[path]}>
          <LearningRoutes />
        </MemoryRouter>
      </ProgressProvider>
    </ThemeProvider>
  );
}

const lessonPath = "/lessons/circuit-breaker-recovery";

describe("LearningRoutes", () => {
  it("shows the lesson catalog on the homepage", () => {
    renderAt("/");

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Faultline Frontier",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Circuit Breaker Recovery" })
    ).toHaveAttribute("href", lessonPath);
  });

  it("navigates from the catalog to a lesson and back", async () => {
    const user = userEvent.setup();
    renderAt("/");

    await user.click(
      screen.getByRole("link", { name: "Circuit Breaker Recovery" })
    );
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Circuit Breaker Recovery",
      })
    ).toBeInTheDocument();

    await user.click(
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", { name: "Trail" })
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Faultline Frontier" })
    ).toBeInTheDocument();
  });

  it("links each lesson to the next one on the trail", async () => {
    const user = userEvent.setup();
    renderAt(lessonPath);

    await user.click(
      screen.getByRole("link", {
        name: /Next lesson: Fail Closed or Degrade Gracefully\?/,
      })
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Fail Closed or Degrade Gracefully?",
      })
    ).toBeInTheDocument();
  });

  it("navigates from a lesson to its simulation", async () => {
    const user = userEvent.setup();
    renderAt(lessonPath);

    await user.click(
      screen.getByRole("link", {
        name: /^Start The Failure Range: /,
      })
    );

    expect(
      screen.getByRole("region", {
        name: "Simulation player",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText("Ready to begin")
    ).toBeInTheDocument();
  });

  it("navigates from simulation to quiz", async () => {
    const user = userEvent.setup();
    renderAt(`${lessonPath}/simulation`);

    await user.click(
      screen.getByRole("link", {
        name: "Continue to Knowledge Check",
      })
    );

    expect(
      screen.getByRole("region", {
        name: "Knowledge check",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Circuit Breaker Knowledge Check",
      })
    ).toBeInTheDocument();
  });

  it("returns from quiz to lesson through the breadcrumb", async () => {
    const user = userEvent.setup();
    renderAt(`${lessonPath}/quiz`);

    await user.click(
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", {
        name: "Circuit Breaker Recovery",
      })
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Circuit Breaker Recovery",
      })
    ).toBeInTheDocument();
  });

  it("handles an unknown lesson", () => {
    renderAt("/lessons/does-not-exist");

    expect(
      screen.getByRole("heading", {
        name: "Lost beyond the frontier",
      })
    ).toBeInTheDocument();
  });

  it("handles an unknown route", () => {
    renderAt("/not-a-real-page");

    expect(
      screen.getByRole("heading", {
        name: "Lost beyond the frontier",
      })
    ).toBeInTheDocument();
  });

  it.each([
    ["/", "Faultline Frontier"],
    ["/reference", "Field Reference · Faultline Frontier"],
    [lessonPath, "Circuit Breaker Recovery · Faultline Frontier"],
    [`${lessonPath}/simulation`, "The Failure Range: Circuit Breaker Recovery · Faultline Frontier"],
    [`${lessonPath}/quiz`, "Knowledge Check: Circuit Breaker Recovery · Faultline Frontier"],
    [`${lessonPath}/challenge`, "The Proving Grounds: Circuit Breaker Recovery · Faultline Frontier"],
    ["/lessons/last-item/lab", "Fault Injection Lab: The Last Item Problem: Invariants Across Rows and Requests · Faultline Frontier"],
    // A lesson without the activity, or an unknown activity, falls back to the Field Manual (#86).
    [`${lessonPath}/lab`, "Circuit Breaker Recovery · Faultline Frontier"],
    [`${lessonPath}/not-an-activity`, "Circuit Breaker Recovery · Faultline Frontier"],
    ["/lessons/graceful-degradation/challenge", "Fail Closed or Degrade Gracefully? · Faultline Frontier"],
    ["/lessons/not-a-lesson/quiz", "Page not found · Faultline Frontier"],
    ["/not-a-real-page", "Page not found · Faultline Frontier"],
  ])("titles %s as %s", (path, title) => {
    renderAt(path);
    expect(document.title).toBe(title);
  });
});

