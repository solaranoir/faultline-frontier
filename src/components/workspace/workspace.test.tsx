import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getLab } from "../../content/labs";
import { resolvePresentation } from "../../content/presentation";
import { learningPath } from "../../content/registry";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { PROGRESS_STORAGE_KEY } from "../../progress/progress-storage";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { LearningRoutes } from "../learning/LearningRoutes";
import { FieldIndex } from "./FieldIndex";
import { workspaceTabs } from "./workspace-tabs";

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <ProgressProvider>
        <MemoryRouter initialEntries={[path]}>
          <LearningRoutes />
        </MemoryRouter>
      </ProgressProvider>
    </ThemeProvider>
  );
}

const tabsNav = () => screen.getByRole("navigation", { name: "Lesson activities" });

beforeEach(() => localStorage.clear());

describe("workspace tabs", () => {
  it.each(learningPath.map((module) => [module.lesson.slug, module] as const))(
    "%s shows the Field Manual and only its real activities, in the recommended order",
    (_slug, module) => {
      const expected = ["Field Manual"];
      if (module.simulation) expected.push("The Failure Range");
      if (getLab(module.lesson.slug)) expected.push("Fault Injection Lab");
      if (module.quiz) expected.push("Knowledge Check");
      if (module.challenge) expected.push("The Proving Grounds");
      expect(workspaceTabs(module).map((tab) => tab.label)).toEqual(expected);
    }
  );

  it("marks the current tab with aria-current and links the others to their routes", () => {
    renderAt("/lessons/circuit-breaker-recovery/quiz");
    const links = within(tabsNav()).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/lessons/circuit-breaker-recovery",
      "/lessons/circuit-breaker-recovery/simulation",
      "/lessons/circuit-breaker-recovery/quiz",
      "/lessons/circuit-breaker-recovery/challenge",
    ]);
    expect(within(tabsNav()).getByRole("link", { name: /Knowledge Check/ })).toHaveAttribute("aria-current", "page");
    expect(links.filter((link) => link.hasAttribute("aria-current"))).toHaveLength(1);
  });

  it("moves between activities through the tabs, and back", async () => {
    const user = userEvent.setup();
    renderAt("/lessons/circuit-breaker-recovery");
    await user.click(within(tabsNav()).getByRole("link", { name: /The Failure Range/ }));
    expect(within(tabsNav()).getByRole("link", { name: /The Failure Range/ })).toHaveAttribute("aria-current", "page");
    await user.click(within(tabsNav()).getByRole("link", { name: /Field Manual/ }));
    expect(screen.getByRole("heading", { level: 1, name: "Circuit Breaker Recovery" })).toBeInTheDocument();
  });

  it("opening the lesson and switching every tab records nothing", async () => {
    const user = userEvent.setup();
    renderAt("/lessons/circuit-breaker-recovery");
    for (const name of [/The Failure Range/, /Knowledge Check/, /The Proving Grounds/, /Field Manual/]) {
      await user.click(within(tabsNav()).getByRole("link", { name }));
    }
    // The provider may save an empty record; no lesson may gain any progress.
    expect(JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "{}").lessons ?? {}).toEqual({});
    expect(within(tabsNav()).queryByText("(done)")).not.toBeInTheDocument();
  });
});

describe("mission header", () => {
  it("names the Field Manual page after the lesson, with decorative art and its progress", () => {
    const { container } = renderAt("/lessons/circuit-breaker-recovery");
    expect(screen.getByRole("heading", { level: 1, name: "Circuit Breaker Recovery" })).toBeInTheDocument();
    expect(container.querySelector("header img")).toHaveAttribute("alt", "");
    expect(screen.getByRole("progressbar", { name: "Circuit Breaker Recovery completion" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Lesson details" })).toBeInTheDocument();
  });

  it("leaves the h1 to the activity on activity pages", () => {
    renderAt("/lessons/circuit-breaker-recovery/challenge");
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).not.toHaveTextContent(/^Circuit Breaker Recovery$/);
  });
});

describe("field index", () => {
  const module = learningPath.find((candidate) => candidate.lesson.slug === "data-distribution-and-repair")!;
  const { sections } = resolvePresentation(module.lesson.slug, module.lesson.content);

  it("lists the lesson's approved sections, and none for a lesson without them", () => {
    renderAt(`/lessons/${module.lesson.slug}`);
    const index = screen.getByRole("navigation", { name: "On this page" });
    expect(within(index).getAllByRole("link").map((link) => link.textContent)).toEqual(sections.map((section) => section.title));
    for (const section of sections) expect(document.getElementById(section.id)).not.toBeNull();
  });

  it("shows no index for a lesson without sections", () => {
    // Every lesson on the trail now has numbered sections (the last one
    // without them was rewritten in issue 287), so check the two halves:
    // unnumbered text resolves to no sections, and no sections render no index.
    const plain = resolvePresentation("no-such-lesson", [
      { type: "text", content: "A lesson written without numbered sections." },
      { type: "callout", variant: "tip", content: "PRINCIPLE: still renders." },
    ]);
    expect(plain.sections).toEqual([]);
    render(
      <MemoryRouter>
        <FieldIndex entries={plain.sections} />
      </MemoryRouter>
    );
    expect(screen.queryByRole("navigation", { name: "On this page" })).not.toBeInTheDocument();
  });

  describe("choosing an entry", () => {
    const scrolls: ScrollIntoViewOptions[] = [];
    beforeEach(() => {
      scrolls.length = 0;
      Element.prototype.scrollIntoView = vi.fn(function (options?: boolean | ScrollIntoViewOptions) {
        scrolls.push(options as ScrollIntoViewOptions);
      });
    });
    afterEach(() => vi.unstubAllGlobals());

    function Hash() {
      return <output data-testid="hash">{useLocation().hash}</output>;
    }
    const entries = [
      { id: "first", title: "First" },
      { id: "second", title: "Second" },
    ];
    const renderIndex = (hash = "") =>
      render(
        <MemoryRouter initialEntries={[`/x${hash}`]}>
          <Routes>
            <Route
              path="/x"
              element={
                <>
                  <FieldIndex entries={entries} />
                  <div id="first" tabIndex={-1}>One</div>
                  <div id="second" tabIndex={-1}>Two</div>
                  <Hash />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      );

    it("moves focus to the section, updates the hash and marks it current", async () => {
      const user = userEvent.setup();
      renderIndex();
      await user.click(screen.getByRole("link", { name: "Second" }));
      expect(document.getElementById("second")).toHaveFocus();
      expect(screen.getByTestId("hash")).toHaveTextContent("#second");
      expect(screen.getByRole("link", { name: "Second" })).toHaveAttribute("aria-current", "location");
      expect(scrolls).toHaveLength(1);
    });

    it("jumps without smooth scrolling when the learner prefers reduced motion", async () => {
      vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce"), media: query }));
      const user = userEvent.setup();
      renderIndex();
      await user.click(screen.getByRole("link", { name: "First" }));
      expect(scrolls[0]).toMatchObject({ behavior: "auto" });
    });

    it("opens a deep link at its section", () => {
      renderIndex("#second");
      expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it("below 1024px, the disclosure button exposes aria-expanded and works by keyboard", async () => {
      const user = userEvent.setup();
      renderIndex();
      const toggle = screen.getByRole("button", { name: "On this page" });
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      toggle.focus();
      await user.keyboard("{Enter}");
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(document.getElementById(toggle.getAttribute("aria-controls")!)).toHaveClass("block");
    });
  });
});
