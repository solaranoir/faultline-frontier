import { expect, test, type Page } from "@playwright/test";

import { BOUNTY_CATALOG_VERSION, bounties } from "../src/content/bounties";
import { getLearningModule, learningPath } from "../src/content/registry";
import { createLedger, type Assignment, type Ledger } from "../src/bounties/ledger-schema";
import { LEDGER_STORAGE_KEY } from "../src/bounties/ledger-storage";
import { NO_CLAIMS, type ClaimsByRank } from "../src/bounties/rank";
import { selectBounty } from "../src/bounties/scheduler";
import { EMPTY_PROGRESS, type Progress } from "../src/progress/progress-schema";
import { PROGRESS_STORAGE_KEY } from "../src/progress/progress-storage";
import { hasEvidence } from "../src/progress/evidence";
import { REWARD_POINTS, type BountyKind } from "../src/schemas/bounty";
import {
  answerQuizCorrectly,
  expectNoAxeViolations,
  expectNoHorizontalScroll,
  lessonUrl,
  replaceCode,
} from "./helpers";

/**
 * Release gate for the Bounty Board (#140, ADR 0003 §4–§5): daily
 * selection, completion and history stay consistent. Dates come from a
 * fixed clock in New York unless a test says otherwise.
 */

test.use({ timezoneId: "America/New_York" });

const at = (date: string, time = "09:00") => new Date(`${date}T${time}:00-05:00`);

const noProgress = (): Progress => ({ ...EMPTY_PROGRESS, lessons: {} });

/** A learner who has finished every lesson (so every bounty's requires are met). */
function allLessonsDone(): Progress {
  const lessons: Progress["lessons"] = {};
  for (const { lesson } of learningPath) {
    lessons[lesson.slug] = { quizAttempts: [], challengeAttempts: [], lessonCompletedAt: "2027-01-01T00:00:00.000Z" };
  }
  return { ...EMPTY_PROGRESS, lessons };
}

/** The first learner seed whose pick on `date` satisfies `wanted`. */
function seedWhere(
  date: string,
  wanted: (id: string) => boolean,
  progress: Progress = noProgress(),
  claimsByRank: ClaimsByRank = NO_CLAIMS
): number {
  for (let seed = 1; seed < 20_000; seed++) {
    const { bounty } = selectBounty({
      learnerSeed: seed,
      localDate: date,
      bounties,
      catalogVersion: BOUNTY_CATALOG_VERSION,
      history: [],
      claimsByRank,
      progress,
    });
    if (bounty && wanted(bounty.id)) return seed;
  }
  throw new Error(`no seed picks the wanted bounty on ${date}`);
}

/** Write the ledger (and optionally progress) before the app reads them. */
async function seed(page: Page, ledger: Ledger, progress?: Progress) {
  await page.goto("/");
  await page.evaluate(
    ([ledgerKey, ledgerJson, progressKey, progressJson]) => {
      localStorage.setItem(ledgerKey, ledgerJson);
      if (progressJson) localStorage.setItem(progressKey, progressJson);
    },
    [LEDGER_STORAGE_KEY, JSON.stringify(ledger), PROGRESS_STORAGE_KEY, progress ? JSON.stringify(progress) : ""] as const
  );
}

async function readLedger(page: Page): Promise<Ledger> {
  return JSON.parse((await page.evaluate((key) => localStorage.getItem(key), LEDGER_STORAGE_KEY))!);
}

const todayCard = (page: Page) => page.getByRole("region", { name: "Today's bounty", exact: true });
const history = (page: Page) => page.getByRole("region", { name: "History", exact: true });

/** The safe settings for The Last Antenna Kit (src/engine/last-item.test.ts: every goal met). */
const LAST_ITEM_SAFE: Record<string, string> = {
  "How a checkout takes a unit": "conditional",
  "After a failed payment": "durable",
  "Client retries carry an idempotency key": "yes",
};

/** Whether the saved progress already proves the activity (as the ledger will read it). */
async function evidenceSaved(page: Page, kind: string, ref: string): Promise<boolean> {
  const raw = await page.evaluate((key) => localStorage.getItem(key), PROGRESS_STORAGE_KEY);
  const progress = raw ? (JSON.parse(raw) as Progress) : noProgress();
  return hasEvidence(progress, kind as BountyKind, ref);
}

