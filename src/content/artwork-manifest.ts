import manifestJson from "../../docs/design/phase2/assets/asset-manifest.json";

/**
 * Lesson artwork (7.2, #76). Resolves a lesson to the images to try, in
 * order: approved mission art, then its family fallback, then its category
 * fallback. When every candidate fails (or none exists), the card shows a
 * neutral mark instead.
 *
 * Only approved entries name a `mission` file; a pending `missionTarget` is
 * never used as a live URL. Files are bundled by Vite from the design kit's
 * asset folder, so only the images a page shows are downloaded.
 */
export type ArtworkEntry = {
  family: string;
  fallback: string;
  status: string;
  mission?: string;
  thumbnail?: string;
};

export type ArtworkCandidate = {
  src: string;
  /** Present for mission art, which ships at 300 and 600 pixels wide. */
  srcSet?: string;
};

const ASSET_DIR = "../../docs/design/phase2/assets/";

const urls = import.meta.glob<string>(
  [
    "../../docs/design/phase2/assets/lessons/*.webp",
    "../../docs/design/phase2/assets/families/*.svg",
    "../../docs/design/phase2/assets/categories/*.svg",
  ],
  { eager: true, query: "?url", import: "default" }
);

/** Bundled URL for a manifest path such as "families/forge.svg", if the file exists. */
export const assetUrl = (path: string): string | undefined => urls[ASSET_DIR + path];

export const artworkManifest = manifestJson as Record<string, ArtworkEntry>;

export function resolveArtwork(
  slug: string,
  category: string,
  manifest: Record<string, ArtworkEntry> = artworkManifest,
  toUrl: (path: string) => string | undefined = assetUrl
): ArtworkCandidate[] {
  const entry = manifest[slug];
  const candidates: ArtworkCandidate[] = [];

  if (entry?.status === "approved" && entry.mission && entry.thumbnail) {
    const small = toUrl(entry.thumbnail);
    const large = toUrl(entry.mission);
    if (small && large) candidates.push({ src: small, srcSet: `${small} 300w, ${large} 600w` });
  }

  for (const path of [entry?.fallback, `categories/${category}.svg`]) {
    const src = path ? toUrl(path) : undefined;
    if (src && !candidates.some((candidate) => candidate.src === src)) candidates.push({ src });
  }

  return candidates;
}
