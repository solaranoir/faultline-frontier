import { readFileSync } from "node:fs";

import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { editor, expectNoAxeViolations, expectNoHorizontalScroll, replaceCode } from "./helpers";

/**
 * Phase 6 release gate (#181): "Multi-stage project passes automated
 * verification." The whole Land Office Rush against the simulated grader, and
 * every workspace state through axe and 320px reflow. The real runner's side
 * (references pass, starters and buggy variants fail as designed, under runc
 * and runsc) is services/runner/tests/test_expedition_gate.py in CI.
 */
const url = "/expeditions/land-office";
const RUNNER = "http://runner.test";
const manifests = JSON.parse(readFileSync("src/content/expeditions/generated/expeditions.json", "utf8")) as Record<string, { version: number }>;
const VERSION = manifests["expedition-land-office"].version;

const verify = (page: Page, stage: number) => page.getByRole("button", { name: `Verify stage ${stage}` }).click();
const stages = (page: Page) => page.getByRole("navigation", { name: "Stages" });

async function open(page: Page) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1, name: "The Land Office Rush" })).toBeVisible();
  await editor(page);
}

async function openStage(page: Page, name: RegExp) {
  await stages(page).getByRole("button", { name }).click();
  await editor(page);
}

async function expectPassed(page: Page, stage: number) {
  await expect(page.getByRole("heading", { name: new RegExp(`^Stage ${stage} passed`) })).toBeVisible();
}

test.describe("Phase 6 gate: the whole expedition", () => {
  test("every stage, a regression, a reset and a reload, to the Marshal's Log", async ({ page }) => {
    await open(page);

    // Stage 1: the starters fail; working code passes.
    await verify(page, 1);
    await expect(page.getByRole("heading", { name: "Not yet: some tests failed" })).toBeVisible();
    await replaceCode(page, "from pydantic import BaseModel\n\nclass Filing(BaseModel):\n    prospector: str\n");
    await verify(page, 1);
    await expectPassed(page, 1);

    // Stage 2, then a reload mid-stage keeps the draft.
    await openStage(page, /Stage 2: Keep the ledger/);
    await replaceCode(page, "# my ledger\n");
    // The editor saves as it changes; reload once the draft has reached storage.
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("faultline-frontier:expedition:v1:expedition-land-office") ?? ""))
      .toContain("# my ledger");
    await page.reload();
    await expect(await editor(page)).toContainText("# my ledger");
    await verify(page, 2);
    await expectPassed(page, 2);

    // Stage 3: breaking earlier work is called out as a regression.
    await openStage(page, /Stage 3: The rush/);
    await replaceCode(page, "# fake-verdict: rejected\n");
    await verify(page, 3);
    const broke = page.getByRole("note").filter({ hasText: "Earlier work broke" });
    await expect(broke).toContainText("Stage 1, Open the office");
    await expect(broke).toContainText("that passed before.");

    // Reset the stage: its files go back to how they were when it was opened.
    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "Reset this stage" }).click();
    await expect(await editor(page)).not.toContainText("fake-verdict");
    await replaceCode(page, "# my rush\n");
    await verify(page, 3);
    await expectPassed(page, 3);

    // Stage 4 finishes the expedition.
    await openStage(page, /Stage 4: After the fire/);
    await replaceCode(page, "# my recovery\n");
    await verify(page, 4);
    await expectPassed(page, 4);
    for (const n of [1, 2, 3, 4]) await expect(stages(page).getByRole("button", { name: new RegExp(`Stage ${n}:`) })).toContainText("Passed");

    // It shows on the trail and in the Marshal's Log, after a reload.
    await page.goto("/");
    await page.reload();
    await expect(page.getByRole("region", { name: "Frontier Expeditions" })).toContainText("All 4 stages passed");
    await page.goto("/log");
    const attempts = page.getByRole("region", { name: "Attempts", exact: true });
    await attempts.getByRole("button", { name: "Expeditions" }).click();
    await expect(attempts.getByRole("status")).toHaveText("6 attempts");
    await expect(attempts).toContainText("Stage 4 passed");
    await expect(attempts).toContainText("Stage 3 not passed yet");
  });
});

/** Points the app at a grader that this test answers for. */
async function withGrader(context: BrowserContext, answer: "hold" | "down") {
  await context.route("**/runtime-config.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: `window.__FAULTLINE_CONFIG__ = {"runner": "http", "runnerUrl": "${RUNNER}"};` })
  );
  await context.route(`${RUNNER}/**`, async (route) => {
    if (answer === "down") return route.abort("connectionrefused");
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET, POST" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const sent = route.request().postDataJSON() as { stageId?: string } | null;
    const run = {
      runId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      expeditionId: "expedition-land-office",
      stageId: sent?.stageId ?? "stage-1-office",
      expeditionVersion: VERSION,
      createdAt: new Date().toISOString(),
      status: "running",
    };
    return route.fulfill({ status: route.request().method() === "POST" ? 202 : 200, headers: cors, contentType: "application/json", body: JSON.stringify(run) });
  });
}

type State = { name: string; reach: (page: Page) => Promise<void>; grader?: "hold" | "down" };

const STATES: State[] = [
  { name: "fresh", reach: async () => {} },
  {
    name: "running",
    grader: "hold",
    reach: async (page) => {
      await verify(page, 1).catch(() => {});
      await expect(page.getByRole("status").filter({ hasText: /Running tests|Queued/ })).toBeVisible();
    },
  },
  {
    name: "failing",
    reach: async (page) => {
      await verify(page, 1);
      await expect(page.getByRole("heading", { name: "Not yet: some tests failed" })).toBeVisible();
    },
  },
  {
    name: "regression",
    reach: async (page) => {
      await replaceCode(page, "class Filing: ...\n");
      await verify(page, 1);
      await expectPassed(page, 1);
      await openStage(page, /Stage 2: Keep the ledger/);
      await replaceCode(page, "# fake-verdict: rejected\n");
      await verify(page, 2);
      await expect(page.getByRole("note").filter({ hasText: "Earlier work broke" })).toBeVisible();
    },
  },
  {
    name: "passed",
    reach: async (page) => {
      await replaceCode(page, "class Filing: ...\n");
      await verify(page, 1);
      await expectPassed(page, 1);
      await page.getByText("How the reference solves stage 1").click();
    },
  },
  {
    name: "runner unavailable",
    grader: "down",
    reach: async (page) => {
      await verify(page, 1);
      await expect(page.getByRole("alert").filter({ hasText: "Couldn't reach the grader" })).toBeVisible();
    },
  },
];

for (const viewport of [null, { width: 320, height: 640 }]) {
  test.describe(`Phase 6 gate: workspace states${viewport ? " at 320px" : ""}`, () => {
    if (viewport) test.use({ viewport });
    for (const state of STATES) {
      test(`${state.name}: passes axe${viewport ? " and reflows" : ""}`, async ({ page, context }, info) => {
        if (state.grader) await withGrader(context, state.grader);
        await open(page);
        await state.reach(page);
        await expectNoAxeViolations(page);
        if (viewport) await expectNoHorizontalScroll(page);
        // For the gate report: QA_SCREENSHOTS=1 npx playwright test e2e/expedition-gate.spec.ts
        if (process.env.QA_SCREENSHOTS && !viewport) {
          const name = state.name.replace(/\s+/g, "-");
          await page.screenshot({ path: `docs/qa/phase-6/workspace-${name}-${info.project.name}.jpg`, fullPage: true, type: "jpeg", quality: 70, scale: "css" });
        }
      });
    }
  });
}

