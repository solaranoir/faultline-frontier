import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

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

/** Visible focus and 44 px targets for every control on the board. */
const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frontier-amber";
const primaryButton = `inline-flex min-h-11 items-center justify-center rounded-lg bg-frontier-amber px-4 py-2 font-semibold text-black hover:bg-amber-300 ${focusRing}`;
const secondaryButton = `inline-flex min-h-11 items-center justify-center rounded-lg border border-white/20 px-4 py-2 font-semibold hover:border-frontier-amber ${focusRing}`;
const panel = "space-y-4 rounded-xl border border-white/10 bg-frontier-panel p-5";

const ANNOUNCED_KEY = "faultline-frontier:bounty-board:announced";

function StatusBadge({ status }: { status: AssignmentStatus }) {
  const tone =
    status === "claimed" || status === "claimed-late"
      ? "border-emerald-400/60 text-emerald-300"
      : status === "expired"
        ? "border-white/30 text-frontier-text/80"
        : "border-frontier-amber/60 text-frontier-amber";
  return (
    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}>
      {STATUS_NAMES[status]}
    </span>
  );
}

function Notices({ today, recovered, saved }: { today: Today; recovered: boolean; saved: boolean }) {
  if (!recovered && saved && today.kind !== "clock-behind") return null;
  return (
    <div className="space-y-3">
      {recovered && (
        <p role="status" className="rounded-lg border border-frontier-amber/60 bg-black/30 p-4">
          Your saved bounty history couldn't be read, so it was set aside and a new history started. A copy of the
          old data was kept in this browser.
        </p>
      )}
      {!saved && (
        <p role="status" className="rounded-lg border border-frontier-amber/60 bg-black/30 p-4">
          This browser isn't letting the board save right now, so today's bounty may change if you reload.
        </p>
      )}
      {today.kind === "clock-behind" && (
        <p role="status" className="rounded-lg border border-frontier-amber/60 bg-black/30 p-4">
          Your device's date ({formatDay(today.localDate)}) is earlier than your latest bounty (
          {formatDay(today.assignment.localDate)}), so that bounty is shown and no new one is assigned until the date
          catches up.
        </p>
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
    <section aria-labelledby="today-heading" className={panel}>
      <p ref={live} role="status" aria-live="polite" className="sr-only" />
      <h2 id="today-heading" className="text-2xl font-bold">
        Today's bounty
      </h2>

      {row ? (
        <AssignmentDetails row={row} claimed={claimed} promotedTo={promotedTo} />
      ) : (
        <NoBounty rank={today.kind === "none-eligible" ? today.rank : "greenhorn"} />
      )}
    </section>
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
      <div className="flex flex-wrap items-center gap-2 text-sm text-frontier-teal">
        <span>{KIND_NAMES[view.kind]}</span>
        <span aria-hidden="true">·</span>
        <span>{RANK_NAMES[view.rank]} bounty</span>
        <span aria-hidden="true">·</span>
        <span>{formatDay(row.localDate)}</span>
        <StatusBadge status={row.status} />
      </div>

      <h3 className="text-3xl font-bold break-words text-frontier-amber">{view.title}</h3>
      {row.reason && isLowerRankReason(row.reason.code) && !claimed && <UnlockNote rank={row.reason.rank} />}
      {view.brief && <p className="text-frontier-text/90">{view.brief}</p>}
      <p className="text-sm">
        <span className="font-semibold">Lesson: </span>
        {view.lessonTitle}
      </p>
      <p className="text-sm">
        <span className="font-semibold">Reward: </span>
        {view.rewardTitle}
      </p>

      {claimed && (
        <div className="rounded-lg border border-emerald-400/50 bg-emerald-950/30 p-4">
          <p className="font-semibold text-emerald-300">
            {row.status === "claimed-late" ? "Claimed late" : "Claimed"}: you earned “{view.rewardTitle}”.
          </p>
          {promotedTo && <p className="mt-1">You're now a {promotedTo}.</p>}
        </div>
      )}

      <p>
        <Link to={view.path} className={claimed ? secondaryButton : primaryButton}>
          {claimed ? `${view.action} again` : view.action}
        </Link>
      </p>

      {row.reason && (
        <details className="rounded-lg border border-white/10 p-4">
          <summary className={`min-h-11 cursor-pointer py-2 font-semibold ${focusRing}`}>Why this bounty?</summary>
          <div className="mt-2 space-y-2 text-sm">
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
    <Link to={getLessonPath(slug)} className={primary ? primaryButton : secondaryButton}>
      Go to “{getLearningModule(slug)?.lesson.title ?? slug}”
    </Link>
  );
}

/** Shown when today's bounty comes from an earlier rank: why, and what opens work at the learner's rank. */
function UnlockNote({ rank }: { rank: BountyRank }) {
  const hint = useUnlockHint(rank);
  return (
    <div className="space-y-3 rounded-lg border border-frontier-teal/50 p-4">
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
  );
}

function NoBounty({ rank }: { rank: BountyRank }) {
  const hint = useUnlockHint(rank);
  return (
    <div className="space-y-3">
      <p>There's no bounty for you today.</p>
      <p className="text-frontier-text/85">{unlockText(rank, hint)}</p>
      <p>
        {hint ? (
          <LessonLink slug={hint.slug} primary />
        ) : (
          <Link to="/" className={primaryButton}>
            Continue the trail
          </Link>
        )}
      </p>
    </div>
  );
}

function RankPanel({ ledger }: { ledger: Ledger }) {
  const progress = getRankProgress(getClaimsByRank(ledger));
  return (
    <section aria-labelledby="rank-heading" className={panel}>
      <h2 id="rank-heading" className="text-2xl font-bold">
        Your rank: {RANK_NAMES[progress.rank]}
      </h2>
      {progress.next ? (
        <div className="space-y-2">
          <progress
            aria-label={`Claims toward ${RANK_NAMES[progress.next]}`}
            value={progress.claimsAtRank}
            max={progress.claimsNeeded}
            className="h-2 w-full accent-amber-400"
          />
          <p>
            {progress.claimsAtRank} of {progress.claimsNeeded} {RANK_NAMES[progress.rank]} bounties claimed toward{" "}
            {RANK_NAMES[progress.next]}. Late claims count.
          </p>
        </div>
      ) : (
        <p>Marshal is the top rank.</p>
      )}
      <dl className="grid gap-3 sm:grid-cols-3">
        {BOUNTY_RANKS.map((rank) => (
          <div key={rank} className="rounded-lg border border-white/10 p-3">
            <dt className="font-semibold text-frontier-amber">
              {RANK_NAMES[rank]}
              {rank === progress.rank && <span className="sr-only"> (your rank)</span>}
            </dt>
            <dd className="mt-1 text-sm text-frontier-text/85">{RANK_MEANINGS[rank]}</dd>
          </div>
        ))}
      </dl>
    </section>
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
    <section aria-labelledby={headingId} className={panel}>
      <h2 id={headingId} className="text-2xl font-bold">
        History
      </h2>
      <p>Points recorded for claimed bounties: {getTotalPoints(ledger)}</p>

      <div role="group" aria-label="Show bounties" className="flex flex-wrap gap-2">
        {FILTERS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={`${secondaryButton} ${filter === id ? "border-frontier-amber bg-frontier-amber/15" : ""}`}
          >
            {label}
          </button>
        ))}
      </div>

      {weeks.length === 0 ? (
        <p className="text-frontier-text/85">
          {ledger.assignments.length === 0 ? "No bounties yet." : "No bounties match this filter."}
        </p>
      ) : (
        weeks.map((week) => (
          <section key={week.start} aria-label={formatWeek(week.start)} className="space-y-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-frontier-teal">
              {formatWeek(week.start)}
            </h3>
            <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
              {week.rows.map((row) => {
                const view = viewRow(row);
                const claimed = row.status === "claimed" || row.status === "claimed-late";
                const until = lateClaimUntil(row, todayDate);
                return (
                  <li key={row.localDate} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 p-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm text-frontier-text/80">{formatDay(row.localDate)}</p>
                      <p className="font-semibold break-words">
                        <Link
                          to={view.path}
                          className={`inline-flex min-h-11 items-center hover:text-frontier-amber hover:underline ${focusRing}`}
                        >
                          {view.title}
                        </Link>
                      </p>
                      <p className="text-sm text-frontier-text/80">
                        {KIND_NAMES[view.kind]} · {RANK_NAMES[view.rank]} · {view.rewardTitle}
                        {claimed && ` · ${view.points} points`}
                      </p>
                      {until && <p className="text-sm">Can still be claimed until {until}.</p>}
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
        <p className="text-sm text-frontier-text/80">
          {archived} older bount{archived === 1 ? "y is" : "ies are"} kept as totals; they still count toward your
          rank and points.
        </p>
      )}
    </section>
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
    <section aria-labelledby="settings-heading" className={panel}>
      <h2 id="settings-heading" className="text-2xl font-bold">
        Your bounty history
      </h2>
      <p className="text-frontier-text/85">
        Your history is stored only in this browser. Export it to keep a copy.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={download} className={secondaryButton}>
          Export history (JSON)
        </button>
        <button
          ref={trigger}
          type="button"
          aria-expanded={confirming}
          aria-controls="reset-confirm"
          onClick={() => setConfirming(true)}
          className={secondaryButton}
        >
          Reset bounty history…
        </button>
      </div>

      {confirming && (
        <div id="reset-confirm" className="space-y-3 rounded-lg border border-frontier-amber/60 p-4">
          <h3 ref={confirmHeading} tabIndex={-1} className={`text-lg font-semibold ${focusRing}`}>
            Reset bounty history?
          </h3>
          <p>
            This clears every bounty in your history, your rank and your recorded points, and starts a new schedule.
            Your lesson progress isn't affected. This can't be undone, so export first if you want a copy.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                reset();
                setConfirming(false);
                setDone(true);
              }}
              className={primaryButton}
            >
              Reset history
            </button>
            <button type="button" onClick={cancel} className={secondaryButton}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <p role="status" className="text-sm">
        {done ? "Bounty history reset. A new bounty has been assigned for today." : ""}
      </p>
    </section>
  );
}

export function BountyBoardPage({ clock }: { clock?: LedgerClock }) {
  const { ledger, today, recovered, saved, reset, exportFile } = useBountyLedger({ clock });

  return (
    <main className="min-h-screen bg-frontier-bg px-4 py-10 text-frontier-text sm:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="space-y-3">
          <p>
            <Link
              to="/"
              className={`inline-flex min-h-11 items-center text-frontier-teal underline hover:text-frontier-amber ${focusRing}`}
            >
              ← Back to the trail
            </Link>
          </p>
          <h1 className="text-4xl font-bold text-frontier-amber">Bounty Board</h1>
          <p className="max-w-2xl text-frontier-text/85">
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
    </main>
  );
}
