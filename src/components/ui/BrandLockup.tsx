import { Link } from "react-router-dom";

/**
 * The compass-star mark from docs/design/phase1/assets/frontier-mark.svg.
 * Always decorative: the product name is live text beside it.
 */
export function FrontierMark({ className = "" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      <path
        className="fill-ff-brand-star"
        d="M32 3 36 25 55 12 43 29 61 32 43 36 55 52 36 40 32 61 28 40 9 52 21 36 3 32 21 29 9 12 28 25Z"
      />
      <circle className="fill-ff-brand-core" cx="32" cy="32" r="7" />
    </svg>
  );
}

/** Mark plus live "Faultline Frontier" text, linking home. */
export function BrandLockup() {
  return (
    <Link
      to="/"
      className="inline-flex min-h-11 items-center gap-2 rounded-control font-display text-xl font-bold text-ff-heading"
    >
      <FrontierMark className="size-8" />
      <span>Faultline Frontier</span>
    </Link>
  );
}
