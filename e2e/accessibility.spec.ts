import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { labsByLesson } from "../src/content/labs";
import { learningPath } from "../src/content/registry";
import { answerQuizCorrectly, completeSimulation, lessonUrl } from "./helpers";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  const summary = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(" ")),
  }));

  expect(summary).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

const module = learningPath[0];
const base = lessonUrl(module.lesson.slug);

test.describe("accessibility and layout", () => {
  test("catalog", async ({ page }) => {
    await page.goto("/");
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);
  });

  for (const { lesson } of learningPath) {
    test(`lesson: ${lesson.slug}`, async ({ page }) => {
      await page.goto(lessonUrl(lesson.slug));
      await expectNoAxeViolations(page);
      await expectNoHorizontalScroll(page);
    });
  }

  test("simulation in progress and complete", async ({ page }) => {
    await page.goto(`${base}/simulation`);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expectNoAxeViolations(page);

    // Player position is not persisted, so reloading starts from step 0.
    await page.reload();
    await completeSimulation(page, module);
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);
  });

  test("quiz and results", async ({ page }) => {
    await page.goto(`${base}/quiz`);
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);

    await answerQuizCorrectly(page, module);
    await page.getByRole("button", { name: "Submit answers" }).click();
    await expectNoAxeViolations(page);
  });

  for (const { lesson, challenge } of learningPath) {
    if (!challenge) continue;
    test(`challenge workspace and results: ${lesson.slug}`, async ({ page }) => {
      await page.goto(`${lessonUrl(lesson.slug)}/challenge`);
      await expect(page.locator(".monaco-editor").first()).toBeVisible();
      await expectNoAxeViolations(page);
      await expectNoHorizontalScroll(page);

      await page.getByRole("button", { name: "Submit solution" }).click();
      await expect(page.getByRole("list", { name: "Test results" })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  for (const slug of Object.keys(labsByLesson)) {
    test(`interactive lab before, during and after a run: ${slug}`, async ({ page }) => {
      await page.goto(`${lessonUrl(slug)}/lab`);
      await expectNoAxeViolations(page);
      await page.getByRole("button", { name: "Step 1 s" }).click();
      await expectNoAxeViolations(page);
      await page.getByRole("button", { name: "Skip to end" }).click();
      await page.getByText("Run record").click();
      await expectNoAxeViolations(page);
      await expectNoHorizontalScroll(page);
    });
  }

  test("field reference", async ({ page }) => {
    await page.goto("/reference");
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);

    await page.getByRole("button", { name: "Testing" }).click();
    await expectNoAxeViolations(page);
  });

  test("bounty board", async ({ page }) => {
    await page.goto("/bounties");
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);

    await page.getByText("Why this bounty?").click();
    await page.getByRole("button", { name: "Reset bounty history…" }).click();
    await expectNoAxeViolations(page);
  });

  test("not found page", async ({ page }) => {
    await page.goto("/nowhere");
    await expectNoAxeViolations(page);
  });
});

// WCAG 1.4.10 Reflow: content must fit 320 CSS px without horizontal scrolling.
// Long unbreakable text (code in quiz prompts and options) is the usual culprit.
test.describe("reflow at 320px", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("field reference", async ({ page }) => {
    await page.goto("/reference");
    await expectNoHorizontalScroll(page);
  });

  test("bounty board", async ({ page }) => {
    await page.goto("/bounties");
    await page.getByText("Why this bounty?").click();
    await page.getByRole("button", { name: "Reset bounty history…" }).click();
    await expectNoHorizontalScroll(page);
  });

  for (const slug of Object.keys(labsByLesson)) {
    test(`interactive lab: ${slug}`, async ({ page }) => {
      await page.goto(`${lessonUrl(slug)}/lab`);
      await page.getByRole("button", { name: "Skip to end" }).click();
      await expectNoHorizontalScroll(page);
    });
  }

  for (const { lesson, simulation, quiz } of learningPath) {
    if (quiz) {
      test(`quiz: ${lesson.slug}`, async ({ page }) => {
        await page.goto(`${lessonUrl(lesson.slug)}/quiz`);
        await expectNoHorizontalScroll(page);
      });
    }
    if (simulation) {
      test(`simulation: ${lesson.slug}`, async ({ page }) => {
        await page.goto(`${lessonUrl(lesson.slug)}/simulation`);
        await expectNoHorizontalScroll(page);
      });
    }
  }
});
