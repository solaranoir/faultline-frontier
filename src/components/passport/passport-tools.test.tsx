import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { canonicalId, completionEvidence } from "../../passport/evidence";
import { emptyLedger, LedgerSchema, recordAward, type Ledger } from "../../passport/persistence/ledger";
import { PASSPORT_STORAGE_KEY } from "../../passport/persistence/repository";
import { buildExport, DEFAULT_EXPORT_OPTIONS, exportJson, fieldPaths, MAX_IMPORT_BYTES } from "../../passport/portability/envelope";
import { labRun } from "../../passport/rules/testing";
import { ProgressProvider } from "../../progress/ProgressProvider";
import type { LessonProgress, Progress } from "../../progress/progress-schema";
import { PROGRESS_STORAGE_KEY } from "../../progress/progress-storage";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { LearningRoutes } from "../learning/LearningRoutes";

/** The evidence archive, export, import and print (7.6, issue 119). */

const AT = "2027-03-01T00:00:00.000Z";
const SLUG = "circuit-breaker-recovery";
const LESSON_ID = canonicalId({ kind: "lesson", id: SLUG });
const HOSTILE = '<img src=x onerror="alert(1)"><script>alert(2)</script> **not bold**';

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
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

const completed = (): LessonProgress => ({ lessonCompletedAt: AT, quizAttempts: [], challengeAttempts: [] });
const saveProgress = (lessons: Record<string, LessonProgress>) =>
  localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ version: 1, lessons } satisfies Progress));
const saveLedger = (ledger: Ledger) => localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(LedgerSchema.parse(ledger)));
const storedLedger = (): Ledger => JSON.parse(localStorage.getItem(PASSPORT_STORAGE_KEY) ?? JSON.stringify(emptyLedger()));

const wideScreen = () =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("min-width"), media: query, addEventListener() {}, removeEventListener() {} }));

/** Captures what a download would save. */
function captureDownloads() {
  const blobs: Blob[] = [];
  // jsdom has no object URLs.
  URL.createObjectURL ??= () => "";
  URL.revokeObjectURL ??= () => {};
  vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => (blobs.push(blob as Blob), "blob:test"));
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  return blobs;
}

const h1 = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const IMPORTED_RUN = { ...labRun(SLUG, { seed: 7 }, { attempt: "run-9" }), origin: "imported" as const, integrity: "unverified" as const };

