import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { learningPath } from "../../content/registry";
import { trailEntries } from "../../home/selectors";
import { EMPTY_PROGRESS } from "../../progress/progress-schema";
import { LessonCatalog } from "./LessonCatalog";

const entries = trailEntries(learningPath, EMPTY_PROGRESS);
const total = learningPath.length;
const pythonCount = learningPath.filter((module) => module.lesson.category === "python").length;

function renderAt(url: string, list = entries) {
  const router = createMemoryRouter([{ path: "/", element: <LessonCatalog entries={list} /> }], {
    initialEntries: [url],
  });
  render(<RouterProvider router={router} />);
  return router;
}

const status = () => screen.getByRole("status");
const cards = () => screen.queryAllByRole("article");

describe("LessonCatalog", () => {
  it("restores filters from the URL, and ignores unknown values", () => {
    renderAt("/?category=python&status=bogus");
    expect(screen.getByLabelText("Category")).toHaveValue("python");
    expect(screen.getByLabelText("Status")).toHaveValue("all");
    expect(status()).toHaveTextContent(`Showing ${pythonCount} of ${total} lessons`);
    expect(cards()).toHaveLength(pythonCount);
  });

  it("writes filters to the URL and follows back and forward", async () => {
    const user = userEvent.setup();
    const router = renderAt("/");
    await user.selectOptions(screen.getByLabelText("Category"), "python");
    expect(router.state.location.search).toBe("?category=python");

    await router.navigate(-1);
    expect(await screen.findByText(`Showing all ${total} lessons`)).toBeInTheDocument();
    await router.navigate(1);
    expect(await screen.findByText(`Showing ${pythonCount} of ${total} lessons`)).toBeInTheDocument();
  });

  it("keeps focus in the search box while typing, and announces the count", async () => {
    const user = userEvent.setup();
    renderAt("/");
    const search = screen.getByLabelText("Search lessons");
    await user.type(search, "circuit");
    expect(search).toHaveFocus();
    expect(status()).toHaveTextContent(/^Showing \d+ of \d+ lessons$/);
  });

  it("shows the no-matches state, and its reset restores everything with focus on search", async () => {
    const user = userEvent.setup();
    renderAt("/?q=zzz-no-such-lesson");
    expect(screen.getByText("No lessons match these filters.")).toBeInTheDocument();
    expect(cards()).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Show every lesson" }));
    expect(cards()).toHaveLength(total);
    expect(screen.getByLabelText("Search lessons")).toHaveFocus();
  });

  it("Reset filters returns to the default and keeps focus on itself", async () => {
    const user = userEvent.setup();
    const router = renderAt("/?q=retry&category=python&status=cleared");
    const reset = screen.getByRole("button", { name: "Reset filters" });
    await user.click(reset);
    expect(router.state.location.search).toBe("");
    expect(reset).toHaveFocus();
    expect(status()).toHaveTextContent(`Showing all ${total} lessons`);
  });

  it("says the curriculum is empty, without filters or a reset", () => {
    renderAt("/", []);
    expect(screen.getByText(/The trail has no lessons yet/)).toBeInTheDocument();
    expect(screen.queryByRole("search")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps registry trail numbers on filtered cards", () => {
    renderAt("/?category=python");
    const firstPython = entries.find((entry) => entry.module.lesson.category === "python")!;
    const number = String(firstPython.trailNumber).padStart(2, "0");
    expect(within(cards()[0]).getByText(new RegExp(`^${number} ·`))).toBeInTheDocument();
  });
});

describe("LessonCatalog at other curriculum sizes (7.2 QA)", () => {
  it("one lesson: one card, a singular-safe count, and working filters", async () => {
    const user = userEvent.setup();
    renderAt("/", entries.slice(0, 1));
    expect(cards()).toHaveLength(1);
    expect(status()).toHaveTextContent(/^Showing 1 lesson$/);
    await user.type(screen.getByLabelText("Search lessons"), "zzz-none");
    expect(cards()).toHaveLength(0);
    expect(status()).toHaveTextContent(/^Showing 0 of 1 lesson$/);
  });

  it("an expanded curriculum of 120 lessons: every card renders and search reaches the new ones", async () => {
    const user = userEvent.setup();
    const expanded = Array.from({ length: 120 }, (_, index) => {
      const base = entries[index % entries.length];
      const lesson = { ...base.module.lesson, slug: `expanded-${index + 1}`, title: `Expanded mission ${index + 1}` };
      return { ...base, module: { ...base.module, lesson }, trailNumber: index + 1 };
    });
    renderAt("/", expanded);
    expect(cards()).toHaveLength(120);
    expect(status()).toHaveTextContent("Showing all 120 lessons");
    await user.type(screen.getByLabelText("Search lessons"), "mission 117");
    expect(cards()).toHaveLength(1);
    // Past the ready lessons, so the card is shown but not linked.
    expect(within(cards()[0]).getByRole("heading", { name: "Expanded mission 117" })).toBeInTheDocument();
  });
});
