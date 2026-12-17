import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { assetUrl, resolveArtwork, type ArtworkEntry } from "../../content/artwork-manifest";
import { learningPath } from "../../content/registry";
import type { LessonCompletion } from "../../progress/progress-schema";
import { LessonArtwork } from "./LessonArtwork";
import { LessonCard } from "./LessonCard";

const completion = (completed: number, total = 4): LessonCompletion =>
  ({
    completed,
    total,
    percentage: Math.round((completed / total) * 100),
  }) as LessonCompletion;

const url = (path: string) => `/assets/${path}`;

describe("resolveArtwork", () => {
  const approved: ArtworkEntry = {
    family: "forge",
    fallback: "families/forge.svg",
    status: "approved",
    mission: "lessons/x.webp",
    thumbnail: "lessons/x-300.webp",
  };

  it("tries approved mission art first, then the family and category fallbacks", () => {
    expect(resolveArtwork("x", "python", { x: approved }, url)).toEqual([
      { src: "/assets/lessons/x-300.webp", srcSet: "/assets/lessons/x-300.webp 300w, /assets/lessons/x.webp 600w" },
      { src: "/assets/families/forge.svg" },
      { src: "/assets/categories/python.svg" },
    ]);
  });

  it("never uses mission art that is not approved", () => {
    const pending = { ...approved, status: "pending-original-art" };
    expect(resolveArtwork("x", "python", { x: pending }, url).map((c) => c.src)).toEqual([
      "/assets/families/forge.svg",
      "/assets/categories/python.svg",
    ]);
  });

  it("falls through to the category for a lesson with no manifest entry", () => {
    expect(resolveArtwork("new-lesson", "python", {}, url)).toEqual([{ src: "/assets/categories/python.svg" }]);
  });

  it("returns nothing for an unknown family and category, so the card shows the neutral mark", () => {
    const unknown = { family: "nowhere", fallback: "families/nowhere.svg", status: "pending-original-art" };
    expect(resolveArtwork("x", "astrology", { x: unknown })).toEqual([]);
  });

  it("resolves every real lesson to at least one bundled image", () => {
    for (const { lesson } of learningPath) {
      expect(resolveArtwork(lesson.slug, lesson.category).length, lesson.slug).toBeGreaterThan(0);
    }
    expect(assetUrl("families/forge.svg")).toBeTruthy();
  });
});

describe("LessonArtwork", () => {
  const first = learningPath[0].lesson;

  it("is decorative, lazy, reserves a 3:4 box and crops to fill the card", () => {
    const { container } = render(<LessonArtwork slug={first.slug} category={first.category} />);
    const img = container.querySelector("img")!;
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img).toHaveAttribute("width", "300");
    expect(img).toHaveAttribute("height", "400");
    expect(img).toHaveClass("aspect-[3/4]", "object-cover");
  });

  it("moves down the chain on each load error and ends on the neutral mark", () => {
    const candidates = resolveArtwork(first.slug, first.category);
    const { container } = render(<LessonArtwork slug={first.slug} category={first.category} />);
    for (const candidate of candidates) {
      const img = container.querySelector("img")!;
      expect(img).toHaveAttribute("src", candidate.src);
      fireEvent.error(img);
    }
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector('[data-artwork="mark"]')).toHaveAttribute("aria-hidden", "true");
  });

  it("shows the neutral mark straight away when nothing resolves", () => {
    const { container } = render(<LessonArtwork slug="no-such-lesson" category="astrology" />);
    expect(container.querySelector('[data-artwork="mark"]')).not.toBeNull();
  });
});

describe("LessonCard", () => {
  const longest = [...learningPath].sort((a, b) => b.lesson.title.length - a.lesson.title.length)[0].lesson;

  const renderCard = (done: number) =>
    render(
      <MemoryRouter>
        <LessonCard lesson={longest} trailNumber={7} completion={completion(done)} />
      </MemoryRouter>
    );

  it("has exactly one link, carrying the full, untruncated title", () => {
    const { container } = renderCard(0);
    const links = within(container).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName(longest.title);
    expect(container.querySelector("h3")?.className).not.toMatch(/truncate|line-clamp|ellipsis/);
    expect(screen.getByText(/^07 ·/)).toBeInTheDocument();
  });

  it.each([
    [0, "Not started"],
    [2, "In progress, 50%"],
    [4, "Cleared"],
  ])("states the status in words (%i of 4 done)", (done, text) => {
    renderCard(done);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: `${longest.title} completion` })).toBeInTheDocument();
  });

  it("a lesson that isn't ready is shown without a link, and says so in words", () => {
    const { container } = render(
      <MemoryRouter>
        <LessonCard lesson={longest} trailNumber={7} completion={completion(0)} ready={false} />
      </MemoryRouter>
    );
    expect(within(container).queryAllByRole("link")).toHaveLength(0);
    expect(screen.getByRole("article", { name: `${longest.title}, not ready yet` })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: longest.title })).toBeInTheDocument();
    expect(screen.getByText("Not ready yet")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
