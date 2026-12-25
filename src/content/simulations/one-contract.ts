import { SimulationSchema } from "../../schemas/simulation";

/** One Contract, Many Implementations: Parametrized Fixtures (issue 334). */
export const oneContractSimulation = SimulationSchema.parse({
  id: "sim-one-contract",
  title: "The Fake That Tidied Up",
  description:
    "Run one contract suite against an in-memory fake and a SQLite adapter, find a fake that trims strings, a shared fixture, a leaked connection, and behaviour only one implementation has.",
  category: "reliability",
  initialState:
    "Unit tests use MemoryRepository; production uses SqliteRepository. A refactor 'tidied' the fake to trim values and treat empty strings as missing.",
  learningObjective:
    "See how a written contract and a parametrized fixture keep fakes honest, and what a shared suite should and shouldn't contain.",
  steps: [
    {
      id: "green",
      title: "Ordinary values only",
      description:
        "The original three tests run against the tidy fake.",
      systemState:
        "PASSING: round trip, missing key and overwrite all pass. The fake looks fine.",
      metrics: { tests: 3, failures: 0 },
      explanation:
        "Tests with ordinary values can't see a fake that mishandles unusual ones.",
    },
    {
      id: "contract",
      title: "The contract, parametrized",
      description:
        "The contract is written down, and an edge-case table runs through a fixture parametrized over the fake, the adapter and the tidy fake.",
      systemState:
        "CAUGHT: 58 of 60 runs pass; the empty-string and padded-string cases fail for TidyMemoryRepository only.",
      metrics: { runs: 60, failures: 2, implementations: 3 },
      explanation:
        "One suite, every implementation. The contract decides which one is wrong.",
    },
    {
      id: "scope",
      title: "A module-scoped fixture",
      description:
        "Someone widens the fixture to scope='module' to save setup time.",
      systemState:
        "ORDER-DEPENDENT: a missing-key check now fails whenever an earlier test in the module stored that key.",
      metrics: { shared_instances: 2, order_dependent_tests: 1 },
      explanation:
        "Function scope gives each test a fresh repository. Share only what tests can't change.",
    },
    {
      id: "teardown",
      title: "A connection left open",
      description:
        "The SQLite fixture returned the repository without closing it.",
      systemState:
        "LEAKED: one connection per test until the process exits. A yield fixture with close() after the yield fixes it, even for failing tests.",
      metrics: { connections_leaked: 20, after_fix: 0 },
      explanation:
        "`with connection` commits a transaction; only close() closes the connection.",
    },
    {
      id: "specific",
      title: "Behaviour only one has",
      description:
        "Data must survive reopening the SQLite file. The memory fake has no file.",
      systemState:
        "SEPARATE: the reconnect test lives next to SqliteRepository, outside the shared suite.",
      metrics: { shared_tests: 6, sqlite_only_tests: 1 },
      explanation:
        "Persistence, transactions and concurrency belong to one implementation. Passing the shared suite is evidence of agreement, not proof of equivalence.",
    },
  ],
});
