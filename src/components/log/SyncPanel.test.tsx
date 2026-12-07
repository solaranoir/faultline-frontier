import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ProgressProvider } from "../../progress/ProgressProvider";
import { PROGRESS_STORAGE_KEY } from "../../progress/progress-storage";
import { formatCode, learnerIdFor } from "../../sync/recovery-code";
import { SYNC_STORAGE_KEY } from "../../sync/sync-state";
import { SyncProvider } from "../../sync/SyncProvider";
import type { LogClient } from "../../sync/log-client";
import { FakeLog } from "../../sync/testing/fake-log";
import { MarshalsLogPage } from "./MarshalsLogPage";

const SECRET = "AAAAABBBBBCCCCCDDDDDEEEEEE";

function renderLog(client: LogClient | null) {
  return render(
    <MemoryRouter>
      <ProgressProvider>
        <SyncProvider client={client}>
          <MarshalsLogPage />
        </SyncProvider>
      </ProgressProvider>
    </MemoryRouter>
  );
}

const panel = () => screen.getByRole("region", { name: "Sync across devices" });
const quizAttempt = { id: "00000000-0000-4000-8000-000000000001", score: 100, passed: true, completedAt: "2027-03-01T00:00:00.000Z" };

describe("Sync across devices", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("isn't offered when this deployment has no learner log", () => {
    renderLog(null);
    expect(screen.queryByRole("region", { name: "Sync across devices" })).toBeNull();
  });

  it("turns on only after the learner types back the last group of their code", async () => {
    const log = new FakeLog();
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ version: 1, lessons: { "stale-marshal": { quizAttempts: [quizAttempt], challengeAttempts: [] } } }));
    renderLog(log.client());
    await userEvent.click(within(panel()).getByRole("button", { name: "Turn on sync" }));
    expect(within(panel()).getByRole("heading", { name: "Your recovery code" })).toHaveFocus();
    const code = within(panel()).getByLabelText(/^Recovery code:/).textContent!;
    expect(code).toMatch(/^[A-Z2-7]{5}(-[A-Z2-7]{5}){3}-[A-Z2-7]{6}$/);

    const confirm = within(panel()).getByLabelText(/type the last group/);
    await userEvent.type(confirm, "WRONG1");
    await userEvent.click(within(panel()).getByRole("button", { name: "I've saved it: turn on sync" }));
    expect(within(panel()).getByRole("alert")).toHaveTextContent("That doesn't match.");
    expect(confirm).toHaveAttribute("aria-invalid", "true");
    expect(log.learners.size).toBe(0);

    await userEvent.clear(confirm);
    await userEvent.type(confirm, code.split("-").at(-1)!.toLowerCase());
    await userEvent.click(within(panel()).getByRole("button", { name: "I've saved it: turn on sync" }));
    await waitFor(() => expect(within(panel()).getByRole("status")).toHaveTextContent("Synced just now."));
    const id = await learnerIdFor(code.replace(/-/g, ""));
    expect(log.stored(id).map((r) => r.kind)).toEqual(["quiz-attempt"]);
  });

  it("restores history from a code, and says plainly when a code isn't known", async () => {
    const log = new FakeLog();
    const id = await learnerIdFor(SECRET);
    log.register(id, SECRET);
    log.push(id, SECRET, [{ kind: "quiz-attempt", slug: "stale-marshal", body: quizAttempt }]);
    renderLog(log.client());
    await userEvent.click(within(panel()).getByRole("button", { name: "Use a code from another device" }));
    const input = within(panel()).getByLabelText("Recovery code");

    await userEvent.type(input, "not a code");
    await userEvent.click(within(panel()).getByRole("button", { name: "Restore my history" }));
    expect(within(panel()).getByRole("alert")).toHaveTextContent("That isn't a recovery code.");

    await userEvent.clear(input);
    await userEvent.type(input, formatCode("ZZZZZBBBBBCCCCCDDDDDEEEEEE"));
    await userEvent.click(within(panel()).getByRole("button", { name: "Restore my history" }));
    expect(await within(panel()).findByText("That code doesn't match any synced history. Check it and try again.")).toBeVisible();

    await userEvent.clear(input);
    await userEvent.type(input, formatCode(SECRET).toLowerCase());
    await userEvent.click(within(panel()).getByRole("button", { name: "Restore my history" }));
    await waitFor(() => expect(within(panel()).getByRole("status")).toHaveTextContent("Synced just now."));
    expect(screen.getByRole("region", { name: "Attempts" })).toHaveTextContent("1 attempt");
  });

  it("shows offline and error states without alarm, with a retry", async () => {
    const log = new FakeLog();
    const id = await learnerIdFor(SECRET);
    log.register(id, SECRET);
    localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify({ version: 1, learnerId: id, secret: SECRET, cursor: 0, pushed: [] }));
    let offline = true;
    renderLog(log.client(() => offline));
    await waitFor(() =>
      expect(within(panel()).getByRole("status")).toHaveTextContent(
        "Offline. Your progress is saved in this browser and will sync when you're back online."
      )
    );
    offline = false;
    await userEvent.click(within(panel()).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(within(panel()).getByRole("status")).toHaveTextContent("Synced just now."));
    expect(panel().textContent).not.toMatch(/\b(warning|danger|failed|lost)\b/i);
  });

  it("signs out keeping local progress, or deletes the synced copy", async () => {
    const log = new FakeLog();
    const id = await learnerIdFor(SECRET);
    log.register(id, SECRET);
    localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify({ version: 1, learnerId: id, secret: SECRET, cursor: 0, pushed: [] }));
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ version: 1, lessons: { "stale-marshal": { quizAttempts: [quizAttempt], challengeAttempts: [] } } }));
    const view = renderLog(log.client());
    await waitFor(() => expect(within(panel()).getByRole("status")).toHaveTextContent("Synced just now."));

    const trigger = within(panel()).getByRole("button", { name: "Sign out of this device…" });
    await userEvent.click(trigger);
    expect(within(panel()).getByRole("heading", { name: "Sign out of sync on this device?" })).toHaveFocus();
    await userEvent.click(within(panel()).getByRole("button", { name: "Cancel" }));
    expect(trigger).toHaveFocus();
    await userEvent.click(trigger);
    await userEvent.click(within(panel()).getByRole("button", { name: "Sign out, keep progress here" }));
    expect(within(panel()).getByRole("button", { name: "Turn on sync" })).toBeVisible();
    expect(localStorage.getItem(SYNC_STORAGE_KEY)).toBeNull();
    expect(screen.getByRole("region", { name: "Attempts" })).toHaveTextContent("1 attempt");
    expect(log.stored(id)).toHaveLength(1);
    view.unmount();

    localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify({ version: 1, learnerId: id, secret: SECRET, cursor: 0, pushed: [] }));
    renderLog(log.client());
    await waitFor(() => expect(within(panel()).getByRole("status")).toHaveTextContent("Synced"));
    await userEvent.click(within(panel()).getByRole("button", { name: "Delete my synced data…" }));
    await userEvent.click(within(panel()).getByRole("button", { name: "Delete synced data" }));
    await waitFor(() => expect(log.learners.has(id)).toBe(false));
    expect(within(panel()).getByRole("button", { name: "Turn on sync" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Attempts" })).toHaveTextContent("1 attempt");
  });

  it("the log's delete turns sync off too, so the server copy can't bring it back", async () => {
    const log = new FakeLog();
    const id = await learnerIdFor(SECRET);
    log.register(id, SECRET);
    localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify({ version: 1, learnerId: id, secret: SECRET, cursor: 0, pushed: [] }));
    renderLog(log.client());
    await waitFor(() => expect(within(panel()).getByRole("status")).toHaveTextContent("Synced"));
    const data = screen.getByRole("region", { name: "Your data" });
    await userEvent.click(within(data).getByRole("button", { name: "Delete my progress…" }));
    expect(data).toHaveTextContent("stored in this browser and synced as set out above");
    expect(data).toHaveTextContent("Sync will be turned off on this device.");
    await userEvent.click(within(data).getByRole("button", { name: "Delete everything" }));
    expect(localStorage.getItem(SYNC_STORAGE_KEY)).toBeNull();
    expect(log.learners.has(id)).toBe(true);
  });
});
