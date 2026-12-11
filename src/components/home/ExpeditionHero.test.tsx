import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";

import { learningPath } from "../../content/registry";
import { ProgressProvider } from "../../progress/ProgressProvider";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { LearningRoutes } from "../learning/LearningRoutes";
import { ExpeditionHero } from "./ExpeditionHero";

describe("ExpeditionHero", () => {
  it("shows the frozen copy as live text", () => {
    render(<ExpeditionHero />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Faultline Frontier$/);
    expect(screen.getByText("The Outlaw Backend Academy")).toBeInTheDocument();
    expect(screen.getByText("The frontier is unreliable. Your systems don't have to be.")).toBeInTheDocument();
  });

  it("has a decorative, eager, high-priority image with reserved size and a srcset", () => {
    const { container } = render(<ExpeditionHero />);
    const img = container.querySelector("img")!;
    expect(img).toHaveAttribute("alt", "");
    expect(img).not.toHaveAttribute("loading", "lazy");
    expect(img).toHaveAttribute("fetchpriority", "high");
    expect(img).toHaveAttribute("width", "1600");
    expect(img).toHaveAttribute("height", "900");
    expect(img.getAttribute("srcset")).toMatch(/800w, .+ 1200w, .+ 1600w$/);
  });
});

describe("hero variant on the home page", () => {
  beforeEach(() => localStorage.clear());

  const renderAt = (path: string) =>
    render(
      <ThemeProvider>
        <ProgressProvider>
          <MemoryRouter initialEntries={[path]}>
            <LearningRoutes />
          </MemoryRouter>
        </ProgressProvider>
      </ThemeProvider>
    );
  const hero = () => screen.getByRole("region", { name: "Faultline Frontier" });

  it("is full for a first-time learner", () => {
    renderAt("/");
    expect(hero()).toHaveAttribute("data-variant", "full");
  });

  it("is compact once the learner has recorded activity", async () => {
    const user = userEvent.setup();
    renderAt(`/lessons/${learningPath[0].lesson.slug}`);
    await user.click(screen.getByRole("button", { name: "Mark lesson complete" }));
    await user.click(screen.getAllByRole("link", { name: "Trail" }).at(-1)!);
    expect(hero()).toHaveAttribute("data-variant", "compact");
  });
});
