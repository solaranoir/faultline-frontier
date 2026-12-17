import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { useProgress } from "../../progress/ProgressProvider";
import { buildEvidenceIndex } from "../../passport/evidence";
import { createLedgerRepository, type CommitFailure, type LedgerRepository } from "../../passport/persistence/repository";
import { eligibleAwards, evaluatePassport, issueAwards, type Registry } from "../../passport/rules";
import { PassportContext } from "./passport-state";
import { REGISTRY } from "./passport-registry";

/**
 * The passport's state, shared by every passport page (7.6, issue 91):
 * progress → evidence index → evaluation, plus the ledger. Awards are
 * recorded automatically while a passport page is open (decision issue 380,
 * item 4), idempotently, through the ledger's compare-and-swap.
 */

let shared: LedgerRepository | null = null;
const defaultRepository = () => (shared ??= createLedgerRepository());

export function PassportProvider({ repository, registry = REGISTRY, children }: { repository?: LedgerRepository; registry?: Registry; children: ReactNode }) {
  const repo = useMemo(() => repository ?? defaultRepository(), [repository]);
  const { progress, loadStatus } = useProgress();
  const [ledger, setLedger] = useState(() => repo.read());
  const [mode, setMode] = useState(() => repo.mode());
  const [issueFailure, setIssueFailure] = useState<CommitFailure | null>(null);

  const refresh = useCallback(() => {
    setLedger(repo.read());
    setMode(repo.mode());
  }, [repo]);

  // Another tab changed the ledger.
  useEffect(() => repo.subscribe(refresh), [repo, refresh]);

  const index = useMemo(() => buildEvidenceIndex(progress, loadStatus, ledger), [progress, loadStatus, ledger]);
  const evaluation = useMemo(() => evaluatePassport(registry, index), [registry, index]);

  useEffect(() => {
    let cancelled = false;
    void eligibleAwards(registry, evaluation, new Date().toISOString()).then((candidates) => {
      if (cancelled || candidates.length === 0) return;
      const result = issueAwards(repo, candidates);
      setIssueFailure(result.ok ? null : result.reason);
      if (result.ok && result.issued.length > 0) setLedger(result.ledger);
      setMode(repo.mode());
    });
    return () => {
      cancelled = true;
    };
  }, [registry, evaluation, repo]);

  const value = useMemo(
    () => ({ loadStatus, index, evaluation, ledger, mode, issueFailure, repository: repo, refresh }),
    [loadStatus, index, evaluation, ledger, mode, issueFailure, repo, refresh],
  );
  return <PassportContext.Provider value={value}>{children}</PassportContext.Provider>;
}
