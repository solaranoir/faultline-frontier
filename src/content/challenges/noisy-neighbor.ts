import { CodingChallengeSchema } from "../../schemas";

export const noisyNeighborChallenge = CodingChallengeSchema.parse({
  id: "challenge-noisy-neighbor",
  title: "The Proving Grounds: The Noisy Neighbor",
  description: "Build a multi-tenant scheduler that serves tenants in turn, keeps each tenant's jobs in order, and stops one tenant from holding every worker.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "from collections import deque\n\n\nclass FairScheduler:\n    def __init__(self, max_in_flight_per_tenant: int | None = None):\n        self.max_in_flight_per_tenant = max_in_flight_per_tenant  # None: no limit\n        self.queues = {}  # tenant_id -> deque of that tenant's waiting jobs (FIFO)\n        self.active_tenants = deque()  # the rotation: tenants with waiting jobs\n        self.in_flight = {}  # tenant_id -> jobs handed out and not yet done\n\n    def submit(self, tenant_id: str, job: dict) -> None:\n        \"\"\"Queue job for tenant_id. A tenant that had no waiting jobs joins the\n        back of the rotation; a tenant appears in the rotation at most once.\"\"\"\n        pass\n\n    def next_job(self) -> tuple[str, dict] | None:\n        \"\"\"Hand out the next job, or None if no tenant can run one.\n\n        Look through the rotation from the front. The first tenant below its\n        in-flight limit gives up its oldest job and moves to the back of the\n        rotation, or leaves it if it has no jobs left. Tenants skipped because\n        they are at their limit keep their places.\n        \"\"\"\n        pass\n\n    def done(self, tenant_id: str) -> None:\n        \"\"\"A job handed out for tenant_id has finished.\"\"\"\n        pass\n",
  instructions: "Implement FairScheduler. Keep one FIFO deque of waiting jobs per tenant and a deque rotation, active_tenants, of tenants that have waiting jobs. submit() adds the job to its tenant's queue; a tenant with no waiting jobs joins the back of the rotation, and no tenant ever appears in it twice. next_job() looks through the rotation from the front: the first tenant below its in-flight limit hands out its oldest job and moves to the back, or leaves the rotation if it has no jobs left; tenants skipped because they are at their limit keep their places. It returns (tenant_id, job), or None if no tenant can run a job. Each handed-out job counts as in flight for its tenant until done(tenant_id) is called. max_in_flight_per_tenant=None means no limit. Do not change the public method signatures.",
  expectedFunction: "FairScheduler.next_job",
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    { id: "fifo", name: "One tenant, in order", description: "Five jobs from one tenant come out in the order they were submitted.", visibility: "public", testId: "noisy_neighbor_single_tenant_fifo", points: 10 },
    { id: "rotation", name: "Taking turns", description: "Three tenants with two jobs each alternate: A, B, C, A, B, C.", visibility: "public", testId: "noisy_neighbor_round_robin", points: 15 },
    { id: "starve", name: "100 to 1", description: "Tenant B's single job gets the second turn, not the 101st.", visibility: "public", testId: "noisy_neighbor_does_not_starve", points: 15 },
    { id: "rejoin", name: "Leaving and rejoining", description: "A tenant leaves the rotation when its queue empties and rejoins at the back, exactly once.", visibility: "public", testId: "noisy_neighbor_leaves_and_reenters", points: 20 },
    { id: "limit", name: "Per-tenant limit", description: "With a limit of 2, a tenant at its limit is skipped until done() frees a slot.", visibility: "public", testId: "noisy_neighbor_per_tenant_limit", points: 20 },
    { id: "random", name: "Random workloads", description: "Thousands of random submits, picks, and completions match the specification exactly.", visibility: "hidden", testId: "noisy_neighbor_random_workloads", points: 20 },
  ],
  tags: ["fairness", "scheduling", "multi-tenancy", "deque"],
});
