import { expect, test } from "@playwright/test";

import { learningPath } from "../src/content/registry";
import { lessonUrl } from "./helpers";

/**
 * 7.3 QA (#100): the two matrix rows no earlier spec covered. Focus stays
 * visible and unobscured past the sticky Field Index (WCAG 2.2 2.4.11), and
 * a link to a section that no longer exists still opens the lesson.
 */
const lesson = learningPath[0].lesson;

for (const width of [375, 1024, 1440]) {
  test(`focus is never hidden under the sticky index at ${width}px`, async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name.startsWith("mobile"),
      "the width is set per test",
    );
    await page.setViewportSize({ width, height: 800 });
    await page.goto(lessonUrl(lesson.slug));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // The header shows at once; the lesson's text loads after it (#405).
    await expect(page.getByRole("article", { name: lesson.title })).toBeVisible();

    const seen = new Set<string>();
    for (let step = 0; step < 120; step++) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null;
        if (!element || element === document.body) return null;
        const box = element.getBoundingClientRect();
        const x = Math.min(
          Math.max(box.left + box.width / 2, 0),
          innerWidth - 1,
        );
        const y = Math.min(
          Math.max(box.top + Math.min(box.height, 40) / 2, 0),
          innerHeight - 1,
        );
        const top = document.elementFromPoint(x, y);
        return {
          key: `${element.tagName} ${element.textContent?.trim().slice(0, 40) ?? ""} ${Math.round(box.top + scrollY)}`,
          label: `${element.tagName.toLowerCase()} "${element.textContent?.trim().slice(0, 40) ?? ""}"`,
          inView:
            box.bottom > 0 &&
            box.top < innerHeight &&
            box.right > 0 &&
            box.left < innerWidth,
          // The element itself is on top at its own centre, or something inside it is.
          onTop:
            top !== null &&
            (top === element || element.contains(top) || top.contains(element)),
          inMain: Boolean(element.closest("main")),
        };
      });
      if (!focused || !focused.inMain) continue;
      if (seen.has(focused.key)) break; // wrapped around
      seen.add(focused.key);
      expect(focused.inView, `${focused.label} is focused but off screen`).toBe(
        true,
      );
      expect(
        focused.onTop,
        `${focused.label} is focused but covered by another element`,
      ).toBe(true);
    }
    expect(
      seen.size,
      "the walk should reach the lesson's links and controls",
    ).toBeGreaterThan(5);
  });
}

test("a link to a section that no longer exists still opens the lesson", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${lessonUrl(lesson.slug)}#a-section-that-was-renamed`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("main")).toContainText(lesson.summary);
  expect(errors).toEqual([]);
});
