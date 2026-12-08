import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BOUNTY_CATALOG_VERSION, bounties } from "../../content/bounties";
import { localDateIn } from "../../bounties/ledger";
import { createLedger } from "../../bounties/ledger-schema";
import { LEDGER_STORAGE_KEY, peekLedger } from "../../bounties/ledger-storage";
import { learningPath } from "../../content/registry";
import { ProgressProvider } from "../../progress/ProgressProvider";
import type { Progress } from "../../progress/progress-schema";
import { PROGRESS_STORAGE_KEY } from "../../progress/progress-storage";
import { MarshalsLogPage } from "./MarshalsLogPage";

const NOW = new Date("2027-03-10T15:00:00Z");
const at = (minute: number) => new Date(Date.UTC(2027, 2, 1, 0, minute)).toISOString();

function renderLog() {
  return render(
    <MemoryRouter>
      <ProgressProvider>
        <MarshalsLogPage now={() => NOW} />
      </ProgressProvider>
    </MemoryRouter>
  );
}

const save = (progress: Progress) => localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
const region = (name: string) => screen.getByRole("region", { name });

/** A learner who has shown C-DC-03, then missed the stale-marshal fencing question. */
function learner(): Progress {
  return {
    version: 1,
    lessons: {
      [learningPath[0].lesson.slug]: { quizAttempts: [], challengeAttempts: [], lessonCompletedAt: at(0) },
      "stale-marshal": {
        quizAttempts: [
          { id: "00000000-0000-4000-8000-000000000001", score: 100, passed: true, completedAt: at(1), answers: { fencing: { chosen: ["a"], correct: true } } },
          { id: "00000000-0000-4000-8000-000000000003", score: 50, passed: false, completedAt: at(3), answers: { fencing: { chosen: ["b"], correct: false } } },
        ],
        challengeAttempts: [
          { id: "00000000-0000-4000-8000-000000000002", score: 100, passed: true, verdict: "accepted", completedAt: at(2), tests: { fenced_store_reject_stale: "passed" } },
        ],
      },
    },
  };
}

