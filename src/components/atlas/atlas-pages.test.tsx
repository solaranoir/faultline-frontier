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

describe("Frontier Atlas overview (#89)", () => {
  it("shows the six territories on the map, and selecting one never navigates", async () => {
    const user = userEvent.setup();
    renderAt("/atlas");
    expect(await screen.findByRole("heading", { level: 1, name: "Frontier Atlas" })).toBeInTheDocument();
    const markers = screen.getByRole("list", { name: "Territories" });
    expect(within(markers).getAllByRole("link")).toHaveLength(6);

    await user.click(within(markers).getByRole("link", { name: "Signal Basin" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/atlas?territory=signal-basin");
    const summary = screen.getByRole("region", { name: "Signal Basin summary" });
    expect(within(summary).getByRole("link", { name: /Enter Signal Basin/ })).toHaveAttribute("href", "/atlas/territories/signal-basin");
    expect(within(markers).getByRole("link", { name: "Signal Basin", current: true })).toBeInTheDocument();
  });

  it("zooms and pans by keyboard and buttons without changing the URL", async () => {
    const user = userEvent.setup();
    renderAt("/atlas");
    const map = await screen.findByRole("group", { name: "Map of the Frontier" });
    map.focus();
    await user.keyboard("+");
    expect(screen.getByText("Zoom 150%")).toBeInTheDocument();
    const art = screen.getByTestId("map-art");
    const before = art.style.transform;
    await user.keyboard("{ArrowRight}");
    expect(art.style.transform).not.toBe(before);
    await user.keyboard("0");
    expect(screen.getByText("Zoom 100%")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByText("Zoom 225%")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Fit map" }));
    expect(screen.getByText("Zoom 100%")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/atlas$/);
  });

  it("overlays an Atlas Route with numbered stops and a text equivalent", async () => {
    const user = userEvent.setup();
    renderAt("/atlas");
    await user.selectOptions(await screen.findByRole("combobox", { name: "Show an Atlas Route" }), "surviving-the-cascade");
    expect(screen.getByTestId("location")).toHaveTextContent("route=surviving-the-cascade");
    expect(screen.getByRole("link", { name: "Stop 1: Circuit Breaker Recovery" })).toHaveAttribute("href", expect.stringContaining("/atlas/territories/breaker-ridge?destination="));
    const details = screen.getByRole("region", { name: "Surviving the Cascade route" });
    expect(within(details).getAllByRole("listitem").length).toBeGreaterThanOrEqual(4);
    expect(within(details).getByText("0 of 4 required missions cleared")).toBeInTheDocument();
  });

  it("ignores an unknown territory or route in the URL", async () => {
    renderAt("/atlas?territory=atlantis&route=nowhere");
    expect(await screen.findByRole("heading", { name: "Choose a territory" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Stop 1/ })).toBeNull();
  });

  it("switches to an equivalent list on small screens", async () => {
    const user = userEvent.setup();
    renderAt("/atlas");
    await user.click(await screen.findByRole("button", { name: "List" }));
    const list = screen.getByRole("region", { name: "Territories" });
    expect(within(list).getAllByRole("heading", { level: 3 })).toHaveLength(6);
    expect(screen.queryByRole("group", { name: "Map of the Frontier" })).toBeNull();
  });
});

describe("territory map (#89)", () => {
  it("places every destination as a marker and selects through the URL", async () => {
    wideScreen();
    const user = userEvent.setup();
    renderAt("/atlas/territories/breaker-ridge");
    const markers = await screen.findByRole("list", { name: "Destinations" });
    expect(within(markers).getAllByRole("link")).toHaveLength(ridge.length);
    await user.click(within(markers).getByRole("link", { name: `${first.title}, Mission, Not started` }));
    expect(screen.getByTestId("location")).toHaveTextContent(`destination=${encodeURIComponent(first.nodeId)}`);
    const inspector = screen.getByRole("complementary", { name: "Destination inspector" });
    expect(within(inspector).getByRole("heading", { level: 2, name: first.title })).toBeInTheDocument();
  });

  it("filters the markers and the list together, keeping the selection", async () => {
    wideScreen();
    const user = userEvent.setup();
    renderAt(`/atlas/territories/breaker-ridge?destination=${encodeURIComponent(first.nodeId)}`);
    await user.selectOptions(await screen.findByRole("combobox", { name: "Kind" }), "lab");
    const labs = ridge.filter((d) => d.kind === "lab");
    expect(within(screen.getByRole("list", { name: "Destinations" })).getAllByRole("link")).toHaveLength(labs.length);
    expect(screen.getByText(`Showing ${labs.length} of ${ridge.length} destinations`)).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("kind=lab");
    expect(screen.getByTestId("location")).toHaveTextContent("destination=");
  });
});

describe("Engineering Network (#111)", () => {
  it("offers starting concepts when nothing is in focus", async () => {
    renderAt("/atlas/network");
    expect(await screen.findByRole("heading", { level: 1, name: "Engineering Network" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Circuit breaker behavior" })).toHaveAttribute("href", "/atlas/network?focus=concept%3AC-BR-01");
  });

  it("says when the focus isn't in the network", async () => {
    renderAt("/atlas/network?focus=concept:C-ZZ-99");
    expect(await screen.findByText(/That starting point isn't in the network/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "browse the Frontier Directory" })).toHaveAttribute("href", "/atlas/directory");
  });

  it("lists every drawn connection as text, and centres on a node only when chosen", async () => {
    const user = userEvent.setup();
    const { networkView } = await import("../../atlas/network");
    const { atlasIndex } = await import("../../content/atlas");
    const view = networkView(atlasIndex, "concept:C-BR-01", { depth: 1 })!;
    renderAt("/atlas/network?focus=concept:C-BR-01");
    const list = await screen.findByRole("region", { name: "Connections in this view" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(view.edges.length);
    expect(screen.getByText(new RegExp(`${view.rings.flat().length} nodes and ${view.edges.length} connections`))).toBeInTheDocument();

    await user.click(within(list).getAllByRole("link", { name: /Circuit Breaker Recovery \(mission\)/ })[0]);
    expect(screen.getByTestId("location")).toHaveTextContent("focus=mission%3Acircuit-breaker-recovery");
    expect(screen.getByRole("heading", { level: 2, name: "Circuit Breaker Recovery" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test: back" }));
    expect(screen.getByRole("heading", { level: 2, name: "Circuit breaker behavior" })).toBeInTheDocument();
  });

  it("switches depth and filters relationships through the URL", async () => {
    const user = userEvent.setup();
    renderAt("/atlas/network?focus=concept:C-BR-01");
    await user.click(await screen.findByRole("link", { name: "Two hops" }));
    expect(screen.getByTestId("location")).toHaveTextContent("depth=2");
    expect(screen.getByRole("link", { name: "Two hops", current: true })).toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "Relationship" }), "applied-in");
    expect(screen.getByTestId("location")).toHaveTextContent("relationship=applied-in");
    const list = screen.getByRole("region", { name: "Connections in this view" });
    for (const item of within(list).getAllByRole("listitem")) expect(item).toHaveTextContent("is applied in");
  });

  it("explains truncation and lists every direct connection when the budget cuts", async () => {
    const { networkView, directRelationships } = await import("../../atlas/network");
    const { atlasIndex, atlasGraph } = await import("../../content/atlas");
    const big = atlasGraph.nodes.find((n) => networkView(atlasIndex, n.id, { depth: 2 })!.truncated)!;
    renderAt(`/atlas/network?focus=${encodeURIComponent(big.id)}&depth=2`);
    expect(await screen.findByText(/This view is limited to 40 nodes and 80 connections/)).toBeInTheDocument();
    const full = screen.getByRole("region", { name: /^Every direct connection of / });
    expect(within(full).getAllByRole("listitem")).toHaveLength(directRelationships(atlasIndex, big.id).length);
  });
});

describe("Atlas Routes and the Trail Guide (#112)", () => {
  it("lists the five routes with progress and a Trail Guide, with no draft notice once reviewed (#350)", async () => {
    renderAt("/atlas/routes");
    expect(await screen.findByRole("heading", { level: 1, name: "Atlas Routes" })).toBeInTheDocument();
    const list = screen.getByRole("region", { name: "Routes" });
    expect(within(list).getAllByRole("heading", { level: 3 })).toHaveLength(5);
    expect(within(list).getByRole("link", { name: "Surviving the Cascade" })).toHaveAttribute("href", "/atlas/routes/surviving-the-cascade");
    expect(screen.queryByText(/Draft routes\./)).toBeNull();
    const guide = screen.getByRole("region", { name: "Trail Guide" });
    expect(within(guide).getByText("Start here")).toBeInTheDocument();
    expect(within(guide).getByText("It's where the trail begins.")).toBeInTheDocument();
  });

  it("shows a route's stops in order, its labs apart, and the guide's next stop with its reason", async () => {
    renderAt("/atlas/routes/surviving-the-cascade");
    expect(await screen.findByRole("heading", { level: 1, name: "Surviving the Cascade" })).toBeInTheDocument();
    expect(screen.getAllByText("0 of 4 required missions cleared").length).toBeGreaterThan(0);
    const stops = screen.getByRole("region", { name: "Required missions" });
    expect(within(stops).getAllByRole("listitem")).toHaveLength(4);
    expect(within(stops).getByText("Stop 1 · Breaker Ridge")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Labs to try alongside" })).toHaveTextContent("Labs never count toward a route's progress.");
    const guide = screen.getByRole("region", { name: "Trail Guide" });
    expect(within(guide).getByText("Next on this route")).toBeInTheDocument();
    expect(within(guide).getByText("Circuit Breaker Recovery")).toBeInTheDocument();
    expect(within(guide).getByText(/first required mission on Surviving the Cascade/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show on the atlas map" })).toHaveAttribute("href", "/atlas?route=surviving-the-cascade");
  });

  it("recovers from an unknown route", async () => {
    renderAt("/atlas/routes/nowhere");
    expect(await screen.findByRole("heading", { level: 1, name: "Route not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See every Atlas Route" })).toHaveAttribute("href", "/atlas/routes");
  });

  it("makes no suggestion and shows no counts when progress can't be read", async () => {
    localStorage.setItem(PROGRESS_STORAGE_KEY, "{broken-json");
    renderAt("/atlas/routes/surviving-the-cascade");
    await screen.findByRole("heading", { level: 1, name: "Surviving the Cascade" });
    expect(screen.getByText(/the Trail Guide has no suggestion/)).toBeInTheDocument();
    expect(screen.queryByText(/required missions cleared/)).toBeNull();
  });
});
