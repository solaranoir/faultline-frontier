import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LearningRoutes } from "../learning/LearningRoutes";
import { recordAward, emptyLedger } from "../../passport/persistence/ledger";
import { PASSPORT_STORAGE_KEY } from "../../passport/persistence/repository";
import { ProgressProvider } from "../../progress/ProgressProvider";
import type { LessonProgress, Progress } from "../../progress/progress-schema";
import { PROGRESS_STORAGE_KEY } from "../../progress/progress-storage";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { PASSPORT_SECTIONS } from "./paths";

/** The Field Passport's pages (7.6, issue 91). */

const AT = "2027-03-01T00:00:00.000Z";

function Location() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="location">{location.pathname}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Test: back
      </button>
    </>
  );
}

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <ProgressProvider>
        <MemoryRouter initialEntries={[path]}>
          <LearningRoutes />
          <Location />
        </MemoryRouter>
      </ProgressProvider>
    </ThemeProvider>,
  );
}

const save = (lessons: Record<string, LessonProgress>) =>
  localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ version: 1, lessons } satisfies Progress));

const completed = (): LessonProgress => ({ lessonCompletedAt: AT, quizAttempts: [], challengeAttempts: [] });

const wideScreen = () =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("min-width"), media: query, addEventListener() {}, removeEventListener() {} }));

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

const h1 = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });

describe("routes and navigation (P6-06-01, -10)", () => {
  it.each([
    ["/passport", "Your Field Passport", "Overview"],
    ["/passport/territories", "Territory stamps", "Territory stamps"],
    ["/passport/competencies", "Competency ledger", "Competency ledger"],
    ["/passport/qualifications", "Qualifications", "Qualifications"],
    ["/passport/seals", "Route seals", "Route seals"],
    ["/passport/awards", "Award history", "Award history"],
  ])("deep-links %s, marking its section as the current page", async (path, heading, section) => {
    renderAt(path);
    expect(await h1(heading)).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Passport sections" });
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual(PASSPORT_SECTIONS.map((each) => each.label));
    expect(within(nav).getByRole("link", { name: section })).toHaveAttribute("aria-current", "page");
    expect(document.title).toMatch(new RegExp(`· Field Passport`));
  });

  it.each(["/passport/competencies/C-ZZ-99", "/passport/qualifications/Q-NOPE", "/passport/expeditions"])(
    "recovers from an unknown link (%s) with an accessible not-found",
    async (path) => {
      renderAt(path);
      expect(await h1("Not in the passport")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Go to the passport overview" })).toHaveAttribute("href", "/passport");
      expect(document.title).toMatch(/^Page not found/);
    },
  );

  it("goes back through the passport's history", async () => {
    const user = userEvent.setup();
    renderAt("/passport");
    await h1("Your Field Passport");
    await user.click(within(screen.getByRole("navigation", { name: "Passport sections" })).getByRole("link", { name: "Qualifications" }));
    expect(await h1("Qualifications")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test: back" }));
    expect(await h1("Your Field Passport")).toBeInTheDocument();
  });

  it("is in the site header after the Atlas", async () => {
    renderAt("/passport");
    await h1("Your Field Passport");
    const primary = screen.getByRole("navigation", { name: "Primary" });
    const labels = within(primary).getAllByRole("link", { hidden: true }).map((link) => link.textContent);
    expect(labels.indexOf("Passport")).toBe(labels.indexOf("Atlas") + 1);
  });
});

describe("the overview (P6-06-02)", () => {
  it("summarises the evaluation, says everything is a draft, and that it's an internal record", async () => {
    renderAt("/passport");
    await h1("Your Field Passport");
    expect(screen.getByText(/Internal learning record/)).toBeInTheDocument();
    expect(screen.getByText(/nothing can be earned yet/)).toBeInTheDocument();
    const summary = screen.getByRole("list", { name: "Summary" });
    expect(within(summary).getByText("Not yet assessed: 24")).toBeInTheDocument();
    expect(within(summary).getByText("Requirements met for 0 of 7.")).toBeInTheDocument();
    expect(screen.getByText(/0 awards recorded/)).toBeInTheDocument();
  });

  it("counts real saved work", async () => {
    save({ "circuit-breaker-recovery": completed() });
    renderAt("/passport");
    await h1("Your Field Passport");
    // The lesson introduces both C-BR-01 and C-BR-03.
    expect(screen.getByText("Introduced: 2")).toBeInTheDocument();
    expect(screen.getByText("Not yet assessed: 22")).toBeInTheDocument();
  });
});

describe("the Next Expedition (issue 120, P6-08-05)", () => {
  const panel = () => screen.getByRole("region", { name: "Next Expedition" });

  it("suggests the first lesson of the first route seal, with the reason in words", async () => {
    renderAt("/passport");
    await h1("Your Field Passport");
    const next = within(panel());
    expect(next.getByText("Circuit Breaker Recovery")).toBeInTheDocument();
    expect(next.getByText(/It can show this lesson completed, which/)).toHaveTextContent(
      "Why: It can show this lesson completed, which the draft Surviving the Cascade route seal asks for. Counted so far: 0 of 4.",
    );
    expect(next.getByRole("link", { name: "the draft Surviving the Cascade route seal" })).toHaveAttribute("href", "/passport/seals");
    expect(next.getByRole("link", { name: "Open the mission" })).toHaveAttribute("href", "/lessons/circuit-breaker-recovery");
  });

  it("moves on once that evidence is saved, in route order", async () => {
    save({ "circuit-breaker-recovery": completed() });
    renderAt("/passport");
    await h1("Your Field Passport");
    expect(within(panel()).getByText("Fail Closed or Degrade Gracefully?")).toBeInTheDocument();
    expect(within(panel()).getByText(/Counted so far: 1 of 4/)).toBeInTheDocument();
  });

  it("suggests nothing when progress can't be read", async () => {
    localStorage.setItem(PROGRESS_STORAGE_KEY, "{broken-json");
    renderAt("/passport");
    await h1("Your Field Passport");
    expect(within(panel()).getByText(/Progress unavailable, so there's no suggestion/)).toBeInTheDocument();
    expect(within(panel()).queryByRole("link")).toBeNull();
  });
});

describe("unknown and unavailable states (P6-06-11)", () => {
  it("shows nothing as earned or missing when progress can't be read", async () => {
    localStorage.setItem(PROGRESS_STORAGE_KEY, "{broken-json");
    renderAt("/passport/competencies");
    await h1("Competency ledger");
    expect(screen.getByText("Progress unavailable.")).toBeInTheDocument();
    expect(screen.getByText(/Nothing is shown as met or missing/)).toBeInTheDocument();
    expect(screen.queryByText("Not yet assessed")).toBeNull();
  });

  it("leaves a ledger saved by a newer version untouched, and says so", async () => {
    const newer = JSON.stringify({ ...emptyLedger(), schemaVersion: 99 });
    localStorage.setItem(PASSPORT_STORAGE_KEY, newer);
    renderAt("/passport/awards");
    await h1("Award history");
    expect(screen.getByText("Passport records left untouched.")).toBeInTheDocument();
    expect(localStorage.getItem(PASSPORT_STORAGE_KEY)).toBe(newer);
  });

  it("says when there are no awards yet", async () => {
    renderAt("/passport/awards");
    await h1("Award history");
    expect(screen.getByText(/No awards recorded yet/)).toBeInTheDocument();
  });
});

describe("competencies (P6-06-04, -05)", () => {
  it("groups the ledger by territory, each competency with its level as text", async () => {
    save({ "circuit-breaker-recovery": completed() });
    renderAt("/passport/competencies");
    await h1("Competency ledger");
    const ridge = screen.getByRole("region", { name: "Breaker Ridge" });
    expect(within(ridge).getByRole("link", { name: /Circuit breaker behavior\s*Introduced/ })).toHaveAttribute("href", "/passport/competencies/C-BR-01");
    expect(screen.getByRole("region", { name: "Cross-territory" })).toBeInTheDocument();
  });

  it("opens the inspector beside the list on wide screens, with every level explained", async () => {
    wideScreen();
    renderAt("/passport/competencies/C-BR-01");
    await h1("Competency ledger");
    const inspector = screen.getByRole("complementary", { name: "Inspector" });
    expect(within(inspector).getByRole("heading", { level: 2, name: "Circuit breaker behavior" })).toBeInTheDocument();
    for (const level of ["Introduced", "Assessed", "Applied", "Demonstrated"]) {
      expect(within(inspector).getByRole("heading", { level: 3, name: level })).toBeInTheDocument();
    }
    expect(within(inspector).getByText("Draft: not yet earnable")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Breaker Ridge" })).toBeInTheDocument();
  });

  it("shows the inspector alone on narrow screens, with a way back to the list", async () => {
    renderAt("/passport/competencies/C-BR-01");
    await h1("Competency ledger");
    expect(screen.getByRole("link", { name: "All competencies" })).toHaveAttribute("href", "/passport/competencies");
    expect(screen.queryByRole("region", { name: "Breaker Ridge" })).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Circuit breaker behavior" })).toBeInTheDocument();
  });

  it("names what's still missing in words", async () => {
    renderAt("/passport/competencies/C-BR-01");
    await h1("Competency ledger");
    expect(screen.getAllByText(/Circuit Breaker Recovery: quiz question “/).length).toBeGreaterThan(0);
  });
});

describe("qualifications (P6-06-06, -07)", () => {
  it("lists the seven, each with its status as text", async () => {
    renderAt("/passport/qualifications");
    await h1("Qualifications");
    const links = screen.getAllByRole("link", { name: /Not enough evidence yet/ });
    expect(links.filter((link) => link.getAttribute("href")?.startsWith("/passport/qualifications/"))).toHaveLength(7);
  });

  it("explains a qualification's requirement and why it's still a draft", async () => {
    wideScreen();
    renderAt("/passport/qualifications/Q-BR-001");
    await h1("Qualifications");
    const inspector = screen.getByRole("complementary", { name: "Inspector" });
    expect(within(inspector).getByRole("heading", { level: 2, name: "Resilience Engineering" })).toBeInTheDocument();
    expect(within(inspector).getByText(/Circuit breaker behavior at Applied or above/)).toBeInTheDocument();
    expect(within(inspector).getByRole("heading", { level: 3, name: "Why it's still a draft" })).toBeInTheDocument();
  });
});

describe("stamps and seals (P6-06-03, -09)", () => {
  it("shows six territory stamps", async () => {
    renderAt("/passport/territories");
    await h1("Territory stamps");
    for (const name of ["Breaker Ridge", "Signal Basin", "Deadlock Canyon", "Phantom Flats", "The Forge", "The Last Outpost"]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
  });

  it("shows five route seals, each linked to its route", async () => {
    renderAt("/passport/seals");
    await h1("Route seals");
    expect(screen.getAllByRole("link", { name: "See the route on the atlas" })).toHaveLength(5);
    expect(screen.getByRole("heading", { level: 2, name: "Surviving the Cascade" })).toBeInTheDocument();
  });
});

describe("award history (P6-06-08)", () => {
  it("lists recorded awards, newest first, and labels affected and imported ones", async () => {
    const base = { version: 1, digest: "a".repeat(64), evidenceIds: [], snapshot: { rules: {}, relies: [] } };
    let ledger = recordAward(emptyLedger(), { ...base, kind: "qualification", definitionId: "Q-BR-001", recordedAt: "2027-01-01T00:00:00.000Z", origin: "native" });
    const imported = recordAward(emptyLedger(), { ...base, kind: "competency", definitionId: "C-BR-01", level: "applied", recordedAt: "2027-02-01T00:00:00.000Z", origin: "imported" });
    ledger = { ...ledger, awards: ledger.awards.map((award) => ({ ...award, affected: true })), importedAwards: imported.awards };
    localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(ledger));
    renderAt("/passport/awards");
    await h1("Award history");
    const titles = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(titles).toEqual(["Circuit breaker behavior: Applied", "Resilience Engineering"]);
    expect(screen.getByText(/Imported, historical: not verified here/)).toBeInTheDocument();
    expect(screen.getByText("Affected.")).toBeInTheDocument();
  });
});

describe("copy review", () => {
  it("makes no certification claims and uses no streaks, points or scarcity", async () => {
    const forbidden = /\b(certified|certificate|streak|XP|points|leaderboard|limited time|unlock|locked out|only \d+ left)\b/i;
    for (const section of PASSPORT_SECTIONS) {
      const { unmount } = renderAt(section.to);
      await screen.findByRole("heading", { level: 1 });
      const text = screen.getByRole("main").textContent ?? "";
      expect(text, section.to).not.toMatch(forbidden);
      // The one mention of certification says what the passport is not.
      expect(text.match(/certification/gi) ?? [], section.to).toHaveLength(1);
      unmount();
      localStorage.clear();
    }
  });
});
