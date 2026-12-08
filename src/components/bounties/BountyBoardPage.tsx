import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Breadcrumb } from "../ui/Breadcrumb";
import { Button, ButtonLink } from "../ui/Button";
import { Callout } from "../ui/Callout";
import { Chip } from "../ui/Chip";
import { Icon, type IconName } from "../ui/Icon";
import { PageMain } from "../ui/layout";
import { TextLink } from "../ui/lists";
import { Panel } from "../ui/Panel";
import { ProgressBar } from "../ui/ProgressBar";
import { useDocumentTitle } from "../ui/use-document-title";

import { getClaimsByRank, getTotalPoints, type Today } from "../../bounties/ledger";
import { BOUNTY_RANKS } from "../../schemas/bounty";
import type { Assignment, AssignmentStatus, Ledger } from "../../bounties/ledger-schema";
import { getRankProgress } from "../../bounties/rank";
import { nextUnlock } from "../../bounties/unlock";
import { bounties } from "../../content/bounties";
import { getLearningModule, getLessonPath } from "../../content/registry";
import { useProgress } from "../../progress/ProgressProvider";
import type { BountyRank } from "../../schemas/bounty";
import { useBountyLedger, type LedgerClock } from "../../bounties/useBountyLedger";
import {
  formatDay,
  formatWeek,
  isLowerRankReason,
  KIND_NAMES,
  lateClaimUntil,
  RANK_MEANINGS,
  RANK_NAMES,
  reasonText,
  STATUS_NAMES,
  unlockText,
  viewRow,
  weekStart,
} from "./bounty-copy";

const ANNOUNCED_KEY = "faultline-frontier:bounty-board:announced";

const sectionHeading = "font-display text-section font-bold text-ff-heading";

/** The status is the chip's text; the icon and the edge colour only repeat it. */
const STATUS_ICONS: Record<AssignmentStatus, { name: IconName; tone: string }> = {
  assigned: { name: "clock", tone: "border-ff-accent" },
  claimed: { name: "check", tone: "border-ff-success" },
  "claimed-late": { name: "check", tone: "border-ff-success" },
  expired: { name: "minus", tone: "text-ff-muted" },
};

function StatusBadge({ status }: { status: AssignmentStatus }) {
  const { name, tone } = STATUS_ICONS[status];
  return (
    <Chip icon={name} className={`shrink-0 normal-case ${tone}`}>
      {STATUS_NAMES[status]}
    </Chip>
  );
}

function Notices({ today, recovered, saved }: { today: Today; recovered: boolean; saved: boolean }) {
  if (!recovered && saved && today.kind !== "clock-behind") return null;
  return (
    <div className="space-y-3">
      {recovered && (
        <Callout variant="warning" label="Notice" as="div">
          <p role="status">
            Your saved bounty history couldn't be read, so it was set aside and a new history started. A copy of the
            old data was kept in this browser.
          </p>
        </Callout>
      )}
      {!saved && (
        <Callout variant="warning" label="Notice" as="div">
          <p role="status">
            This browser isn't letting the board save right now, so today's bounty may change if you reload.
          </p>
        </Callout>
      )}
      {today.kind === "clock-behind" && (
        <Callout variant="warning" label="Notice" as="div">
          <p role="status">
            Your device's date ({formatDay(today.localDate)}) is earlier than your latest bounty (
            {formatDay(today.assignment.localDate)}), so that bounty is shown and no new one is assigned until the
            date catches up.
          </p>
        </Callout>
      )}
    </div>
  );
}

function rankUp(ledger: Ledger, row: Assignment): string | null {
  if (row.status !== "claimed" && row.status !== "claimed-late") return null;
  const after = getClaimsByRank(ledger);
  const before = { ...after, [row.snapshot.rank]: after[row.snapshot.rank] - 1 };
  const was = getRankProgress(before).rank;
  const now = getRankProgress(after).rank;
  return was === now ? null : RANK_NAMES[now];
}

