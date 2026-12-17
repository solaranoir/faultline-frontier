import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { lessonUrl } from "./helpers";

/**
 * #107 release gate: the kit's Playwright journey, end to end in the real
 * browser and Web Worker, on the Phantom POST pilot, and the incident
 * pilot's diagnosis on The Silent Outpost.
 */

const phantomUrl = `${lessonUrl("duplicate-writes")}/lab`;
const drillUrl = `${lessonUrl("green-dashboard")}/lab`;

const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const clock = (page: Page, text: RegExp) => expect(page.getByText(text).first()).toBeVisible();

test.describe("Fault Injection Lab journey (#107)", () => {
  test("guided and experimental modes link to each other", async ({ page }) => {
    await page.goto(phantomUrl);
    const modes = page.getByRole("navigation", { name: "Lab modes" });
    await expect(modes.getByRole("link", { name: "Experimental" })).toHaveAttribute("aria-current", "page");
    await modes.getByRole("link", { name: "Guided" }).click();
    await expect(page).toHaveURL(`${lessonUrl("duplicate-writes")}/simulation`);
    await expect(page.getByText("Ready to begin")).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByText(/^Step 1 of \d+$/)).toBeVisible();
  });

  test("configure, run, pause, step, inject a fault, inspect history, cancel and reset", async ({ page }) => {
    await page.goto(phantomUrl);
    await clock(page, /0\.0 s of 30\.0 s · Ready$/);

    // Configure before the run.
    await page.getByRole("combobox", { name: /protection/i }).selectOption("unique-key");
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    await clock(page, /0\.0 s of 30\.0 s · Ready$/);

    // Run, then pause.
    // Pause once events have run: pausing at 0.0 s is just "Ready" again.
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await clock(page, /[1-9]\.\d s of 30\.0 s · Running$/);
    await page.getByRole("button", { name: "Pause" }).click();
    await clock(page, /· Paused$/);

    // Step one event, then one second.
    const before = await page.getByText(/ s of 30\.0 s · Paused$/).first().textContent();
    await page.getByRole("button", { name: "Step 1 event" }).click();
    await page.getByRole("button", { name: "Step 1 s" }).click();
    await expect(page.getByText(/ s of 30\.0 s · Paused$/).first()).not.toHaveText(before!);

    // Inject a fault at this boundary.
    const faults = region(page, "Faults");
    await faults.getByRole("button", { name: "Inject now" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Fault injected at/ })).toBeVisible();
    await expect(faults.getByRole("row").filter({ hasText: "Injected during the run" })).toHaveCount(1);

    // Inspect an earlier event, read-only, and return to live where the run was.
    const live = await page.getByText(/ s of 30\.0 s · Paused$/).first().textContent();
    await page.getByRole("button", { name: "Back 1 event" }).click();
    await expect(page.getByText(/Inspecting history: event \d+ at/)).toBeVisible();
    await page.getByRole("button", { name: "Return to live" }).click();
    await expect(page.getByText(/Inspecting history/)).toHaveCount(0);
    await expect(page.getByText(/ s of 30\.0 s · Paused$/).first()).toHaveText(live!);

    // Cancel is final for this run; restart and reset return to a fresh run.
    await page.getByRole("button", { name: "Cancel run" }).click();
    await clock(page, /· Cancelled$/);
    await expect(page.getByRole("button", { name: "Run", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Restart", exact: true }).click();
    await clock(page, /0\.0 s of 30\.0 s · Ready$/);
    await page.getByRole("button", { name: /Reset to the lab's starting settings/ }).click();
    await clock(page, /0\.0 s of 30\.0 s · Ready$/);
    await expect(page.getByRole("combobox", { name: /protection/i })).toHaveValue("none");
  });

  test("compare a changed run, then export a record and import it back", async ({ page }) => {
    await page.goto(phantomUrl);
    await page.getByRole("button", { name: "Skip to end" }).click();
    await clock(page, /30\.0 s of 30\.0 s · Finished$/);
    const records = region(page, "Records and comparison");

    // Export this run's record.
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      records.getByRole("button", { name: "Download this run's record" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^phantom-post-seed-7-[0-9a-f]{8}\.json$/);
    const file = JSON.parse(await readFile((await download.path())!, "utf8"));
    expect(file.inputs).toBeDefined();
    expect(file.results).toBeDefined();

    // Compare: keep it, change protection, run again.
    await records.getByRole("button", { name: "Keep as baseline" }).click();
    await page.getByRole("combobox", { name: /protection/i }).selectOption("unique-key");
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    await page.getByRole("button", { name: "Skip to end" }).click();
    await clock(page, /30\.0 s of 30\.0 s · Finished$/);
    await expect(records).toContainText(/Changed: .* from none to unique-key\./);
    await expect(records.getByRole("table").getByRole("row", { name: /Duplicate rows/ })).toContainText("-100%");

    // Import the exported record: it's re-executed, never trusted.
    await records.getByLabel("Import a record as the baseline").setInputFiles((await download.path())!);
    await expect(records.getByText("Imported and re-executed: the results match the file. It's now the baseline.")).toBeVisible();
  });

  test("the incident drill hides the cause until the reveal, then the fix that names it works", async ({ page }) => {
    await page.goto(drillUrl);
    const modes = page.getByRole("navigation", { name: "Lab modes" });
    await expect(modes.getByRole("link", { name: "Incident Drill" })).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "Skip to end" }).click();
    await clock(page, /· Finished$/);

    // Diagnose from the dashboard alone: nothing names the cause yet.
    await expect(page.locator("main")).not.toContainText(/slow tail/i);
    await expect(region(page, "Scenarios")).not.toContainText(/fallback on ledger/i);

    await region(page, "The cause").getByRole("button", { name: "Reveal the cause" }).click();
    await expect(region(page, "The cause")).toContainText("Slow tail on Ledger");
    await expect(region(page, "Faults").getByRole("row", { name: /Slow tail on Ledger/ })).toBeVisible();

    // The mitigation that targets the cause meets every goal.
    await region(page, "Scenarios").getByRole("button", { name: "Load and restart: The incident, with a fallback on ledger" }).click();
    await page.getByRole("button", { name: "Skip to end" }).click();
    await clock(page, /· Finished$/);
    const goals = region(page, "Goals");
    await expect(goals.getByText(/not met/i)).toHaveCount(0);
  });

  test("leaving mid-run cancels cleanly, and the lab starts fresh on return", async ({ page }) => {
    await page.goto(phantomUrl);
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await clock(page, /· Running$/);
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: /Phantom|Duplicate|Write/ }).click();
    await expect(page).toHaveURL(lessonUrl("duplicate-writes"));
    // The lab is gone from the page before we come back to it.
    await expect(page.getByRole("heading", { name: "Run", exact: true })).toHaveCount(0);
    await page.goBack();
    await clock(page, /0\.0 s of 30\.0 s · Ready$/);
  });
});
