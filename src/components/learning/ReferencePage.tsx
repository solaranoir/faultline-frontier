import { useId, useState } from "react";
import { Link } from "react-router-dom";

import { referenceEntries } from "../../content/reference";
import { getLessonPath, learningModules } from "../../content/registry";
import {
  REFERENCE_SECTIONS,
  type ReferenceEntry,
  type ReferenceSectionId,
} from "../../schemas/reference";
import { Icon } from "../ui/Icon";
import { useDocumentTitle } from "../ui/use-document-title";

type Filter = ReferenceSectionId | "all";

function matches(entry: ReferenceEntry, query: string): boolean {
  if (!query) return true;
  const haystack = [entry.title, entry.summary, entry.testingTip, entry.code]
    .join("\n")
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

function EntryCard({ entry }: { entry: ReferenceEntry }) {
  return (
    <article
      aria-labelledby={`ref-${entry.id}`}
      className="min-w-0 space-y-3 rounded-panel border border-ff-border bg-ff-surface p-5"
    >
      <h3 id={`ref-${entry.id}`} className="text-card font-semibold [overflow-wrap:anywhere]">
        {entry.title}
      </h3>
      <p>{entry.summary}</p>

      <figure className="rounded-control border border-ff-border">
        <figcaption className="px-4 py-1.5 font-mono text-meta uppercase text-ff-muted">
          {entry.language}
        </figcaption>
        {/* Focusable so keyboard users can scroll long lines (WCAG 2.1.1). */}
        <pre
          tabIndex={0}
          aria-label={`${entry.title} example`}
          className="overflow-x-auto rounded-b-control bg-ff-code-surface p-4 font-mono text-code text-ff-code-text"
        >
          <code>{entry.code}</code>
        </pre>
      </figure>

      <p className="text-sm">
        <span className="font-semibold">Test it: </span>
        {entry.testingTip}
      </p>

      <p className="text-sm">
        <span className="font-semibold">Learn it in: </span>
        {entry.lessons.map((slug, index) => (
          <span key={slug}>
            {index > 0 && ", "}
            <Link
              to={getLessonPath(slug)}
              className="text-ff-accent underline hover:decoration-2"
            >
              {learningModules[slug].lesson.title}
            </Link>
          </span>
        ))}
      </p>
    </article>
  );
}

export function ReferencePage() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const searchId = useId();
  useDocumentTitle("Field Reference");

  const visible = referenceEntries.filter(
    (entry) =>
      (filter === "all" || entry.section === filter) && matches(entry, query.trim())
  );

  const sections = REFERENCE_SECTIONS.map((section) => ({
    ...section,
    entries: visible.filter((entry) => entry.section === section.id),
  })).filter((section) => section.entries.length > 0);

  const filterButton = (value: Filter, label: string) => (
    <button
      key={value}
      type="button"
      aria-pressed={filter === value}
      onClick={() => setFilter(value)}
      className={`min-h-11 rounded-full border px-4 py-2 text-control ${
        filter === value
          ? "border-ff-accent bg-ff-selected font-semibold text-ff-text"
          : "border-ff-border hover:border-ff-accent"
      }`}
    >
      {label}
    </button>
  );

  return (
    <main className="min-h-screen px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="space-y-4">
          <Link to="/" className="inline-flex items-center gap-1 text-caption text-ff-accent underline">
            <Icon name="arrow" className="rotate-180" />
            All lessons
          </Link>
          <h1 className="font-display text-lesson-title font-bold text-ff-heading">
            Field Reference
          </h1>
          <p className="max-w-reading text-body text-ff-muted">
            Short reminders of the patterns the lessons teach, each with a
            snippet, a way to test it, and the lessons that cover it.
          </p>
          <p className="max-w-reading text-caption text-ff-muted">
            Study loop: take three entries a day, explain each one in your own
            words, and write a pytest test for each.
          </p>
        </header>

        <section aria-label="Filter the reference" className="space-y-4">
          <div className="space-y-1">
            <label htmlFor={searchId} className="block text-sm font-semibold">
              Search
            </label>
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="min-h-11 w-full rounded-control border border-ff-border bg-ff-elevated px-3 py-2 text-control"
            />
          </div>
          <div role="group" aria-label="Section" className="flex flex-wrap gap-2">
            {filterButton("all", "All")}
            {REFERENCE_SECTIONS.map((section) =>
              filterButton(section.id, section.title)
            )}
          </div>
          <p role="status" className="text-caption text-ff-muted">
            {visible.length === 1 ? "1 entry" : `${visible.length} entries`}
          </p>
        </section>

        {sections.map((section) => (
          <section
            key={section.id}
            aria-labelledby={`section-${section.id}`}
            className="space-y-4"
          >
            <h2 id={`section-${section.id}`} className="font-display text-section font-bold text-ff-heading">
              {section.title}
            </h2>
            {section.entries.map((entry) => (
              <EntryCard key={entry.id} entry={entry} />
            ))}
          </section>
        ))}

        {visible.length === 0 && (
          <p>No entries match. Try a different word or section.</p>
        )}
      </div>
    </main>
  );
}
