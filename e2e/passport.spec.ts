import { gzipSync } from "node:zlib";

import { expect, test, type Page } from "@playwright/test";

/**
 * Field Passport release checks (7.6, issue 91): navigation, history, deep
 * links, keyboard use, payload and reflow. Accessibility scans are in
 * accessibility.spec.ts.
 */

const isNarrow = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const sections = (page: Page) => page.getByRole("navigation", { name: "Passport sections" });

test.describe("passport journey", () => {
  test("header → passport → competency → inspector, and back restores each page", async ({ page }) => {
    await page.goto("/");
    if (isNarrow(page)) await page.getByRole("button", { name: "Menu" }).click();
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Passport" }).click();
    await expect(page).toHaveURL(/\/passport$/);
    await expect(page.getByRole("heading", { level: 1, name: "Your Field Passport" })).toBeVisible();

    await sections(page).getByRole("link", { name: "Competency ledger" }).click();
    await expect(page).toHaveURL(/\/passport\/competencies$/);
    await page.getByRole("link", { name: /Circuit breaker behavior/ }).click();
    await expect(page).toHaveURL(/\/passport\/competencies\/C-BR-01$/);
    await expect(page.getByRole("heading", { level: 2, name: "Circuit breaker behavior" })).toBeVisible();
    if (isWide(page)) await expect(page.getByRole("complementary", { name: "Inspector" })).toBeVisible();
    else await expect(page.getByRole("link", { name: "All competencies" })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/passport\/competencies$/);
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: "Your Field Passport" })).toBeVisible();
  });

  test("an unknown id recovers to the overview", async ({ page }) => {
    await page.goto("/passport/qualifications/Q-NOPE");
    await expect(page.getByRole("heading", { level: 1, name: "Not in the passport" })).toBeVisible();
    await page.getByRole("link", { name: "Go to the passport overview" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your Field Passport" })).toBeVisible();
  });

  test("the Next Expedition opens the lesson it suggests (issue 120)", async ({ page }) => {
    await page.goto("/passport");
    const panel = page.getByRole("region", { name: "Next Expedition" });
    await expect(panel.getByText("Circuit Breaker Recovery")).toBeVisible();
    await expect(panel.getByText(/the draft Surviving the Cascade route seal asks for/)).toBeVisible();
    await panel.getByRole("link", { name: "Open the mission" }).click();
    await expect(page).toHaveURL(/\/lessons\/circuit-breaker-recovery$/);
  });

  test("the sections work from the keyboard", async ({ page }) => {
    test.skip(isNarrow(page), "keyboard order checked on wider layouts");
    await page.goto("/passport");
    await sections(page).getByRole("link", { name: "Overview" }).focus();
    await page.keyboard.press("Tab");
    await expect(sections(page).getByRole("link", { name: "Territory stamps" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Territory stamps" })).toBeVisible();
  });
});

test.describe("payload (decision issue 365, item 7)", () => {
  /** Every response a full load of `path` fetches, gzipped, by URL. */
  async function load(page: Page, path: string, heading: string) {
    const sizes = new Map<string, number>();
    const record = async (response: import("@playwright/test").Response) => {
      try {
        sizes.set(response.url(), gzipSync(await response.body()).length);
      } catch {
        // Redirects and aborted requests have no body.
      }
    };
    page.on("response", record);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await page.waitForLoadState("networkidle");
    page.off("response", record);
    return sizes;
  }

  test("each passport page's own code and art stay under 60 KB, and the whole page under 750 KB", async ({ page }, testInfo) => {
    test.skip(isNarrow(page), "measured once, on desktop");
    // What the home page loads is shared; whatever a passport page adds is the passport's own.
    const shared = await load(page, "/", "Faultline Frontier");
    for (const [path, heading] of [
      ["/passport/qualifications/Q-BR-001", "Qualifications"],
      ["/passport/evidence", "Evidence archive"],
      ["/passport/exports", "Export and print"],
      ["/passport/print", "Field Passport"],
    ] as const) {
      const sizes = await load(page, path, heading);
      const total = [...sizes.values()].reduce((sum, size) => sum + size, 0);
      const own = [...sizes].filter(([url]) => !shared.has(url)).reduce((sum, [, size]) => sum + size, 0);
      testInfo.annotations.push({ type: "payload", description: `${path}: whole page ${Math.round(total / 1024)} KB gzipped; passport's own ${Math.round(own / 1024)} KB` });
      expect(total, path).toBeLessThan(750 * 1024);
      expect(own, path).toBeLessThan(60 * 1024);
    }
  });
});

test.describe("responsive", () => {
  const paths = ["/passport", "/passport/territories", "/passport/competencies/C-XT-04", "/passport/qualifications/Q-XT-001", "/passport/seals", "/passport/awards"];
  for (const width of [320, 768, 1024, 1280]) {
    test(`no page overflow at ${width}px on any passport page`, async ({ page }) => {
      test.skip(isNarrow(page), "widths are set explicitly; run once per theme project");
      await page.setViewportSize({ width, height: 900 });
      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, path).toBeLessThanOrEqual(0);
      }
    });
  }
});

/**
 * The kit's 44 px controls (ACCEPTANCE, UI; stricter than WCAG 2.2's 24 px,
 * which axe already checks): every button, form control, disclosure and
 * standalone link on the passport's pages. A link inside a sentence is
 * exempt, as WCAG exempts inline targets.
 */
test.describe("44 px controls (issue 121)", () => {
  const paths = [
    "/passport",
    "/passport/territories",
    "/passport/competencies/C-XT-04",
    "/passport/qualifications/Q-XT-001",
    "/passport/seals",
    "/passport/awards",
    "/passport/evidence",
    "/passport/exports",
    "/passport/print",
    "/passport/print/cards/qualification/Q-BR-001",
    "/passport/qualifications/Q-NOPE",
  ];
  test("every control on every passport page is at least 44 × 44 px", async ({ page }) => {
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("main button, main select, main input:not([type=hidden]), main textarea, main summary, main a[href]")]
          .filter((element) => element.getClientRects().length > 0)
          // Inline links in running text are exempt: a link whose paragraph or item has words outside its links.
          .filter((element) => {
            const block = element.tagName === "A" ? element.closest("p") : null;
            if (!block) return true;
            const copy = block.cloneNode(true) as HTMLElement;
            copy.querySelectorAll("a, .sr-only").forEach((each) => each.remove());
            return copy.textContent!.replace(/[\s·,.:]/g, "") === "";
          })
          .map((element) => {
            // A checkbox or radio counts with its label, which is what is clicked.
            const input = element as HTMLInputElement;
            const target = input.type === "checkbox" || input.type === "radio" ? (input.labels?.[0] ?? element) : element;
            const box = target.getBoundingClientRect();
            return { name: (element.getAttribute("aria-label") ?? element.textContent ?? element.tagName).trim().slice(0, 40), width: Math.round(box.width), height: Math.round(box.height) };
          })
          .filter(({ width, height }) => width < 44 || height < 44),
      );
      expect.soft(small, path).toEqual([]);
    }
  });
});
