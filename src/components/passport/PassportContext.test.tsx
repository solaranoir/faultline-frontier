import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { LEVELS, type CompetencyDefinition } from "../../passport/definitions";
import { createLedgerRepository } from "../../passport/persistence/repository";
import { ProgressProvider } from "../../progress/ProgressProvider";
import type { Progress } from "../../progress/progress-schema";
import { PROGRESS_STORAGE_KEY } from "../../progress/progress-storage";
import { PassportProvider } from "./PassportContext";
import { usePassport } from "./passport-state";

/** Automatic, idempotent award recording while a passport page is open (decision issue 380, item 4). */

const AT = "2027-03-01T00:00:00.000Z";

const competency = (status: CompetencyDefinition["status"]): CompetencyDefinition => ({
  id: "C-BR-01",
  version: 1,
  status,
  title: "Breakers",
  domain: "breaker-ridge",
  levels: Object.fromEntries(
    LEVELS.map((level) => [
      level,
      { type: "evidence", id: `C/${level}`, match: "lesson-completed", items: [level === "introduced" ? "circuit-breaker-recovery" : "graceful-degradation"], atLeast: 1, distinct: "item" },
    ]),
  ) as unknown as CompetencyDefinition["levels"],
});

function Awards() {
  const { ledger } = usePassport();
  return <output data-testid="awards">{ledger.awards.map((award) => award.id).join(",")}</output>;
}

function renderWith(status: CompetencyDefinition["status"], repository = createLedgerRepository({ storage: localStorage })) {
  render(
    <ProgressProvider>
      <PassportProvider repository={repository} registry={{ competencies: [competency(status)], qualifications: [] }}>
        <Awards />
      </PassportProvider>
    </ProgressProvider>,
  );
  return repository;
}

beforeEach(() => {
  localStorage.clear();
  const progress: Progress = { version: 1, lessons: { "circuit-breaker-recovery": { lessonCompletedAt: AT, quizAttempts: [], challengeAttempts: [] } } };
  localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
});

describe("PassportProvider", () => {
  it("records what a published definition's evaluation earns, once", async () => {
    const repository = renderWith("published");
    await waitFor(() => expect(screen.getByTestId("awards")).toHaveTextContent("C-BR-01@1/introduced"));
    expect(repository.read().awards).toHaveLength(1);
    expect(repository.read().revision).toBe(1);
  });

  it("records nothing for a draft", async () => {
    const repository = renderWith("draft");
    // Give the asynchronous digest a chance to run.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(repository.read().awards).toEqual([]);
  });

  it("doesn't record again when another page opens the passport", async () => {
    const repository = renderWith("published");
    await waitFor(() => expect(repository.read().awards).toHaveLength(1));
    renderWith("published", repository);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(repository.read().revision).toBe(1);
  });
});
