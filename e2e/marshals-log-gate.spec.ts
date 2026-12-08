import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { conceptMap } from "../src/content/concept-map";
import { concepts } from "../src/content/concepts";
import { labsByLesson } from "../src/content/labs";
import { getLearningModule } from "../src/content/registry";
import type { Progress } from "../src/progress/progress-schema";
import { PROGRESS_STORAGE_KEY } from "../src/progress/progress-storage";
import { heavyYear } from "../src/progress/testing/heavy-year";
import { SYNC_STORAGE_KEY } from "../src/sync/sync-state";
import { answerQuizCorrectly, expectNoAxeViolations, expectNoHorizontalScroll, lessonUrl, replaceCode } from "./helpers";

/**
 * Phase 5 release gate (#172): "Attempts and mastery survive sessions."
 * Sync across devices has its own e2e (sync.spec.ts).
 */

const SLUG = "last-item";
const module = getLearningModule(SLUG)!;
const abaQuestion = module.quiz!.questions.find((q) => q.id === "aba")!;
if (abaQuestion.type !== "single-choice") throw new Error("aba is single choice");
const aba = abaQuestion;
const abaIndex = module.quiz!.questions.indexOf(aba);
const abaWrong = aba.options.find((o) => o.id !== aba.correctAnswer)!;

/** The safe settings for The Last Antenna Kit (every goal met; see bounty-board.spec.ts). */
const LAB_SAFE: Record<string, string> = {
  "How a checkout takes a unit": "conditional",
  "After a failed payment": "durable",
  "Client retries carry an idempotency key": "yes",
};

const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const day = (hour: number) => new Date(Date.UTC(2027, 2, 10, 9 + hour));

const saved = (page: Page, list: "quizAttempts" | "challengeAttempts" | "labRuns") =>
  page.evaluate(
    ([key, slug, field]) => JSON.parse(localStorage.getItem(key) ?? '{"lessons":{}}').lessons[slug]?.[field]?.length ?? 0,
    [PROGRESS_STORAGE_KEY, SLUG, list] as const
  );

async function takeQuiz(page: Page, missAba: boolean) {
  await page.goto(`${lessonUrl(SLUG)}/quiz`);
  const before = await saved(page, "quizAttempts");
  await answerQuizCorrectly(page, module);
  if (missAba) {
    await page.getByRole("group", { name: `${abaIndex + 1}. ${aba.prompt}` }).getByLabel(abaWrong.text, { exact: true }).check();
  }
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect.poll(() => saved(page, "quizAttempts")).toBe(before + 1);
}

async function submitChallenge(page: Page, solve: boolean) {
  await page.goto(`${lessonUrl(SLUG)}/challenge`);
  const before = await saved(page, "challengeAttempts");
  // The simulated grader rejects the unchanged starter and accepts any edit (src/runner/fake-runner.ts).
  if (solve) await replaceCode(page, "# solved for the release gate\n");
  await page.getByRole("button", { name: "Submit solution" }).click();
  await expect.poll(() => saved(page, "challengeAttempts")).toBe(before + 1);
}

async function runLab(page: Page, safe: boolean) {
  await page.goto(`${lessonUrl(SLUG)}/lab`);
  const before = await saved(page, "labRuns");
  if (safe) {
    for (const [label, value] of Object.entries(LAB_SAFE)) await page.getByLabel(label, { exact: true }).selectOption(value);
    await page.getByRole("button", { name: "Restart with these settings" }).click();
  }
  await page.getByRole("button", { name: "Skip to end" }).click();
  await expect(page.getByText(/· Finished$/)).toBeVisible();
  await expect.poll(() => saved(page, "labRuns")).toBe(before + 1);
}

async function openLog(page: Page) {
  await page.goto("/log");
  await expect(page.getByRole("heading", { level: 1, name: "Marshal's Log" })).toBeVisible();
}

const conceptRow = (page: Page, title: string) => region(page, "Concepts").getByRole("listitem").filter({ hasText: title });

async function expectFirstRound(page: Page) {
  await expect(region(page, "Attempts").getByRole("status")).toHaveText("3 attempts");
  const mistakes = region(page, "Mistakes to practise");
  await expect(mistakes).toContainText(aba.prompt.slice(0, 40));
  await expect(mistakes).toContainText("Out of stock");
  await expect(mistakes).toContainText("A hidden test");
  await expect(mistakes.getByRole("listitem").filter({ hasText: "Lab ·" }).first()).toBeVisible();
  await expect(region(page, "Recommended practice").getByRole("listitem").first()).toContainText("haven't got it right since");
  // Mastery explains itself: every concept that has results says why it is where it is.
  const race = conceptRow(page, "Contention and race analysis");
  await expect(race).not.toContainText("Demonstrated");
  await expect(race).not.toContainText("No results yet.");
}

