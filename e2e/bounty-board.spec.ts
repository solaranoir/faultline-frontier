import { expect, test } from "@playwright/test";

import { BOUNTY_CATALOG_VERSION, bounties } from "../src/content/bounties";
import { getLearningModule } from "../src/content/registry";
import { createLedger } from "../src/bounties/ledger-schema";
import { LEDGER_STORAGE_KEY } from "../src/bounties/ledger-storage";
import { NO_CLAIMS } from "../src/bounties/rank";
import { selectBounty } from "../src/bounties/scheduler";
import { EMPTY_PROGRESS } from "../src/progress/progress-schema";
import { answerQuizCorrectly } from "./helpers";

/**
 * Release gate for the Bounty Board (#139, ADR 0003 §4–§5): the same bounty
 * all day, and completing it claims it. The clock and time zone are fixed so
 * the day is known.
 */

const DATE = "2027-03-10";
test.use({ timezoneId: "America/New_York" });

/** A learner seed whose first pick on DATE is a quiz, so the test can complete it. */
function quizSeed(): { seed: number; ref: string } {
  for (let seed = 1; seed < 1000; seed++) {
    const selection = selectBounty({
      learnerSeed: seed,
      localDate: DATE,
      bounties,
      catalogVersion: BOUNTY_CATALOG_VERSION,
      history: [],
      claimsByRank: NO_CLAIMS,
      progress: { ...EMPTY_PROGRESS, lessons: {} },
    });
    if (selection.bounty?.kind === "quiz") return { seed, ref: selection.bounty.ref };
  }
  throw new Error("no seed picks a quiz");
}

test("the board shows one bounty all day, and completing it claims it", async ({ page }) => {
  const { seed, ref } = quizSeed();
  await page.clock.setFixedTime(new Date(`${DATE}T09:00:00-05:00`));
  await page.goto("/");
  await page.evaluate(
    ([key, ledger]) => localStorage.setItem(key, ledger),
    [LEDGER_STORAGE_KEY, JSON.stringify(createLedger(seed))] as const
  );

  await page.getByRole("link", { name: "Bounty Board" }).click();
  const card = page.getByRole("region", { name: "Today's bounty" });
  const title = await card.getByRole("heading", { level: 3 }).textContent();
  await expect(card.getByText("Open", { exact: true })).toBeVisible();

  // Opening the board again later the same day shows the same bounty.
  await page.clock.setFixedTime(new Date(`${DATE}T13:00:00-05:00`));
  await page.reload();
  await expect(card.getByRole("heading", { level: 3 })).toHaveText(title!);

  await card.getByRole("link", { name: "Take the quiz" }).click();
  await expect(page).toHaveURL(new RegExp(`/lessons/${ref}/quiz$`));
  await answerQuizCorrectly(page, getLearningModule(ref)!);
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect(page.getByText("Passed. Well done, explorer.")).toBeVisible();

  await page.goto("/bounties");
  await expect(card.getByRole("heading", { level: 3 })).toHaveText(title!);
  await expect(card.getByText(/^Claimed: you earned/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Your rank: Greenhorn" })).toContainText(
    "1 of 3 Greenhorn bounties claimed toward Deputy"
  );

  // The trail's teaser reflects the claimed day.
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Today's bounty" })).toContainText(`${title} (Claimed)`);
});

test("the whole flow works from the keyboard", async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${DATE}T09:00:00-05:00`));
  await page.goto("/bounties");

  await page.getByText("Why this bounty?").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/isn't offered again within two weeks/)).toBeVisible();

  await page.getByRole("button", { name: "Expired" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Expired" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Reset bounty history…" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Reset bounty history?" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Reset bounty history…" })).toBeFocused();
});
