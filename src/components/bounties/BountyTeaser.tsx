import { localDateIn } from "../../bounties/ledger";
import { peekLedger } from "../../bounties/ledger-storage";
import { systemClock } from "../../bounties/useBountyLedger";
import { ButtonLink } from "../ui/Button";
import { Panel } from "../ui/Panel";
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
    <Panel
      as="section"
      aria-labelledby="bounty-teaser-heading"
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <div className="min-w-0 space-y-1">
        <h2 id="bounty-teaser-heading" className="font-display text-card font-bold text-ff-heading">
          Today's bounty
        </h2>
        <p className="text-caption text-ff-muted [overflow-wrap:anywhere]">
          {row ? `${row.snapshot.title} (${STATUS_NAMES[row.status]})` : "A bounty is waiting on the board."}
        </p>
      </div>
      <ButtonLink to="/bounties" variant="secondary">
        {row ? "Open the Bounty Board" : "See today's bounty"}
      </ButtonLink>
    </Panel>
  );
}