test("mistakes in a quiz, a challenge and a lab are logged, survive sessions, and resolve when fixed", async ({ browser }) => {
  let context: BrowserContext = await browser.newContext();
  let page = await context.newPage();
  await page.clock.setFixedTime(day(0));
  await takeQuiz(page, true);
  await page.clock.setFixedTime(day(1));
  await submitChallenge(page, false);
  await page.clock.setFixedTime(day(2));
  await runLab(page, false);

  await openLog(page);
  await expectFirstRound(page);

  // A reload, then a closed and reopened browser: everything is still there.
  await page.reload();
  await expectFirstRound(page);
  const state = await context.storageState();
  await context.close();
  context = await browser.newContext({ storageState: state });
  page = await context.newPage();
  await page.clock.setFixedTime(day(3));
  await openLog(page);
  await expectFirstRound(page);

  // Fix each mistake.
  await page.clock.setFixedTime(day(4));
  await takeQuiz(page, false);
  await page.clock.setFixedTime(day(5));
  await submitChallenge(page, true);
  await page.clock.setFixedTime(day(6));
  await runLab(page, true);

  await openLog(page);
  await expect(region(page, "Attempts").getByRole("status")).toHaveText("6 attempts");
  await expect(region(page, "Mistakes to practise")).toContainText("Everything you've missed so far has been put right.");
  await expect(conceptRow(page, "Contention and race analysis")).toContainText("Demonstrated");
  await expect(conceptRow(page, "Contention and race analysis")).toContainText("Shown in");
  await context.close();
});

test("a save from before attempt detail loads unchanged and counts as outcome only", async ({ page }) => {
  const v1: Progress = {
    version: 1,
    lessons: {
      [SLUG]: {
        lessonCompletedAt: "2026-11-01T10:00:00.000Z",
        quizAttempts: [{ score: 50, passed: false, completedAt: "2026-11-01T10:05:00.000Z" }],
        challengeAttempts: [{ score: 0, passed: false, verdict: "rejected", completedAt: "2026-11-01T10:10:00.000Z" }],
      },
    },
  };
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(key, value);
      sessionStorage.setItem("seeded", "1");
    }
  }, [PROGRESS_STORAGE_KEY, JSON.stringify(v1)] as const);
  await openLog(page);
  await expect(region(page, "Attempts").getByRole("status")).toHaveText("2 attempts");
  await expect(region(page, "Attempts")).toContainText("Not passed, 50%");
  await expect(region(page, "Mistakes to practise")).toContainText("No mistakes logged.");
  await expect(region(page, "Concepts").getByText("Not started", { exact: true })).toHaveCount(24);
  await page.reload();
  const after = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), PROGRESS_STORAGE_KEY);
  expect(after.lessons[SLUG].quizAttempts).toEqual(v1.lessons[SLUG].quizAttempts);
  expect(after.lessons[SLUG].challengeAttempts).toEqual(v1.lessons[SLUG].challengeAttempts);
  expect(after.lessons[SLUG].lessonCompletedAt).toBe(v1.lessons[SLUG].lessonCompletedAt);
});

/** Every quiz answered correctly, every test passed, every goal met: all that can be demonstrated is. */
function everythingShown(): Progress {
  const lessons: Progress["lessons"] = {};
  let minute = 0;
  // In the past: mastery ignores evidence from after "now".
  const at = () => new Date(Date.UTC(2026, 10, 1, 0, minute++)).toISOString();
  for (const [slug, items] of Object.entries(conceptMap)) {
    const lab = labsByLesson[slug];
    lessons[slug] = {
      lessonCompletedAt: at(),
      quizAttempts: Object.keys(items.quiz).length
        ? [{ id: crypto.randomUUID(), score: 100, passed: true, completedAt: at(), answers: Object.fromEntries(Object.keys(items.quiz).map((q) => [q, { chosen: ["x"], correct: true }])) }]
        : [],
      challengeAttempts: Object.keys(items.tests).length
        ? [{ id: crypto.randomUUID(), score: 100, passed: true, verdict: "accepted", completedAt: at(), tests: Object.fromEntries(Object.keys(items.tests).map((t) => [t, "passed" as const])) }]
        : [],
      ...(lab
        ? {
            labRuns: [
              {
                id: crypto.randomUUID(),
                labId: lab.id,
                model: { id: "m", version: 1 },
                seed: lab.seed,
                controls: {},
                status: "completed" as const,
                goals: Object.fromEntries(Object.keys(items.goals).map((g) => [g, "met" as const])),
                traceHash: "0123abcd",
                completedAt: at(),
              },
            ],
          }
        : {}),
    };
  }
  return { version: 1, lessons };
}

const inProgress = (): Progress => ({
  version: 1,
  lessons: {
    [SLUG]: {
      lessonCompletedAt: "2026-11-01T00:00:00.000Z",
      quizAttempts: [{ id: crypto.randomUUID(), score: 100, passed: true, completedAt: "2026-11-01T00:05:00.000Z", answers: { aba: { chosen: ["b"], correct: true } } }],
      challengeAttempts: [],
    },
  },
});

