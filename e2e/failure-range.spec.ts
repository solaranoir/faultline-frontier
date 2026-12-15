import { expect, test } from "@playwright/test";

import { labsByLesson } from "../src/content/labs";
import { overloadedOutpostLab } from "../src/content/labs/overloaded-outpost";
import { overloadedOutpostModel } from "../src/engine/models/overloaded-outpost";
import { SimulationRun } from "../src/engine/run";
import { lessonUrl } from "./helpers";

const labUrl = `${lessonUrl("overloaded-outpost")}/lab`;

test.describe("The Failure Range: interactive lab", () => {
  for (const lab of Object.values(labsByLesson)) {
    test(`${lab.title} opens from the lesson and judges its goals`, async ({
      page,
    }) => {
      await page.goto(lessonUrl(lab.lessonSlug));
      await page
        .getByRole("navigation", { name: "Lesson activities" })
        .getByRole("link", { name: /Fault Injection Lab/ })
        .click();
      await expect(
        page.getByRole("heading", { level: 1, name: lab.title }),
      ).toBeVisible();

      await page.getByRole("button", { name: "Skip to end" }).click();
      await expect(page.getByText(/· Finished$/)).toBeVisible();
      // Every lab's starting settings are designed to miss at least one goal.
      await expect(page.getByRole("region", { name: "Goals" })).toContainText(
        "Not met",
      );
    });
  }

  test("a finished run is saved and survives a reload, without completing the lesson", async ({
    page,
  }) => {
    await page.goto(labUrl);
    await page.getByRole("button", { name: "Skip to end" }).click();
    await expect(page.getByText(/· Finished$/)).toBeVisible();
    // The run is saved just after it renders; reloading sooner can lose the race.
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem("faultline-frontier:progress:v1") ?? "{}",
            ).lessons?.["overloaded-outpost"]?.labRuns?.length ?? 0,
        ),
      )
      .toBe(1);

    await page.reload();
    const saved = await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("faultline-frontier:progress:v1") ?? "{}",
      ),
    );
    const lesson = saved.lessons["overloaded-outpost"];
    expect(lesson.labRuns).toHaveLength(1);
    expect(lesson.labRuns[0]).toMatchObject({
      labId: labsByLesson["overloaded-outpost"].id,
      status: "completed",
      seed: labsByLesson["overloaded-outpost"].seed,
    });
    expect(lesson.lessonCompletedAt).toBeUndefined();
    // This lab has no assertions, so its run claims none.
    expect(lesson.labRuns[0]).not.toHaveProperty("assertions");
    expect(lesson.labRuns[0].workload).toMatch(/^[0-9a-f]{8}$/);
  });

  test("a saved run records each assertion's outcome (decision issue 372)", async ({
    page,
  }) => {
    const lab = labsByLesson["recovery-stampede"];
    await page.goto(`${lessonUrl("recovery-stampede")}/lab`);
    await page.getByRole("button", { name: "Skip to end" }).click();
    await expect(page.getByText(/· Finished$/)).toBeVisible();
    const saved = () =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("faultline-frontier:progress:v1") ?? "{}").lessons?.["recovery-stampede"]
            ?.labRuns?.[0]?.assertions ?? null,
      );
    await expect.poll(saved).not.toBeNull();
    const assertions = await saved();
    expect(Object.keys(assertions).sort()).toEqual(lab.assertions.map((a) => a.id).sort());
    // The starting settings let every caller probe at once.
    expect(assertions["probes-within-limit"]).toBe("failed");
  });

  test("runs in real time, pauses, and judges goals at the end", async ({
    page,
  }) => {
    await page.goto(labUrl);
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(
      page.getByText(/[1-9]\d*\.\d s of 40\.0 s · Running/),
    ).toBeVisible();

    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByRole("status")).toContainText("Paused at");

    await page.getByRole("button", { name: "Skip to end" }).click();
    await expect(page.getByText("40.0 s of 40.0 s · Finished")).toBeVisible();
    await expect(page.getByRole("region", { name: "Goals" })).toContainText(
      "Not met",
    );
  });

  test("runs in a Web Worker and gives exactly the run the engine core gives", async ({
    page,
  }) => {
    const workers: string[] = [];
    page.on("worker", (worker) => workers.push(worker.url()));
    await page.goto(labUrl);
    await page.getByRole("button", { name: "Skip to end" }).click();
    await expect(page.getByText("40.0 s of 40.0 s · Finished")).toBeVisible();
    expect(workers.some((url) => url.includes("engine.worker"))).toBe(true);

    const core = new SimulationRun(overloadedOutpostModel, {
      seed: overloadedOutpostLab.seed,
      durationMs: overloadedOutpostLab.durationMs,
      controls: overloadedOutpostLab.initialControls,
    });
    core.runToEnd();
    await page.getByText("Run record").click();
    await expect(page.locator("dt:text('Trace') + dd")).toHaveText(
      core.record().traceHash,
    );
    await expect(page.locator("dt:text('Events') + dd")).toHaveText(
      String(core.record().processedEvents),
    );
    await expect(page.locator("dt:text('Engine') + dd")).toHaveText(
      "Web Worker",
    );
    await expect(page.locator("dt:text('Skip time') + dd")).toHaveText(
      /^\d+ ms$/,
    );
  });

  test("leaving a running lab closes its Web Worker (#106)", async ({ page }) => {
    const open = new Set<import("@playwright/test").Worker>();
    page.on("worker", (worker) => {
      if (!worker.url().includes("engine.worker")) return;
      open.add(worker);
      worker.on("close", () => open.delete(worker));
    });
    await page.goto(labUrl);
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.getByText(/· Running$/)).toBeVisible();
    expect(open.size).toBe(1);

    // Leave by an in-app link, as a learner would: no page reload.
    await page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Overloaded Outpost", exact: false })
      .click();
    await expect(page).toHaveURL(lessonUrl("overloaded-outpost"));
    await expect.poll(() => open.size).toBe(0);
  });

  test("the same settings give the same run every time", async ({ page }) => {
    await page.goto(labUrl);
    await page.getByRole("button", { name: "Skip to end" }).click();
    await page.getByText("Run record").click();
    const trace = await page.locator("dt:text('Trace') + dd").textContent();

    await page
      .getByRole("button", { name: "Restart with these settings" })
      .click();
    await page.getByRole("button", { name: "Skip to end" }).click();
    await expect(page.locator("dt:text('Trace') + dd")).toHaveText(trace!);
  });
});
