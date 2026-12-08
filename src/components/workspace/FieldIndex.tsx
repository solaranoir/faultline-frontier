import { useEffect, useId, useState, type MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { Icon } from "../ui/Icon";

export type FieldIndexEntry = { id: string; title: string };

type FieldIndexProps = {
  entries: readonly FieldIndexEntry[];
};

const prefersReducedMotion = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Scroll to an anchor: instantly when the learner prefers reduced motion. */
function scrollToAnchor(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
}

/**
 * The Field Manual's section index (#86). Entries come only from approved
 * anchors (the presentation registry), never invented headings. Sticky beside
 * the text from 1024px; below that, a disclosure button that exposes
 * aria-expanded. Choosing an entry moves focus to the section, updates the
 * hash, and respects reduced motion. A deep link with a hash opens at its
 * section, and back and forward move between sections.
 */
export function FieldIndex({ entries }: FieldIndexProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | undefined>(undefined);
  const listId = useId();
  const location = useLocation();
  const navigate = useNavigate();

  // Deep links and history: scroll to the hash's section when it changes, but
  // not after a click here, which has already scrolled.
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id || !entries.some((entry) => entry.id === id)) return;
    if ((location.state as { fromIndex?: boolean } | null)?.fromIndex) return;
    scrollToAnchor(id);
    // Runs once per history entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // Mark the section nearest the top of the viewport as the current one.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const targets = entries.map((entry) => document.getElementById(entry.id)).filter((node): node is HTMLElement => !!node);
    const observer = new IntersectionObserver(
      (records) => {
        const visible = records.filter((record) => record.isIntersecting);
        if (visible.length > 0) {
          visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          setActive(visible[0].target.id);
        }
      },
      { rootMargin: "0px 0px -70% 0px" }
    );
    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [entries]);

  if (entries.length === 0) return null;

  const choose = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(id);
    if (!target) return; // Let the browser follow the plain link.
    event.preventDefault();
    scrollToAnchor(id);
    target.focus({ preventScroll: true });
    navigate({ hash: `#${id}` }, { state: { fromIndex: true } });
    setActive(id);
    setOpen(false);
  };

  return (
    <nav aria-labelledby={`${listId}-label`} className="min-w-0 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
      <h2 id={`${listId}-label`} className="hidden font-mono text-meta uppercase text-ff-muted lg:block">
        On this page
      </h2>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-control border border-ff-border bg-ff-surface px-4 py-2 text-caption font-semibold lg:hidden"
      >
        <span>On this page</span>
        <Icon name="chevron" className={open ? "rotate-180" : undefined} />
      </button>
      <ol id={listId} className={`mt-2 space-y-1 text-caption ${open ? "block" : "hidden"} lg:block`}>
        {entries.map((entry) => (
          <li key={entry.id}>
            <a
              href={`#${entry.id}`}
              onClick={(event) => choose(event, entry.id)}
              aria-current={active === entry.id ? "location" : undefined}
              className={`block min-h-11 border-l-2 px-3 py-2 [overflow-wrap:anywhere] ${
                active === entry.id
                  ? "border-ff-accent font-semibold text-ff-heading"
                  : "border-ff-border text-ff-muted hover:border-ff-accent hover:text-ff-text"
              }`}
            >
              {entry.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
