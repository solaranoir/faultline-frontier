import { useEffect, useMemo, useRef, useState } from "react";
import { Breadcrumb } from "../ui/Breadcrumb";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import type { IconName } from "../ui/Icon";
import { PageMain } from "../ui/layout";
import { TextLink } from "../ui/lists";
import { Panel } from "../ui/Panel";
import { useDocumentTitle } from "../ui/use-document-title";

import { localDateIn } from "../../bounties/ledger";
import { exportLedger, LEDGER_STORAGE_KEY, peekLedger, resetLedger } from "../../bounties/ledger-storage";
import { conceptMap } from "../../content/concept-map";
import { concepts, CONCEPT_SET_STATUS, TERRITORIES, type ConceptId, type Territory } from "../../content/concepts";
import { practiceCatalog } from "../../mastery/catalog";
import { collectEvidence } from "../../mastery/evidence";
import { exportExpeditionDrafts, resetExpeditionDrafts } from "../expeditions/expedition-drafts";
import { expeditionTests } from "../../content/expeditions/concepts";
import { deriveMastery, type ConceptMastery, type MasteryState } from "../../mastery/mastery";
import { deriveMistakes, isOpen, type Mistake } from "../../mastery/mistakes";
import { activityConcepts, activityFor, recommendPractice, type ActivityKind, type Practice } from "../../mastery/practice";
import { useProgress } from "../../progress/ProgressProvider";
import { useSync } from "../../sync/SyncProvider";
import type { Progress } from "../../progress/progress-schema";
import {
  ACTIVITY_NAMES,
  actionLabel,
  conceptTitle,
  formatWhen,
  ITEM_KIND_ACTIVITY,
  itemTitle,
  lessonTitle,
  masteryWhy,
  practiceConcepts,
  practiceWhy,
  STATE_NAMES,
} from "./log-copy";
import { SyncPanel } from "./SyncPanel";

/**
 * The Marshal's Log (issue 171): attempts, mastery, mistakes and recommended
 * practice, derived from progress saved in this browser (ADR 0004). It reads
 * mastery; nothing else does, so mastery never locks anything.
 */

const sectionHeading = "font-display text-section font-bold text-ff-heading";
/** In-text links that are also 44 px targets. */
const linkTarget = "inline-flex min-h-11 items-center";

/** The state is the chip's text; the icon and the edge colour only repeat it. */
const STATE_ICONS: Record<MasteryState, { name: IconName; tone: string }> = {
  "not-started": { name: "minus", tone: "text-ff-muted" },
  practising: { name: "clock", tone: "border-ff-accent" },
  "needs-review": { name: "warning", tone: "border-ff-warning" },
  demonstrated: { name: "check", tone: "border-ff-success" },
};

function StateBadge({ state }: { state: MasteryState }) {
  const { name, tone } = STATE_ICONS[state];
  return (
    <Chip icon={name} className={tone}>
      {STATE_NAMES[state]}
    </Chip>
  );
}