describe("evidence archive (P6-07-01, -02)", () => {
  it("lists saved evidence with its provenance, and searches and filters it", async () => {
    saveProgress({ [SLUG]: completed(), "recovery-stampede": completed() });
    saveLedger({ ...emptyLedger(), imported: [IMPORTED_RUN] });
    const user = userEvent.setup();
    renderAt("/passport/evidence");
    await h1("Evidence archive");
    expect(screen.getByText("3 records")).toBeInTheDocument();
    expect(screen.getByText("Imported: not verified here")).toBeInTheDocument();

    await user.type(screen.getByRole("searchbox", { name: "Search the archive" }), "stampede");
    expect(screen.getByText("1 of 3 records")).toBeInTheDocument();
    await user.clear(screen.getByRole("searchbox", { name: "Search the archive" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Origin" }), "Imported");
    expect(screen.getByText("1 of 3 records")).toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "Kind" }), "Quiz attempt");
    expect(screen.getByText("No records match.")).toBeInTheDocument();
  });

  it("opens a record in the inspector: where it came from, what it shows, and whether it counts", async () => {
    wideScreen();
    saveLedger({ ...emptyLedger(), imported: [IMPORTED_RUN] });
    const user = userEvent.setup();
    renderAt("/passport/evidence");
    await h1("Evidence archive");
    await user.click(screen.getByRole("link", { name: /Circuit Breaker Recovery/ }));
    const inspector = screen.getByRole("complementary", { name: "Inspector" });
    expect(within(inspector).getByRole("heading", { level: 2, name: "Circuit Breaker Recovery" })).toHaveFocus();
    expect(within(inspector).getByText("Imported: not verified here")).toBeInTheDocument();
    expect(within(inspector).getByText(/never counts toward an award here/)).toBeInTheDocument();
    expect(within(inspector).getByText("Seed")).toBeInTheDocument();
    expect(within(inspector).getByRole("link", { name: "Print an experiment card" })).toBeInTheDocument();
  });

  it("deep-links a record, and says when one isn't in the passport", async () => {
    saveProgress({ [SLUG]: completed() });
    const { unmount } = renderAt(`/passport/evidence/${encodeURIComponent(LESSON_ID)}`);
    expect(await screen.findByRole("heading", { level: 2, name: "Circuit Breaker Recovery" })).toBeInTheDocument();
    expect(screen.getByText("Matches current content")).toBeInTheDocument();
    unmount();
    renderAt("/passport/evidence/lesson%3Ano-such-lesson%3A%3A");
    expect(await h1("Not in the passport")).toBeInTheDocument();
  });

  it("saves a reflection, which shows as plain text however it's written", async () => {
    saveProgress({ [SLUG]: completed() });
    const user = userEvent.setup();
    renderAt(`/passport/evidence/${encodeURIComponent(LESSON_ID)}`);
    await screen.findByRole("heading", { level: 2, name: "Circuit Breaker Recovery" });
    await user.type(screen.getByRole("textbox", { name: "Add a reflection" }), HOSTILE.replace(/[{[]/g, "$&$&"));
    await user.click(screen.getByRole("button", { name: "Save reflection" }));
    expect(screen.getByText("Reflection saved.")).toBeInTheDocument();
    expect(screen.getByText(HOSTILE)).toBeInTheDocument();
    expect(document.querySelector("main script, main img[src='x'], main strong")).toBeNull();
    expect(storedLedger().reflections).toEqual([expect.objectContaining({ text: HOSTILE, about: LESSON_ID })]);
  });

  it("deletes a record after confirming, offering a backup first, and marks the awards that cited it", async () => {
    saveProgress({ [SLUG]: completed() });
    saveLedger(
      recordAward(emptyLedger(), {
        kind: "qualification",
        definitionId: "Q-BR-001",
        version: 1,
        digest: "a".repeat(64),
        recordedAt: AT,
        evidenceIds: [LESSON_ID],
        snapshot: { rules: {}, relies: [] },
        origin: "native",
      }),
    );
    const blobs = captureDownloads();
    const user = userEvent.setup();
    renderAt(`/passport/evidence/${encodeURIComponent(LESSON_ID)}`);
    await screen.findByRole("heading", { level: 2, name: "Circuit Breaker Recovery" });
    expect(screen.getByText("Resilience Engineering, version 1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete this evidence…" }));
    expect(screen.getByRole("heading", { name: "Delete this evidence?" })).toHaveFocus();
    expect(screen.getByText(/The award that cites it is kept and marked affected/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Download a backup" }));
    const backup = JSON.parse(await blobs[0].text());
    expect(backup).toMatchObject({ format: "faultline-frontier-passport", contents: { reflections: true, details: true, identity: false } });
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText(/Deleted: Circuit Breaker Recovery, lesson\./)).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/passport/evidence");
    expect(storedLedger().suppressions).toEqual([expect.objectContaining({ evidenceId: LESSON_ID })]);
    expect(storedLedger().awards[0]).toMatchObject({ affected: true, redacted: 1, evidenceIds: [] });
  });
});

describe("export and privacy preview (P6-07-05, -06, -10)", () => {
  it("leaves out name, reflections and details by default, and previews exactly the file's fields", async () => {
    saveProgress({ [SLUG]: completed() });
    saveLedger({ ...emptyLedger(), reflections: [{ id: "00000000-0000-4000-8000-000000000001", text: HOSTILE, createdAt: AT }] });
    const blobs = captureDownloads();
    const user = userEvent.setup();
    renderAt("/passport/exports");
    await h1("Export and print");
    expect(screen.getByText("no name")).toBeInTheDocument();
    expect(screen.getByText("no reflections")).toBeInTheDocument();
    const previewed = () =>
      within(screen.getByRole("list", { name: "Fields in the file" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent);

    await user.click(screen.getByRole("button", { name: "Download JSON" }));
    const file = JSON.parse(await blobs[0].text());
    expect(file.identity).toBeUndefined();
    expect(file.reflections).toBeUndefined();
    expect(previewed()).toEqual([...fieldPaths(file).entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, count]) => `${path} (${count})`));

    await user.click(screen.getByRole("checkbox", { name: /Your reflections/ }));
    await user.type(screen.getByRole("textbox", { name: "Name to include (optional)" }), "Sam");
    expect(screen.queryByText("no reflections")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Download JSON" }));
    const chosen = JSON.parse(await blobs[1].text());
    expect(chosen).toMatchObject({ identity: { name: "Sam" }, reflections: [{ text: HOSTILE }] });
    expect(previewed()).toEqual([...fieldPaths(chosen).entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, count]) => `${path} (${count})`));
  });

  it("writes a Markdown portfolio whose user text is escaped", async () => {
    saveProgress({ [SLUG]: completed() });
    saveLedger({ ...emptyLedger(), reflections: [{ id: "00000000-0000-4000-8000-000000000001", text: HOSTILE, createdAt: AT }] });
    const blobs = captureDownloads();
    const user = userEvent.setup();
    renderAt("/passport/exports");
    await h1("Export and print");
    await user.click(screen.getByRole("checkbox", { name: /Your reflections/ }));
    await user.click(screen.getByRole("button", { name: "Download Markdown portfolio" }));
    const markdown = await blobs[0].text();
    expect(markdown).toContain("## Qualifications");
    expect(markdown).toContain("Internal learning record; not independently authenticated or externally accredited.");
    // Every angle bracket from the reflection is escaped.
    expect(markdown).not.toMatch(/(?<!\\)<(script|img|\/script)/);
    expect(markdown).toContain("\\<script\\>");
    expect(markdown).toContain("\\*\\*not bold\\*\\*");
  });
});

describe("import (P6-07-03, -04)", () => {
  const fileOf = (text: string, name = "passport.json") => new File([text], name, { type: "application/json" });
  /** The lesson as this browser's progress derives it, plus a lab run it doesn't have. */
  const fileRecords = () => [...completionEvidence({ version: 1, lessons: { [SLUG]: completed() } }), labRun(SLUG)];
  const exported = () => exportJson(buildExport(fileRecords(), emptyLedger(), { ...DEFAULT_EXPORT_OPTIONS, details: true }, AT));

  it("previews a file, then imports all of it on request, labelled imported", async () => {
    saveProgress({ [SLUG]: completed() });
    const user = userEvent.setup();
    renderAt("/passport/exports");
    await h1("Export and print");
    await user.upload(screen.getByLabelText(/Passport file/), fileOf(exported()));
    expect(await screen.findByRole("heading", { name: "Preview: passport.json" })).toBeInTheDocument();
    expect(screen.getByText("1 new evidence record to add, labelled imported")).toBeInTheDocument();
    expect(screen.getByText("1 evidence record already here (skipped)")).toBeInTheDocument();
    expect(storedLedger().imported).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByText("Imported 1 item from passport.json.")).toBeInTheDocument();
    expect(storedLedger().imported).toEqual([expect.objectContaining({ origin: "imported", integrity: "unverified", source: expect.objectContaining({ kind: "lab-run" }) })]);
  });

  it("rejects a file over 10 MiB without reading it, and malformed files without changing anything", async () => {
    const user = userEvent.setup();
    renderAt("/passport/exports");
    await h1("Export and print");
    const big = fileOf("{}");
    Object.defineProperty(big, "size", { value: MAX_IMPORT_BYTES + 1 });
    const read = vi.spyOn(big, "arrayBuffer");
    await user.upload(screen.getByLabelText(/Passport file/), big);
    expect(await screen.findByRole("alert")).toHaveTextContent("over 10 MiB");
    expect(read).not.toHaveBeenCalled();

    await user.upload(screen.getByLabelText(/Passport file/), fileOf(JSON.stringify({ version: 1, lessons: {} })));
    expect(await screen.findByRole("alert")).toHaveTextContent("isn't a Field Passport export");
    await user.upload(screen.getByLabelText(/Passport file/), fileOf(exported().replace('"completion"', '"completion", "html": "<b>x</b>"')));
    expect(await screen.findByRole("alert")).toHaveTextContent("doesn't match the passport's format");
    expect(localStorage.getItem(PASSPORT_STORAGE_KEY)).toBeNull();
  });

  it("refuses a stale preview and shows a fresh one", async () => {
    const user = userEvent.setup();
    renderAt("/passport/exports");
    await h1("Export and print");
    await user.upload(screen.getByLabelText(/Passport file/), fileOf(exported()));
    await screen.findByRole("heading", { name: "Preview: passport.json" });
    // Another tab imports the same file first.
    const other = buildExport(fileRecords(), emptyLedger(), { ...DEFAULT_EXPORT_OPTIONS, details: true }, AT);
    saveLedger({ ...emptyLedger(), revision: 1, imported: other.evidence.map((record) => ({ ...record, origin: "imported", integrity: "unverified" })) });
    await user.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByText(/Your passport changed since this preview, so nothing was imported/)).toBeInTheDocument();
    expect(screen.getByText("Nothing new to import.")).toBeInTheDocument();
  });
});

