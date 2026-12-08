import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { LearningRoutes } from "./LearningRoutes";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { referenceEntries } from "../../content/reference";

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

describe("ReferencePage", () => {
  it("is linked from the home page footer and lists every entry", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await user.click(
      within(screen.getByRole("contentinfo")).getByRole("link", { name: "Field Reference" })
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Field Reference" })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(referenceEntries.length);
    expect(screen.getByRole("status")).toHaveTextContent(
      `${referenceEntries.length} entries`
    );
  });

  it("filters by section", async () => {
    const user = userEvent.setup();
    renderAt("/reference");
    await user.click(screen.getByRole("button", { name: "Messaging" }));

    expect(screen.getByRole("button", { name: "Messaging" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent))
      .toEqual(["Messaging"]);
  });

  it("searches across titles, summaries and code", async () => {
    const user = userEvent.setup();
    renderAt("/reference");
    await user.type(screen.getByRole("searchbox", { name: "Search" }), "fencing token");

    const article = screen.getByRole("article", { name: "Fencing tokens" });
    expect(screen.getByRole("status")).toHaveTextContent(/^\d+ entr/);
    expect(
      within(article).getByRole("link", { name: /^The Vanishing Checkpoint/ })
    ).toHaveAttribute("href", "/lessons/vanishing-checkpoint");
  });

  it("says so when nothing matches", async () => {
    const user = userEvent.setup();
    renderAt("/reference");
    await user.type(screen.getByRole("searchbox", { name: "Search" }), "zzzqqq");

    expect(screen.getByRole("status")).toHaveTextContent("0 entries");
    expect(screen.getByText(/No entries match/)).toBeInTheDocument();
  });
});
