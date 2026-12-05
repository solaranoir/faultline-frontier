import { useId, useState } from "react";
import { Link } from "react-router-dom";

import { referenceEntries } from "../../content/reference";
import { getLessonPath, learningModules } from "../../content/registry";
import {
  REFERENCE_SECTIONS,
  type ReferenceEntry,
  type ReferenceSectionId,
} from "../../schemas/reference";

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
      className="space-y-3 rounded-xl border border-white/10 bg-frontier-panel p-5"
    >
      <h3 id={`ref-${entry.id}`} className="text-lg font-semibold">
        {entry.title}
      </h3>
      <p className="text-frontier-text/85">{entry.summary}</p>

      <figure className="overflow-hidden rounded-lg border border-white/10">
        <figcaption className="px-4 py-1.5 text-xs text-frontier-teal">
          {entry.language}
        </figcaption>
        {/* Focusable so keyboard users can scroll long lines (WCAG 2.1.1). */}
        <pre
          tabIndex={0}
          aria-label={`${entry.title} example`}
          className="overflow-x-auto bg-black/40 p-4 text-sm leading-6 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-frontier-amber"
        >
          <code>{entry.code}</code>
        </pre>
      </figure>

      <p className="text-sm">
        <span className="font-semibold text-frontier-amber">Test it: </span>
        {entry.testingTip}
      </p>

      <p className="text-sm">
        <span className="font-semibold">Learn it in: </span>
        {entry.lessons.map((slug, index) => (
          <span key={slug}>
            {index > 0 && ", "}
            <Link
              to={getLessonPath(slug)}
              className="text-frontier-teal underline hover:text-frontier-amber"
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
      className={`rounded-full border px-3 py-1 text-sm ${
        filter === value
          ? "border-frontier-amber bg-frontier-amber text-frontier-bg"
          : "border-white/20 hover:border-frontier-amber"
      }`}
    >
      {label}
    </button>
  );

  return (
    <main className="min-h-screen bg-frontier-bg px-4 py-10 text-frontier-text sm:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="space-y-4">
          <Link to="/" className="text-sm text-frontier-teal underline">
            ← All lessons
          </Link>
          <h1 className="text-4xl font-bold text-frontier-amber">
            Field Reference
          </h1>
          <p className="max-w-2xl text-frontier-text/80">
            Short reminders of the patterns the lessons teach, each with a
            snippet, a way to test it, and the lessons that cover it.
          </p>
          <p className="max-w-2xl text-sm text-frontier-text/70">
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
              className="w-full rounded-lg border border-white/20 bg-black/30 px-3 py-2"
            />
          </div>
          <div role="group" aria-label="Section" className="flex flex-wrap gap-2">
            {filterButton("all", "All")}
            {REFERENCE_SECTIONS.map((section) =>
              filterButton(section.id, section.title)
            )}
          </div>
          <p role="status" className="text-sm text-frontier-text/70">
            {visible.length === 1 ? "1 entry" : `${visible.length} entries`}
          </p>
        </section>

        {sections.map((section) => (
          <section
            key={section.id}
            aria-labelledby={`section-${section.id}`}
            className="space-y-4"
          >
            <h2 id={`section-${section.id}`} className="text-2xl font-bold">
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
