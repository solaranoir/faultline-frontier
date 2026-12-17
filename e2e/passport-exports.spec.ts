import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { learningModules } from "../src/content/registry";
import { canonicalId } from "../src/passport/evidence/identity";
import { qualificationDefinitions, sealDefinitions } from "../src/passport/definitions";
import { emptyLedger } from "../src/passport/persistence/ledger";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./helpers";

/**
 * The evidence archive, export, import and print (7.6, issue 119): a real
 * round trip through downloaded files, accessibility of the new views, and
 * print layout on Letter, A4 and A5 paper and on 5.5 × 3.5 inch cards.
 */

const PROGRESS_KEY = "faultline-frontier:progress:v1";
const PASSPORT_KEY = "faultline-frontier:passport:v1";
const AT = "2027-03-01T00:00:00.000Z";
const SLUG = "circuit-breaker-recovery";
const LESSON_ID = canonicalId({ kind: "lesson", id: SLUG });
const HOSTILE = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>';

const isNarrow = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

/** The longest titles, so a card is checked at its fullest. */
const longest = <T extends { title: string }>(items: readonly T[]) => [...items].sort((a, b) => b.title.length - a.title.length)[0];
const longestLesson = Object.values(learningModules).sort((a, b) => b.lesson.title.length - a.lesson.title.length)[0].lesson.slug;

const labRunRecord = (slug: string) => {
  const source = { kind: "lab-run" as const, id: slug, version: "model@1", attempt: "run-1" };
  return {
    id: canonicalId(source),
    schemaVersion: 1,
    source,
    origin: "imported",
    verification: "experiment-replay",
    integrity: "unverified",
    recordedAt: AT,
    outcome: { kind: "experiment", labId: `${slug}-lab`, termination: "completed", goals: { a: "met", b: "not-met" } },
  };
};

/** Progress and passport saved before the page loads; the passport only if this browser has none yet, so a page's own writes survive reloads. */
async function seed(page: Page, ledger?: object) {
  await page.addInitScript(
    ([progressKey, progress, passportKey, passport]) => {
      localStorage.setItem(progressKey, progress);
      if (passport && localStorage.getItem(passportKey) === null) localStorage.setItem(passportKey, passport);
    },
    [
      PROGRESS_KEY,
      JSON.stringify({ version: 1, lessons: { [SLUG]: { lessonCompletedAt: AT, quizAttempts: [], challengeAttempts: [] } } }),
      PASSPORT_KEY,
      ledger ? JSON.stringify(ledger) : "",
    ] as const,
  );
}

