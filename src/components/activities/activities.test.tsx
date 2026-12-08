import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { learningPath } from "../../content/registry";
import { ChallengeWorkspace } from "../challenges/ChallengeWorkspace";
import { QuizPlayer } from "../quizzes/QuizPlayer";
import { SimulationPlayer } from "../simulations/SimulationPlayer";

const simulations = learningPath.flatMap((module) => (module.simulation ? [module.simulation] : []));
const quizzes = learningPath.flatMap((module) => (module.quiz ? [module.quiz] : []));
const challenges = learningPath.flatMap((module) => (module.challenge ? [module.challenge] : []));

const band = (region: HTMLElement) => region.firstElementChild as HTMLElement;

describe("Systems Lab shell (The Failure Range)", () => {
  it.each(simulations.map((simulation) => [simulation.id, simulation] as const))(
    "%s shows exactly the authored states and metrics, step by step, and resets",
    async (_id, simulation) => {
      const user = userEvent.setup();
      const onComplete = vi.fn();
      render(<SimulationPlayer simulation={simulation} onComplete={onComplete} />);

      const region = screen.getByRole("region", { name: "Simulation player" });
      expect(band(region)).toHaveTextContent(`The Failure Range/${simulation.category}`);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      expect(screen.getByTestId("system-state")).toHaveTextContent(simulation.initialState);
      expect(screen.queryByRole("region", { name: "Simulation metrics" })).toBeNull();

      for (const step of simulation.steps) {
        await user.click(screen.getByRole("button", { name: /Next/ }));
        expect(screen.getByTestId("system-state")).toHaveTextContent(step.systemState);
        const readout = screen.getByRole("region", { name: "System state" });
        const entries = Object.entries(step.metrics);
        if (entries.length === 0) {
          expect(within(readout).queryByRole("region", { name: "Simulation metrics" })).toBeNull();
        } else {
          const terms = within(readout).getAllByRole("term").map((node) => node.textContent);
          const values = within(readout).getAllByRole("definition").map((node) => node.textContent);
          expect(terms).toEqual(entries.map(([name]) => name.replaceAll("_", " ")));
          expect(values).toEqual(entries.map(([, value]) => value.toLocaleString()));
        }
        expect(screen.getByRole("heading", { level: 2, name: step.title })).toBeInTheDocument();
      }
      expect(onComplete).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole("button", { name: /Reset/ }));
      expect(screen.getByTestId("system-state")).toHaveTextContent(simulation.initialState);
      expect(screen.getByText("Ready to begin")).toBeInTheDocument();
    }
  );
});

describe("Field Check shell (Knowledge Check)", () => {
  it.each(quizzes.map((quiz) => [quiz.id, quiz] as const))("%s keeps one fieldset and legend per question", (_id, quiz) => {
    render(<QuizPlayer quiz={quiz} />);
    const region = screen.getByRole("region", { name: "Knowledge check" });
    expect(band(region)).toHaveTextContent("Knowledge Check");
    expect(within(region).getByRole("heading", { level: 1 })).toHaveTextContent(quiz.title);
    const groups = within(region).getAllByRole("group");
    expect(groups).toHaveLength(quiz.questions.length);
    groups.forEach((group, index) => expect(group).toHaveAccessibleName(`${index + 1}. ${quiz.questions[index].prompt}`));
  });
});

describe("Engineering Bench shell (The Proving Grounds)", () => {
  it.each(challenges.map((challenge) => [challenge.id, challenge] as const))(
    "%s keeps its title, editor and no file tabs",
    (_id, challenge) => {
      render(<ChallengeWorkspace challenge={challenge} runnerConfig={{ mode: "disabled", runner: null }} />);
      const region = screen.getByRole("region", { name: "Coding challenge" });
      expect(band(region)).toHaveTextContent("The Proving Grounds");
      expect(within(region).getByRole("heading", { level: 1 })).toHaveTextContent(challenge.title);
      expect(within(region).queryByRole("tablist")).toBeNull();
    }
  );
});
