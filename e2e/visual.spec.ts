import { expect, test, type Locator, type Page } from "@playwright/test";

import { getLearningModule, learningPath } from "../src/content/registry";
import {
  EXPEDITION_URL,
  FIXED_NOW,
  THEMES,
  WIDTHS,
  answerQuizCorrectly,
  lessonUrl,
  partialProgress,
  pinBountyBoard,
  seedProgress,
  seedTheme,
  waitForStableRender,
  type Theme,
} from "./helpers";

/**
 * Visual regression harness (#80). Screenshots at the four kit widths, in
 * both themes, compared with committed baselines in e2e/__screenshots__/.
 *
 * Runs only in the pinned Playwright Docker image (VISUAL_REGRESSION=1):
 *
 *   npm run test:visual:docker                          # compare
 *   npm run test:visual:docker -- --update-snapshots    # rewrite baselines
 *
 * Page shots capture the first screen; long pages are covered further down
 * by element shots and by the DOM checks in quality.spec.ts.
 */

const HEIGHTS: Record<(typeof WIDTHS)[number], number> = {
  360: 780,
  768: 1024,
  1024: 768,
  1440: 900,
};

const circuitBreaker = getLearningModule("circuit-breaker-recovery")!;
const base = lessonUrl(circuitBreaker.lesson.slug);
const progress = partialProgress(learningPath[0].lesson.slug, learningPath[1].lesson.slug);

/** Time-based or blinking pieces that are not part of the design. */
const masks = (page: Page): Locator[] => [page.locator(".monaco-editor .cursors-layer")];

type Shot = {
  name: string;
  open: (page: Page) => Promise<void>;
  /** Scrolled to the top of the viewport; otherwise the page top is shown. */
  anchor?: (page: Page) => Locator;
  /** Where the anchor lands; "center" keeps it clear of the lab's sticky Run bar. */
  block?: ScrollLogicalPosition;
};

/** An atlas page, opened once its heading and any lazy art have loaded. */
const atlasShot = (path: string) => async (page: Page) => {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
};

const pages: Shot[] = [
  { name: "home", open: async (page) => void (await page.goto("/")) },
  { name: "lesson", open: async (page) => void (await page.goto(base)) },
  {
    name: "simulation",
    open: async (page) => {
      await page.goto(`${base}/simulation`);
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await expect(page.getByText("Step 2 of")).toBeVisible();
    },
  },
  {
    name: "quiz-results",
    open: async (page) => {
      await page.goto(`${base}/quiz`);
      await answerQuizCorrectly(page, circuitBreaker);
      await page.getByRole("button", { name: "Submit answers" }).click();
      await expect(page.getByRole("region", { name: "Quiz results" })).toBeVisible();
    },
    anchor: (page) => page.getByRole("region", { name: "Quiz results" }),
  },
  {
    name: "challenge",
    open: async (page) => {
      await page.goto(`${base}/challenge`);
      await expect(page.locator(".monaco-editor .view-lines")).toContainText("def");
    },
  },
  {
    name: "lab",
    open: async (page) => {
      await page.goto(`${lessonUrl("last-item")}/lab`);
      await page.getByRole("button", { name: "Skip to end" }).click();
      await expect(page.getByText("Run record")).toBeVisible();
    },
    anchor: (page) => page.getByRole("heading", { name: "Run", exact: true }),
  },
  // 7.4 release (#107): the vertical-slice pilot after a run, and the
  // Incident Drill once its cause is revealed.
  {
    name: "lab-phantom-post",
    open: async (page) => {
      await page.goto(`${lessonUrl("duplicate-writes")}/lab`);
      await page.getByRole("button", { name: "Skip to end" }).click();
      await expect(page.getByText("Run record")).toBeVisible();
    },
    anchor: (page) => page.getByRole("heading", { name: "Run", exact: true }),
  },
  {
    name: "lab-incident-drill",
    open: async (page) => {
      await page.goto(`${lessonUrl("green-dashboard")}/lab`);
      await page.getByRole("button", { name: "Skip to end" }).click();
      await expect(page.getByText("Run record")).toBeVisible();
      await page.getByRole("button", { name: "Reveal the cause" }).click();
      await expect(page.getByRole("region", { name: "The cause", exact: true })).toContainText("Slow tail on Ledger");
    },
    anchor: (page) => page.locator("#lab-incident"),
    block: "center",
  },
  { name: "reference", open: async (page) => void (await page.goto("/reference")) },
  { name: "not-found", open: async (page) => void (await page.goto("/nowhere")) },  {
    name: "bounty-board",
    open: async (page) => {
      await pinBountyBoard(page);
      await page.goto("/bounties");
      await expect(page.getByRole("region", { name: "Today's bounty", exact: true }).getByRole("heading", { level: 3 })).toBeVisible();
    },
  },
  {
    name: "log",
    open: async (page) => {
      await page.clock.setFixedTime(FIXED_NOW);
      await page.goto("/log");
      await expect(page.getByRole("heading", { level: 2, name: "Attempts" })).toBeVisible();
    },
  },
  {
    name: "expedition",
    open: async (page) => {
      await page.goto(EXPEDITION_URL);
      await expect(page.locator(".monaco-editor .view-lines").first()).toContainText(/\w/);
    },
  },  // 7.5 Frontier Territories (#113). Baselines wait for the owner's approval (issue 359).
  {
    name: "atlas",
    open: atlasShot("/atlas?territory=breaker-ridge&route=surviving-the-cascade"),
    // The map and its route overlay, not just the page top.
    anchor: (page) => page.getByRole("group", { name: "Map of the Frontier" }),
    block: "center",
  },
  { name: "atlas-territory", open: atlasShot("/atlas/territories/breaker-ridge?destination=mission:circuit-breaker-recovery") },
  { name: "atlas-directory", open: atlasShot("/atlas/directory") },
  {
    name: "atlas-network",
    open: atlasShot("/atlas/network?focus=concept:C-BR-01"),
    // The drawing (the only SVG with arrowhead markers), not just the page top.
    anchor: (page) => page.locator("main svg:has(marker)"),
    block: "center",
  },
  { name: "atlas-routes", open: atlasShot("/atlas/routes") },
  { name: "atlas-route", open: atlasShot("/atlas/routes/surviving-the-cascade") },
  // 7.6 Field Passport (#121). Baselines approved by the owner in issue 391.
  { name: "passport", open: atlasShot("/passport") },
  { name: "passport-stamps", open: atlasShot("/passport/territories") },
  { name: "passport-competency", open: atlasShot("/passport/competencies/C-BR-01") },
  { name: "passport-qualification", open: atlasShot("/passport/qualifications/Q-BR-001") },
  { name: "passport-seals", open: atlasShot("/passport/seals") },
  { name: "passport-awards", open: atlasShot("/passport/awards") },
  { name: "passport-evidence", open: atlasShot("/passport/evidence") },
  { name: "passport-exports", open: atlasShot("/passport/exports") },
  { name: "passport-card", open: atlasShot("/passport/print/cards/qualification/Q-BR-001") },
];

