import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LearningModule } from "../../content/module-types";
import { learningPath } from "../../content/registry";
import { ModuleBody } from "./ModuleBody";

const bodies = vi.hoisted(() => ({ load: vi.fn(), peek: vi.fn() }));
vi.mock("../../content/bodies", () => ({
  loadModuleBody: bodies.load,
  peekModuleBody: bodies.peek,
}));

const module = learningPath[0];
const show = (loaded: LearningModule) => <h2>{loaded.lesson.title} content</h2>;

describe("ModuleBody (issue 405)", () => {
  beforeEach(() => {
    bodies.load.mockReset();
    bodies.peek.mockReset().mockReturnValue(undefined);
  });

  it("renders already-loaded content at once, without a loading state", () => {
    bodies.peek.mockReturnValue(module);
    render(<ModuleBody slug={module.lesson.slug}>{show}</ModuleBody>);
    expect(screen.getByRole("heading", { name: `${module.lesson.title} content` })).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(bodies.load).not.toHaveBeenCalled();
  });

  it("says it is loading, then shows the content", async () => {
    bodies.load.mockResolvedValue(module);
    render(<ModuleBody slug={module.lesson.slug}>{show}</ModuleBody>);
    expect(screen.getByRole("status")).toHaveTextContent("Loading the mission…");
    expect(await screen.findByRole("heading", { name: `${module.lesson.title} content` })).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("explains a failed load and retries on request", async () => {
    bodies.load.mockRejectedValueOnce(new TypeError("Failed to fetch dynamically imported module")).mockResolvedValueOnce(module);
    render(<ModuleBody slug={module.lesson.slug}>{show}</ModuleBody>);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This mission didn't load. Check your connection, then try again. Your progress is safe.");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: `${module.lesson.title} content` })).toBeInTheDocument();
    expect(bodies.load).toHaveBeenCalledTimes(2);
  });
});