const withMistakes = (): Progress => ({
  version: 1,
  lessons: {
    [SLUG]: {
      quizAttempts: [{ id: crypto.randomUUID(), score: 0, passed: false, completedAt: "2026-11-01T00:05:00.000Z", answers: { aba: { chosen: ["a"], correct: false } } }],
      challengeAttempts: [{ id: crypto.randomUUID(), score: 25, passed: false, verdict: "rejected", completedAt: "2026-11-01T00:06:00.000Z", tests: { last_item_out_of_stock: "failed" } }],
    },
  },
});

const SYNC_ON = JSON.stringify({ version: 1, learnerId: "00000000-0000-4000-8000-000000000001", secret: "AAAAABBBBBCCCCCDDDDDEEEEEE", cursor: 0, pushed: [] });

const STATES: { name: string; progress: () => Progress | null; sync?: "offline" | "error"; expect: RegExp }[] = [
  { name: "empty", progress: () => null, expect: /Nothing logged yet/ },
  { name: "in-progress", progress: inProgress, expect: /Practising/ },
  { name: "with-mistakes", progress: withMistakes, expect: /haven't got it right since/ },
  { name: "all-demonstrated", progress: everythingShown, expect: /Demonstrated/ },
  { name: "sync-offline", progress: inProgress, sync: "offline", expect: /Offline\. Your progress is saved in this browser/ },
  { name: "sync-error", progress: inProgress, sync: "error", expect: /Couldn't sync just now/ },
];

test.describe("every dashboard state passes axe and reflows at 320 px", () => {
  for (const state of STATES) {
    test(state.name, async ({ page }, info) => {
      const progress = state.progress();
      await page.addInitScript(
        ([progressKey, value, syncKey, sync]) => {
          if (value) localStorage.setItem(progressKey, value);
          if (sync) localStorage.setItem(syncKey, sync);
        },
        [PROGRESS_STORAGE_KEY, progress ? JSON.stringify(progress) : "", SYNC_STORAGE_KEY, state.sync ? SYNC_ON : ""] as const
      );
      if (state.sync) {
        await page.route("**/runtime-config.js", (route) =>
          route.fulfill({ contentType: "text/javascript", body: 'window.__FAULTLINE_CONFIG__ = {"logUrl": "http://log.test"};' })
        );
        await page.route("http://log.test/**", (route) =>
          state.sync === "offline"
            ? route.abort("internetdisconnected")
            : route.fulfill({ status: 500, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type" }, body: "{}" })
        );
      }
      await openLog(page);
      await expect(page.getByRole("main")).toContainText(state.expect);
      if (state.name === "all-demonstrated") {
        // Every concept has practical work (#188), so all of them can be demonstrated.
        await expect(region(page, "Concepts").getByText("Demonstrated", { exact: true })).toHaveCount(concepts.length);
      }
      await expectNoAxeViolations(page);
      if (process.env.QA_SCREENSHOTS) {
        await page.screenshot({ path: `docs/qa/phase-5/log-${state.name}-${info.project.name}.jpg`, fullPage: true, type: "jpeg", quality: 70, scale: "css" });
      }
      await page.setViewportSize({ width: 320, height: 800 });
      await expectNoHorizontalScroll(page);
    });
  }
});

test("the dashboard renders a heavy year in under 100 ms (desktop)", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "measured on the desktop project, as ADR 0004 §8 sets it");
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [PROGRESS_STORAGE_KEY, JSON.stringify(heavyYear())] as const);
  const runs: number[] = [];
  for (let i = 0; i < 6; i++) {
    // The log's code is fetched once the app is idle; a learner reaches the link later than that.
    const prefetched = page.waitForResponse(/MarshalsLogPage-[\w-]+\.js$/);
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Marshal's Log" })).toBeVisible();
    await prefetched;
    runs.push(
      await page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const start = performance.now();
            const done = () => document.querySelector("h1")?.textContent === "Marshal's Log" && document.getElementById("attempts-heading");
            const observer = new MutationObserver(() => {
              if (done()) {
                observer.disconnect();
                resolve(performance.now() - start);
              }
            });
            observer.observe(document.body, { childList: true, subtree: true });
            (document.querySelector('nav[aria-label="Primary"] a[href="/log"]') as HTMLAnchorElement).click();
          })
      )
    );
  }
  const median = [...runs].sort((a, b) => a - b)[Math.floor(runs.length / 2)];
  info.annotations.push({ type: "measure", description: `dashboard render, heavy year: median ${median.toFixed(1)} ms of ${runs.length}` });
  console.log(`MEASURE dashboard render, heavy year: median ${median.toFixed(1)} ms of ${runs.length} (${runs.map((r) => r.toFixed(1)).join(", ")}; budget 100 ms)`);
  expect(median).toBeLessThan(100);
});
