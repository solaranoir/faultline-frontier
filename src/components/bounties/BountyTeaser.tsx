import { Link } from "react-router-dom";

import { localDateIn } from "../../bounties/ledger";
import { peekLedger } from "../../bounties/ledger-storage";
import { systemClock } from "../../bounties/useBountyLedger";
import { STATUS_NAMES } from "./bounty-copy";

/**
 * A plain link to the board for the trail page (ADR 0003, Deferred: the 7.2
 * home slot comes later). It only reads the ledger: visiting the trail never
 * assigns a bounty, because only days the board was opened get one (§5).
 */
export function BountyTeaser() {
  const ledger = peekLedger(localStorage);
  const today = localDateIn(systemClock.now(), systemClock.timeZone());
  const row = ledger?.assignments.find((assignment) => assignment.localDate === today);

  return (
    <section
      aria-labelledby="bounty-teaser-heading"
      className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-ff-heading bg-ff-surface p-5"
    >
      <div className="min-w-0 space-y-1">
        <h2 id="bounty-teaser-heading" className="text-lg font-semibold text-ff-heading">
          Today's bounty
        </h2>
        <p className="break-words text-ff-text">
          {row ? `${row.snapshot.title} (${STATUS_NAMES[row.status]})` : "A bounty is waiting on the board."}
        </p>
      </div>
      <Link
        to="/bounties"
        className="inline-flex min-h-11 items-center rounded-control bg-ff-accent px-4 py-2 font-semibold text-ff-accent-foreground hover:shadow-[inset_0_0_0_2px_currentColor]"
      >
        {row ? "Open the Bounty Board" : "See today's bounty"}
      </Link>
    </section>
  );
}
