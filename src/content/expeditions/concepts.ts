import type { ConceptId } from "../concepts";

/**
 * What the Marshal's Log needs to know about each expedition test (ADR 0005
 * §9, #180), by expedition slug, then pytest test ID: its stage, name,
 * whether it's hidden, and the concepts it assesses. The single source for
 * names and concepts: the expedition content reads them from here, so the log
 * never loads the expedition chunk (ADR 0005 §10). expeditions.test.ts checks
 * stages and visibility against the runner's manifest.
 */
export type ExpeditionTestSummary = {
  stageId: string;
  name: string;
  hidden: boolean;
  concepts: readonly ConceptId[];
};

export const expeditionTests: Readonly<Record<string, Readonly<Record<string, ExpeditionTestSummary>>>> = {
  "land-office": {
    office_files_a_claim: { stageId: "stage-1-office", name: "Filing a claim", hidden: false, concepts: ["C-FG-03", "C-XT-02"] },
    office_looks_up_a_claim: { stageId: "stage-1-office", name: "Looking up a claim", hidden: false, concepts: ["C-FG-03"] },
    office_rejects_a_bad_filing: { stageId: "stage-1-office", name: "Bad filings", hidden: false, concepts: ["C-XT-02"] },
    office_unknown_plot_is_404: { stageId: "stage-1-office", name: "Unclaimed plots", hidden: true, concepts: ["C-FG-03"] },
    ledger_keeps_claims: { stageId: "stage-2-ledger", name: "Claims are kept", hidden: false, concepts: ["C-PF-02"] },
    ledger_one_owner_per_plot: { stageId: "stage-2-ledger", name: "One owner per plot", hidden: false, concepts: ["C-PF-03", "C-XT-02"] },
    ledger_retry_is_idempotent: { stageId: "stage-2-ledger", name: "Retries are safe", hidden: false, concepts: ["C-PF-01"] },
    ledger_key_reused_for_another_plot: { stageId: "stage-2-ledger", name: "Reused keys", hidden: true, concepts: ["C-PF-01"] },
    rush_threads_one_winner: { stageId: "stage-3-rush", name: "Threads racing", hidden: false, concepts: ["C-DC-03"] },
    rush_async_one_winner: { stageId: "stage-3-rush", name: "Requests racing", hidden: false, concepts: ["C-DC-03", "C-FG-01"] },
    rush_no_lost_or_double_claims: { stageId: "stage-3-rush", name: "Nothing lost, nothing doubled", hidden: true, concepts: ["C-DC-03", "C-XT-02"] },
    fire_crash_after_fee: { stageId: "stage-4-fire", name: "Crash after the fee", hidden: false, concepts: ["C-PF-02", "C-XT-01"] },
    fire_timeout_after_commit: { stageId: "stage-4-fire", name: "Reply lost after commit", hidden: false, concepts: ["C-PF-01", "C-SB-02"] },
    fire_retry_after_crash: { stageId: "stage-4-fire", name: "Retry after a crash", hidden: false, concepts: ["C-PF-01", "C-BR-03"] },
    fire_reconcile_is_idempotent: { stageId: "stage-4-fire", name: "Reconcile twice", hidden: true, concepts: ["C-BR-03", "C-PF-01", "C-SB-03"] },
  },
};

/** The concepts an expedition test assesses; none for an unknown test. */
export const expeditionTestConcepts = (slug: string, testId: string): readonly ConceptId[] =>
  expeditionTests[slug]?.[testId]?.concepts ?? [];