/** Today's open bounty, if any, and the concepts it practises. Read only: the log never assigns. */
function useTodaysBounty() {
  return useMemo(() => {
    const ledger = peekLedger(localStorage);
    const today = localDateIn(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
    const row = ledger?.assignments.find((a) => a.localDate === today && a.status === "assigned");
    if (!row) return null;
    const kind = row.snapshot.kind as ActivityKind;
    return { title: row.snapshot.reward.title, concepts: new Set(activityConcepts(conceptMap, row.snapshot.ref, kind)) };
  }, []);
}

function PracticeList({ practice }: { practice: Practice[] }) {
  const bounty = useTodaysBounty();
  return (
    <Panel as="section" aria-labelledby="practice-heading" className="space-y-4">
      <h2 id="practice-heading" className={sectionHeading}>
        Recommended practice
      </h2>
      {practice.length === 0 ? (
        <p>
          Nothing to recommend right now: every lesson is finished and nothing you've tried needs another look. Try a
          lab with different settings, or today's bounty.
        </p>
      ) : (
        <ol className="space-y-4">
          {practice.map((item) => {
            const shared = bounty ? practiceConcepts(item).filter((id) => bounty.concepts.has(id)) : [];
            return (
              <li key={item.activity.path} className="space-y-2 rounded-control border border-ff-border bg-ff-elevated p-4">
                <p className="font-mono text-meta font-medium uppercase text-ff-accent">
                  {ACTIVITY_NAMES[item.activity.kind]} · {lessonTitle(item.activity.slug, item.activity.kind)}
                </p>
                <p>{practiceWhy(item)}</p>
                {shared.length > 0 && bounty && (
                  <p className="text-caption">
                    Today's bounty, “{bounty.title}”, practises {shared.map(conceptTitle).join(" and ").toLowerCase()}{" "}
                    too.
                  </p>
                )}
                <TextLink to={item.activity.path} className={linkTarget}>
                  {actionLabel(item.activity.slug, item.activity.kind)}
                </TextLink>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

function MistakeEntry({ mistake }: { mistake: Mistake }) {
  const kind = ITEM_KIND_ACTIVITY[mistake.kind];
  return (
    <li className="space-y-1 rounded-control border border-ff-border bg-ff-elevated p-4">
      <p className="font-semibold [overflow-wrap:anywhere]">{itemTitle(mistake.slug, mistake.kind, mistake.itemId)}</p>
      <p className="text-caption text-ff-muted">
        {ACTIVITY_NAMES[kind]} · {lessonTitle(mistake.slug, kind)} · missed {formatWhen(mistake.missedAt)}
        {mistake.misses > 1 ? ` (${mistake.misses} times)` : ""}
        {mistake.resolvedAt ? ` · put right ${formatWhen(mistake.resolvedAt)}` : ""}
      </p>
      {!mistake.resolvedAt && (
        <TextLink to={activityFor(mistake.slug, kind).path} className={linkTarget}>
          Practise this: {lessonTitle(mistake.slug, kind)}
        </TextLink>
      )}
    </li>
  );
}

/** Open mistakes shown at first; a heavy year can have hundreds (issue 172). */
const MISTAKES_SHOWN = 10;

function Mistakes({ mistakes }: { mistakes: Mistake[] }) {
  const open = useMemo(() => mistakes.filter(isOpen).sort((a, b) => (a.missedAt < b.missedAt ? 1 : -1)), [mistakes]);
  const resolved = useMemo(
    () => mistakes.filter((m) => !isOpen(m)).sort((a, b) => (a.resolvedAt! < b.resolvedAt! ? 1 : -1)),
    [mistakes]
  );
  const [shown, setShown] = useState(MISTAKES_SHOWN);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyShown, setHistoryShown] = useState(MISTAKES_SHOWN);
  return (
    <Panel as="section" aria-labelledby="mistakes-heading" className="space-y-4">
      <h2 id="mistakes-heading" className={sectionHeading}>
        Mistakes to practise
      </h2>
      {mistakes.length === 0 ? (
        <p>No mistakes logged. Missed quiz questions, failed tests and unmet lab goals will show here.</p>
      ) : open.length === 0 ? (
        <p>Everything you've missed so far has been put right.</p>
      ) : (
        <>
          <p className="text-caption text-ff-muted">
            {open.length === 1 ? "1 to practise" : `${open.length} to practise`}, most recent first.
          </p>
          <ul className="space-y-3">
            {open.slice(0, shown).map((mistake) => (
              <MistakeEntry key={`${mistake.key}|${mistake.missedAt}`} mistake={mistake} />
            ))}
          </ul>
          {open.length > shown && (
            <Button variant="secondary" onClick={() => setShown(shown + MISTAKES_SHOWN)}>
              Show {Math.min(MISTAKES_SHOWN, open.length - shown)} more
            </Button>
          )}
        </>
      )}
      {resolved.length > 0 && (
        <details className="space-y-3" onToggle={(event) => setHistoryOpen(event.currentTarget.open)}>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">
            Put right ({resolved.length})
          </summary>
          {/* Rendered only once opened: the history can be long. */}
          {historyOpen && (
            <>
              <ul className="mt-3 space-y-3">
                {resolved.slice(0, historyShown).map((mistake) => (
                  <MistakeEntry key={`${mistake.key}|${mistake.missedAt}`} mistake={mistake} />
                ))}
              </ul>
              {resolved.length > historyShown && (
                <Button
                  variant="secondary"
                  onClick={() => setHistoryShown(historyShown + MISTAKES_SHOWN)}
                  className="mt-3"
                >
                  Show {Math.min(MISTAKES_SHOWN, resolved.length - historyShown)} more put right
                </Button>
              )}
            </>
          )}
        </details>
      )}
    </Panel>
  );
}

function Mastery({ mastery }: { mastery: ConceptMastery[] }) {
  const byTerritory = new Map<Territory, ConceptMastery[]>();
  for (const entry of mastery) {
    const territory = concepts.find((c) => c.id === entry.conceptId)!.territory;
    byTerritory.set(territory, [...(byTerritory.get(territory) ?? []), entry]);
  }
  const shown = mastery.filter((m) => m.state === "demonstrated").length;
  return (
    <Panel as="section" aria-labelledby="mastery-heading" className="space-y-4">
      <h2 id="mastery-heading" className={sectionHeading}>
        Concepts
      </h2>
      <p className="max-w-reading text-ff-muted">
        A concept is demonstrated when you've answered a quiz question on it correctly and shown it in a challenge or
        lab, with no miss since. {shown} of {mastery.length} demonstrated so far. Nothing here locks anything: every
        lesson is open whatever it says.
      </p>
      {[...byTerritory].map(([territory, entries]) => (
        <div key={territory} className="space-y-2">
          <h3 className="font-mono text-meta font-medium uppercase text-ff-accent">{TERRITORIES[territory]}</h3>
          <ul className="space-y-2">
            {entries.map((entry) => (
              <li key={entry.conceptId} className="rounded-control border border-ff-border bg-ff-elevated p-3">
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold [overflow-wrap:anywhere]">{conceptTitle(entry.conceptId)}</span>
                  <StateBadge state={entry.state} />
                </p>
                <p className="mt-1 text-caption">{masteryWhy(entry)}</p>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {CONCEPT_SET_STATUS === "draft" && (
        <p className="text-caption text-ff-muted">The concept list is a draft and may change.</p>
      )}
    </Panel>
  );
}

type Entry = { id: string; at: string; slug: string; kind: Exclude<ActivityKind, "lesson">; outcome: string; concepts: ConceptId[] };

function timeline(progress: Progress): Entry[] {
  const entries: Entry[] = [];
  for (const [slug, lesson] of Object.entries(progress.lessons)) {
    lesson.quizAttempts.forEach((a, i) =>
      entries.push({ id: a.id ?? `${slug}-q${i}`, at: a.completedAt, slug, kind: "quiz", outcome: a.passed ? `Passed, ${a.score}%` : `Not passed, ${a.score}%`, concepts: activityConcepts(conceptMap, slug, "quiz") })
    );
    (lesson.challengeAttempts ?? []).forEach((a, i) =>
      entries.push({ id: a.id ?? `${slug}-c${i}`, at: a.completedAt, slug, kind: "challenge", outcome: a.passed ? "Accepted" : `Not accepted (${a.verdict.replace(/_/g, " ")})`, concepts: activityConcepts(conceptMap, slug, "challenge") })
    );
    (lesson.labRuns ?? []).forEach((run, i) => {
      const goals = Object.values(run.goals);
      const met = goals.filter((g) => g === "met").length;
      const outcome = run.status === "completed" ? `${met} of ${goals.length} goals met` : run.status === "budget-exhausted" ? "Stopped early" : "Didn't finish";
      entries.push({ id: run.id ?? `${slug}-l${i}`, at: run.completedAt, slug, kind: "lab", outcome, concepts: activityConcepts(conceptMap, slug, "lab") });
    });
  }
  for (const [slug, expedition] of Object.entries(progress.expeditions ?? {})) {
    const tests = expeditionTests[slug] ?? {};
    const stages = [...new Set(Object.values(tests).map((t) => t.stageId))];
    expedition.runs.forEach((run, i) => {
      const stage = stages.indexOf(run.stageId) + 1;
      const name = stage > 0 ? `Stage ${stage}` : "A stage";
      const results = Object.values(run.tests ?? {}).filter((o) => o !== "skipped");
      const passed = results.filter((o) => o === "passed").length;
      const outcome = run.passed
        ? `${name} passed`
        : results.length
          ? `${name} not passed yet, ${passed} of ${results.length} tests passed`
          : `${name} not passed yet (${run.verdict.replace(/_/g, " ")})`;
      const concepts = [...new Set(Object.keys(run.tests ?? {}).flatMap((id) => tests[id]?.concepts ?? []))].sort();
      entries.push({ id: run.id ?? `${slug}-x${i}`, at: run.completedAt, slug, kind: "expedition", outcome, concepts });
    });
  }
  return entries.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? -1 : 1));
}

const PAGE = 20;
const KIND_FILTERS = [
  ["all", "All"],
  ["quiz", "Quizzes"],
  ["challenge", "Challenges"],
  ["lab", "Labs"],
  ["expedition", "Expeditions"],
] as const;

function Attempts({ progress }: { progress: Progress }) {
  const all = useMemo(() => timeline(progress), [progress]);
  const [kind, setKind] = useState<(typeof KIND_FILTERS)[number][0]>("all");
  const [concept, setConcept] = useState<ConceptId | "all">("all");
  const [shown, setShown] = useState(PAGE);
  const filtered = all.filter((e) => (kind === "all" || e.kind === kind) && (concept === "all" || e.concepts.includes(concept)));
  return (
    <Panel as="section" aria-labelledby="attempts-heading" className="space-y-4">
      <h2 id="attempts-heading" className={sectionHeading}>
        Attempts
      </h2>
      {all.length === 0 ? (
        <p>Nothing logged yet. Your first quiz, coding challenge, lab run or expedition stage will appear here.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <div role="group" aria-label="Show attempts of kind" className="flex flex-wrap gap-2">
              {KIND_FILTERS.map(([value, label]) => (
                <Button
                  key={value}
                  variant="secondary"
                  pressed={kind === value}
                  onClick={() => {
                    setKind(value);
                    setShown(PAGE);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
            <label className="flex min-w-0 max-w-full flex-col gap-1 text-caption font-semibold">
              Concept
              {/* The longest concept name would otherwise set the width and overflow a narrow screen. */}
              <select
                value={concept}
                onChange={(event) => {
                  setConcept(event.target.value as ConceptId | "all");
                  setShown(PAGE);
                }}
                className="min-h-11 w-full min-w-0 max-w-full rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control font-normal sm:w-auto"
              >
                <option value="all">All concepts</option>
                {concepts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p role="status" className="font-mono text-meta text-ff-muted">
            {filtered.length} {filtered.length === 1 ? "attempt" : "attempts"}
          </p>
          <ol className="space-y-2">
            {filtered.slice(0, shown).map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-ff-border bg-ff-elevated p-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold [overflow-wrap:anywhere]">
                    {ACTIVITY_NAMES[entry.kind]} · {lessonTitle(entry.slug, entry.kind)}
                  </p>
                  <p className="text-caption text-ff-muted">
                    {entry.outcome} · {formatWhen(entry.at)}
                  </p>
                </div>
                <TextLink to={activityFor(entry.slug, entry.kind).path} className={`${linkTarget} min-w-11 justify-center px-2`}>
                  <span className="sr-only">{actionLabel(entry.slug, entry.kind)}</span>
                  <span aria-hidden="true">Open</span>
                </TextLink>
              </li>
            ))}
          </ol>
          {filtered.length > shown && (
            <Button variant="secondary" onClick={() => setShown(shown + PAGE)}>
              Show {Math.min(PAGE, filtered.length - shown)} more
            </Button>
          )}
        </>
      )}
    </Panel>
  );
}

function DataControls({ progress, onDeleted }: { progress: Progress; onDeleted: () => void }) {
  const syncing = useSync().status.phase !== "off";
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (confirming) confirmHeading.current?.focus();
  }, [confirming]);

  const download = () => {
    const ledger = peekLedger(localStorage);
    const json = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        progress,
        bountyLedger: ledger ? JSON.parse(exportLedger(ledger).json) : null,
        // Your expedition workspaces, code included. Export only: they are never synced.
        expeditionDrafts: exportExpeditionDrafts(localStorage),
      },
      null,
      2
    );
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "faultline-frontier-marshals-log.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const cancel = () => {
    setConfirming(false);
    trigger.current?.focus();
  };

  return (
    <Panel as="section" aria-labelledby="data-heading" className="space-y-4">
      <h2 id="data-heading" className={sectionHeading}>
        Your data
      </h2>
      <p className="text-ff-muted">
        {syncing
          ? "Everything here is stored in this browser and synced as set out above. Export it to keep a copy."
          : "Everything here is stored only in this browser. Export it to keep a copy."}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" icon="copy" onClick={download}>
          Export everything (JSON)
        </Button>
        <Button
          ref={trigger}
          variant="secondary"
          icon="reset"
          aria-expanded={confirming}
          aria-controls="delete-confirm"
          onClick={() => {
            setDone(false);
            setConfirming(true);
          }}
        >
          Delete my progress…
        </Button>
      </div>
      {confirming && (
        <Panel id="delete-confirm" tone="elevated" className="space-y-3 border-l-4 border-l-ff-danger">
          <h3 ref={confirmHeading} tabIndex={-1} className="font-display text-card font-bold text-ff-heading">
            Delete all progress in this browser?
          </h3>
          <p>
            This clears every finished lesson, attempt and lab run, your expedition results and workspaces, and your
            bounty history and rank. It can't be undone,
            so export first if you want a copy.
          </p>
          {syncing && (
            <p>
              Sync will be turned off on this device. Your synced copy on the server isn't touched; to remove it, use
              "Delete my synced data" first.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => {
                onDeleted();
                setConfirming(false);
                setDone(true);
                trigger.current?.focus();
              }}
            >
              Delete everything
            </Button>
            <Button variant="secondary" onClick={cancel}>
              Cancel
            </Button>
          </div>
        </Panel>
      )}
      <p role="status">{done ? "Your progress and bounty history were deleted." : ""}</p>
    </Panel>
  );
}

export function MarshalsLogPage({ now = () => new Date() }: { now?: () => Date }) {
  const { progress, resetProgress } = useProgress();
  const sync = useSync();
  useDocumentTitle("Marshal's Log");
  const derived = useMemo(() => {
    const evidence = collectEvidence(progress);
    const mastery = deriveMastery(evidence, conceptMap, now());
    const mistakes = deriveMistakes(evidence);
    const practice = recommendPractice({ mastery, mistakes, progress, catalog: practiceCatalog, conceptMap });
    return { mastery, mistakes, practice };
  }, [progress, now]);

  return (
    <PageMain className="space-y-6">
      <Breadcrumb items={[{ label: "Trail", to: "/" }, { label: "Marshal's Log" }]} />
      <header className="space-y-2">
        <h1 className="font-display text-lesson-title font-bold text-ff-heading">Marshal's Log</h1>
        <p className="max-w-reading text-body text-ff-muted">
          Your record of practice: what to work on next, what you've missed, what you've shown, and every attempt.
        </p>
      </header>
      <PracticeList practice={derived.practice} />
      <Mistakes mistakes={derived.mistakes} />
      <Mastery mastery={derived.mastery} />
      <Attempts progress={progress} />
      <SyncPanel now={now} />
      <DataControls
        progress={progress}
        onDeleted={() => {
          // Otherwise the next sync would bring everything straight back.
          if (sync.status.phase !== "off") sync.signOut(false);
          resetProgress();
          resetLedger(localStorage);
          resetExpeditionDrafts(localStorage);
          window.dispatchEvent(new StorageEvent("storage", { key: LEDGER_STORAGE_KEY }));
        }}
      />
    </PageMain>
  );
}
