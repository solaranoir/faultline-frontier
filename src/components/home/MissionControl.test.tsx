import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";

import { learningPath } from "../../content/registry";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { loadProgress } from "../../progress/progress-storage";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { LearningRoutes } from "../learning/LearningRoutes";
import { MissionControl } from "./MissionControl";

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

/** Links and buttons in the page content styled as the primary button (filled accent). */
const primaryActions = () => {
  const main = within(screen.getByRole("main"));
  return [...main.queryAllByRole("link"), ...main.queryAllByRole("button")].filter((element) =>
    element.className.split(/\s+/).includes("bg-ff-accent")
  );
};
const backToTrail = () =>
  within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", { name: "Trail" });

const mission = () => screen.getByRole("region", { name: "Mission Control" });
const first = learningPath[0].lesson;
const fifth = learningPath[4].lesson;

describe("Mission Control on the home page", () => {
  beforeEach(() => localStorage.clear());

  it("first visit: the page's only primary CTA starts the first lesson", () => {
    renderAt("/");
    const actions = primaryActions();
    expect(actions).toHaveLength(1);
    expect(actions[0]).toHaveAccessibleName(`Start: ${first.title}`);
    expect(actions[0]).toHaveAttribute("href", `/lessons/${first.slug}`);
    expect(within(mission()).getByText(`0 of ${learningPath.length} lessons fully cleared`)).toBeInTheDocument();
    expect(within(mission()).getByRole("progressbar", { name: "Trail completion" })).toHaveAttribute(
      "aria-valuetext",
      "0%"
    );
  });

  it("returning: resumes the lesson worked on, still with one primary CTA", async () => {
    const user = userEvent.setup();
    renderAt(`/lessons/${fifth.slug}`);
    await user.click(screen.getByRole("button", { name: "Mark lesson complete" }));
    await user.click(backToTrail());

    const actions = primaryActions();
    expect(actions).toHaveLength(1);
    expect(actions[0]).toHaveAccessibleName(`Resume: ${fifth.title}`);
    expect(actions[0]).toHaveAttribute("href", `/lessons/${fifth.slug}`);
  });

  it("visiting a lesson records nothing and leaves first-visit state alone", async () => {
    const user = userEvent.setup();
    renderAt(`/lessons/${fifth.slug}`);
    await user.click(backToTrail());

    expect(loadProgress().lessons).toEqual({});
    expect(primaryActions()[0]).toHaveAccessibleName(`Start: ${first.title}`);
  });
});

describe("MissionControl states", () => {
  const summary = { cleared: 0, total: 0, percentage: 0 };

  it("empty curriculum: no lesson CTA, zero progress, a helpful message", () => {
    render(<MissionControl state={{ kind: "empty" }} summary={summary} trailAnchor="trail" />, {
      wrapper: MemoryRouter,
    });
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText(/No lessons are on the trail yet/)).toBeInTheDocument();
    expect(screen.getByText("0 of 0 lessons fully cleared")).toBeInTheDocument();
  });

  it("all cleared: Review the Trail jumps to the catalog", () => {
    render(
      <MissionControl state={{ kind: "complete" }} summary={{ cleared: 3, total: 3, percentage: 100 }} trailAnchor="trail" />,
      { wrapper: MemoryRouter }
    );
    expect(screen.getByRole("link", { name: "Review the Trail" })).toHaveAttribute("href", "#trail");
    expect(screen.getByText("Every lesson on the trail is cleared.")).toBeInTheDocument();
  });
});