/** Complete a bounty's activity the way a learner would, and wait until it is saved. */
async function complete(page: Page, row: Pick<Assignment, "snapshot">) {
  await doActivity(page, row);
  const { kind, ref } = row.snapshot;
  await expect.poll(() => evidenceSaved(page, kind, ref)).toBe(true);
}

async function doActivity(page: Page, row: Pick<Assignment, "snapshot">) {
  const { kind, ref } = row.snapshot;
  if (kind === "quiz") {
    await page.goto(`${lessonUrl(ref)}/quiz`);
    await answerQuizCorrectly(page, getLearningModule(ref)!);
    await page.getByRole("button", { name: "Submit answers" }).click();
    await expect(page.getByText("Passed. Well done, explorer.")).toBeVisible();
  } else if (kind === "challenge") {
    // The simulated grader accepts any edited solution (src/runner/fake-runner.ts).
    await page.goto(`${lessonUrl(ref)}/challenge`);
    await replaceCode(page, "# solved for the release gate\n");
    await page.getByRole("button", { name: "Submit solution" }).click();
    await expect(page.getByRole("heading", { name: "Accepted: every test passed" })).toBeVisible();
  } else {
    if (ref !== "last-item") throw new Error(`no winning settings recorded for the ${ref} lab`);
    await page.goto(`${lessonUrl(ref)}/lab`);
    for (const [label, value] of Object.entries(LAST_ITEM_SAFE)) {
      await page.getByLabel(label, { exact: true }).selectOption(value);
    }
    // Changed settings stay pending until the run restarts with them.
    await page.getByRole("button", { name: "Restart with these settings" }).click();
    await page.getByRole("button", { name: "Skip to end" }).click();
    await expect(page.getByText(/· Finished$/)).toBeVisible();
    await expect(page.getByRole("region", { name: "Goals" })).not.toContainText("Not met");
  }
}

async function openBoard(page: Page, when: Date) {
  await page.clock.setFixedTime(when);
  await page.goto("/bounties");
  await expect(todayCard(page)).toBeVisible();
}

