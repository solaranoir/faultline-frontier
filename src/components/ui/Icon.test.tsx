import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { BrandLockup } from "./BrandLockup";
import { Icon, ICON_NAMES } from "./Icon";
import { pageTitle } from "./use-document-title";

describe("Icon", () => {
  it("includes every kit icon", () => {
    expect(ICON_NAMES).toEqual(
      expect.arrayContaining([
        "arrow", "book", "breaker", "check", "clock", "code", "copy", "database",
        "info", "menu", "moon", "relay", "reset", "sun", "trail", "warning",
      ])
    );
  });

  it.each(ICON_NAMES)("%s renders on the shared grid in currentColor", (name) => {
    const { container } = render(<Icon name={name} />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
    expect(svg).toHaveAttribute("stroke", "currentColor");
    expect(svg).toHaveAttribute("stroke-width", "1.7");
    expect(svg.querySelector("path")?.getAttribute("d")).toBeTruthy();
  });

  it("is decorative and hidden from assistive tech by default", () => {
    const { container } = render(<Icon name="check" />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("is announced as an image when it has a label", () => {
    render(<Icon name="warning" label="Warning" />);
    const img = screen.getByRole("img", { name: "Warning" });
    expect(img).not.toHaveAttribute("aria-hidden");
  });

  it("rejects unknown names at compile time", () => {
    // @ts-expect-error "lasso" is not an icon.
    const element = <Icon name="lasso" />;
    expect(element).toBeTruthy();
  });
});

describe("BrandLockup", () => {
  it("is a home link named by live text, with a decorative mark", () => {
    const { container } = render(
      <MemoryRouter>
        <BrandLockup />
      </MemoryRouter>
    );
    const link = screen.getByRole("link", { name: "Faultline Frontier" });
    expect(link).toHaveAttribute("href", "/");
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("pageTitle", () => {
  it("adds the site name", () => {
    expect(pageTitle("Circuit Breaker Recovery")).toBe(
      "Circuit Breaker Recovery · Faultline Frontier"
    );
    expect(pageTitle()).toBe("Faultline Frontier");
  });
});
