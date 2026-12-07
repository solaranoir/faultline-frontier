import type { ConceptId } from "../concepts";

/**
 * The concepts each expedition test assesses (ADR 0005 §9, #180), by
 * expedition slug, then pytest test ID. The single source: the expedition
 * content reads its tests' concepts from here, and the Marshal's Log reads
 * them without loading the expedition content (ADR 0005 §10).
 */
export const expeditionTestConcepts: Readonly<Record<string, Readonly<Record<string, readonly ConceptId[]>>>> = {
  "land-office": {
    office_files_a_claim: ["C-FG-03", "C-XT-02"],
    office_looks_up_a_claim: ["C-FG-03"],
    office_rejects_a_bad_filing: ["C-XT-02"],
    office_unknown_plot_is_404: ["C-FG-03"],
    ledger_keeps_claims: ["C-PF-02"],
    ledger_one_owner_per_plot: ["C-PF-03", "C-XT-02"],
    ledger_retry_is_idempotent: ["C-PF-01"],
    ledger_key_reused_for_another_plot: ["C-PF-01"],
    rush_threads_one_winner: ["C-DC-03"],
    rush_async_one_winner: ["C-DC-03", "C-FG-01"],
    rush_no_lost_or_double_claims: ["C-DC-03", "C-XT-02"],
    fire_crash_after_fee: ["C-PF-02", "C-XT-01"],
    fire_timeout_after_commit: ["C-PF-01", "C-SB-02"],
    fire_retry_after_crash: ["C-PF-01", "C-BR-03"],
    fire_reconcile_is_idempotent: ["C-BR-03", "C-PF-01", "C-SB-03"],
  },
};
