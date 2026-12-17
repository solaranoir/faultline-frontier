import { Link } from "react-router-dom";

import { NAV_ITEMS } from "./nav-items";

/**
 * Site footer (issue 74, decided in issue 229): the attribution, and the same links as
 * the header navigation, all to routes that exist. It sits outside <main>, so
 * it is the page's contentinfo landmark.
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-ff-border print:hidden">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 text-caption sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p className="text-ff-muted">Noir Forge: A Solara Radio project</p>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-4">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="inline-flex min-h-11 items-center text-ff-accent underline-offset-4 hover:underline">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
