import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { labsByLesson } from "../src/content/labs";
import { getLearningModule, learningPath } from "../src/content/registry";
import {
  EXPEDITION_URL,
  FIXED_NOW,
  THEMES,
  WIDTHS,
  answerQuizCorrectly,
  expectNoHorizontalScroll,
  lessonUrl,
  partialProgress,
  pinBountyBoard,
  seedProgress,
  seedTheme,
  waitForStableRender,
  type Theme,
} from "./helpers";

/**
 * Phase 7.1 verification (#80): axe at every kit width in both themes,
 * representative content, reduced motion, forced colours, text spacing,
 * 200% zoom and a keyboard walkthrough. Runs in the "desktop" project only,
 * because every test sets its own viewport and theme.
 */

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** The kit's representative lessons (P1-33). */
const REPRESENTATIVE = [
  "circuit-breaker-recovery",
  "last-item",
  "two-version-frontier",
  "stale-marshal",
  "taskgroup",
] as const;
const SQL_LESSON = "duplicate-writes";

const circuitBreaker = getLearningModule("circuit-breaker-recovery")!;
const base = lessonUrl(circuitBreaker.lesson.slug);
const labSlug = Object.keys(labsByLesson)[0];

type Screen = { name: string; open: (page: Page) => Promise<void> };

const SCREENS: Screen[] = [
  { name: "home", open: async (page) => void (await page.goto("/")) },
  ...[...REPRESENTATIVE, SQL_LESSON].map((slug) => ({
    name: `lesson ${slug}`,
    open: async (page: Page) => void (await page.goto(lessonUrl(slug))),
  })),
  {
    name: "simulation",
    open: async (page) => {
      await page.goto(`${base}/simulation`);
      await page.getByRole("button", { name: "Next", exact: true }).click();
    },
  },
  {
    name: "quiz results",
    open: async (page) => {
      await page.goto(`${base}/quiz`);
      await answerQuizCorrectly(page, circuitBreaker);
      await page.getByRole("button", { name: "Submit answers" }).click();
      await expect(page.getByRole("region", { name: "Quiz results" })).toBeVisible();
    },
  },
  {
    name: "challenge results",
    open: async (page) => {
      await page.goto(`${base}/challenge`);
      await expect(page.locator(".monaco-editor").first()).toBeVisible();
      await page.getByRole("button", { name: "Submit solution" }).click();
      await expect(page.getByRole("list", { name: "Test results" })).toBeVisible();
    },
  },
  {
    name: "lab",
    open: async (page) => {
      await page.goto(`${lessonUrl(labSlug)}/lab`);
      await page.getByRole("button", { name: "Skip to end" }).click();
    },
  },
  { name: "reference", open: async (page) => void (await page.goto("/reference")) },
  { name: "not found", open: async (page) => void (await page.goto("/nowhere")) },  // Phases 4-6 screens (#81).
  {
    name: "bounty board",
    open: async (page) => {
      await pinBountyBoard(page);
      await page.goto("/bounties");
      await expect(page.getByRole("region", { name: "Today's bounty", exact: true })).toBeVisible();
    },
  },
  {
    name: "marshal's log",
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
      await expect(page.locator(".monaco-editor").first()).toBeVisible();
    },
  },
];

async function expectNoAxeViolations(page: Page, context: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = results.violations.map((violation) => ({
    context,
    id: violation.id,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(" ")),
  }));
  expect(summary).toEqual([]);
}

async function start(page: Page, theme: Theme, width = 1440, height = 900) {
  await seedTheme(page, theme);
  await seedProgress(page, partialProgress(learningPath[0].lesson.slug, learningPath[1].lesson.slug));
  await page.setViewportSize({ width, height });
}

test.describe("axe at every width", () => {
  for (const theme of THEMES) {
    for (const screen of SCREENS) {
      test(`${screen.name} in ${theme}`, async ({ page }) => {
        await start(page, theme, WIDTHS[0]);
        await screen.open(page);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          await expectNoAxeViolations(page, `${width}px`);
          await expectNoHorizontalScroll(page);
        }
      });
    }
  }
});

