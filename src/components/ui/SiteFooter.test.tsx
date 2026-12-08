import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "./nav-items";
import { SiteFooter } from "./SiteFooter";

describe("SiteFooter", () => {
  it("shows the attribution and the header's links, as a labelled footer nav", () => {
    render(
      <MemoryRouter>
        <SiteFooter />
      </MemoryRouter>
    );
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByText("Noir Forge: A Solara Radio project")).toBeInTheDocument();
    const nav = within(footer).getByRole("navigation", { name: "Footer" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual(
      NAV_ITEMS.map((item) => [item.label, item.to])
    );
  });
});
