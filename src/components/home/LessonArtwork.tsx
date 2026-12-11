import { useState } from "react";

import { resolveArtwork } from "../../content/artwork-manifest";
import { Icon } from "../ui/Icon";

type LessonArtworkProps = {
  slug: string;
  category: string;
  className?: string;
};

/**
 * Decorative portrait for a lesson card (#76). Tries each resolved
 * candidate once, moving to the next on a load error, and ends on a neutral
 * mark: the chain is finite, so there is no retry loop.
 *
 * The 3:4 ratio is the minimum box. In the card's row layout the art
 * stretches to the card's full height and `object-cover` crops the sides
 * (owner decision, issue 260). The box comes from the card's text, not the
 * image, so loading never shifts the layout.
 */
export function LessonArtwork({ slug, category, className = "" }: LessonArtworkProps) {
  const candidates = resolveArtwork(slug, category);
  const [failed, setFailed] = useState(0);
  const current = candidates[failed];
  const frame = `aspect-[3/4] shrink-0 overflow-hidden rounded-control ${className}`;

  if (!current) {
    return (
      <div
        aria-hidden="true"
        data-artwork="mark"
        className={`${frame} flex items-center justify-center border border-ff-border bg-ff-elevated text-ff-muted`}
      >
        <Icon name="trail" className="size-8" />
      </div>
    );
  }

  return (
    <img
      key={current.src}
      src={current.src}
      srcSet={current.srcSet}
      sizes={current.srcSet ? "(min-width: 1024px) 160px, (min-width: 768px) 120px, 112px" : undefined}
      alt=""
      width={300}
      height={400}
      loading="lazy"
      decoding="async"
      onError={() => setFailed((count) => count + 1)}
      className={`${frame} object-cover`}
    />
  );
}