test.describe("representative content (P1-33)", () => {
  for (const theme of THEMES) {
    for (const slug of REPRESENTATIVE) {
      test(`${slug} in ${theme}`, async ({ page }) => {
        const module = getLearningModule(slug)!;
        await start(page, theme, 360);
        await page.goto(lessonUrl(slug));
        const main = page.getByRole("main");

        // The title wraps instead of overflowing.
        const title = main.getByRole("heading", { level: 1 });
        await expect(title).toHaveText(module.lesson.title);
        const box = (await title.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(360);

        // Every callout shows its variant as text and an icon.
        const callouts = module.lesson.content.filter((block) => block.type === "callout");
        const asides = main.locator("aside");
        await expect(asides).toHaveCount(callouts.length);
        for (const [index, callout] of callouts.entries()) {
          const label = callout.content.startsWith("PRINCIPLE:")
            ? "Takeaway"
            : { tip: "Tip", important: "Important", warning: "Warning" }[callout.variant];
          const aside = asides.nth(index);
          await expect(aside.locator("p").first()).toHaveText(label);
          await expect(aside.locator("svg[aria-hidden='true']").first()).toBeVisible();
        }

        // Code blocks: a language label, a copy button, and local scrolling. (Diagrams are figures too.)
        const code = module.lesson.content.filter((block) => block.type === "code");
        const figures = main.locator("figure").filter({ has: page.locator("pre") });
        await expect(figures).toHaveCount(code.length);
        for (const figure of await figures.all()) {
          await expect(figure.getByRole("button", { name: /^Copy .+ code$/ })).toBeVisible();
          await expect(figure.locator("pre")).toHaveCSS("overflow-x", "auto");
        }

        await expectNoHorizontalScroll(page);
      });
    }

    test(`SQL code in ${theme}`, async ({ page }) => {
      await start(page, theme, 360);
      await page.goto(lessonUrl(SQL_LESSON));
      const sql = page.locator("figure").filter({ has: page.locator("figcaption", { hasText: /^SQL$/ }) });
      await expect(sql.first()).toBeVisible();
      await expect(sql.first().getByRole("button", { name: "Copy SQL code" })).toBeVisible();
      await expectNoHorizontalScroll(page);
    });

    test(`every quiz type in ${theme}`, async ({ page }) => {
      await start(page, theme, 360);
      await page.goto(`${base}/quiz`);
      const questions = circuitBreaker.quiz!.questions;
      expect(new Set(questions.map((question) => question.type))).toEqual(
        new Set(["single-choice", "multiple-choice", "true-false"])
      );
      for (const [index, question] of questions.entries()) {
        const group = page.getByRole("group", { name: `${index + 1}. ${question.prompt}` });
        const role = question.type === "multiple-choice" ? "checkbox" : "radio";
        const count = question.type === "true-false" ? 2 : question.options.length;
        await expect(group.getByRole(role)).toHaveCount(count);
      }
      await answerQuizCorrectly(page, circuitBreaker);
      await page.getByRole("button", { name: "Submit answers" }).click();
      const results = page.getByRole("region", { name: "Quiz results" });
      await expect(results.getByText(/^Question \d+: Correct$/)).toHaveCount(questions.length);
      await expect(results.locator("article svg")).toHaveCount(questions.length);
      await expectNoHorizontalScroll(page);
    });
  }
});

/** Pages for the motion, forced-colour, spacing and keyboard checks. */
const CORE: Screen[] = SCREENS.filter((screen) =>
  [
    "home",
    "lesson circuit-breaker-recovery",
    "simulation",
    "quiz results",
    "challenge results",
    "lab",
    "reference",
    "not found",
    "bounty board",
    "marshal's log",
    "expedition",
  ].includes(screen.name)
);

test.describe("reduced motion", () => {
  for (const screen of CORE) {
    test(screen.name, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await start(page, "high-noon");
      await screen.open(page);
      const moving = await page.evaluate(() => {
        const seconds = (value: string) =>
          Math.max(...value.split(",").map((part) => (part.trim().endsWith("ms") ? parseFloat(part) / 1000 : parseFloat(part))));
        const found: string[] = [];
        for (const element of Array.from(document.querySelectorAll("*"))) {
          const style = getComputedStyle(element);
          const transition = seconds(style.transitionDuration);
          const animation = style.animationName === "none" ? 0 : seconds(style.animationDuration);
          if (transition > 0.001 || animation > 0.001) found.push(`${element.tagName}.${element.className}`);
        }
        return { found, scroll: getComputedStyle(document.documentElement).scrollBehavior };
      });
      expect(moving.found).toEqual([]);
      expect(moving.scroll).toBe("auto");
    });
  }
});

