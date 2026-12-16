import { createContext, useContext } from "react";

import type { ProgressLoadStatus } from "../../progress/progress-storage";
import type { EvidenceIndex } from "../../passport/evidence";
import type { Ledger } from "../../passport/persistence/ledger";
import type { CommitFailure, LedgerMode } from "../../passport/persistence/repository";
import type { PassportEvaluation } from "../../passport/rules";

/** The passport's shared state; `PassportProvider` supplies it. */
export type PassportState = {
  loadStatus: ProgressLoadStatus;
  index: EvidenceIndex;
  evaluation: PassportEvaluation;
  ledger: Ledger;
  mode: LedgerMode;
  /** Why the last attempt to record awards failed, if it did. */
  issueFailure: CommitFailure | null;
};

export const PassportContext = createContext<PassportState | null>(null);

export function usePassport(): PassportState {
  const value = useContext(PassportContext);
  if (!value) throw new Error("usePassport needs a PassportProvider");
  return value;
}