describe("Marshal's Log", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("starts a new learner on the trail, with an empty log and no concepts started", () => {
    renderLog();
    expect(screen.getByRole("heading", { level: 1, name: "Marshal's Log" })).toBeInTheDocument();
    const practice = region("Recommended practice");
    expect(within(practice).getByText("The next lesson on the trail.")).toBeInTheDocument();
    expect(within(practice).getByRole("link", { name: `Go to the lesson: ${learningPath[0].lesson.title}` })).toHaveAttribute(
      "href",
      `/lessons/${learningPath[0].lesson.slug}`
    );
    expect(region("Attempts")).toHaveTextContent("Nothing logged yet.");
    expect(region("Mistakes to practise")).toHaveTextContent("No mistakes logged.");
    expect(within(region("Concepts")).getAllByText("Not started")).toHaveLength(24);
  });

  it("explains every state from the evidence behind it", () => {
    save(learner());
    renderLog();
    const concepts = region("Concepts");
    const contention = within(concepts).getByText("Contention and race analysis").closest("li")!;
    expect(contention).toHaveTextContent("Needs review");
    expect(contention).toHaveTextContent(/Shown on .*, then missed “A holds token 7/);
  });

  it("lists the open mistake first in practice, with a link to put it right", () => {
    save(learner());
    renderLog();
    const [first] = within(region("Recommended practice")).getAllByRole("listitem");
    expect(first).toHaveTextContent(/You missed “A holds token 7.*” on .* and haven't got it right since\./);
    expect(within(first).getByRole("link", { name: "Retake the quiz: The Stale Marshal: Race Conditions at the Frontier" })).toHaveAttribute(
      "href",
      "/lessons/stale-marshal/quiz"
    );
    const mistakes = region("Mistakes to practise");
    expect(within(mistakes).getByRole("link", { name: /^Practise this:/ })).toHaveAttribute("href", "/lessons/stale-marshal/quiz");
  });

  it("filters attempts by kind and by concept", async () => {
    save(learner());
    renderLog();
    const attempts = region("Attempts");
    expect(within(attempts).getByRole("status")).toHaveTextContent("3 attempts");
    await userEvent.click(within(attempts).getByRole("button", { name: "Challenges" }));
    expect(within(attempts).getByRole("button", { name: "Challenges" })).toHaveAttribute("aria-pressed", "true");
    expect(within(attempts).getByRole("status")).toHaveTextContent("1 attempt");
    await userEvent.click(within(attempts).getByRole("button", { name: "All" }));
    await userEvent.selectOptions(within(attempts).getByLabelText("Concept"), "C-LO-01");
    expect(within(attempts).getByRole("status")).toHaveTextContent("0 attempts");
  });

  it("says when today's bounty practises a recommended concept too", () => {
    save(learner());
    // Today's bounty: the stale-marshal challenge, which assesses C-DC-03 like the missed question.
    const bounty = bounties.find((b) => b.id === "bounty.challenge.stale-marshal")!;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const ledger = createLedger(1);
    ledger.assignments.push({
      localDate: localDateIn(new Date(), timeZone),
      timeZone,
      catalogVersion: BOUNTY_CATALOG_VERSION,
      assignedAt: new Date().toISOString(),
      snapshot: { title: "x", kind: bounty.kind, ref: bounty.ref, rank: bounty.rank, reward: { title: bounty.reward.title, points: 25 } },
      status: "assigned",
    });
    localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(ledger));
    renderLog();
    const [first] = within(region("Recommended practice")).getAllByRole("listitem");
    expect(first).toHaveTextContent(`Today's bounty, “${bounty.reward.title}”, practises contention and race analysis too.`);
  });

  it("deletes progress and bounty history only after confirmation, returning focus", async () => {
    save(learner());
    localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(createLedger(5)));
    renderLog();
    const data = region("Your data");
    const trigger = within(data).getByRole("button", { name: "Delete my progress…" });
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(within(data).getByRole("heading", { name: "Delete all progress in this browser?" })).toHaveFocus();
    await userEvent.click(within(data).getByRole("button", { name: "Cancel" }));
    expect(trigger).toHaveFocus();
    expect(region("Attempts")).toHaveTextContent("3 attempts");

    await userEvent.click(trigger);
    await userEvent.click(within(data).getByRole("button", { name: "Delete everything" }));
    expect(trigger).toHaveFocus();
    expect(within(data).getByRole("status")).toHaveTextContent("Your progress and bounty history were deleted.");
    expect(region("Attempts")).toHaveTextContent("Nothing logged yet.");
    expect(JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY)!)).toEqual({ version: 1, lessons: {} });
    expect(peekLedger(localStorage)?.learnerSeed).not.toBe(5);
    expect(peekLedger(localStorage)?.assignments).toEqual([]);
  });

  it("has no score, streak or points language", () => {
    save(learner());
    renderLog();
    expect(document.body.textContent).not.toMatch(/\b(XP|streak|points?|level up|leaderboard)\b/i);
  });
});

describe("Marshal's Log: hidden tests", () => {
  beforeEach(() => localStorage.clear());

  it("never names a hidden challenge test", () => {
    save({
      version: 1,
      lessons: {
        "last-item": {
          quizAttempts: [],
          challengeAttempts: [
            {
              id: "00000000-0000-4000-8000-000000000009",
              score: 25,
              passed: false,
              verdict: "rejected",
              completedAt: at(1),
              tests: { last_item_out_of_stock: "failed", last_item_concurrent_retries_and_releases: "failed" },
            },
          ],
        },
      },
    });
    renderLog();
    const mistakes = region("Mistakes to practise");
    expect(mistakes).toHaveTextContent("Out of stock");
    expect(mistakes).toHaveTextContent("A hidden test");
    expect(document.body.textContent).not.toContain("Concurrent retries and releases");
  });
});

