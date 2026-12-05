import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { Button, ButtonLink, IconButton } from "./Button";
import { Chip, ChipList } from "./Chip";
import { ItemList, TextLink } from "./lists";
import { PageMain, SkipLink } from "./layout";
import { Panel } from "./Panel";
import { ProgressBar } from "./ProgressBar";

function inRouter(ui: React.ReactNode) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={ui} />
        <Route path="/next" element={<p>Next page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("Button", () => {
  it("is a button named by its text, and runs its handler", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Submit answers</Button>);
    const button = screen.getByRole("button", { name: "Submit answers" });
    expect(button).toHaveAttribute("type", "button");
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("is natively disabled and ignores clicks when disabled", async () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Next</Button>);
    const button = screen.getByRole("button", { name: "Next" });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("keeps its name, stays focusable and blocks activation while loading", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Submit solution
      </Button>
    );
    const button = screen.getByRole("button", { name: "Submit solution" });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("can show a loading label", () => {
    render(
      <Button loading loadingLabel="Running tests…">
        Submit solution
      </Button>
    );
    expect(screen.getByRole("button", { name: "Running tests…" })).toHaveAttribute("aria-busy", "true");
  });

  it("exposes its pressed state as a toggle", () => {
    render(
      <>
        <Button pressed>All</Button>
        <Button pressed={false}>Testing</Button>
      </>
    );
    expect(screen.getByRole("button", { name: "All", pressed: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Testing", pressed: false })).toBeInTheDocument();
  });

  it.each(["primary", "secondary", "tertiary"] as const)("renders the %s variant at 44px", (variant) => {
    render(<Button variant={variant}>Go</Button>);
    expect(screen.getByRole("button", { name: "Go" }).className).toContain("min-h-11");
  });
});

describe("ButtonLink", () => {
  it("navigates like a link", async () => {
    inRouter(<ButtonLink to="/next">Continue</ButtonLink>);
    await userEvent.click(screen.getByRole("link", { name: "Continue" }));
    expect(screen.getByText("Next page")).toBeInTheDocument();
  });

  it("uses aria-disabled and does not navigate when disabled", async () => {
    inRouter(
      <ButtonLink to="/next" disabled>
        Continue
      </ButtonLink>
    );
    const link = screen.getByRole("link", { name: "Continue" });
    expect(link).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(link);
    expect(screen.queryByText("Next page")).toBeNull();
  });
});

describe("IconButton", () => {
  it("is named by its label, not its icon", () => {
    render(<IconButton icon="copy" label="Copy code" />);
    const button = screen.getByRole("button", { name: "Copy code" });
    expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(button.className).toContain("min-w-11");
  });

  it("supports disabled and pressed states", () => {
    render(
      <>
        <IconButton icon="sun" label="High Noon" pressed />
        <IconButton icon="reset" label="Reset" disabled />
      </>
    );
    expect(screen.getByRole("button", { name: "High Noon", pressed: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
  });
});

describe("Panel", () => {
  it("renders the chosen element with surface styles and no fixed height", () => {
    render(
      <Panel as="section" aria-label="Marshal's Log" tone="elevated">
        Content
      </Panel>
    );
    const panel = screen.getByRole("region", { name: "Marshal's Log" });
    expect(panel.className).toContain("bg-ff-elevated");
    expect(panel.className).toContain("border-ff-border");
    expect(panel.className).not.toMatch(/(^|\s)h-\d/);
  });

  it("renders an optional media slot before the content", () => {
    render(
      <Panel media={<img alt="Relay station" src="/x.webp" />}>
        <p>Body</p>
      </Panel>
    );
    expect(screen.getByRole("img", { name: "Relay station" })).toBeInTheDocument();
  });
});

describe("Chip", () => {
  it("shows metadata as text with an optional screen-reader prefix", () => {
    render(
      <ChipList label="Lesson details">
        {[
          <Chip key="d" srLabel="Difficulty:">
            Intermediate
          </Chip>,
          <Chip key="t" icon="clock">
            15 min
          </Chip>,
        ]}
      </ChipList>
    );
    const list = screen.getByRole("list", { name: "Lesson details" });
    expect(list).toHaveTextContent("Difficulty: Intermediate");
    expect(list).toHaveTextContent("15 min");
  });
});

describe("ProgressBar", () => {
  it("has an accessible name and value text", () => {
    render(<ProgressBar label="Trail completion" value={3} max={34} valueText="3 of 34 lessons" />);
    const bar = screen.getByRole("progressbar", { name: "Trail completion" });
    expect(bar).toHaveAttribute("value", "3");
    expect(bar).toHaveAttribute("max", "34");
    expect(bar).toHaveAttribute("aria-valuetext", "3 of 34 lessons");
    expect(screen.getByText("3 of 34 lessons")).toBeInTheDocument();
  });

  it("handles zero and full without inventing counts", () => {
    const { rerender } = render(<ProgressBar label="Lesson" value={0} max={4} />);
    expect(screen.getByRole("progressbar", { name: "Lesson" })).toHaveAttribute("aria-valuetext", "0%");
    rerender(<ProgressBar label="Lesson" value={4} max={4} />);
    expect(screen.getByRole("progressbar", { name: "Lesson" })).toHaveAttribute("aria-valuetext", "100%");
    rerender(<ProgressBar label="Lesson" value={9} max={4} />);
    expect(screen.getByRole("progressbar", { name: "Lesson" })).toHaveAttribute("value", "4");
  });

  it("can hide the visible label but keep the name", () => {
    render(<ProgressBar label="Simulation progress" value={1} max={2} hideLabel />);
    expect(screen.getByRole("progressbar", { name: "Simulation progress" })).toBeInTheDocument();
  });
});

describe("lists and links", () => {
  it("renders objectives as a semantic list", () => {
    render(<ItemList items={["Explain breaker states", "Test half-open probes"]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("list").tagName).toBe("UL");
  });

  it("can render an ordered list", () => {
    render(<ItemList ordered items={["One", "Two"]} />);
    expect(screen.getByRole("list").tagName).toBe("OL");
  });

  it("renders text links as named router links", () => {
    inRouter(<TextLink to="/next">Field Reference</TextLink>);
    expect(screen.getByRole("link", { name: "Field Reference" })).toHaveAttribute("href", "/next");
  });
});

describe("layout shell", () => {
  it("skip link targets the page's main landmark", () => {
    render(
      <>
        <SkipLink />
        <PageMain>
          <h1>Title</h1>
        </PageMain>
      </>
    );
    const link = screen.getByRole("link", { name: "Skip to main content" });
    const main = screen.getByRole("main");
    expect(link).toHaveAttribute("href", `#${main.id}`);
    expect(main).toHaveAttribute("tabindex", "-1");
  });
});