/** Element shots for representative content (P1-33), at the narrowest and widest width. */
type ElementShot = {
  name: string;
  open: (page: Page) => Promise<Locator>;
};

const calloutShot = (variant: "Tip" | "Important" | "Warning"): ElementShot => ({
  name: `callout-${variant.toLowerCase()}`,
  open: async (page) => {
    await page.goto(lessonUrl("last-item"));
    return page
      .getByRole("main")
      .locator("aside")
      // PRINCIPLE: callouts keep the important styling under a "Takeaway" label (#97).
      .filter({ has: page.locator("p", { hasText: new RegExp(variant === "Important" ? "^(Important|Takeaway)$" : `^${variant}$`) }) })
      .first();
  },
});

const quizShot = (type: "single-choice" | "multiple-choice" | "true-false"): ElementShot => ({
  name: `quiz-${type}-selected`,
  open: async (page) => {
    await page.goto(`${base}/quiz`);
    await answerQuizCorrectly(page, circuitBreaker);
    const questions = circuitBreaker.quiz!.questions;
    const index = questions.findIndex((question) => question.type === type);
    return page.getByRole("group", { name: `${index + 1}. ${questions[index].prompt}` });
  },
});

const elements: ElementShot[] = [
  calloutShot("Tip"),
  calloutShot("Important"),
  calloutShot("Warning"),
  {
    name: "code-sql",
    open: async (page) => {
      await page.goto(lessonUrl("duplicate-writes"));
      return page.locator("figure").filter({ has: page.locator("figcaption", { hasText: /^SQL$/ }) }).first();
    },
  },
  {
    name: "marshals-log",
    open: async (page) => {
      await page.goto(base);
      return page.getByRole("region", { name: "Lesson progress" });
    },
  },
  quizShot("single-choice"),
  quizShot("multiple-choice"),
  quizShot("true-false"),
];

async function prepare(page: Page, theme: Theme, width: (typeof WIDTHS)[number]) {
  await seedTheme(page, theme);
  await seedProgress(page, progress);
  await page.setViewportSize({ width, height: HEIGHTS[width] });
}

for (const theme of THEMES) {
  test.describe(theme, () => {
    for (const width of WIDTHS) {
      for (const shot of pages) {
        test(`${shot.name} at ${width}px`, async ({ page }) => {
          await prepare(page, theme, width);
          await shot.open(page);
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
          // Clicks scroll the page by amounts that vary run to run; pin it.
          if (shot.anchor) {
            const block = shot.block ?? "start";
            // Start from the top: an anchor inside a sticky box (the lab's Run
            // heading) measures where the box is stuck, not where it sits in
            // the page, so scrolling from wherever the click left the page
            // would land a different distance down each run (issue 367).
            await shot.anchor(page).evaluate((element, at) => {
              window.scrollTo(0, 0);
              element.scrollIntoView({ block: at });
            }, block);
          } else {
            await page.evaluate(() => window.scrollTo(0, 0));
          }
          await page.mouse.move(0, 0); // no hover state left from a click
          await waitForStableRender(page);
          await expect(page).toHaveScreenshot(`${shot.name}-${theme}-${width}.png`, {
            mask: masks(page),
          });
        });
      }
    }

    for (const width of [WIDTHS[0], WIDTHS[3]]) {
      for (const shot of elements) {
        test(`${shot.name} at ${width}px`, async ({ page }) => {
          await prepare(page, theme, width);
          const element = await shot.open(page);
          await expect(element).toBeVisible();
          await page.mouse.move(0, 0);
          await waitForStableRender(page);
          await expect(element).toHaveScreenshot(`${shot.name}-${theme}-${width}.png`);
        });
      }
    }
  });
}
