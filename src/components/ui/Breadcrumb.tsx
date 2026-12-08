import { Link } from "react-router-dom";

export type Crumb = { label: string; to?: string };

/**
 * Breadcrumb trail. Every crumb but the last is an ordinary router link,
 * so routes and browser history behave as before; the last is the current
 * page.
 */
export function Breadcrumb({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption [overflow-wrap:anywhere]">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${index}-${item.label}`} className="flex min-w-0 items-center gap-2">
              {item.to && !last ? (
                <Link
                  to={item.to}
                  className="inline-flex min-h-11 min-w-11 items-center text-ff-accent underline underline-offset-4 hover:decoration-2"
                >
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className="text-ff-muted">
                  {item.label}
                </span>
              )}
              {!last && (
                <span aria-hidden="true" className="text-ff-muted">
                  /
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
