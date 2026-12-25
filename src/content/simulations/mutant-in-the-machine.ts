import { SimulationSchema } from "../../schemas/simulation";

/** The Mutant in the Machine: Mutation Testing and Assertion Effectiveness (issue 343). */
export const mutantInTheMachineSimulation = SimulationSchema.parse({
  id: "sim-mutant-in-the-machine",
  title: "A Mutant Survives",
  description:
    "Run a mutation tester over is_valid_frequency and a clamp, and decide for each survivor whether the suite is missing an assertion or the mutant is equivalent.",
  category: "reliability",
  initialState:
    "A two-assertion suite with 100% line coverage of is_valid_frequency.",
  learningObjective:
    "See coverage and mutation results disagree, triage survivors, and read the score honestly.",
  steps: [
    {
      id: "coverage",
      title: "Full coverage",
      description:
        "The suite checks 14.074 is valid and -1.0 isn't.",
      systemState:
        "Line coverage is 100%. Both mutants, >= and > 1, survive.",
      metrics: { line_coverage_pct: 100, mutants: 2, survived: 2 },
      explanation:
        "Coverage measured execution. No assertion depended on the boundary.",
    },
    {
      id: "boundary",
      title: "Adding boundary cases",
      description:
        "The suite adds fn(0) is False and fn(0.5) is True.",
      systemState:
        "Both mutants are killed.",
      metrics: { mutants: 2, killed: 2, survived: 0 },
      explanation:
        "Surviving comparison mutants usually point at missing boundary cases.",
    },
    {
      id: "error-kill",
      title: "A crash counts",
      description:
        "A mutant changes x - 2 to x - 3, and the suite divides by zero.",
      systemState:
        "The mutant is killed by ZeroDivisionError, not by an assertion.",
      metrics: { killed_by_error: 1 },
      explanation:
        "Any failure means the suite noticed. A crash is not a pass.",
    },
    {
      id: "equivalent",
      title: "A mutant no input can kill",
      description:
        "In clamp, x > 10 becomes x >= 10; at 10 both return 10.",
      systemState:
        "The mutant survives every possible test. It is marked equivalent.",
      metrics: { survived: 1, equivalent: 1 },
      explanation:
        "Equivalent mutants are documented and left out of the score, not 'fixed' with contrived tests.",
    },
    {
      id: "score",
      title: "Reading the score",
      description:
        "The clamp report: 2 killed, 1 survived, 1 of them equivalent.",
      systemState:
        "Score 2/3 counting the equivalent mutant; 1.0 without it.",
      metrics: { killed: 2, survived: 1, score_pct: 100 },
      explanation:
        "The score is evidence, not proof: it only knows the operators the tool applies.",
    },
  ],
});