function TodayCard({ ledger, today }: { ledger: Ledger; today: Today }) {
  const live = useRef<HTMLParagraphElement>(null);
  const row = today.kind === "none-eligible" ? null : today.assignment;
  const claimed = row?.status === "claimed" || row?.status === "claimed-late";
  const promotedTo = row ? rankUp(ledger, row) : null;

  // The claim moment is announced once per claimed day, politely.
  useEffect(() => {
    if (!row || !claimed || !live.current) return;
    const key = `${row.localDate}:${row.status}`;
    try {
      if (sessionStorage.getItem(ANNOUNCED_KEY) === key) return;
      sessionStorage.setItem(ANNOUNCED_KEY, key);
    } catch {
      // Without session storage, announce anyway.
    }
    live.current.textContent =
      `Bounty claimed: ${row.snapshot.title}. Reward: ${row.snapshot.reward.title}.` +
      (promotedTo ? ` You're now a ${promotedTo}.` : "");
  }, [row, claimed, promotedTo]);

  return (
    <Panel as="section" aria-labelledby="today-heading" className="space-y-4">
      <p ref={live} role="status" aria-live="polite" className="sr-only" />
      <h2 id="today-heading" className={sectionHeading}>
        Today's bounty
      </h2>

      {row ? (
        <AssignmentDetails row={row} claimed={claimed} promotedTo={promotedTo} />
      ) : (
        <NoBounty rank={today.kind === "none-eligible" ? today.rank : "greenhorn"} />
      )}
    </Panel>
  );
}

