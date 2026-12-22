import { SimulationSchema } from "../../schemas/simulation";

/** Leave No Trace: Advanced pytest Fixtures and Resource Lifecycle (issue 329). */
export const pytestFixturesSimulation = SimulationSchema.parse({
  id: "sim-pytest-fixtures",
  title: "The Suite That Fails One Run in Three",
  description:
    "Follow the Last Outpost's test suite through a setup that fails halfway, a shared registry, and their fixes.",
  category: "reliability",
  initialState:
    "A db fixture opens a SQLite connection; a broker fixture depends on it. A session-scoped registry holds the list of stations.",
  learningObjective:
    "See exactly when teardown runs, and how shared mutable state makes tests depend on their order.",
  steps: [
    {
      id: "normal-teardown",
      title: "A failing test still tears down",
      description:
        "test_records fails an assertion. Its fixtures were set up: db, then broker.",
      systemState:
        "CLEAN: pytest resumes each generator after yield, stopping the broker and then closing db.",
      metrics: { tests_failed: 1, resources_open: 0 },
      explanation:
        "Teardown after yield runs when setup reached the yield, whatever the test did.",
    },
    {
      id: "setup-fails",
      title: "Incident: setup fails halfway",
      description:
        "In a combined fixture, the database opens and then starting the broker raises ConnectionError, before yield.",
      systemState:
        "LEAKED: the database connection stays open; the next job finds the file locked.",
      metrics: { resources_opened: 1, resources_closed: 0 },
      explanation:
        "The generator never reached yield, so the code after it never runs.",
    },
    {
      id: "exit-stack",
      title: "Repair: register each cleanup immediately",
      description:
        "The fixture uses ExitStack: stack.callback(db.close) right after opening, then starts the broker.",
      systemState:
        "CLEAN: the broker fails, ExitStack closes the database, and the error is reported.",
      metrics: { resources_opened: 1, resources_closed: 1 },
      explanation:
        "Callbacks run in reverse order, all of them, even if one raises.",
    },
    {
      id: "order-dependent",
      title: "Incident: passes alone, fails together",
      description:
        "test_register_new_station appends QN-2 to the session-scoped registry; test_registry_starts_with_one_station runs after it.",
      systemState:
        "FLAKY: the second test passes alone and fails in the suite, depending on order.",
      metrics: { tests_alone_passing: 2, suite_failures: 1 },
      explanation:
        "A session fixture returns one object for the whole run, so every change outlives the test that made it.",
    },
    {
      id: "reset",
      title: "Repair: reset shared state per test",
      description:
        "A function-scoped registry fixture deep-copies the shared dict before each test and restores it in place afterwards.",
      systemState:
        "STABLE: both tests pass in any order.",
      metrics: { orders_tried: 2, suite_failures: 0 },
      explanation:
        "Keep the expensive object; reset its contents. Or share only immutable values.",
    },
  ],
});
