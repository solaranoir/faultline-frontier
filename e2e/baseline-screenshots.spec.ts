import { expect, test, type Page } from "@playwright/test";

import { learningPath } from "../src/content/registry";
import { answerQuizCorrectly, lessonUrl } from "./helpers";

/**
 * Pre-redesign baseline screenshots for Phase 7 (#83).
 *
 * Opt-in: these write reference images for people to compare by eye, they do
 * not assert on pixels. Regenerate with
 *
 *   BASELINE_SCREENSHOTS=1 npx playwright test baseline-screenshots --project=desktop
 *
 * Images land in docs/design/baseline/.
 */
test.skip(
  !process.env.BASELINE_SCREENSHOTS,
  "Set BASELINE_SCREENSHOTS=1 to regenerate the Phase 7 baseline images"
);

const WIDTHS = [360, 768, 1024, 1440] as const;
const OUT_DIR = "docs/design/baseline";
const PROGRESS_KEY = "faultline-frontier:progress:v1";

const module = learningPath[0];
const challengeModule = learningPath.find((candidate) => candidate.challenge)!;
const base = lessonUrl(module.lesson.slug);

/** Two lessons with some progress, so the trail shows partial state. */
const partialProgress = {
  version: 1,
  lessons: {
    [learningPath[0].lesson.slug]: {
      lessonCompletedAt: "2026-12-01T12:00:00.000Z",
      simulationCompletedAt: "2026-12-01T12:10:00.000Z",
      quizAttempts: [
        { score: 100, passed: true, completedAt: "2026-12-01T12:20:00.000Z" },
      ],
      challengeAttempts: [],
    },
    [learningPath[1].lesson.slug]: {
      lessonCompletedAt: "2026-12-02T12:00:00.000Z",
      quizAttempts: [],
      challengeAttempts: [],
    },
  },
};

type Shot = {
  name: string;
  setup: (page: Page) => Promise<void>;
  /** Very long pages are captured to the first screen only, to keep the repo small. */
  viewportOnly?: boolean;
};

const shots: Shot[] = [
  { name: "home-empty", setup: async (page) => void (await page.goto("/")) },
  {
    name: "home-partial",
    setup: async (page) => {
      await page.goto("/");
      await page.evaluate(
        ([key, value]) => localStorage.setItem(key, value),
        [PROGRESS_KEY, JSON.stringify(partialProgress)] as const
      );
      await page.reload();
    },
  },
  { name: "lesson", setup: async (page) => void (await page.goto(base)) },
  {
    name: "simulation-in-progress",
    setup: async (page) => {
      await page.goto(`${base}/simulation`);
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await page.getByRole("button", { name: "Next", exact: true }).click();
    },
  },
  {
    name: "quiz-results",
    setup: async (page) => {
      await page.goto(`${base}/quiz`);
      await answerQuizCorrectly(page, module);
      await page.getByRole("button", { name: "Submit answers" }).click();
      await expect(page.getByRole("region", { name: "Quiz results" })).toBeVisible();
    },
  },
  {
    name: "challenge",
    setup: async (page) => {
      await page.goto(`${lessonUrl(challengeModule.lesson.slug)}/challenge`);
      await expect(page.locator(".monaco-editor").first()).toBeVisible();
    },
  },
  {
    name: "lab",
    setup: async (page) => {
      await page.goto(`${lessonUrl("last-item")}/lab`);
      await page.getByRole("button", { name: "Skip to end" }).click();
    },
  },
  {
    name: "reference",
    setup: async (page) => void (await page.goto("/reference")),
    viewportOnly: true,
  },
  { name: "not-found", setup: async (page) => void (await page.goto("/nowhere")) },
];

for (const width of WIDTHS) {
  for (const shot of shots) {
    test(`baseline ${shot.name} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await shot.setup(page);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: `${OUT_DIR}/${shot.name}-${width}.jpg`,
        fullPage: !shot.viewportOnly,
        type: "jpeg",
        quality: 50,
        animations: "disabled",
      });
    });
  }
}
