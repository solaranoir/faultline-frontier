import type { ReactNode } from "react";

import hero800 from "../../assets/hero/expedition-800.webp";
import hero1200 from "../../assets/hero/expedition-1200.webp";
import hero1600 from "../../assets/hero/expedition-1600.webp";

type ExpeditionHeroProps = {
  /** Returning learners get the compact hero (the returning-learner signal; full when unknown). */
  compact?: boolean;
  /** Optional line under the tagline, such as a link. Never a second primary CTA. */
  children?: ReactNode;
};

/**
 * The 7.2 Expedition Hero (#74): frozen copy as live text beside the
 * decorative hero art. Split 40/60 from 768px and stacked below it. Full is
 * about 400px tall from 1024px; compact, and every tablet hero, is a 200px
 * band. The image loads eagerly at high priority, and its box is reserved,
 * so the page never shifts. Nothing animates.
 */
export function ExpeditionHero({ compact = false, children }: ExpeditionHeroProps) {
  const image = compact
    ? "h-40 md:h-[200px]"
    : "aspect-video md:aspect-auto md:h-[200px] lg:aspect-video lg:h-auto lg:max-h-[400px]";

  return (
    <section
      aria-labelledby="hero-title"
      data-variant={compact ? "compact" : "full"}
      className="grid min-w-0 items-center gap-6 md:grid-cols-[2fr_3fr] md:gap-8"
    >
      <div className="min-w-0 space-y-3">
        <h1 id="hero-title" className="font-display text-hero font-extrabold text-ff-heading [overflow-wrap:anywhere]">
          Faultline Frontier
        </h1>
        <p className="font-display text-section font-bold text-ff-accent">The Outlaw Backend Academy</p>
        <p className="max-w-reading text-body text-ff-muted">
          The frontier is unreliable. Your systems don't have to be.
        </p>
        {children}
      </div>

      <img
        src={hero800}
        srcSet={`${hero800} 800w, ${hero1200} 1200w, ${hero1600} 1600w`}
        sizes="(min-width: 1152px) 690px, (min-width: 768px) 60vw, 100vw"
        width={1600}
        height={900}
        alt=""
        fetchPriority="high"
        decoding="async"
        className={`w-full min-w-0 rounded-panel object-cover object-[42%_45%] ${image}`}
      />
    </section>
  );
}
