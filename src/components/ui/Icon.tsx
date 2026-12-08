/**
 * Line icons from the 7.1 kit (docs/design/phase1/assets/icon-*.svg):
 * a 24px grid, 1.7 stroke, round caps and joins, drawn in currentColor so
 * they follow the text colour in both themes and in forced-colors mode.
 * `cross` and `minus` were added on the same grid for test outcomes, and
 * `lock` for read-only files.
 * Provenance: docs/design/assets.md.
 */
const PATHS = {
  arrow: "M4 12h16m-6-6 6 6-6 6",
  book: "M3 4h7l2 3 2-3h7v16h-7l-2 2-2-2H3z M12 7v15",
  breaker: "M13 2 5 13h6l-1 9 9-13h-7z",
  check: "m4 12 5 5L20 6",
  chevron: "m6 9 6 6 6-6",
  clock: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 6v6l4 2",
  code: "m8 6-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18",
  copy: "M8 8h12v13H8z M4 16V3h12",
  cross: "M6 6l12 12 M18 6 6 18",
  database: "M4 6c0-5 16-5 16 0s-16 5-16 0v12c0 5 16 5 16 0V6 M4 12c0 5 16 5 16 0",
  info: "M12 11v6 M12 7v1 M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20",
  lock: "M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4",
  menu: "M3 6h18 M3 12h18 M3 18h18",
  minus: "M5 12h14",
  moon: "M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11",
  relay: "M12 4 5 21h14L12 4 M8 14h8 M9 9a5 5 0 0 1 0-6 M15 9a5 5 0 0 0 0-6",
  reset: "M4 10a8 8 0 1 1 2 8 M4 4v6h6",
  sun: "M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10",
  trail: "M3 19 8 10l5 5 4-10 4 14 M3 21h18",
  warning: "M12 3 2 21h20z M12 9v5 M12 17v1",
} as const;

export type IconName = keyof typeof PATHS;

// eslint-disable-next-line react-refresh/only-export-components
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

type IconProps = {
  name: IconName;
  /**
   * Give a label only when the icon carries meaning that no nearby text
   * states; it is then announced as an image. Without one the icon is
   * decorative and hidden from assistive tech. Icon-only buttons should name
   * the button instead.
   */
  label?: string;
  className?: string;
};

export function Icon({ name, label, className = "" }: IconProps) {
  const a11y = label
    ? { role: "img", "aria-label": label }
    : { "aria-hidden": true as const, focusable: "false" as const };

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 align-[-0.125em] ${className}`}
      {...a11y}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