describe("Marshal's Log: long histories", () => {
  beforeEach(() => localStorage.clear());

  it("shows the ten most recent open mistakes, with more on request", async () => {
    const tests = Object.fromEntries(
      ["last_item_one_winner", "last_item_out_of_stock", "last_item_idempotent_retry", "last_item_failure_before_commit", "last_item_release_once"].map((t) => [t, "failed" as const])
    );
    const answers = Object.fromEntries(["barrier", "aba", "skew", "skew-fixes", "duplicate", "lock", "gather"].map((q) => [q, { chosen: ["x"], correct: false }]));
    save({
      version: 1,
      lessons: {
        "last-item": {
          quizAttempts: [{ id: "00000000-0000-4000-8000-000000000011", score: 0, passed: false, completedAt: at(1), answers }],
          challengeAttempts: [{ id: "00000000-0000-4000-8000-000000000012", score: 0, passed: false, verdict: "rejected", completedAt: at(2), tests }],
        },
      },
    });
    renderLog();
    const mistakes = region("Mistakes to practise");
    expect(mistakes).toHaveTextContent("12 to practise, most recent first.");
    expect(within(mistakes).getAllByRole("listitem")).toHaveLength(10);
    await userEvent.click(within(mistakes).getByRole("button", { name: "Show 2 more" }));
    expect(within(mistakes).getAllByRole("listitem")).toHaveLength(12);
  });
});

describe("Marshal's Log: expeditions", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const DRAFT_KEY = "faultline-frontier:expedition:v1:expedition-land-office";
  const withExpedition = (): Progress => ({
    version: 1,
    lessons: {},
    expeditions: {
      "land-office": {
        runs: [
          { id: "00000000-0000-4000-8000-000000000011", stageId: "stage-1-office", version: "a".repeat(64), passed: true, verdict: "accepted", completedAt: at(1), tests: { office_files_a_claim: "passed", office_unknown_plot_is_404: "passed" } },
          { id: "00000000-0000-4000-8000-000000000012", stageId: "stage-2-ledger", version: "a".repeat(64), passed: false, verdict: "rejected", completedAt: at(2), tests: { office_files_a_claim: "passed", ledger_key_reused_for_another_plot: "failed", ledger_keeps_claims: "skipped" } },
        ],
      },
    },
  });

  it("logs each stage verification, with a link back to the expedition", async () => {
    save(withExpedition());
    renderLog();
    const attempts = region("Attempts");
    expect(attempts).toHaveTextContent("2 attempts");
    expect(attempts).toHaveTextContent("Expedition · The Land Office Rush");
    expect(attempts).toHaveTextContent("Stage 1 passed");
    expect(attempts).toHaveTextContent("Stage 2 not passed yet, 1 of 2 tests passed");
    await userEvent.click(within(attempts).getByRole("button", { name: "Expeditions" }));
    expect(attempts).toHaveTextContent("2 attempts");
    expect(within(attempts).getAllByRole("link", { name: "Open the expedition: The Land Office Rush" })[0]).toHaveAttribute("href", "/expeditions/land-office");
    // The failed hidden test is a mistake, unnamed.
    expect(region("Mistakes to practise")).toHaveTextContent("A hidden test");
  });

  it("exports expedition workspaces with everything else, and deletes them too", async () => {
    save(withExpedition());
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ version: "a".repeat(64), stageId: "stage-2-ledger", files: { "app/store.py": "# mine" } }));
    let exported: Blob | undefined;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      exported = blob;
      return "blob:log";
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    renderLog();
    const data = region("Your data");
    await userEvent.click(within(data).getByRole("button", { name: "Export everything (JSON)" }));
    const json = JSON.parse(await exported!.text());
    expect(json.progress.expeditions["land-office"].runs).toHaveLength(2);
    expect(json.expeditionDrafts["expedition-land-office"].files["app/store.py"]).toBe("# mine");

    await userEvent.click(within(data).getByRole("button", { name: "Delete my progress…" }));
    await userEvent.click(within(data).getByRole("button", { name: "Delete everything" }));
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    expect(JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY)!)).toEqual({ version: 1, lessons: {} });
  });
});