test.describe("forced colours", () => {
  for (const screen of CORE) {
    test(screen.name, async ({ page }) => {
      await page.emulateMedia({ forcedColors: "active" });
      await start(page, "midnight");
      await screen.open(page);
      await expectNoHorizontalScroll(page);
      // Every button keeps a visible boundary (a border), because forced
      // colours drop background fills.
      const borderless = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>("main button, header button"))
          .filter((button) => button.offsetParent !== null && !button.closest(".monaco-editor"))
          .filter((button) => {
            const style = getComputedStyle(button);
            const tertiary = style.textDecorationLine.includes("underline");
            return !tertiary && (parseFloat(style.borderTopWidth) === 0 || style.borderTopStyle === "none");
          })
          .map((button) => button.textContent?.trim() || button.getAttribute("aria-label"))
      );
      expect(borderless).toEqual([]);
    });
  }

  test("the focus ring stays visible", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await expect(skip).toHaveCSS("outline-style", "solid");
    const color = await skip.evaluate((element) => getComputedStyle(element).outlineColor);
    expect(color).not.toMatch(/rgba\(\d+, \d+, \d+, 0\)/);
  });
});

// WCAG 1.4.12: no loss of content with increased line, letter, word and paragraph spacing.
const TEXT_SPACING = `
  * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
  p { margin-bottom: 2em !important; }
`;

test.describe("text spacing", () => {
  for (const width of [WIDTHS[0], WIDTHS[3]]) {
    for (const screen of CORE) {
      test(`${screen.name} at ${width}px`, async ({ page }) => {
        await start(page, "high-noon", width);
        await screen.open(page);
        await page.addStyleTag({ content: TEXT_SPACING });
        await waitForStableRender(page);
        await expectNoHorizontalScroll(page);
        const clipped = await page.evaluate(() =>
          Array.from(document.querySelectorAll<HTMLElement>("body *"))
            .filter((element) => !element.closest(".monaco-editor, .sr-only, svg"))
            .filter((element) => {
              const style = getComputedStyle(element);
              const hidesX = ["hidden", "clip"].includes(style.overflowX);
              const hidesY = ["hidden", "clip"].includes(style.overflowY);
              if (!hidesX && !hidesY) return false;
              if (element.clientWidth <= 1 || element.clientHeight <= 1) return false;
              return (
                (hidesX && element.scrollWidth > element.clientWidth + 1) ||
                (hidesY && element.scrollHeight > element.clientHeight + 1)
              );
            })
            .map((element) => `${element.tagName}.${element.className}`)
        );
        expect(clipped).toEqual([]);
      });
    }
  }
});

// 200% zoom on a 1280px window is a 640 CSS px viewport (WCAG 1.4.4).
test.describe("200% zoom", () => {
  for (const screen of CORE) {
    test(screen.name, async ({ page }) => {
      await start(page, "high-noon", 640, 400);
      await screen.open(page);
      await expectNoHorizontalScroll(page);
      await expect(page.getByRole("banner").getByRole("button", { name: "Menu" })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });
  }
});

/**
 * Tab through the page and check that every stop shows the focus ring and is
 * on screen. Monaco keeps Tab for indentation, so the walk stops there.
 */
async function walkTabStops(page: Page, limit: number) {
  const seen: string[] = [];
  for (let stop = 0; stop < limit; stop++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element || element === document.body) return null;
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return {
        name: `${element.tagName} ${(element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 40)}`,
        monaco: Boolean(element.closest(".monaco-editor")),
        outline: `${style.outlineStyle} ${style.outlineWidth}`,
        transparent: /rgba\(\d+, \d+, \d+, 0\)/.test(style.outlineColor),
        onScreen: rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth,
      };
    });
    if (!focus || focus.monaco) break; // past the last stop, or inside the editor
    seen.push(focus.name);
    expect.soft(focus.outline, `focus ring on ${focus.name}`).toBe("solid 3px");
    expect.soft(focus.transparent, `focus colour on ${focus.name}`).toBe(false);
    expect.soft(focus.onScreen, `${focus.name} scrolled into view`).toBe(true);
  }
  return seen;
}

test.describe("keyboard walkthrough", () => {
  for (const theme of THEMES) {
    for (const width of [WIDTHS[0], WIDTHS[3]]) {
      for (const screen of CORE) {
        test(`${screen.name} in ${theme} at ${width}px`, async ({ page }) => {
          await start(page, theme, width);
          await screen.open(page);
          // Start from the top of the document, as a keyboard user arriving
          // would: focus an unfocusable-by-Tab marker before the skip link.
          await page.evaluate(() => {
            const marker = document.createElement("span");
            marker.tabIndex = -1;
            document.body.prepend(marker);
            marker.focus();
            window.scrollTo(0, 0);
          });
          const stops = await walkTabStops(page, 60);
          test.info().annotations.push({ type: "tab stops checked", description: String(stops.length) });
          expect(stops.length).toBeGreaterThan(2);
          expect(stops[0]).toContain("Skip to main content");
        });
      }
    }
  }
});