describe("reset (decision issue 383, item 5)", () => {
  it("resets after confirming, with the explanation and a backup offered first", async () => {
    saveLedger({ ...emptyLedger(), reflections: [{ id: "00000000-0000-4000-8000-000000000001", text: "note", createdAt: AT }] });
    const user = userEvent.setup();
    renderAt("/passport/exports");
    await h1("Export and print");
    expect(screen.getByText(/Evidence from your lessons, quizzes, challenges, labs and expeditions comes from your saved progress/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset the passport…" }));
    expect(screen.getByRole("heading", { name: "Reset the passport?" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Download a backup" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByText("The passport was reset in this browser.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset the passport…" })).toBeInTheDocument();
    expect(localStorage.getItem(PASSPORT_STORAGE_KEY)).toBeNull();
  });
});

describe("print (P6-07-07 to -09)", () => {
  it("prints the passport with versions, statuses, evidence summaries and the disclaimer, and a typed name as text", async () => {
    const user = userEvent.setup();
    renderAt("/passport/print");
    await h1("Field Passport");
    for (const section of ["Territory survey", "Qualification record", "Expedition record", "Competency ledger"]) {
      expect(screen.getByRole("heading", { level: 2, name: section })).toBeInTheDocument();
    }
    expect(screen.getAllByText(/definition version 1 · No evidence cited yet · Not (met|enough evidence) yet · Draft: not yet earnable/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Internal learning record: not independently authenticated/)).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Name to print (optional)" }), "<b>Sam</b>");
    expect(screen.getByText("<b>Sam</b>")).toBeInTheDocument();
    expect(document.querySelector("article b")).toBeNull();
  });

  it("prints one qualification, and an unknown one is not found", async () => {
    const { unmount } = renderAt("/passport/print/qualifications/Q-BR-001");
    await h1("Resilience Engineering");
    expect(screen.getByText(/Q-BR-001 · definition version 1/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Evidence summary" })).toBeInTheDocument();
    unmount();
    renderAt("/passport/print/qualifications/Q-NOPE");
    expect(await h1("Not in the passport")).toBeInTheDocument();
  });

  it.each([
    ["qualification", "Q-BR-001", "Qualification confirmation", "Resilience Engineering"],
    ["expedition", "seal-surviving-the-cascade", "Expedition confirmation", "Surviving the Cascade"],
  ])("prints a %s card", async (kind, id, label, title) => {
    renderAt(`/passport/print/cards/${kind}/${id}`);
    await h1(title);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText("Definition version 1")).toBeInTheDocument();
    expect(screen.getByText("Draft: not yet earnable")).toBeInTheDocument();
    expect(screen.getByText("Noir Forge · Faultline Frontier · Internal learning record · not a certification")).toBeInTheDocument();
    expect(document.querySelector("style")?.textContent).toContain("size: 5.5in 3.5in");
    // Issue 115: the text is set in the art's label zone, not beside it.
    const zone = document.querySelector("[data-label-zone]")!;
    expect(zone).toContainElement(screen.getByRole("heading", { level: 1, name: title }));
    expect(zone.parentElement?.querySelector("img")?.getAttribute("src")).toMatch(/card-/);
  });

  it("prints an experiment card for a lab run, and refuses other records or kinds", async () => {
    saveLedger({ ...emptyLedger(), imported: [IMPORTED_RUN] });
    const { unmount } = renderAt(`/passport/print/cards/experiment/${encodeURIComponent(IMPORTED_RUN.id)}`);
    await h1("Circuit Breaker Recovery: lab run");
    expect(screen.getByText("Run run-9")).toBeInTheDocument();
    expect(screen.getByText("Model model@1")).toBeInTheDocument();
    expect(screen.getByText(/Imported: not verified here/)).toBeInTheDocument();
    unmount();
    renderAt("/passport/print/cards/trophy/Q-BR-001");
    expect(await h1("Not in the passport")).toBeInTheDocument();
  });
});