test.describe("daily selection, completion and history", () => {
  test("a week of visits: claim, same bounty all day, gaps, expiry and a late claim", async ({ page }) => {
    const learnerSeed = seedWhere("2027-03-08", (id) => id.startsWith("bounty.quiz."));
    await seed(page, createLedger(learnerSeed));

    // Day 1 (Mon): assigned, completed, claimed.
    await page.clock.setFixedTime(at("2027-03-08"));
    await page.goto("/");
    await page.getByRole("link", { name: "See today's bounty" }).click();
    const title1 = await todayCard(page).getByRole("heading", { level: 3 }).textContent();
    await expect(todayCard(page).getByText("Open", { exact: true })).toBeVisible();

    // Reload later the same day: the same bounty.
    await openBoard(page, at("2027-03-08", "16:00"));
    await expect(todayCard(page).getByRole("heading", { level: 3 })).toHaveText(title1!);

    await page.clock.setFixedTime(at("2027-03-08", "16:30"));
    await complete(page, (await readLedger(page)).assignments[0]);
    await page.goto("/bounties");
    await expect(todayCard(page).getByText(/^Claimed: you earned/)).toBeVisible();
    await expect(page.getByRole("region", { name: "Your rank: Greenhorn" })).toContainText(
      "1 of 3 Greenhorn bounties claimed toward Deputy"
    );

    // Day 2 (Tue): a new bounty, left undone.
    await openBoard(page, at("2027-03-09"));
    let ledger = await readLedger(page);
    expect(ledger.assignments.map((row) => row.localDate)).toEqual(["2027-03-08", "2027-03-09"]);
    expect(ledger.assignments[1].snapshot.title).not.toBe(title1);

    // Day 5 (Fri): day 2 has expired, days 3 and 4 have no rows, day 5 is new.
    await openBoard(page, at("2027-03-12"));
    ledger = await readLedger(page);
    expect(ledger.assignments.map((row) => [row.localDate, row.status])).toEqual([
      ["2027-03-08", "claimed"],
      ["2027-03-09", "expired"],
      ["2027-03-12", "assigned"],
    ]);
    await expect(history(page).getByRole("listitem")).toHaveCount(3);
    const day2 = history(page).getByRole("listitem").filter({ hasText: "Tue, Mar 9" });
    await expect(day2).toContainText("Expired");
    await expect(day2).toContainText("Can still be claimed until March 16, 2027.");

    // Completing day 2's activity on day 5 claims it late.
    await page.clock.setFixedTime(at("2027-03-12", "10:00"));
    await complete(page, ledger.assignments[1]);
    await openBoard(page, at("2027-03-12", "10:30"));
    await expect(day2).toContainText("Claimed late");
    expect((await readLedger(page)).assignments[1].status).toBe("claimed-late");
    await expect(history(page)).toContainText(
      `Points recorded for claimed bounties: ${REWARD_POINTS.greenhorn * 2}`
    );

    // The device clock moved back to day 3: nothing is created or rewritten.
    const before = await readLedger(page);
    await openBoard(page, at("2027-03-10"));
    await expect(page.getByText(/earlier than your latest bounty/)).toBeVisible();
    await expect(todayCard(page).getByRole("heading", { level: 3 })).toHaveText(before.assignments[2].snapshot.title);
    expect(await readLedger(page)).toEqual(before);
  });

  test("a time-zone change keeps today's assignment", async ({ page, browser }, testInfo) => {
    // 23:30 in New York on Mar 10 is 20:30 in Los Angeles: the same date.
    const instant = at("2027-03-10", "23:30");
    await openBoard(page, instant);
    const title = await todayCard(page).getByRole("heading", { level: 3 }).textContent();

    const storageState = await page.context().storageState();
    const traveller = await browser.newContext({
      storageState,
      timezoneId: "America/Los_Angeles",
      baseURL: testInfo.project.use.baseURL,
    });
    const elsewhere = await traveller.newPage();
    await openBoard(elsewhere, instant);
    await expect(todayCard(elsewhere).getByRole("heading", { level: 3 })).toHaveText(title!);
    const ledger = await readLedger(elsewhere);
    expect(ledger.assignments).toHaveLength(1);
    expect(ledger.assignments[0]).toMatchObject({ localDate: "2027-03-10", timeZone: "America/New_York" });
    await traveller.close();
  });

  test("two tabs opening the board on the same day share one assignment", async ({ page, context }) => {
    await context.clock.setFixedTime(at("2027-03-10"));
    const other = await context.newPage();
    await Promise.all([page.goto("/bounties"), other.goto("/bounties")]);
    await expect(todayCard(page)).toBeVisible();
    await expect(todayCard(other)).toBeVisible();

    const ledger = await readLedger(page);
    expect(ledger.assignments).toHaveLength(1);
    const title = ledger.assignments[0].snapshot.title;
    await expect(todayCard(page).getByRole("heading", { level: 3 })).toHaveText(title);
    await expect(todayCard(other).getByRole("heading", { level: 3 })).toHaveText(title);
  });
});

