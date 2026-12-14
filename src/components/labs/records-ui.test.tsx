import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LAB_LIMITS } from "../../engine/scheduler";
import type { LabRecord } from "../../engine/records/record";
import { inProcessTransport } from "../../engine/worker/transport";
import { LabSchema, type Lab } from "../../schemas/lab";
import { LabWorkspace } from "./LabWorkspace";

/** A test-only Phantom POST lab with assertions (the pilot's real lab is content, ticket 90). */
const lab: Lab = LabSchema.parse({
  id: "phantom-post-test",
  lessonSlug: "duplicate-writes",
  title: "Phantom POST (test)",
  summary: "Test lab.",
  model: { id: "phantom-post", version: 1 },
  seed: 9,
  durationMs: 30_000,
  highlights: ["duplicateRows", "succeeded"],
  assertions: [
    { kind: "safety", id: "no-duplicates", description: "No key ever has two rows", metric: "duplicateRows", comparison: "<=", value: 0, assumptions: ["One key per logical operation"] },
    { kind: "liveness", id: "first-success", description: "Something succeeds within 5 s", metric: "succeeded", comparison: ">=", value: 1, withinMs: 5_000 },
  ],
});

async function finishedLab() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <LabWorkspace lab={lab} transport={inProcessTransport} />
    </MemoryRouter>,
  );
  await screen.findByText(/0\.0 s of 30\.0 s · Ready/);
  // Lose responses from the start, so retries duplicate rows without protection.
  const faults = screen.getByRole("region", { name: "Faults" });
  await user.selectOptions(within(faults).getByRole("combobox", { name: "Fault" }), "Lost responses");
  await user.click(within(faults).getByRole("checkbox", { name: "Lasts until the run ends" }));
  await user.click(within(faults).getByRole("button", { name: "Plan for the next restart" }));
  await user.click(screen.getByRole("button", { name: "Restart with these settings" }));
  await screen.findByText(/0\.0 s of 30\.0 s · Ready/);
  await user.click(screen.getByRole("button", { name: "Skip to end" }));
  await screen.findByText(/30\.0 s of 30\.0 s · Finished/);
  return user;
}

const records = () => screen.getByRole("region", { name: "Records and comparison" });

function capturedDownload() {
  let blob: Blob | null = null;
  let name = "";
  vi.spyOn(URL, "createObjectURL").mockImplementation((value) => {
    blob = value as Blob;
    return "blob:test";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    name = this.download;
  });
  return { text: async () => blob!.text(), name: () => name };
}

const upload = (text: string, name = "record.json") => {
  const input = within(records()).getByLabelText("Import a record as the baseline");
  fireEvent.change(input, { target: { files: [new File([text], name, { type: "application/json" })] } });
};

afterEach(() => vi.restoreAllMocks());

describe("assertions in the report (ticket 105)", () => {
  it("shows each outcome, its evidence and assumptions, re-executed from the record", async () => {
    await finishedLab();
    const report = screen.getByRole("region", { name: "Run report" });
    const safety = within(report).getByText("No key ever has two rows").closest("li")!;
    expect(safety).toHaveTextContent("Failed");
    expect(safety).toHaveTextContent(/Counterexample: duplicateRows was 1 after event \d+/);
    expect(safety).toHaveTextContent(/Evidence: e\d+/);
    expect(safety).toHaveTextContent("Assumes: One key per logical operation.");
    // Every response is lost from the start, so nothing is known to succeed in time.
    expect(within(report).getByText("Something succeeds within 5 s").closest("li")).toHaveTextContent(/Failed.*succeeded >= 1 never held by 5000 ms\./);
    expect(report).toHaveTextContent("None of them changes the lesson's completion.");
  });
});

describe("records: export, import and comparison (ticket 105)", () => {
  it("downloads the record, and importing it back re-executes and matches", async () => {
    const user = await finishedLab();
    const download = capturedDownload();
    await user.click(within(records()).getByRole("button", { name: "Download this run's record" }));
    expect(download.name()).toMatch(/^phantom-post-test-seed-9-[0-9a-f]{8}\.json$/);
    const text = await download.text();
    const record = JSON.parse(text) as LabRecord;
    expect(record.schemaVersion).toBe(1);
    expect(record.inputs.faults).toHaveLength(1);

    upload(text);
    expect(await within(records()).findByText("Imported and re-executed: the results match the file. It's now the baseline.")).toBeInTheDocument();
    const table = within(records()).getByRole("table", { name: /Final readings/ });
    expect(within(table).getByRole("row", { name: /Duplicate rows/ })).toHaveTextContent(/none/);
  });

  it("ignores a tampered verdict and lists what didn't match", async () => {
    const user = await finishedLab();
    const download = capturedDownload();
    await user.click(within(records()).getByRole("button", { name: "Download this run's record" }));
    const record = JSON.parse(await download.text()) as LabRecord;
    record.results.assertions[0].outcome = "passed";
    upload(JSON.stringify(record));
    expect(await within(records()).findByText("assertion no-duplicates: the file says passed, re-execution gives failed")).toBeInTheDocument();
  });

  it("rejects a file over the limit without reading it, and explains other rejections", async () => {
    await finishedLab();
    const huge = new File(["{}"], "huge.json");
    Object.defineProperty(huge, "size", { value: LAB_LIMITS.maxImportBytes + 1 });
    const read = vi.spyOn(huge, "text");
    fireEvent.change(within(records()).getByLabelText("Import a record as the baseline"), { target: { files: [huge] } });
    expect(await within(records()).findByRole("alert")).toHaveTextContent("The file is 10.0 MB; the limit is 10 MB.");
    expect(read).not.toHaveBeenCalled();

    upload("{nope");
    await waitFor(() => expect(within(records()).getByRole("alert")).toHaveTextContent("The file isn't valid JSON."));
  });

  it("keeps this run as the baseline and compares a changed run with it", async () => {
    const user = await finishedLab();
    await user.click(within(records()).getByRole("button", { name: "Keep as baseline" }));
    await user.selectOptions(screen.getByRole("combobox", { name: /Protection|protection/ }), "unique-key");
    await user.click(screen.getByRole("button", { name: "Restart with these settings" }));
    await screen.findByText(/0\.0 s of 30\.0 s · Ready/);
    expect(within(records()).queryByRole("table")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Skip to end" }));
    await screen.findByText(/30\.0 s of 30\.0 s · Finished/);

    const panel = records();
    expect(panel).toHaveTextContent(/Changed: .* from none to unique-key\./);
    const duplicates = within(within(panel).getByRole("table")).getByRole("row", { name: /Duplicate rows/ });
    expect(duplicates).toHaveTextContent(/-\d+ rows/);
    expect(duplicates).toHaveTextContent("-100%");
  });
});
