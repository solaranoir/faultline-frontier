import { SimulationSchema } from "../../schemas/simulation";

/** Terms of Entry: Annotated, Runtime Validation, and API Boundaries (issue 343). */
export const termsOfEntrySimulation = SimulationSchema.parse({
  id: "sim-terms-of-entry",
  title: "At the Boundary",
  description:
    "Send requests to GET /observations, whose limit is Annotated[int, Query(ge=1, le=100)] = 20, and see which part of the stack accepts, rejects or documents each one.",
  category: "network",
  initialState:
    "A FastAPI endpoint and a hand-built validator, both reading the same Annotated metadata.",
  learningObjective:
    "See that the metadata does nothing alone, that both sides of each bound matter, and that the error body is part of the contract.",
  steps: [
    {
      id: "plain-call",
      title: "Calling the function directly",
      description:
        "Python code calls get_observations(limit=500).",
      systemState:
        "It runs and returns 500 rows. Annotated doesn't enforce anything at call time.",
      metrics: { enforced: 0, rows: 500 },
      explanation:
        "Metadata is data. Something has to read it.",
    },
    {
      id: "upper",
      title: "limit=100 and limit=101",
      description:
        "Two requests arrive over HTTP.",
      systemState:
        "100 is accepted. 101 gets 422 with type less_than_equal at ['query', 'limit'].",
      metrics: { accepted: 1, rejected: 1, status_rejected: 422 },
      explanation:
        "Test both sides of each bound: the last accepted value and the first rejected one.",
    },
    {
      id: "malformed",
      title: "limit=ten",
      description:
        "A request sends text that isn't an integer.",
      systemState:
        "422 with type int_parsing. No constraint is checked on a value that couldn't be converted.",
      metrics: { status: 422, constraints_checked: 0 },
      explanation:
        "Conversion comes before constraints, and each has its own error.",
    },
    {
      id: "default",
      title: "No limit at all",
      description:
        "A request omits the parameter.",
      systemState:
        "The default 20 is used. Defaults aren't validated, so a default outside its own bounds would never be caught.",
      metrics: { limit: 20, default_validated: 0 },
      explanation:
        "Test the default too: it is the most common value in production.",
    },
    {
      id: "docs",
      title: "The OpenAPI schema",
      description:
        "A client generator reads /openapi.json.",
      systemState:
        "The parameter shows minimum 1, maximum 100, default 20, from the same declaration.",
      metrics: { minimum: 1, maximum: 100, default: 20 },
      explanation:
        "One declaration, three consumers: the type checker, the validator and the documentation.",
    },
  ],
});