test.describe("completion for each activity kind", () => {
  test("a quiz bounty", async ({ page }) => {
    await seed(page, createLedger(seedWhere("2027-03-10", (id) => id.startsWith("bounty.quiz."))));
    await openBoard(page, at("2027-03-10"));
    await page.clock.setFixedTime(at("2027-03-10", "10:00"));
    await todayCard(page).getByRole("link", { name: "Take the quiz" }).click();
    const row = (await readLedger(page)).assignments[0];
    await complete(page, row);
    await page.goto("/bounties");
    await expect(todayCard(page).getByText(/^Claimed: you earned/)).toBeVisible();
  });

  test("a coding challenge bounty", async ({ page }) => {
    await seed(page, createLedger(seedWhere("2027-03-10", (id) => id.startsWith("bounty.challenge."))));
    await openBoard(page, at("2027-03-10"));
    await page.clock.setFixedTime(at("2027-03-10", "10:00"));
    await todayCard(page).getByRole("link", { name: "Open the challenge" }).click();
    await complete(page, (await readLedger(page)).assignments[0]);
    await page.goto("/bounties");
    await expect(todayCard(page).getByText(/^Claimed: you earned/)).toBeVisible();
  });

  test("a lab bounty", async ({ page }) => {
    const progress = allLessonsDone();
    const marshal: ClaimsByRank = { greenhorn: 3, deputy: 3, marshal: 0 };
    const learnerSeed = seedWhere("2027-03-10", (id) => id === "bounty.lab.last-item", progress, marshal);
    const ledger = createLedger(learnerSeed);
    ledger.archived.greenhorn.claimed = 3;
    ledger.archived.deputy.claimed = 3;
    await seed(page, ledger, progress);

    await openBoard(page, at("2027-03-10"));
    await expect(page.getByRole("heading", { name: "Your rank: Marshal" })).toBeVisible();
    await page.clock.setFixedTime(at("2027-03-10", "10:00"));
    await todayCard(page).getByRole("link", { name: "Run the lab" }).click();
    await complete(page, (await readLedger(page)).assignments[0]);
    await page.goto("/bounties");
    await expect(todayCard(page).getByText(/^Claimed: you earned/)).toBeVisible();
  });
});

test("three Greenhorn claims make a Deputy, and the next pick is Deputy work", async ({ page }) => {
  await seed(page, createLedger(4242), allLessonsDone());
  const days = ["2027-03-08", "2027-03-09", "2027-03-10"];
  for (const [index, date] of days.entries()) {
    await openBoard(page, at(date));
    const row = (await readLedger(page)).assignments[index];
    expect(row.snapshot.rank).toBe("greenhorn");
    await page.clock.setFixedTime(at(date, "10:00"));
    await complete(page, row);
    await page.goto("/bounties");
    await expect(todayCard(page).getByText(/^Claimed: you earned/)).toBeVisible();
  }
  await expect(todayCard(page).getByText("You're now a Deputy.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your rank: Deputy" })).toBeVisible();

  await openBoard(page, at("2027-03-11"));
  await expect(todayCard(page)).toContainText("Deputy bounty");
  expect((await readLedger(page)).assignments[3].snapshot.rank).toBe("deputy");
});

test("a Deputy with nothing open at Deputy is told which lesson opens Deputy work", async ({ page }) => {
  const ledger = createLedger(55);
  ledger.archived.greenhorn.claimed = 3;
  await seed(page, ledger);
  await openBoard(page, at("2027-03-10"));
  await expect(page.getByRole("heading", { name: "Your rank: Deputy" })).toBeVisible();
  await expect(todayCard(page)).toContainText("No Deputy bounty is available to you today, so this one is from an earlier rank.");

  const link = todayCard(page).getByRole("link", { name: /^Go to “/ });
  await link.click();
  await page.getByRole("button", { name: "Mark lesson complete" }).click();
  await expect(page.getByRole("button", { name: "Lesson completed" })).toBeDisabled();

  // Today's bounty stays as assigned; the next day's pick can be Deputy work.
  await openBoard(page, at("2027-03-11"));
  await expect(todayCard(page)).toContainText("Deputy bounty");
});

