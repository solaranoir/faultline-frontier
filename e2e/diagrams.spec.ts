import { expect, test } from "@playwright/test";

import { lessonDiagrams } from "../src/content/diagrams";
import { presentation } from "../src/content/presentation";
import {
  LABEL_FONT,
  MIN_TEXT_PX,
} from "../src/components/diagrams/schematic-types";
import {
  THEMES,
  expectNoAxeViolations,
  expectNoHorizontalScroll,
  lessonUrl,
  seedTheme,
} from "./helpers";

/**
 * P3-04-09 (#85): every placed diagram, at the kit's widths, in both themes.
 * Only the desktop project runs this file (the Midnight projects run just the
 * accessibility spec), so each test sets its theme itself. A diagram scales with its
 * column but never below MIN_TEXT_PX for its smallest text; narrower than
 * that, it scrolls inside its own focusable box, never the page. On a
 * 1440px desktop nothing scrolls.
 */
const lessons = Object.entries(presentation)
  .map(
    ([slug, entry]) =>
      [slug, (entry.diagrams ?? []).map((placed) => placed.diagram)] as const,
  )
  .filter(([, ids]) => ids.length > 0);

const WIDTHS = [320, 768, 1024, 1440] as const;
const MIN_SCALE = MIN_TEXT_PX / LABEL_FONT;

test.describe("lesson diagrams across widths and themes", () => {
  test.beforeEach(({ page }, testInfo) => {
    void page;
    // The mobile project would repeat the same widths; each test sets its own theme.
    test.skip(
      testInfo.project.name.startsWith("mobile"),
      "widths and themes are set per test",
    );
  });

  test("every diagram in the registry is placed in a lesson", () => {
    const placed = new Set(lessons.flatMap(([, ids]) => ids));
    expect(Object.keys(lessonDiagrams).filter((id) => !placed.has(id))).toEqual(
      [],
    );
  });

  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      for (const [slug, ids] of lessons) {
        test(`${slug} at ${width}px in ${theme}`, async ({ page }) => {
          await seedTheme(page, theme);
          await page.setViewportSize({ width, height: 900 });
          await page.goto(lessonUrl(slug));
          await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            theme,
          );

          for (const id of ids) {
            const { title, description } = lessonDiagrams[id].spec;
            const placed = page.locator(`#diagram-${id}`);
            // Named by its visible title, described by the prose equivalent.
            const svg = placed.getByRole("img", { name: title });
            await expect(svg).toBeVisible();
            await expect(
              placed.getByText(title, { exact: true }),
            ).toBeVisible();
            await expect(svg).toHaveAccessibleDescription(description);

            const { scale, scrolls, focusable } = await svg.evaluate(
              (element) => {
                const box = element.parentElement!;
                const viewBoxWidth = Number(
                  element.getAttribute("viewBox")!.split(" ")[2],
                );
                return {
                  scale: element.getBoundingClientRect().width / viewBoxWidth,
                  scrolls: box.scrollWidth > box.clientWidth + 1,
                  focusable: box.tabIndex === 0,
                };
              },
            );
            expect(
              scale,
              `${id}: its smallest text would render below ${MIN_TEXT_PX}px`,
            ).toBeGreaterThanOrEqual(MIN_SCALE - 0.005);
            if (scrolls)
              expect(
                focusable,
                `${id} scrolls, so keyboard users must be able to reach it`,
              ).toBe(true);
            if (width === 1440)
              expect(
                scrolls,
                `${id} should fit a 1440px desktop without scrolling`,
              ).toBe(false);
          }

          // Marker ids stay unique when several diagrams share a page.
          const duplicates = await page.evaluate(() => {
            const ids = Array.from(
              document.querySelectorAll("[id]"),
              (element) => element.id,
            );
            return ids.filter((id, index) => ids.indexOf(id) !== index);
          });
          expect(duplicates).toEqual([]);

          await expectNoHorizontalScroll(page);
          if (width === 320) await expectNoAxeViolations(page);
        });
      }
    }
  }
});
