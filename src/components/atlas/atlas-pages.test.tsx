import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { destinations, destinationsIn } from "../../atlas/destinations";
import { LearningRoutes } from "../learning/LearningRoutes";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { PROGRESS_STORAGE_KEY } from "../../progress/progress-storage";
import { ThemeProvider } from "../../theme/ThemeProvider";

/** Territory view and Frontier Directory (7.5, #110). */

function Location() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="location">{location.pathname + location.search}</output>
      <button type="button" onClick={() => navigate(-1)}>Test: back</button>
      <button type="button" onClick={() => navigate(1)}>Test: forward</button>
    </>
  );
}

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <ProgressProvider>
        <MemoryRouter initialEntries={[path]}>
          <LearningRoutes />
          <Location />
        </MemoryRouter>
      </ProgressProvider>
    </ThemeProvider>
  );
}

const ridge = destinationsIn("breaker-ridge");
const ridgeMissions = ridge.filter((d) => d.kind === "mission");
const ridgeLab = ridge.find((d) => d.kind === "lab")!;
const first = ridgeMissions[0];

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

/** Pretends the screen is at least 1024px wide. */
const wideScreen = () => vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("min-width"), media: query, addEventListener() {}, removeEventListener() {} }));

describe("territory view (P5-05-01 to P5-05-06)", () => {
  it("lists the territory's missions and labs, with territory progress", async () => {
    renderAt("/atlas/territories/breaker-ridge");
    expect(await screen.findByRole("heading", { level: 1, name: "Breaker Ridge" })).toBeInTheDocument();
    expect(screen.getByText(`0 of ${ridgeMissions.length} missions cleared`)).toBeInTheDocument();
    const missions = screen.getByRole("region", { name: "Missions" });
    expect(within(missions).getAllByRole("link")).toHaveLength(ridgeMissions.length);
    expect(within(screen.getByRole("region", { name: "Labs" })).getByRole("link", { name: new RegExp(ridgeLab.title) })).toBeInTheDocument();
    expect(document.title).toMatch(/^Breaker Ridge · /);
  });

  it("opens a destination's briefing inline on narrow screens, with links to existing routes", async () => {
    const user = userEvent.setup();
    renderAt("/atlas/territories/breaker-ridge");
    await user.click(await screen.findByRole("link", { name: new RegExp(first.title) }));

    expect(screen.getByTestId("location")).toHaveTextContent(`destination=${encodeURIComponent(first.nodeId)}`);
    const briefing = screen.getByRole("article", { name: `${first.title} briefing` });
    expect(within(briefing).getByRole("heading", { level: 3, name: first.title })).toBeInTheDocument();
    expect(within(briefing).getByRole("link", { name: "Open the mission" })).toHaveAttribute("href", first.href);
    expect(within(briefing).getByRole("link", { name: "Field Manual" })).toHaveAttribute("href", first.href);
    expect(screen.getByRole("link", { name: new RegExp(first.title), current: true })).toBeInTheDocument();

    await user.click(within(briefing).getByRole("link", { name: "Close details" }));
    expect(screen.queryByRole("article")).toBeNull();
  });

  it("shows the briefing in an inspector beside the list from 1024px", async () => {
    wideScreen();
    renderAt(`/atlas/territories/breaker-ridge?destination=${ridgeLab.nodeId}`);
    const inspector = await screen.findByRole("complementary", { name: "Destination inspector" });
    expect(within(inspector).getByRole("heading", { level: 2, name: ridgeLab.title })).toBeInTheDocument();
    expect(within(inspector).getByText("Not run yet")).toBeInTheDocument();
    expect(within(inspector).getByRole("link", { name: "Open the lab" })).toHaveAttribute("href", ridgeLab.href);
  });

  it("asks for a choice in the inspector when nothing is selected", async () => {
    wideScreen();
    renderAt("/atlas/territories/breaker-ridge");
    expect(await screen.findByRole("heading", { name: "Choose a destination" })).toBeInTheDocument();
  });

  it("restores the selection with back and forward", async () => {
    const user = userEvent.setup();
    renderAt("/atlas/territories/breaker-ridge");
    await user.click(await screen.findByRole("link", { name: new RegExp(first.title) }));
    await user.click(screen.getByRole("link", { name: new RegExp(ridgeMissions[1].title) }));
    expect(screen.getByRole("article", { name: `${ridgeMissions[1].title} briefing` })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Test: back" }));
    expect(screen.getByRole("article", { name: `${first.title} briefing` })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test: forward" }));
    expect(screen.getByRole("article", { name: `${ridgeMissions[1].title} briefing` })).toBeInTheDocument();
  });

  it("says when a selected destination isn't in this territory, and keeps the page usable", async () => {
    const elsewhere = destinations.find((d) => d.territoryId !== "breaker-ridge")!;
    renderAt(`/atlas/territories/breaker-ridge?destination=${elsewhere.nodeId}`);
    expect(await screen.findByText(/That destination isn't in Breaker Ridge/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find it in the Frontier Directory" })).toHaveAttribute("href", "/atlas/directory");
  });

  it("shows a recoverable not-found for an unknown territory", async () => {
    renderAt("/atlas/territories/atlantis");
    expect(await screen.findByRole("heading", { level: 1, name: "Not on the map" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Frontier Directory/ })).toHaveAttribute("href", "/atlas/directory");
  });

  it("shows Progress unavailable, not zero, when progress can't be read", async () => {
    localStorage.setItem(PROGRESS_STORAGE_KEY, "{broken-json");
    renderAt("/atlas/territories/breaker-ridge");
    await screen.findByRole("heading", { level: 1, name: "Breaker Ridge" });
    expect(screen.getAllByText("Progress unavailable").length).toBeGreaterThan(1);
    expect(screen.queryByText(/missions cleared/)).toBeNull();
    expect(screen.queryByText("Not started")).toBeNull();
  });
});

describe("Frontier Directory (P5-05-07, P5-05-08)", () => {
  it("lists every destination, grouped by territory, each linking to its existing route", async () => {
    renderAt("/atlas/directory");
    expect(await screen.findByRole("heading", { level: 1, name: "Frontier Directory" })).toBeInTheDocument();
    expect(screen.getByText(`Showing all ${destinations.length} destinations`)).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(6);
    for (const d of destinations) {
      const entry = screen.getByRole("link", { name: `Briefing: ${d.title}` });
      expect(entry).toHaveAttribute("href", expect.stringContaining(`/atlas/territories/${d.territoryId}?destination=`));
    }
    expect(screen.getAllByRole("link", { name: first.title })[0]).toHaveAttribute("href", first.href);
  });

  it("searches titles, concepts and territory names, and keeps the query in the URL", async () => {
    const user = userEvent.setup();
    renderAt("/atlas/directory");
    await user.type(await screen.findByRole("searchbox", { name: "Search destinations" }), "breaker ridge");
    expect(screen.getByTestId("location")).toHaveTextContent("q=breaker+ridge");
    expect(screen.getByText(`Showing ${ridge.length} of ${destinations.length} destinations`)).toBeInTheDocument();
  });

  it("filters by territory and kind from the URL", async () => {
    renderAt("/atlas/directory?territory=breaker-ridge&kind=lab");
    await screen.findByRole("heading", { level: 1, name: "Frontier Directory" });
    const labs = ridge.filter((d) => d.kind === "lab");
    expect(screen.getByText(`Showing ${labs.length} of ${destinations.length} destinations`)).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Territory" })).toHaveValue("breaker-ridge");
    expect(screen.getByRole("combobox", { name: "Kind" })).toHaveValue("lab");
  });

  it("offers a way back from no matches, returning focus to search", async () => {
    const user = userEvent.setup();
    renderAt("/atlas/directory?q=zzz-nothing");
    await user.click(await screen.findByRole("button", { name: "Show every destination" }));
    expect(screen.getByText(`Showing all ${destinations.length} destinations`)).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search destinations" })).toHaveFocus();
  });

  it("hides the status filter and counts when progress can't be read", async () => {
    localStorage.setItem(PROGRESS_STORAGE_KEY, "{broken-json");
    renderAt("/atlas/directory?status=cleared");
    await screen.findByRole("heading", { level: 1, name: "Frontier Directory" });
    expect(screen.queryByRole("combobox", { name: "Mission status" })).toBeNull();
    expect(screen.getByText(`Showing all ${destinations.length} destinations`)).toBeInTheDocument();
    expect(screen.queryByText(/missions cleared/)).toBeNull();
  });
});