test.describe("accessibility and reflow in every board state", () => {
  async function check(page: Page) {
    await expectNoAxeViolations(page);
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 640 });
    await expectNoHorizontalScroll(page);
    await page.setViewportSize(size);
  }

  test("assigned, with the reason and the reset confirmation open", async ({ page }) => {
    await openBoard(page, at("2027-03-10"));
    await page.getByText("Why this bounty?").click();
    await page.getByRole("button", { name: "Reset bounty history…" }).click();
    await check(page);
  });

  test("claimed", async ({ page }) => {
    await seed(page, createLedger(seedWhere("2027-03-10", (id) => id.startsWith("bounty.quiz."))));
    await openBoard(page, at("2027-03-10"));
    await page.clock.setFixedTime(at("2027-03-10", "10:00"));
    await complete(page, (await readLedger(page)).assignments[0]);
    await openBoard(page, at("2027-03-10", "10:30"));
    await expect(todayCard(page).getByText(/^Claimed: you earned/)).toBeVisible();
    await check(page);
  });

  test("no bounty available", async ({ page }) => {
    // Every bounty open to a new learner was offered in the last two weeks.
    const open = bounties.filter((bounty) => bounty.active && bounty.rank === "greenhorn" && bounty.requires.length === 0);
    expect(open.length).toBeLessThanOrEqual(14);
    const ledger = createLedger(7);
    ledger.assignments = open.map((bounty, index) => {
      const localDate = new Date(Date.UTC(2027, 2, 9 - index)).toISOString().slice(0, 10);
      return {
        localDate,
        timeZone: "America/New_York",
        catalogVersion: BOUNTY_CATALOG_VERSION,
        assignedAt: `${localDate}T14:00:00.000Z`,
        snapshot: {
          title: bounty.reward.title,
          kind: bounty.kind,
          ref: bounty.ref,
          rank: bounty.rank,
          reward: { title: bounty.reward.title, points: REWARD_POINTS[bounty.rank] },
        },
        status: "expired" as const,
      };
    }).reverse();
    await seed(page, ledger);

    await openBoard(page, at("2027-03-10"));
    await expect(todayCard(page)).toContainText("There's no bounty for you today.");
    await expect(todayCard(page)).toContainText("Greenhorn bounties open as you finish the lessons they build on.");
    await expect(todayCard(page).getByRole("link", { name: /^Go to “/ })).toBeVisible();
    await check(page);
  });

  test("empty history view", async ({ page }) => {
    await openBoard(page, at("2027-03-10"));
    await history(page).getByRole("button", { name: "Claimed" }).click();
    await expect(history(page)).toContainText("No bounties match this filter.");
    await check(page);
  });
});

test.describe("keyboard and target size", () => {
  test("the whole flow works from the keyboard, with visible focus", async ({ page }) => {
    await openBoard(page, at("2027-03-10"));

    const focusVisible = () =>
      page.evaluate(() => {
        const element = document.activeElement as HTMLElement;
        const style = getComputedStyle(element);
        return element.matches(":focus-visible") && style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
      });

    // From the top of the page, the skip link leads into the board, and Tab
    // reaches the primary action straight after the breadcrumb.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Trail" })).toBeFocused();
    expect(await focusVisible()).toBe(true);
    await page.keyboard.press("Tab");
    await expect(todayCard(page).getByRole("link", { name: /Take the quiz|Open the challenge|Run the lab/ })).toBeFocused();
    expect(await focusVisible()).toBe(true);

    await page.keyboard.press("Tab");
    await expect(page.getByText("Why this bounty?")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText(/isn't offered again within two weeks/)).toBeVisible();

    await history(page).getByRole("button", { name: "Expired" }).focus();
    await page.keyboard.press("Enter");
    await expect(history(page).getByRole("button", { name: "Expired" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Reset bounty history…" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Reset bounty history?" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Reset history" })).toBeFocused();
    expect(await focusVisible()).toBe(true);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Reset bounty history…" })).toBeFocused();
    expect((await readLedger(page)).assignments).toHaveLength(1);
  });

  test("every control on the board and the trail's links are at least 44 px", async ({ page }) => {
    // Two days of history, so the history links are on the page.
    await openBoard(page, at("2027-03-09"));
    await openBoard(page, at("2027-03-10"));
    await page.getByText("Why this bounty?").click();

    const small = async () =>
      page.locator("main").locator("a, button, summary").evaluateAll((elements) =>
        elements
          .map((element) => {
            const box = element.getBoundingClientRect();
            return { text: (element.textContent ?? "").trim().slice(0, 40), width: box.width, height: box.height };
          })
          .filter((box) => box.width > 0 && (box.width < 44 || box.height < 44))
      );

    expect(await small()).toEqual([]);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // The site header's links are checked by site-header.spec.ts.
    const trail = await page
      .locator("main header a, section[aria-labelledby='bounty-teaser-heading'] a")
      .evaluateAll((elements) =>
        elements
          .map((element) => ({ text: element.textContent, height: element.getBoundingClientRect().height }))
          .filter((box) => box.height < 44)
      );
    expect(trail).toEqual([]);
  });
});
