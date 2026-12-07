import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BOUNTY_CATALOG_VERSION, bounties } from "../../content/bounties";
import { ensureToday } from "../../bounties/ledger";
import { createLedger, type Assignment, type Ledger } from "../../bounties/ledger-schema";
import { LEDGER_BACKUP_KEY, LEDGER_STORAGE_KEY, peekLedger } from "../../bounties/ledger-storage";
import type { LedgerClock } from "../../bounties/useBountyLedger";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { EMPTY_PROGRESS, type Progress } from "../../progress/progress-schema";
import { PROGRESS_STORAGE_KEY } from "../../progress/progress-storage";
import { LessonCatalogPage } from "../learning/LessonCatalogPage";
import { getLearningModule } from "../../content/registry";
import { nextUnlock } from "../../bounties/unlock";
import { BountyBoardPage } from "./BountyBoardPage";

const TZ = "America/New_York";
let now = new Date("2027-03-10T14:00:00Z");
const clock: LedgerClock = { now: () => now, timeZone: () => TZ };

function renderBoard() {
  return render(
    <MemoryRouter>
      <ProgressProvider>
        <BountyBoardPage clock={clock} />
      </ProgressProvider>
    </MemoryRouter>
  );
}

const stored = () => peekLedger(localStorage)!;
const todayRow = () => stored().assignments.at(-1)!;

/** Save passing evidence for a row's activity, as the app would, then remount. */
function saveEvidence(row: Assignment, completedAt: string) {
  const { kind, ref } = row.snapshot;
  const lesson = { quizAttempts: [] as Progress["lessons"][string]["quizAttempts"], challengeAttempts: [] as Progress["lessons"][string]["challengeAttempts"] };
  if (kind === "quiz") lesson.quizAttempts.push({ score: 100, passed: true, completedAt });
  if (kind === "challenge") lesson.challengeAttempts.push({ score: 100, passed: true, verdict: "accepted", completedAt });
  const extra =
    kind === "lab"
      ? {
          labRuns: [
            {
              labId: `${ref}-lab`,
              model: { id: ref, version: 1 },
              seed: 1,
              controls: {},
              status: "completed",
              goals: { goal: "met" },
              traceHash: "00000000",
              completedAt,
            },
          ],
        }
      : {};
  const progress = { ...EMPTY_PROGRESS, lessons: { [ref]: { ...lesson, ...extra } } };
  localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
}

/** A ledger with visits over the past days, built with the real rules. */
function seedLedger(days: string[]): Ledger {
  let ledger = createLedger(1234);
  for (const iso of days) {
    ledger = ensureToday(ledger, {
      now: new Date(iso),
      timeZone: TZ,
      bounties,
      catalogVersion: BOUNTY_CATALOG_VERSION,
      progress: { ...EMPTY_PROGRESS, lessons: {} },
    }).ledger;
  }
  localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(ledger));
  return ledger;
}

