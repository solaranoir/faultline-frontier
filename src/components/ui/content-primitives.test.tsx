import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Callout } from "./Callout";
import { CodeBlock } from "./CodeBlock";

describe("Callout", () => {
  it.each([
    ["tip", "Tip"],
    ["important", "Important"],
    ["warning", "Warning"],
  ] as const)("shows a visible %s label with a decorative icon", (variant, label) => {
    const { container } = render(<Callout variant={variant}>Body text</Callout>);
    expect(screen.getByText(label)).toBeVisible();
    expect(screen.getByText("Body text")).toBeInTheDocument();
    const icon = container.querySelector("svg");
    expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it("accepts a custom label and role", () => {
    render(
      <Callout variant="warning" label="Simulated grader" role="note" as="div">
        Not executed.
      </Callout>
    );
    expect(screen.getByRole("note")).toHaveTextContent("Simulated grader");
  });
});

describe("CodeBlock", () => {
  afterEach(() => vi.useRealTimers());

  const code = "SELECT id\n  FROM orders\n WHERE status = 'open';";

  it("labels the language and keeps whitespace exactly", () => {
    render(<CodeBlock code={code} language="sql" explanation="Finds open orders." />);
    expect(screen.getByText("SQL")).toBeInTheDocument();
    expect(screen.getByText("Finds open orders.")).toBeInTheDocument();
    expect(document.querySelector("pre code")?.textContent).toBe(code);
    // Scrolls inside its own box and is reachable by keyboard.
    const pre = document.querySelector("pre")!;
    expect(pre).toHaveAttribute("tabindex", "0");
    expect(pre.className).toContain("overflow-x-auto");
  });

  it("copies the exact source and announces it politely", async () => {
    const user = userEvent.setup();
    render(<CodeBlock code={code} language="python" />);

    const button = screen.getByRole("button", { name: "Copy Python code" });
    await user.click(button);

    expect(await navigator.clipboard.readText()).toBe(code);
    const status = screen.getByText("Copied");
    expect(status).toHaveAttribute("aria-live", "polite");
  });

  it("says so when the clipboard is unavailable", async () => {
    const user = userEvent.setup();
    render(<CodeBlock code={code} language="python" />);
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));

    await user.click(screen.getByRole("button", { name: "Copy Python code" }));
    expect(screen.getByText(/Copy failed/)).toBeInTheDocument();
  });

  it("clears the feedback after a moment", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<CodeBlock code={code} language="python" />);

    await user.click(screen.getByRole("button", { name: "Copy Python code" }));
    expect(screen.getByText("Copied")).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
  });
});
