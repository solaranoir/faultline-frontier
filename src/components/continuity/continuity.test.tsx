import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";

import { getLessonPath, getModuleActivities, getNextModule, getPreviousModule, learningPath } from "../../content/registry";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { getLessonCompletion, type LessonProgress, type Progress } from "../../progress/progress-schema";
import { PROGRESS_STORAGE_KEY } from "../../progress/progress-storage";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { LearningRoutes } from "../learning/LearningRoutes";
import { debriefRequirements, isCleared } from "./debrief";

const AT = "2027-01-01T00:00:00.000Z";
const first = learningPath[0];
const last = learningPath[learningPath.length - 1];

const save = (lessons: Record<string, LessonProgress>) =>
  localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ version: 1, lessons } satisfies Progress));
const stored = () => JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "null");

/** Every counted requirement done, through the existing record shapes. */
const allDone = (): LessonProgress => ({
  lessonCompletedAt: AT,
  simulationCompletedAt: AT,
  quizAttempts: [{ score: 100, passed: true, completedAt: AT }],
  challengeAttempts: [{ score: 100, passed: true, verdict: "accepted", completedAt: AT }],
});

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

const debrief = () => screen.getByRole("region", { name: "Lesson progress" });

beforeEach(() => localStorage.clear());

describe("debrief requirements", () => {
  it.each(learningPath.map((module) => [module.lesson.slug, module] as const))(
    "%s lists exactly the milestones getLessonCompletion counts",
    (_slug, module) => {
      const has = getModuleActivities(module);
      for (const progress of [undefined, { quizAttempts: [], challengeAttempts: [], lessonCompletedAt: AT }, allDone()]) {
        const completion = getLessonCompletion(progress, has);
        const requirements = debriefRequirements(module, completion);
        expect(requirements).toHaveLength(completion.total);
        expect(requirements.filter((requirement) => requirement.done)).toHaveLength(completion.completed);
        expect(requirements[0].kind).toBe("manual");
      }
      expect(isCleared(getLessonCompletion(allDone(), has))).toBe(true);
      expect(isCleared(getLessonCompletion(undefined, has))).toBe(false);
    }
  );

  it("does not count an optional warm-up challenge", () => {
    const warmUp = learningPath.find((module) => module.challenge?.optional);
    expect(warmUp, "a lesson with an optional challenge").toBeDefined();
    const requirements = debriefRequirements(warmUp!, getLessonCompletion(undefined, getModuleActivities(warmUp!)));
    expect(requirements.map((requirement) => requirement.kind)).not.toContain("challenge");
  });
});

describe("mission debrief", () => {
  it("a new lesson shows the manifest, nothing done and no continue link", () => {
    renderAt(getLessonPath(first.lesson.slug));
    expect(within(debrief()).getByRole("heading", { level: 2 })).toHaveTextContent("Mission Manifest");
    const items = within(within(debrief()).getByRole("list", { name: "Requirements" })).getAllByRole("listitem");
    for (const item of items) expect(item).toHaveTextContent(/^Not yet:/);
    expect(within(debrief()).queryByRole("link", { name: /Continue to next mission/ })).toBeNull();
  });

  it("a partly done lesson is not cleared", () => {
    save({ [first.lesson.slug]: { quizAttempts: [], challengeAttempts: [], lessonCompletedAt: AT } });
    renderAt(getLessonPath(first.lesson.slug));
    expect(within(debrief()).getByRole("heading", { level: 2 })).toHaveTextContent("Mission Manifest");
    expect(within(debrief()).getByText(/^Done:/).closest("li")).toHaveTextContent("Field Manual marked complete");
  });

  it("a cleared lesson says so and continues to the next mission", () => {
    save({ [first.lesson.slug]: allDone() });
    renderAt(getLessonPath(first.lesson.slug));
    expect(within(debrief()).getByRole("heading", { level: 2 })).toHaveTextContent("Mission Cleared");
    expect(within(debrief()).getByRole("link", { name: /Continue to next mission/ })).toHaveAttribute(
      "href",
      getLessonPath(getNextModule(first.lesson.slug)!.lesson.slug)
    );
  });

  it("the last lesson, cleared, returns to the trail", () => {
    save({ [last.lesson.slug]: allDone() });
    renderAt(getLessonPath(last.lesson.slug));
    expect(within(debrief()).getByRole("link", { name: /Back to the Trail/ })).toHaveAttribute("href", "/");
  });

  it("requirements link to their activities", () => {
    const module = learningPath.find((candidate) => candidate.simulation && candidate.quiz)!;
    renderAt(getLessonPath(module.lesson.slug));
    expect(within(debrief()).getByRole("link", { name: "The Failure Range completed" })).toHaveAttribute(
      "href",
      `${getLessonPath(module.lesson.slug)}/simulation`
    );
  });
});

describe("progress is never inferred", () => {
  it("visiting, scrolling and moving between activities record nothing", () => {
    const module = learningPath.find((candidate) => candidate.simulation && candidate.quiz)!;
    renderAt(getLessonPath(module.lesson.slug));
    fireEvent.scroll(window, { target: { scrollY: 100_000 } });
    for (const anchor of document.querySelectorAll("[id]")) fireEvent.focus(anchor);
    const tabs = () => screen.getByRole("navigation", { name: "Lesson activities" });
    fireEvent.click(within(tabs()).getByRole("link", { name: /The Failure Range/ }));
    fireEvent.click(within(tabs()).getByRole("link", { name: /Knowledge Check/ }));
    expect(stored()?.lessons ?? {}).toEqual({});
  });
});

describe("previous and next lessons", () => {
  it("getPreviousModule mirrors getNextModule", () => {
    expect(getPreviousModule(first.lesson.slug)).toBeUndefined();
    expect(getPreviousModule("not-a-lesson")).toBeUndefined();
    for (let index = 1; index < learningPath.length; index++) {
      expect(getPreviousModule(learningPath[index].lesson.slug)).toBe(learningPath[index - 1]);
    }
  });

  it("the first lesson has no previous link", () => {
    renderAt(getLessonPath(first.lesson.slug));
    const nav = screen.getByRole("navigation", { name: "Lesson navigation" });
    expect(within(nav).queryByRole("link", { name: /Previous lesson/ })).toBeNull();
    expect(within(nav).getByRole("link", { name: /Next lesson/ })).toHaveAttribute(
      "href",
      getLessonPath(learningPath[1].lesson.slug)
    );
  });

  it("the last lesson links back and returns to the trail", () => {
    renderAt(getLessonPath(last.lesson.slug));
    const nav = screen.getByRole("navigation", { name: "Lesson navigation" });
    expect(within(nav).getByRole("link", { name: /Previous lesson/ })).toHaveAttribute(
      "href",
      getLessonPath(learningPath[learningPath.length - 2].lesson.slug)
    );
    expect(within(nav).getByRole("link", { name: /Trail complete/ })).toHaveAttribute("href", "/");
  });
});
