import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";

import { LearningRoutes } from "../learning/LearningRoutes";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { THEME_STORAGE_KEY } from "../../theme/theme";
import { Breadcrumb } from "./Breadcrumb";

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

const lessonPath = "/lessons/circuit-breaker-recovery";

const primaryNav = () => screen.getByRole("navigation", { name: "Primary" });

beforeEach(() => {
  localStorage.clear();
});

describe("SiteHeader", () => {
  it.each([
    "/",
    "/reference",
    lessonPath,
    `${lessonPath}/simulation`,
    `${lessonPath}/quiz`,
    `${lessonPath}/challenge`,
    "/lessons/last-item/lab",
    "/not-a-real-page",
  ])("appears on %s above one <main> and one <h1>", (path) => {
    renderAt(path);
    // Pages have their own <header>s inside <main>; only the site header is
    // outside it (and so the page's banner landmark).
    const banners = screen.getAllByRole("banner").filter((el) => !el.closest("main"));
    expect(banners).toHaveLength(1);
    const header = banners[0];
    expect(within(header).getByRole("link", { name: "Faultline Frontier" })).toHaveAttribute(
      "href",
      "/"
    );
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("links only existing routes", () => {
    renderAt("/");
    const hrefs = within(primaryNav())
      .getAllByRole("link", { hidden: true })
      .map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual(["/", "/atlas", "/passport", "/bounties", "/log", "/reference"]);
  });

  it.each([
    ["/", "Trail"],
    ["/atlas", "Atlas"],
    ["/atlas/territories/breaker-ridge", "Atlas"],
    ["/passport/competencies/C-BR-01", "Passport"],
    ["/bounties", "Bounty Board"],
    ["/log", "Marshal's Log"],
    ["/reference", "Field Reference"],
  ])("marks the current page on %s", (path, current) => {
    renderAt(path);
    const links = within(primaryNav()).getAllByRole("link", { hidden: true });
    for (const link of links) {
      if (link.textContent === current) {
        expect(link).toHaveAttribute("aria-current", "page");
      } else {
        expect(link).not.toHaveAttribute("aria-current");
      }
    }
  });

  it("marks no nav item current on a lesson page", () => {
    renderAt(lessonPath);
    for (const link of within(primaryNav()).getAllByRole("link", { hidden: true })) {
      expect(link).not.toHaveAttribute("aria-current");
    }
  });

  it("puts the skip link first in tab order, targeting <main>", async () => {
    const user = userEvent.setup();
    renderAt(lessonPath);
    await user.tab();
    const skip = screen.getByRole("link", { name: "Skip to main content" });
    expect(skip).toHaveFocus();
    expect(skip).toHaveAttribute("href", "#main");
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
  });

  describe("menu disclosure", () => {
    it("opens and closes with aria-expanded and aria-controls", async () => {
      const user = userEvent.setup();
      renderAt("/");
      const button = within(primaryNav()).getByRole("button", { name: "Menu" });
      const list = document.getElementById(button.getAttribute("aria-controls")!);
      expect(list).not.toBeNull();
      expect(button).toHaveAttribute("aria-expanded", "false");

      await user.click(button);
      expect(button).toHaveAttribute("aria-expanded", "true");
      await user.click(button);
      expect(button).toHaveAttribute("aria-expanded", "false");
    });

    it("closes on Escape and returns focus to the button", async () => {
      const user = userEvent.setup();
      renderAt("/");
      const button = within(primaryNav()).getByRole("button", { name: "Menu" });
      await user.click(button);
      await user.tab();
      expect(within(primaryNav()).getByRole("link", { name: "Trail" })).toHaveFocus();

      await user.keyboard("{Escape}");
      expect(button).toHaveAttribute("aria-expanded", "false");
      expect(button).toHaveFocus();
    });

    it("closes after navigating", async () => {
      const user = userEvent.setup();
      renderAt("/");
      const button = within(primaryNav()).getByRole("button", { name: "Menu" });
      await user.click(button);
      await user.click(within(primaryNav()).getByRole("link", { name: "Field Reference" }));
      expect(screen.getByRole("heading", { level: 1, name: "Field Reference" })).toBeVisible();
      expect(button).toHaveAttribute("aria-expanded", "false");
    });
  });

  describe("theme toggle", () => {
    it("is a labelled group of two pressed-state buttons that saves the choice", async () => {
      const user = userEvent.setup();
      renderAt("/");
      const group = screen.getByRole("group", { name: "Theme" });
      const noon = within(group).getByRole("button", { name: "High Noon" });
      const midnight = within(group).getByRole("button", { name: "Midnight Watch" });

      // jsdom reports no OS preference, so the default is Midnight Watch.
      expect(midnight).toHaveAttribute("aria-pressed", "true");
      expect(noon).toHaveAttribute("aria-pressed", "false");

      await user.click(noon);
      expect(noon).toHaveAttribute("aria-pressed", "true");
      expect(midnight).toHaveAttribute("aria-pressed", "false");
      expect(document.documentElement.dataset.theme).toBe("high-noon");
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("high-noon");
    });

    it("works from the keyboard", async () => {
      const user = userEvent.setup();
      renderAt("/");
      const noon = screen.getByRole("button", { name: "High Noon" });
      noon.focus();
      await user.keyboard("{Enter}");
      expect(noon).toHaveAttribute("aria-pressed", "true");
    });
  });
});

describe("Breadcrumb", () => {
  it("links every crumb but the last, which is the current page", () => {
    render(
      <MemoryRouter>
        <Breadcrumb
          items={[
            { label: "Trail", to: "/" },
            { label: "Circuit Breaker Recovery", to: lessonPath },
            { label: "Knowledge Check" },
          ]}
        />
      </MemoryRouter>
    );
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(nav).getByRole("list")).toBeInTheDocument();
    expect(within(nav).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
      "/",
      lessonPath,
    ]);
    expect(within(nav).getByText("Knowledge Check")).toHaveAttribute("aria-current", "page");
  });

  it.each([
    [`${lessonPath}/quiz`, "Knowledge Check"],
    [`${lessonPath}/simulation`, "The Failure Range"],
    [`${lessonPath}/challenge`, "The Proving Grounds"],
    ["/lessons/last-item/lab", "Fault Injection Lab"],
  ])("leads from %s back to its lesson", (path, current) => {
    renderAt(path);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    const links = within(nav).getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "/");
    expect(links[1].getAttribute("href")).toMatch(/^\/lessons\/[^/]+$/);
    expect(within(nav).getByText(current)).toHaveAttribute("aria-current", "page");
  });
});
