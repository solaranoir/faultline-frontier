import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { getLab, labsByLesson } from "../../content/labs";
import { getModuleActivities, getLessonPath, learningPath } from "../../content/registry";
import { inProcessTransport, type TransportFactory } from "../../engine/worker/transport";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { getLessonCompletion, type LabRun, type LessonProgress } from "../../progress/progress-schema";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { labModes } from "../labs/lab-modes";
import { LabWorkspace } from "../labs/LabWorkspace";
import { buildLessonActivities } from "../lessons/lesson-activities";
import { LearningRoutes } from "./LearningRoutes";

/** Labs inside lessons (#106, the 7.4 integration brief P4-08). */

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <ProgressProvider>
        <MemoryRouter initialEntries={[path]}>
          <LearningRoutes />
        </MemoryRouter>
      </ProgressProvider>
    </ThemeProvider>,
  );
}

const labs = Object.values(labsByLesson);
const withLab = learningPath.filter((module) => getLab(module.lesson.slug));
const withoutLab = learningPath.filter((module) => !getLab(module.lesson.slug));

describe("optional lab registry (P4-08-02)", () => {
  it("registers the five moved labs and the six pilots, each on a real lesson", () => {
    expect(labs).toHaveLength(11);
    const slugs = new Set(learningPath.map((module) => module.lesson.slug));
    for (const lab of labs) expect(slugs, lab.id).toContain(lab.lessonSlug);
    expect(withLab).toHaveLength(11);
  });

  it("offers the Fault Injection Lab activity only on lessons with a lab", () => {
    for (const module of learningPath) {
      const kinds = buildLessonActivities(module).map((activity) => activity.kind);
      expect(kinds.includes("lab"), module.lesson.slug).toBe(Boolean(getLab(module.lesson.slug)));
    }
  });
});

describe("route integration (P4-08-03)", () => {
  it.each(withLab.map((module) => [module.lesson.slug, module.lesson.title]))("opens %s's lab at its /lab route", (slug, title) => {
    renderAt(`${getLessonPath(slug)}/lab`);
    expect(document.title).toBe(`Fault Injection Lab: ${title} · Faultline Frontier`);
    expect(screen.getByRole("heading", { level: 1, name: labsByLesson[slug].title })).toBeInTheDocument();
  });
});

describe("missing lab fallback (P4-08-04)", () => {
  it("shows no lab mode, and no empty one, on a lesson without a lab", () => {
    for (const module of withoutLab) {
      const modes = labModes(getLessonPath(module.lesson.slug), Boolean(module.simulation), undefined);
      expect(modes.map((mode) => mode.id), module.lesson.slug).toEqual(module.simulation ? ["guided"] : []);
    }
  });

  it.each(withoutLab.map((module) => [module.lesson.slug, module.lesson.title]))("sends %s's /lab to its Field Manual", (slug, title) => {
    renderAt(`${getLessonPath(slug)}/lab`);
    expect(document.title).toBe(`${title} · Faultline Frontier`);
  });
});

describe("guided player regression (P4-08-01)", () => {
  // A lab adds a mode beside the guided simulation; it never replaces it.
  it.each(learningPath.filter((module) => module.simulation).map((module) => [module.lesson.slug, module.simulation!.title]))(
    "still plays %s's guided simulation to its last step",
    async (slug) => {
      const user = userEvent.setup();
      const module = learningPath.find((candidate) => candidate.lesson.slug === slug)!;
      const steps = module.simulation!.steps;
      renderAt(`${getLessonPath(slug)}/simulation`);
      expect(document.title).toBe(`The Failure Range: ${module.lesson.title} · Faultline Frontier`);
      expect(screen.getByText("Ready to begin")).toBeInTheDocument();
      for (let n = 1; n <= steps.length; n += 1) {
        await user.click(screen.getByRole("button", { name: "Next" }));
        expect(screen.getByText(`Step ${n} of ${steps.length}`)).toBeInTheDocument();
      }
      expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    },
  );
});

describe("lab status stays apart from completion (P4-08-05, P4-08-06)", () => {
  const statuses: LabRun["status"][] = ["completed", "budget-exhausted", "error"];
  const outcomes = ["met", "not-met", "no-data", "not-evaluated"] as const;

  it.each(withLab.map((module) => [module.lesson.slug]))("never changes %s's completion, whatever its runs", (slug) => {
    const module = learningPath.find((candidate) => candidate.lesson.slug === slug)!;
    const lab = labsByLesson[slug];
    const runs: LabRun[] = statuses.flatMap((status) =>
      outcomes.map((outcome, index) => ({
        labId: lab.id,
        model: lab.model,
        seed: lab.seed,
        controls: { ...lab.initialControls },
        status,
        goals: Object.fromEntries(lab.goals.map((goal) => [goal.id, outcome])),
        traceHash: "0000000" + index,
        completedAt: "2026-12-14T00:00:00.000Z",
      })),
    );
    const activities = getModuleActivities(module);
    const states: (LessonProgress | undefined)[] = [
      undefined,
      { quizAttempts: [], challengeAttempts: [] },
      { lessonCompletedAt: "2026-12-01T00:00:00.000Z", quizAttempts: [], challengeAttempts: [] },
    ];
    for (const progress of states) {
      const without = getLessonCompletion(progress, activities);
      const base = progress ?? { quizAttempts: [], challengeAttempts: [] };
      expect(getLessonCompletion({ ...base, labRuns: runs }, activities)).toEqual(without);
    }
  });
});

describe("navigation continuity (P4-08-07)", () => {
  it("stops the lab's engine when the learner leaves mid-run", async () => {
    const user = userEvent.setup();
    let opened = 0;
    let terminated = 0;
    const counting: TransportFactory = (handlers) => {
      opened += 1;
      const transport = inProcessTransport(handlers);
      return {
        ...transport,
        terminate: () => {
          terminated += 1;
          transport.terminate();
        },
      };
    };
    const lab = labsByLesson["overloaded-outpost"];

    render(
      <MemoryRouter initialEntries={["/lab"]}>
        <Routes>
          <Route
            path="/lab"
            element={
              <>
                <Link to="/away">Leave</Link>
                <LabWorkspace lab={lab} transport={counting} />
              </>
            }
          />
          <Route path="/away" element={<p>Elsewhere</p>} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText(/· Ready$/);
    await user.click(screen.getByRole("button", { name: "Run" }));
    await screen.findByText(/· Running$/);

    await user.click(screen.getByRole("link", { name: "Leave" }));
    expect(screen.getByText("Elsewhere")).toBeInTheDocument();
    await waitFor(() => expect(terminated).toBe(opened));
    expect(opened).toBeGreaterThan(0);
  });
});
