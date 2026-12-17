import { expect, test } from "@playwright/test";

import { labsByLesson } from "../src/content/labs";
import { learningPath } from "../src/content/registry";
import {
  answerQuizCorrectly,
  completeSimulation,
  expectNoAxeViolations,
  expectNoHorizontalScroll,
  lessonUrl,
  partialProgress,
  seedProgress,
} from "./helpers";

const module = learningPath[0];
const base = lessonUrl(module.lesson.slug);

test.describe("accessibility and layout", () => {
  // Each project runs this suite in one theme; confirm which one it got.
  test("theme follows the project's colour scheme", async ({ page }, testInfo) => {
    await page.goto("/");
    const expected = testInfo.project.use.colorScheme === "dark" ? "midnight" : "high-noon";
    await expect(page.locator("html")).toHaveAttribute("data-theme", expected);
  });

  test("catalog", async ({ page }) => {
    await page.goto("/");
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);
  });

  // Frontier Atlas, Frontier Directory and territory view (7.5, #89, #110), with a destination
  // selected so the briefing is checked too, and down to 320px.
  for (const path of ["/atlas", "/atlas?territory=breaker-ridge&route=surviving-the-cascade", "/atlas/directory", "/atlas/network", "/atlas/routes", "/atlas/routes/surviving-the-cascade", "/atlas/network?focus=concept:C-BR-01&depth=2", "/atlas/territories/breaker-ridge?destination=mission:circuit-breaker-recovery", "/atlas/territories/the-forge"]) {
    test(`atlas: ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoAxeViolations(page);
      await expectNoHorizontalScroll(page);
      await page.setViewportSize({ width: 320, height: 800 });
      await expectNoHorizontalScroll(page);
    });
  }

  // Field Passport (7.6, issues 91 and 119): every view, both inspectors, the archive, export and
  // print views, and the not-found page, down to 320px. Seeded archive views: passport-exports.spec.ts.
  for (const path of ["/passport", "/passport/territories", "/passport/competencies", "/passport/competencies/C-BR-01", "/passport/qualifications", "/passport/qualifications/Q-XT-001", "/passport/seals", "/passport/awards", "/passport/evidence", "/passport/exports", "/passport/print", "/passport/print/qualifications/Q-XT-001", "/passport/print/cards/expedition/seal-surviving-the-cascade", "/passport/competencies/C-ZZ-99"]) {
    test(`passport: ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoAxeViolations(page);
      await expectNoHorizontalScroll(page);
      await page.setViewportSize({ width: 320, height: 800 });
      await expectNoHorizontalScroll(page);
    });
  }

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

  test("site header with the menu open", async ({ page }) => {
    await page.goto("/");
    const menu = page.getByRole("navigation", { name: "Primary" }).getByRole("button", { name: "Menu" });
    if (await menu.isVisible()) {
      await menu.click();
      await expect(menu).toHaveAttribute("aria-expanded", "true");
    }
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);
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

  for (const path of ["/", base, "/nowhere"]) {
    test(`site header fits: ${path}`, async ({ page }) => {
      await page.goto(path);
      const header = page.getByRole("banner");
      await expect(header).toBeVisible();
      const box = await header.boundingBox();
      expect(box!.width).toBeLessThanOrEqual(320);
      await expectNoHorizontalScroll(page);

      const menu = header.getByRole("button", { name: "Menu" });
      await menu.click();
      await expect(header.getByRole("link", { name: "Field Reference" })).toBeInViewport({ ratio: 1 });
      await expectNoHorizontalScroll(page);
    });
  }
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

  // Extended for Phase 7 (#80): home, not-found, every lesson and every challenge.
  for (const path of ["/", "/nowhere"]) {
    test(`page: ${path}`, async ({ page }) => {
      await page.goto(path);
      await expectNoHorizontalScroll(page);
    });
  }

  for (const { lesson, simulation, quiz, challenge } of learningPath) {
    test(`lesson: ${lesson.slug}`, async ({ page }) => {
      await page.goto(lessonUrl(lesson.slug));
      await expectNoHorizontalScroll(page);
    });
    if (challenge) {
      test(`challenge: ${lesson.slug}`, async ({ page }) => {
        await page.goto(`${lessonUrl(lesson.slug)}/challenge`);
        await expect(page.locator(".monaco-editor").first()).toBeVisible();
        await expectNoHorizontalScroll(page);
      });
    }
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

// 7.2's matrix names 375px for mobile; screenshots stay at 360px so the
// baselines remain comparable (decided in #229). The home page is checked at
// 375px for both axe and reflow, first visit and returning.
test.describe("home page at 375px", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("first visit: axe and reflow, footer included", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("contentinfo").getByRole("navigation", { name: "Footer" })).toBeVisible();
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);
  });

  test("returning learner: axe and reflow", async ({ page }) => {
    await seedProgress(page, partialProgress(learningPath[0].lesson.slug, learningPath[1].lesson.slug));
    await page.goto("/");
    await expect(page.locator('[data-variant="compact"]')).toBeVisible();
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);
  });
});
