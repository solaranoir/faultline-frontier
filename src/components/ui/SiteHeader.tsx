import { useId, useRef, useState, type KeyboardEvent } from "react";
import { NavLink, useLocation } from "react-router-dom";

import { BrandLockup } from "./BrandLockup";
import { Icon } from "./Icon";
import { ThemeToggle } from "./ThemeToggle";

/**
 * Primary navigation lists only routes that exist (#73): the Trail, the
 * Bounty Board (Phase 4), the Marshal's Log (Phase 5) and the Field
 * Reference. Later sub-phases add their own items when their routes ship;
 * #72 decides which.
 */
const NAV_ITEMS = [
  { to: "/", label: "Trail", end: true },
  { to: "/bounties", label: "Bounty Board", end: false },
  { to: "/log", label: "Marshal's Log", end: false },
  { to: "/reference", label: "Field Reference", end: false },
] as const;

const linkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "flex min-h-11 items-center rounded-control px-3 font-semibold underline-offset-8",
    isActive
      ? "bg-ff-selected text-ff-text underline decoration-2"
      : "text-ff-accent hover:underline",
  ].join(" ");

/**
 * Site header: compass-star lockup, primary navigation and the theme
 * control, 64px tall from 768px up (it wraps to two rows on the narrowest
 * screens rather than scroll). Below 768px the navigation sits behind a
 * Menu disclosure button: no focus trap, and Escape closes it and returns
 * focus to the button.
 */
export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const listId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);

  // The header outlives page changes, so close the menu whenever the route
  // changes (adjusting state during render, not in an effect).
  const { pathname } = useLocation();
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && menuOpen) {
      setMenuOpen(false);
      menuButton.current?.focus();
    }
  };

  return (
    <header className="border-b border-ff-border bg-ff-surface">
      <div className="relative mx-auto flex min-h-16 max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:px-8">
        <BrandLockup />

        <nav aria-label="Primary" className="ml-auto" onKeyDown={onKeyDown}>
          <button
            ref={menuButton}
            type="button"
            aria-expanded={menuOpen}
            aria-controls={listId}
            onClick={() => setMenuOpen((open) => !open)}
            className="inline-flex min-h-11 items-center gap-2 rounded-control border border-ff-accent px-3 font-semibold text-ff-accent hover:shadow-[inset_0_0_0_2px_currentColor] md:hidden"
          >
            <Icon name="menu" className="size-5" />
            Menu
          </button>

          <ul
            id={listId}
            className={`${menuOpen ? "flex" : "hidden"} absolute inset-x-4 top-full z-40 mt-px flex-col sm:inset-x-8 gap-1 rounded-panel border border-ff-border bg-ff-surface p-2 shadow-panel md:static md:mt-0 md:flex md:flex-row md:items-center md:border-0 md:bg-transparent md:p-0 md:shadow-none`}
          >
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={linkClass}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <ThemeToggle />
      </div>
    </header>
  );
}