test.describe("archive, export and import", () => {
  test("a reflection, an export with it, a reset, and the file imported back", async ({ page }) => {
    await seed(page);
    await page.goto(`/passport/evidence/${encodeURIComponent(LESSON_ID)}`);
    await expect(page.getByRole("heading", { level: 2, name: "Circuit Breaker Recovery" })).toBeVisible();
    await page.getByRole("textbox", { name: "Add a reflection" }).fill(HOSTILE);
    await page.getByRole("button", { name: "Save reflection" }).click();
    await expect(page.getByRole("complementary", { name: "Inspector" }).or(page.getByRole("main")).first().getByText(HOSTILE, { exact: true }).first()).toBeVisible();
    expect(await page.evaluate(() => (window as { __pwned?: number }).__pwned)).toBeUndefined();

    await page.getByRole("navigation", { name: "Passport sections" }).getByRole("link", { name: "Export and print" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Export and print" })).toBeVisible();
    await page.getByRole("checkbox", { name: /Your reflections/ }).check();
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download JSON" }).click();
    const path = await (await downloading).path();
    const file = JSON.parse(await readFile(path, "utf8"));
    expect(file).toMatchObject({ format: "faultline-frontier-passport", contents: { reflections: true, details: false, identity: false } });
    expect(file.reflections).toEqual([expect.objectContaining({ text: HOSTILE })]);

    await page.getByRole("button", { name: "Reset the passport…" }).click();
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await expect(page.getByText("The passport was reset in this browser.")).toBeVisible();

    await page.getByLabel(/Passport file/).setInputFiles(path);
    await expect(page.getByRole("heading", { name: /^Preview:/ })).toBeVisible();
    await expect(page.getByText("1 new reflection", { exact: true })).toBeVisible();
    await expect(page.getByText("1 evidence record already here (skipped)")).toBeVisible();
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await expect(page.getByText(/^Imported 1 item from/)).toBeVisible();

    await page.goto("/passport/evidence?origin=reflection");
    await expect(page.getByText("1 of 2 records")).toBeVisible();
  });

  test("a file that isn't a passport is refused, and nothing changes", async ({ page }) => {
    await seed(page);
    await page.goto("/passport/exports");
    await expect(page.getByRole("heading", { level: 1, name: "Export and print" })).toBeVisible();
    await page.getByLabel(/Passport file/).setInputFiles({ name: "log.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ version: 1, lessons: {} })) });
    await expect(page.getByRole("alert")).toContainText("isn't a Field Passport export");
    expect(await page.evaluate((key) => localStorage.getItem(key), PASSPORT_KEY)).toBeNull();
  });
});

test.describe("accessibility of the archive, export and print views", () => {
  const ledger = { ...emptyLedger(), imported: [labRunRecord(SLUG)] };
  for (const path of [
    "/passport/evidence",
    `/passport/evidence/${encodeURIComponent(LESSON_ID)}`,
    `/passport/evidence/${encodeURIComponent(labRunRecord(SLUG).id)}`,
    "/passport/exports",
    "/passport/print",
    "/passport/print/qualifications/Q-XT-001",
    "/passport/print/cards/qualification/Q-BR-001",
    `/passport/print/cards/experiment/${encodeURIComponent(labRunRecord(SLUG).id)}`,
    "/passport/evidence/lesson%3Anope%3A%3A",
  ]) {
    test(`passport: ${path}`, async ({ page }) => {
      await seed(page, ledger);
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoAxeViolations(page);
      await expectNoHorizontalScroll(page);
      await page.setViewportSize({ width: 320, height: 800 });
      await expectNoHorizontalScroll(page);
    });
  }

  test("the delete confirmation and an import preview", async ({ page }) => {
    await seed(page, ledger);
    await page.goto(`/passport/evidence/${encodeURIComponent(LESSON_ID)}`);
    await page.getByRole("button", { name: "Delete this evidence…" }).click();
    await expect(page.getByRole("heading", { name: "Delete this evidence?" })).toBeFocused();
    await expectNoAxeViolations(page);

    await page.goto("/passport/exports");
    const envelope = { format: "faultline-frontier-passport", schemaVersion: 1, exportedAt: AT, contents: { reflections: false, details: false, identity: false }, evidence: [labRunRecord("recovery-stampede")], awards: [] };
    await page.getByLabel(/Passport file/).setInputFiles({ name: "p.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(envelope)) });
    await expect(page.getByRole("button", { name: "Import", exact: true })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

/** Printable width in CSS pixels: the paper's width less the 12 mm margins on each side. */
const PAPER = [
  { format: "Letter", width: 8.5 * 96 - (24 / 25.4) * 96 },
  { format: "A4", width: (186 / 25.4) * 96 },
  { format: "A5", width: (124 / 25.4) * 96 },
] as const;

/** Elements whose text is cut off: wider or taller than their box. */
const clipped = (page: Page, selector: string) =>
  page.evaluate((root) => {
    const container = document.querySelector(root)!;
    const bounds = container.getBoundingClientRect();
    return Array.from(container.querySelectorAll("h1, h2, p, li, dt, dd, span"))
      // Screen-reader-only text is clipped on purpose.
      .filter((element) => !element.closest(".sr-only"))
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return element.scrollWidth > element.clientWidth + 1 || box.right > bounds.right + 1 || box.left < bounds.left - 1;
      })
      .map((element) => element.textContent?.slice(0, 60));
  }, selector);

const pageCount = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g) ?? []).length;

test.describe("print layout (P6-07-07 to -09)", () => {
  test.skip(({ isMobile }) => isMobile, "print is checked once, on desktop");

  for (const { format, width } of PAPER) {
    test(`the passport and a qualification print on ${format} with no clipped labels`, async ({ page }) => {
      await seed(page);
      for (const path of ["/passport/print", `/passport/print/qualifications/${longest(qualificationDefinitions).id}`]) {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.emulateMedia({ media: "print" });
        await page.setViewportSize({ width: Math.floor(width), height: 1000 });
        await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
        await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
        expect(await clipped(page, "main article"), `${path} on ${format}`).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
        const pdf = await page.pdf({ format, margin: { top: "12mm", right: "12mm", bottom: "12mm", left: "12mm" } });
        expect(pageCount(pdf)).toBeGreaterThan(0);
        await page.emulateMedia({ media: "screen" });
      }
    });
  }

  for (const [kind, id] of [
    ["qualification", longest(qualificationDefinitions).id],
    ["expedition", longest(sealDefinitions).id],
    ["experiment", labRunRecord(longestLesson).id],
  ] as const) {
    test(`a ${kind} card fits one 5.5 × 3.5 inch page, nothing clipped`, async ({ page }) => {
      await seed(page, { ...emptyLedger(), imported: [labRunRecord(longestLesson)] });
      await page.goto(`/passport/print/cards/${kind}/${encodeURIComponent(id)}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.emulateMedia({ media: "print" });
      await page.setViewportSize({ width: 528, height: 336 });
      const card = page.locator("main article");
      const fit = await card.evaluate((element) => ({
        width: element.getBoundingClientRect().width,
        height: element.getBoundingClientRect().height,
        overflowX: element.scrollWidth - element.clientWidth,
        overflowY: element.scrollHeight - element.clientHeight,
      }));
      expect(fit.width).toBeCloseTo(528, 0);
      expect(fit.height).toBeCloseTo(336, 0);
      expect(fit.overflowX, "content wider than the card").toBeLessThanOrEqual(0);
      expect(fit.overflowY, "content taller than the card").toBeLessThanOrEqual(0);
      expect(await clipped(page, "main article")).toEqual([]);
      expect(await zoneOverflow(page), "text spills out of the card's label zone").toEqual([]);
      expect(pageCount(await page.pdf({ preferCSSPageSize: true, printBackground: true }))).toBe(1);
    });

    test(`a ${kind} card's label zone holds its text on screen at every card width`, async ({ page }) => {
      await seed(page, { ...emptyLedger(), imported: [labRunRecord(longestLesson)] });
      for (const width of [560, 768, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/passport/print/cards/${kind}/${encodeURIComponent(id)}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await zoneOverflow(page), `${width}px`).toEqual([]);
      }
    });
  }

  test("the printed passport sets its title in the cover's label zone", async ({ page }) => {
    await seed(page);
    await page.goto("/passport/print");
    await expect(page.getByRole("heading", { level: 1, name: "Field Passport" })).toBeVisible();
    await page.emulateMedia({ media: "print" });
    expect(await zoneOverflow(page)).toEqual([]);
  });
});

/**
 * Label zones (issue 115) whose text doesn't fit, measured with the loaded
 * fonts: content taller or wider than the zone, or a line wider than its box.
 */
const zoneOverflow = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.querySelectorAll<HTMLElement>("[data-label-zone]")]
      .filter((zone) => zone.getBoundingClientRect().width > 0)
      .flatMap((zone) => {
        const box = zone.getBoundingClientRect();
        const problems: string[] = [];
        if (zone.scrollHeight > zone.clientHeight + 1) problems.push(`taller than the zone by ${zone.scrollHeight - zone.clientHeight}px`);
        if (zone.scrollWidth > zone.clientWidth + 1) problems.push(`wider than the zone by ${zone.scrollWidth - zone.clientWidth}px`);
        for (const child of zone.querySelectorAll<HTMLElement>("*")) {
          const inner = child.getBoundingClientRect();
          if (inner.width > 0 && (inner.right > box.right + 1 || inner.bottom > box.bottom + 1)) problems.push(`"${child.textContent?.slice(0, 40)}" leaves the zone`);
        }
        return problems;
      });
  });

test.describe("print at narrow screens", () => {
  test("the card and print controls reflow on a phone", async ({ page }) => {
    test.skip(!isNarrow(page), "phones only");
    await seed(page);
    await page.goto("/passport/print/cards/qualification/Q-BR-001");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});
