import { expect, test, type Page } from "@playwright/test";

import { staleMarshalChallenge } from "../src/content/challenges/stale-marshal";
import { getLearningModule } from "../src/content/registry";
import { answerQuizCorrectly, completeSimulation, lessonUrl } from "./helpers";

const challengeUrl = `${lessonUrl("stale-marshal")}/challenge`;

async function editor(page: Page) {
  const editorRoot = page.locator(".monaco-editor").first();
  await expect(editorRoot).toBeVisible();
  return editorRoot;
}

/** Replace the editor contents via the keyboard, like a learner would. */
async function replaceCode(page: Page, code: string) {
  const root = await editor(page);
  await root.locator(".view-lines").click();
  // Monaco reads keystrokes from a hidden input; wait until it has focus.
  await expect(root.locator("textarea, .native-edit-context").first()).toBeFocused();
  // Monaco picks shortcuts from the user agent, and the emulated devices
  // (Windows desktop, Android) both use Ctrl, whatever the host OS.
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  // insertText avoids Monaco auto-indenting and auto-closing brackets.
  await page.keyboard.insertText(code);
}

test.describe("The Proving Grounds", () => {
  test("opens from the lesson and loads the starter code in Monaco", async ({ page }) => {
    await page.goto(lessonUrl("stale-marshal"));
    await page
      .getByRole("link", { name: /^Start The Proving Grounds: / })
      .click();

    await expect(
      page.getByRole("heading", { level: 1, name: staleMarshalChallenge.title })
    ).toBeVisible();
    await expect(await editor(page)).toContainText("class FencedStateStore");
    await expect(page.getByRole("note")).toContainText("Simulated grader");
  });

  test("unchanged starter code is rejected with per-test feedback", async ({ page }) => {
    await page.goto(challengeUrl);
    await editor(page);
    await page.getByRole("button", { name: "Submit solution" }).click();

    await expect(page.getByRole("status")).toContainText(/Queued|Running/);
    await expect(
      page.getByRole("heading", { name: "Not yet: some tests failed" })
    ).toBeVisible();
    await expect(page.getByRole("list", { name: "Test results" })).toContainText(
      "Hidden test"
    );
  });

  test("an edited solution is accepted and the draft survives reload", async ({ page }) => {
    await page.goto(challengeUrl);
    await replaceCode(page, "class FencedStateStore:\n    pass\n");
    await page.getByRole("button", { name: "Submit solution" }).click();

    await expect(
      page.getByRole("heading", { name: "Accepted: every test passed" })
    ).toBeVisible();

    await page.reload();
    const root = await editor(page);
    await expect(root).toContainText("pass");
    await expect(root).not.toContainText("def write");
  });

  test("timeouts are explained", async ({ page }) => {
    await page.goto(challengeUrl);
    await replaceCode(page, "# fake-verdict: timeout\nwhile True:\n    pass\n");
    await page.getByRole("button", { name: "Submit solution" }).click();

    await expect(page.getByRole("heading", { name: "Time limit exceeded" })).toBeVisible();
  });

  test("the whole trail from the lesson page, with the challenge counted in progress", async ({
    page,
  }) => {
    const module = getLearningModule("stale-marshal")!;
    await page.goto(lessonUrl("stale-marshal"));
    await page.getByRole("button", { name: "Mark lesson complete" }).click();

    const strip = page.getByRole("navigation", { name: "Lesson activities" });
    await strip.getByRole("link", { name: /The Failure Range/ }).click();
    await completeSimulation(page, module);

    await page.getByRole("link", { name: "Continue to Knowledge Check" }).click();
    await answerQuizCorrectly(page, module);
    await page.getByRole("button", { name: "Submit answers" }).click();

    await page.getByRole("link", { name: "Continue to The Proving Grounds" }).click();
    await replaceCode(page, "class FencedStateStore:\n    pass\n");
    await page.getByRole("button", { name: "Submit solution" }).click();
    await expect(
      page.getByRole("heading", { name: "Accepted: every test passed" })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /^Trail complete/ })).toBeVisible(); // stale-marshal is last

    await page.goto(lessonUrl("stale-marshal"));
    await page.reload();
    const log = page.getByRole("region", { name: "Lesson progress" });
    await expect(log.getByText("100%", { exact: true })).toBeVisible();
    await expect(log.getByText("Best challenge score: 100%")).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Lesson activities" })
        .getByRole("link", { name: /The Proving Grounds.*\(done\)/ })
    ).toBeVisible();

    await page.goto("/");
    await expect(page.getByText(/^1 of \d+ lessons fully cleared$/)).toBeVisible();
  });
});