function AssignmentDetails({
  row,
  claimed,
  promotedTo,
}: {
  row: Assignment;
  claimed: boolean;
  promotedTo: string | null;
}) {
  const view = viewRow(row);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 font-mono text-meta uppercase text-ff-muted">
        <span>{KIND_NAMES[view.kind]}</span>
        <span aria-hidden="true">·</span>
        <span>{RANK_NAMES[view.rank]} bounty</span>
        <span aria-hidden="true">·</span>
        <span>{formatDay(row.localDate)}</span>
        <StatusBadge status={row.status} />
      </div>

      <h3 className="font-display text-card font-bold text-ff-heading [overflow-wrap:anywhere]">{view.title}</h3>
      {row.reason && isLowerRankReason(row.reason.code) && !claimed && <UnlockNote rank={row.reason.rank} />}
      {view.brief && <p className="max-w-reading text-body">{view.brief}</p>}
      <p className="text-caption">
        <span className="font-semibold">Lesson: </span>
        {view.lessonTitle}
      </p>
      <p className="text-caption">
        <span className="font-semibold">Reward: </span>
        {view.rewardTitle}
      </p>

      {claimed && (
        <div className="rounded-control border border-l-4 border-ff-border border-l-ff-success bg-ff-elevated p-4">
          <p className="flex items-start gap-2 font-semibold">
            <Icon name="check" className="mt-1 text-ff-success" />
            <span>
              {row.status === "claimed-late" ? "Claimed late" : "Claimed"}: you earned “{view.rewardTitle}”.
            </span>
          </p>
          {promotedTo && <p className="mt-1 pl-6">You're now a {promotedTo}.</p>}
        </div>
      )}

      <p>
        <ButtonLink to={view.path} variant={claimed ? "secondary" : "primary"}>
          {claimed ? `${view.action} again` : view.action}
        </ButtonLink>
      </p>

      {row.reason && (
        <details className="rounded-control border border-ff-border p-4">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Why this bounty?</summary>
          <div className="mt-2 space-y-2 text-caption">
            <p>{reasonText(row.reason.code, row.reason.rank)}</p>
            <p>
              Picked from {row.reason.tierSize} bount{row.reason.tierSize === 1 ? "y" : "ies"} open to you that day.
              A bounty isn't offered again within two weeks.
            </p>
            {view.requires.length > 0 && (
              <p>Open to you because you finished: {view.requires.map((lesson) => lesson.title).join(", ")}.</p>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

/** The lesson that opens work at the learner's rank, from current progress. */
function useUnlockHint(rank: BountyRank) {
  const { progress } = useProgress();
  return useMemo(() => nextUnlock(rank, bounties, progress), [rank, progress]);
}

function LessonLink({ slug, primary }: { slug: string; primary: boolean }) {
  return (
    <ButtonLink to={getLessonPath(slug)} variant={primary ? "primary" : "secondary"}>
      Go to “{getLearningModule(slug)?.lesson.title ?? slug}”
    </ButtonLink>
  );
}

/** Shown when today's bounty comes from an earlier rank: why, and what opens work at the learner's rank. */
function UnlockNote({ rank }: { rank: BountyRank }) {
  const hint = useUnlockHint(rank);
  return (
    <Callout variant="tip" label="Earlier rank" as="div">
      <div className="space-y-3">
        <p>
          No {RANK_NAMES[rank]} bounty is available to you today, so this one is from an earlier rank.{" "}
          {unlockText(rank, hint)}
        </p>
        {hint && (
          <p>
            <LessonLink slug={hint.slug} primary={false} />
          </p>
        )}
      </div>
    </Callout>
  );
}

function NoBounty({ rank }: { rank: BountyRank }) {
  const hint = useUnlockHint(rank);
  return (
    <div className="space-y-3">
      <p>There's no bounty for you today.</p>
      <p className="max-w-reading text-ff-muted">{unlockText(rank, hint)}</p>
      <p>
        {hint ? <LessonLink slug={hint.slug} primary /> : <ButtonLink to="/">Continue the trail</ButtonLink>}
      </p>
    </div>
  );
}

function RankPanel({ ledger }: { ledger: Ledger }) {
  const progress = getRankProgress(getClaimsByRank(ledger));
  return (
    <Panel as="section" aria-labelledby="rank-heading" className="space-y-4">
      <h2 id="rank-heading" className={sectionHeading}>
        Your rank: {RANK_NAMES[progress.rank]}
      </h2>
      {progress.next ? (
        <div className="space-y-2">
          <ProgressBar
            label={`Claims toward ${RANK_NAMES[progress.next]}`}
            value={progress.claimsAtRank}
            max={progress.claimsNeeded}
            valueText={`${progress.claimsAtRank} of ${progress.claimsNeeded}`}
          />
          <p className="text-caption">
            {progress.claimsAtRank} of {progress.claimsNeeded} {RANK_NAMES[progress.rank]} bounties claimed toward{" "}
            {RANK_NAMES[progress.next]}. Late claims count.
          </p>
        </div>
      ) : (
        <p>Marshal is the top rank.</p>
      )}
      <dl className="grid gap-3 sm:grid-cols-3">
        {BOUNTY_RANKS.map((rank) => (
          <div
            key={rank}
            className={`rounded-control border p-3 ${
              rank === progress.rank ? "border-ff-accent bg-ff-selected" : "border-ff-border bg-ff-elevated"
            }`}
          >
            <dt className="font-display text-card font-bold text-ff-heading">
              {RANK_NAMES[rank]}
              {rank === progress.rank && <span className="sr-only"> (your rank)</span>}
            </dt>
            <dd className="mt-1 text-caption">{RANK_MEANINGS[rank]}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

type Filter = "all" | "claimed" | "expired" | "assigned";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "claimed", label: "Claimed" },
  { id: "expired", label: "Expired" },
  { id: "assigned", label: "Open" },
];

const matchesFilter = (row: Assignment, filter: Filter) =>
  filter === "all" ||
  (filter === "claimed" ? row.status === "claimed" || row.status === "claimed-late" : row.status === filter);

function History({ ledger, todayDate }: { ledger: Ledger; todayDate: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const headingId = useId();

  const weeks = useMemo(() => {
    const rows = [...ledger.assignments]
      .filter((row) => matchesFilter(row, filter))
      .sort((a, b) => (a.localDate < b.localDate ? 1 : -1));
    const groups: { start: number; rows: Assignment[] }[] = [];
    for (const row of rows) {
      const start = weekStart(row.localDate);
      if (groups.at(-1)?.start !== start) groups.push({ start, rows: [] });
      groups.at(-1)!.rows.push(row);
    }
    return groups;
  }, [ledger, filter]);

  const archived = BOUNTY_RANKS.reduce(
    (sum, rank) =>
      sum + ledger.archived[rank].claimed + ledger.archived[rank].claimedLate + ledger.archived[rank].expired,
    0
  );

  return (
    <Panel as="section" aria-labelledby={headingId} className="space-y-4">
      <h2 id={headingId} className={sectionHeading}>
        History
      </h2>
      <p>Points recorded for claimed bounties: {getTotalPoints(ledger)}</p>

      <div role="group" aria-label="Show bounties" className="flex flex-wrap gap-2">
        {FILTERS.map(({ id, label }) => (
          <Button key={id} variant="secondary" pressed={filter === id} onClick={() => setFilter(id)}>
            {label}
          </Button>
        ))}
      </div>

      {weeks.length === 0 ? (
        <p className="text-ff-muted">
          {ledger.assignments.length === 0 ? "No bounties yet." : "No bounties match this filter."}
        </p>
      ) : (
        weeks.map((week) => (
          <section key={week.start} aria-label={formatWeek(week.start)} className="space-y-2">
            <h3 className="font-mono text-meta font-medium uppercase text-ff-accent">
              {formatWeek(week.start)}
            </h3>
            <ul className="divide-y divide-ff-border rounded-control border border-ff-border">
              {week.rows.map((row) => {
                const view = viewRow(row);
                const claimed = row.status === "claimed" || row.status === "claimed-late";
                const until = lateClaimUntil(row, todayDate);
                return (
                  <li key={row.localDate} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 p-3">
                    <div className="min-w-0 space-y-1">
                      <p className="font-mono text-meta text-ff-muted">{formatDay(row.localDate)}</p>
                      <p className="font-semibold [overflow-wrap:anywhere]">
                        <TextLink to={view.path} className="inline-flex min-h-11 items-center">
                          {view.title}
                        </TextLink>
                      </p>
                      <p className="text-caption text-ff-muted">
                        {KIND_NAMES[view.kind]} · {RANK_NAMES[view.rank]} · {view.rewardTitle}
                        {claimed && ` · ${view.points} points`}
                      </p>
                      {until && <p className="text-caption">Can still be claimed until {until}.</p>}
                    </div>
                    <StatusBadge status={row.status} />
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {archived > 0 && filter === "all" && (
        <p className="text-caption text-ff-muted">
          {archived} older bount{archived === 1 ? "y is" : "ies are"} kept as totals; they still count toward your
          rank and points.
        </p>
      )}
    </Panel>
  );
}

function Settings({
  exportFile,
  reset,
}: {
  exportFile: { filename: string; json: string };
  reset: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (confirming) confirmHeading.current?.focus();
  }, [confirming]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportFile.json], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = exportFile.filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const cancel = () => {
    setConfirming(false);
    trigger.current?.focus();
  };

  return (
    <Panel as="section" aria-labelledby="settings-heading" className="space-y-4">
      <h2 id="settings-heading" className={sectionHeading}>
        Your bounty history
      </h2>
      <p className="text-ff-muted">Your history is stored only in this browser. Export it to keep a copy.</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" icon="copy" onClick={download}>
          Export history (JSON)
        </Button>
        <Button
          ref={trigger}
          variant="secondary"
          icon="reset"
          aria-expanded={confirming}
          aria-controls="reset-confirm"
          onClick={() => setConfirming(true)}
        >
          Reset bounty history…
        </Button>
      </div>

      {confirming && (
        <Panel id="reset-confirm" tone="elevated" className="space-y-3 border-l-4 border-l-ff-danger">
          <h3 ref={confirmHeading} tabIndex={-1} className="font-display text-card font-bold text-ff-heading">
            Reset bounty history?
          </h3>
          <p>
            This clears every bounty in your history, your rank and your recorded points, and starts a new schedule.
            Your lesson progress isn't affected. This can't be undone, so export first if you want a copy.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => {
                reset();
                setConfirming(false);
                setDone(true);
              }}
            >
              Reset history
            </Button>
            <Button variant="secondary" onClick={cancel}>
              Cancel
            </Button>
          </div>
        </Panel>
      )}
      <p role="status" className="text-caption">
        {done ? "Bounty history reset. A new bounty has been assigned for today." : ""}
      </p>
    </Panel>
  );
}

export function BountyBoardPage({ clock }: { clock?: LedgerClock }) {
  const { ledger, today, recovered, saved, reset, exportFile } = useBountyLedger({ clock });
  useDocumentTitle("Bounty Board");

  return (
    <PageMain>
      <div className="space-y-8">
        <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: "Bounty Board" }]} />
        <header className="space-y-3">
          <h1 className="font-display text-lesson-title font-bold text-ff-heading">Bounty Board</h1>
          <p className="max-w-reading text-body text-ff-muted">
            One bounty a day, picked for you from work you can already do. Complete it to claim its reward; if a day
            slips by, you can still claim it within a week.
          </p>
        </header>

        <Notices today={today} recovered={recovered} saved={saved} />
        <TodayCard ledger={ledger} today={today} />
        <RankPanel ledger={ledger} />
        <History ledger={ledger} todayDate={today.localDate} />
        <Settings exportFile={exportFile} reset={reset} />
      </div>
    </PageMain>
  );
}
