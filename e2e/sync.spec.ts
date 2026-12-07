import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { learningPath } from "../src/content/registry";
import { PROGRESS_STORAGE_KEY } from "../src/progress/progress-storage";
import { FakeLog } from "../src/sync/testing/fake-log";
import { answerQuizCorrectly, expectNoAxeViolations, expectNoHorizontalScroll, lessonUrl } from "./helpers";

/**
 * Sync across devices (#170) with two browser contexts as two devices. The
 * learner log is an in-memory fake with the server's rules; the real service
 * has its own tests (services/log).
 */

const LOG = "http://log.test";
const module = learningPath.find((m) => m.lesson.slug === "stale-marshal")!;

async function asDevice(context: BrowserContext, log: FakeLog, network: { up: boolean }) {
  await context.route("**/runtime-config.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: `window.__FAULTLINE_CONFIG__ = {"logUrl": "${LOG}"};` })
  );
  await context.route(`${LOG}/**`, async (route) => {
    if (!network.up) return route.abort("internetdisconnected");
    const request = route.request();
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const url = new URL(request.url());
    const answer = log.handle(request.method(), url.pathname + url.search, await request.headerValue("authorization"), request.postData());
    return route.fulfill({ status: answer.status, headers: cors, contentType: "application/json", body: answer.json === undefined ? "" : JSON.stringify(answer.json) });
  });
  return context.newPage();
}

const panel = (page: Page) => page.getByRole("region", { name: "Sync across devices" });

const savedQuizzes = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? '{"lessons":{}}').lessons["stale-marshal"]?.quizAttempts.length ?? 0,
    PROGRESS_STORAGE_KEY
  );

async function takeQuiz(page: Page) {
  await page.goto(`${lessonUrl("stale-marshal")}/quiz`);
  const before = await savedQuizzes(page);
  await answerQuizCorrectly(page, module);
  await page.getByRole("button", { name: "Submit answers" }).click();
  await expect.poll(() => savedQuizzes(page)).toBe(before + 1);
}

test("attempts made offline reach a second device once both sync", async ({ browser }) => {
  const log = new FakeLog();
  const network = { up: true };
  const a = await asDevice(await browser.newContext(), log, network);

  await a.goto("/log");
  await expectNoAxeViolations(a);
  await panel(a).getByRole("button", { name: "Turn on sync" }).click();
  const code = (await panel(a).getByLabel(/^Recovery code:/).textContent())!;
  await expectNoAxeViolations(a);
  await panel(a).getByLabel(/type the last group/).fill(code.split("-").at(-1)!);
  await panel(a).getByRole("button", { name: "I've saved it: turn on sync" }).click();
  await expect(panel(a).getByRole("status")).toHaveText("Synced just now.");
  await expectNoAxeViolations(a);

  // Offline: learning carries on, and the log says so plainly.
  network.up = false;
  await takeQuiz(a);
  await a.goto("/log");
  await expect(panel(a).getByRole("status")).toContainText("Offline. Your progress is saved in this browser");
  await expect(a.getByRole("region", { name: "Attempts", exact: true }).getByRole("status")).toHaveText("1 attempt");

  // Back online: the retry pushes it.
  network.up = true;
  await panel(a).getByRole("button", { name: "Try again" }).click();
  await expect(panel(a).getByRole("status")).toHaveText("Synced just now.");

  // A second device restores from the code and sees the attempt.
  const b = await asDevice(await browser.newContext(), log, network);
  await b.goto("/log");
  await panel(b).getByRole("button", { name: "Use a code from another device" }).click();
  await panel(b).getByLabel("Recovery code").fill(code.toLowerCase());
  await panel(b).getByRole("button", { name: "Restore my history" }).click();
  await expect(panel(b).getByRole("status")).toHaveText("Synced just now.");
  const attempts = b.getByRole("region", { name: "Attempts", exact: true });
  await expect(attempts.getByRole("status")).toHaveText("1 attempt");
  await expect(attempts).toContainText("Quiz · The Stale Marshal");

  // And B's own work flows back to A.
  await takeQuiz(b);
  await b.goto("/log");
  await expect(panel(b).getByRole("status")).toHaveText("Synced just now.");
  await a.reload();
  await expect(a.getByRole("region", { name: "Attempts", exact: true }).getByRole("status")).toHaveText("2 attempts");

  await b.setViewportSize({ width: 320, height: 800 });
  await expectNoHorizontalScroll(b);
});

test("two tabs on one device share the sync and the history", async ({ browser }) => {
  const log = new FakeLog();
  const context = await browser.newContext();
  const first = await asDevice(context, log, { up: true });
  await first.goto("/log");
  await panel(first).getByRole("button", { name: "Turn on sync" }).click();
  const code = (await panel(first).getByLabel(/^Recovery code:/).textContent())!;
  await panel(first).getByLabel(/type the last group/).fill(code.split("-").at(-1)!);
  await panel(first).getByRole("button", { name: "I've saved it: turn on sync" }).click();
  await expect(panel(first).getByRole("status")).toHaveText("Synced just now.");

  const second = await context.newPage();
  await second.goto("/log");
  await expect(panel(second).getByRole("status")).toContainText("Synced");
  await takeQuiz(second);
  // The first tab picks up the other tab's attempt without a reload.
  await expect(first.getByRole("region", { name: "Attempts", exact: true }).getByRole("status")).toHaveText("1 attempt");
  await expect.poll(() => log.learners.size).toBe(1);
  await expect.poll(() => [...log.learners.keys()].flatMap((id) => log.stored(id)).filter((r) => r.kind === "quiz-attempt").length).toBe(1);
});