describe("BountyBoardPage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    now = new Date("2027-03-10T14:00:00Z");
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("shows today's bounty, saved before display, and the same bounty when opened again", () => {
    const first = renderBoard();
    const row = todayRow();
    const card = screen.getByRole("region", { name: "Today's bounty" });
    expect(within(card).getByRole("heading", { level: 3 })).toHaveTextContent(row.snapshot.title);
    expect(within(card).getByText("Open")).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: /Take the quiz|Open the challenge|Run the lab/ })).toHaveAttribute(
      "href",
      expect.stringContaining(`/lessons/${row.snapshot.ref}/`)
    );
    first.unmount();

    now = new Date("2027-03-10T22:00:00Z");
    renderBoard();
    expect(stored().assignments).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Today's bounty" })).toHaveTextContent(row.snapshot.title);
  });

  it("explains why this bounty was picked", async () => {
    renderBoard();
    await userEvent.click(screen.getByText("Why this bounty?"));
    expect(screen.getByText(/bounty you haven't done yet|first coding bounty/)).toBeVisible();
    expect(screen.getByText(/isn't offered again within two weeks/)).toBeVisible();
  });

  it("shows the claim and announces it once", () => {
    const first = renderBoard();
    const row = todayRow();
    first.unmount();

    saveEvidence(row, "2027-03-10T15:00:00.000Z");
    const second = renderBoard();
    const card = screen.getByRole("region", { name: "Today's bounty" });
    expect(within(card).getByText(`Claimed: you earned “${row.snapshot.reward.title}”.`)).toBeInTheDocument();
    expect(within(card).getByText(`Bounty claimed: ${row.snapshot.title}. Reward: ${row.snapshot.reward.title}.`)).toBeInTheDocument();
    expect(stored().assignments[0].status).toBe("claimed");
    second.unmount();

    renderBoard();
    const live = within(screen.getByRole("region", { name: "Today's bounty" })).getAllByRole("status")[0];
    expect(live).toBeEmptyDOMElement();
  });

  it("announces a rank-up with the claim that earns it", () => {
    // Two Greenhorn claims already; today's claim makes three.
    const ledger = seedLedger(["2027-03-07T14:00:00Z", "2027-03-08T14:00:00Z"]);
    const claimed = ledger.assignments.map((row) => ({
      ...row,
      snapshot: { ...row.snapshot, rank: "greenhorn" as const },
      status: "claimed" as const,
      evidenceRef: { completedAt: row.assignedAt },
    }));
    localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify({ ...ledger, assignments: claimed }));
    const first = renderBoard();
    const row = todayRow();
    first.unmount();
    expect(row.snapshot.rank).toBe("greenhorn"); // a Greenhorn's pick is Greenhorn work
    saveEvidence(row, "2027-03-10T15:00:00.000Z");
    renderBoard();
    expect(screen.getByText("You're now a Deputy.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your rank: Deputy" })).toBeInTheDocument();
  });

  it("explains an earlier-rank bounty and names the lesson that opens work at the learner's rank", () => {
    // A Deputy (three Greenhorn claims) who has finished no lessons: nothing at Deputy is open.
    const ledger = createLedger(55);
    ledger.archived.greenhorn.claimed = 3;
    localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(ledger));
    renderBoard();

    const row = todayRow();
    expect(row.reason?.code).toMatch(/lower-rank/);
    const hint = nextUnlock("deputy", bounties, { ...EMPTY_PROGRESS, lessons: {} })!;
    const title = getLearningModule(hint.slug)!.lesson.title;
    const card = screen.getByRole("region", { name: "Today's bounty" });
    expect(card).toHaveTextContent("No Deputy bounty is available to you today, so this one is from an earlier rank.");
    expect(card).toHaveTextContent("Deputy bounties open as you finish the lessons they build on.");
    expect(card).toHaveTextContent(title);
    expect(within(card).getByRole("link", { name: `Go to “${title}”` })).toHaveAttribute("href", `/lessons/${hint.slug}`);
  });

  it("shows no unlock note for a bounty at the learner's own rank", () => {
    renderBoard();
    expect(screen.getByRole("region", { name: "Today's bounty" })).not.toHaveTextContent("is from an earlier rank");
  });

  it("shows rank progress as claims, and points only in History", () => {
    renderBoard();
    const rank = screen.getByRole("region", { name: "Your rank: Greenhorn" });
    expect(rank).toHaveTextContent("0 of 3 Greenhorn bounties claimed toward Deputy");
    expect(rank).not.toHaveTextContent(/point/i);
    expect(screen.getByRole("region", { name: "Today's bounty" })).not.toHaveTextContent(/point/i);
    expect(screen.getByRole("region", { name: "History" })).toHaveTextContent("Points recorded for claimed bounties: 0");
  });

  it("uses no streak, countdown, currency or guilt copy", () => {
    seedLedger(["2027-03-01T14:00:00Z", "2027-03-05T14:00:00Z"]);
    const { container } = renderBoard();
    expect(container.textContent).not.toMatch(/streak|countdown|coin|gold|spend|lost|missed|penalt|hurry|don't break/i);
  });

  it("groups history by week, newest first, and filters by status", async () => {
    seedLedger(["2027-02-26T14:00:00Z", "2027-03-02T14:00:00Z", "2027-03-08T14:00:00Z"]);
    renderBoard();
    const history = screen.getByRole("region", { name: "History" });
    const weeks = within(history).getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);
    expect(weeks).toEqual(["Week of March 8, 2027", "Week of March 1, 2027", "Week of February 22, 2027"]);

    await userEvent.click(within(history).getByRole("button", { name: "Expired" }));
    expect(within(history).getByRole("button", { name: "Expired" })).toHaveAttribute("aria-pressed", "true");
    expect(within(history).getAllByRole("listitem")).toHaveLength(3);
    // Expired days within the week's grace say so, plainly.
    expect(within(history).getByText(/Can still be claimed until March 15, 2027/)).toBeInTheDocument();

    await userEvent.click(within(history).getByRole("button", { name: "Open" }));
    expect(within(history).getAllByRole("listitem")).toHaveLength(1);

    await userEvent.click(within(history).getByRole("button", { name: "Claimed" }));
    expect(within(history).getByText("No bounties match this filter.")).toBeInTheDocument();
  });

  it("resets only after confirmation, managing focus", async () => {
    seedLedger(["2027-03-08T14:00:00Z"]);
    renderBoard();
    const seed = stored().learnerSeed;

    const trigger = screen.getByRole("button", { name: "Reset bounty history…" });
    await userEvent.click(trigger);
    expect(screen.getByRole("heading", { name: "Reset bounty history?" })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Reset bounty history…" })).toHaveFocus();
    expect(stored().assignments).toHaveLength(2);

    await userEvent.click(screen.getByRole("button", { name: "Reset bounty history…" }));
    await userEvent.click(screen.getByRole("button", { name: "Reset history" }));
    expect(stored().assignments).toHaveLength(1);
    expect(stored().learnerSeed).not.toBe(seed);
    expect(screen.getByText("Bounty history reset. A new bounty has been assigned for today.")).toBeInTheDocument();
  });

  it("exports the ledger as a JSON download", async () => {
    renderBoard();
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:ledger");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    await userEvent.click(screen.getByRole("button", { name: "Export history (JSON)" }));
    const blob = createObjectURL.mock.calls[0][0];
    expect(JSON.parse(await blob.text())).toEqual(stored());
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:ledger");
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it("tells the learner when unreadable history was set aside", () => {
    localStorage.setItem(LEDGER_STORAGE_KEY, "{broken");
    renderBoard();
    expect(screen.getByText(/couldn't be read, so it was set aside/)).toBeInTheDocument();
    expect(localStorage.getItem(LEDGER_BACKUP_KEY)).toBe("{broken");
  });

  it("shows the latest bounty with a notice when the device clock is behind", () => {
    seedLedger(["2027-03-12T14:00:00Z"]);
    renderBoard();
    expect(screen.getByText(/earlier than your latest bounty/)).toBeInTheDocument();
    expect(stored().assignments).toHaveLength(1);
  });

  it("moves to the new day when the tab regains focus after midnight", () => {
    renderBoard();
    now = new Date("2027-03-11T06:00:00Z");
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(stored().assignments.map((row) => row.localDate)).toEqual(["2027-03-10", "2027-03-11"]);
  });
});

describe("the trail's teaser", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("links to the board without assigning anything", () => {
    render(
      <MemoryRouter>
        <ProgressProvider>
          <LessonCatalogPage />
        </ProgressProvider>
      </MemoryRouter>
    );
    expect(screen.getByRole("navigation", { name: "Main" })).toContainElement(
      screen.getByRole("link", { name: "Bounty Board" })
    );
    expect(screen.getByRole("link", { name: "See today's bounty" })).toHaveAttribute("href", "/bounties");
    expect(localStorage.getItem(LEDGER_STORAGE_KEY)).toBeNull();
  });
});
