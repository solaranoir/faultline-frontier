import { LessonSchema } from "../../schemas/lesson";

/** Issue 325: the fault-injection section of Out of Time, expanded and corrected. */
export const faultInjectionLesson = LessonSchema.parse({
  id: "lesson-fault-injection",
  slug: "fault-injection",
  title: "Controlled Demolition: Fault Injection",
  summary:
    "The lookout's cache went down for forty seconds, and so did the whole service: nobody had ever tried it. Break dependencies on purpose, the same way every run, and check the baseline, the degraded behaviour and the recovery, before anyone runs an experiment on a real system.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-fault-injection",
  estimatedMinutes: 30,
  learningObjectives: [
    "Distinguish fault injection from chaos engineering",
    "Design a fault experiment with a hypothesis, a baseline, invariants and a recovery check",
    "Inject faults deterministically with fake dependencies instead of real outages",
    "Choose a degradation policy for each dependency, separating optional ones from the source of truth",
    "Test baseline, degraded and recovered behaviour in one repeatable test",
  ],
  prerequisites: ["async/await fundamentals", "Basic pytest usage", "Out of Time: Racing the Deadline"],
  content: [
    {
      type: "text",
      content:
        "The Last Outpost's lookout service shows rider profiles from PostgreSQL, the source of truth, with Redis in front as a cache. During a dust storm Redis restarts. The expected behaviour is that pages get a little slower while every read goes to PostgreSQL. The actual behaviour: every request waits on a Redis connection that never answers, the worker pool fills up, and the lookout returns errors for forty seconds, although PostgreSQL was healthy the whole time. The cache was meant to be optional. Nobody had ever checked what the service did without it.",
    },
    {
      type: "text",
      content:
        "1. Fault injection is not chaos engineering. Fault injection means deliberately making a specific component fail in a specific way, at a point you choose, to see how your code handles it: \"make the next Redis call raise ConnectionError\". It works at any level, and in tests it can be completely deterministic. Chaos engineering is a broader practice of running controlled experiments on a whole running system, often in production or a production-like environment, to build confidence that it withstands turbulent conditions. A chaos experiment starts from a hypothesis about the system's steady state (\"error rate stays under 0.1% while one cache node is down\"), introduces real-world events, keeps the blast radius small, and stops if the hypothesis fails. It uses fault injection as a tool, but it isn't just fault injection at a larger scale, and it isn't breaking things at random. This lesson stays with deterministic fault injection in tests, which you should master first.",
    },
    {
      type: "text",
      content:
        "2. Design the experiment before you break anything. Write down five things. The hypothesis: \"with the cache down, profile reads still succeed from the database\". The baseline: what normal looks like (a cache hit costs no database read). The fault: which dependency fails, how (an error, a hang, slowness) and for how long. The invariants that must hold even while it fails: never return invented data, never wait longer than the cache timeout, never fail a request because of the cache alone. And the recovery: once the fault is removed, the system returns to the baseline on its own. An experiment without a baseline can't show anything changed, and one without a recovery check misses the bugs that outlive the outage.",
    },
    {
      type: "text",
      content:
        "3. Deterministic fault selection. Faults injected at random, or by actually stopping a container, give different results on different runs. In tests, put the dependency behind a fake you control and script exactly which calls fail and how: the next call raises ConnectionError, the one after hangs, everything fails until you say heal. The same test then fails the same way every time, so a red test always means the code changed, not the dice. Hangs matter as much as errors: a dependency that refuses connections is easy to handle; one that accepts them and never answers is what fills worker pools.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

HANG = "hang"


class Faults:
    """Script exactly how the next calls fail."""

    def __init__(self):
        self.queue, self.outage = [], None

    def script(self, *outcomes):
        self.queue.extend(outcomes)

    async def apply(self):
        outcome = self.queue.pop(0) if self.queue else self.outage
        if outcome == HANG:
            await asyncio.Event().wait()  # accepts the call, never answers
        elif isinstance(outcome, BaseException):
            raise outcome


class FakeRedis:
    def __init__(self):
        self.faults, self.data = Faults(), {}

    async def get(self, key):
        await self.faults.apply()
        return self.data.get(key)`,
      explanation:
        "Illustrative building block, used by the next two examples. A fake with a fault script replaces the real client in tests, so each test chooses its failure precisely: script(ConnectionError(...)) for one refused call, script(HANG) for one that never returns, or set outage to fail every call.",
    },
    {
      type: "text",
      content:
        "4. Degradation policies. Decide, per dependency, what the service does when it fails. An optional dependency such as a cache can be bypassed: serve from the source of truth and count the degraded request. The source of truth can't be bypassed: if PostgreSQL fails, return a controlled error rather than a made-up profile. Either way, bound every call with a timeout, because a degradation policy that only handles exceptions does nothing for a call that hangs. And keep bugs apart from outages: degrade on ConnectionError and timeouts, but let a TypeError from your own code fail loudly.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

HANG = "hang"

class Faults:
    def __init__(self):
        self.queue, self.outage = [], None
    def script(self, *outcomes):
        self.queue.extend(outcomes)
    async def apply(self):
        outcome = self.queue.pop(0) if self.queue else self.outage
        if outcome == HANG:
            await asyncio.Event().wait()
        elif isinstance(outcome, BaseException):
            raise outcome

class FakeRedis:
    def __init__(self):
        self.faults, self.data = Faults(), {}
    async def get(self, key):
        await self.faults.apply()
        return self.data.get(key)


class Lookout:
    def __init__(self, redis, load_from_db, *, cache_timeout=0.05):
        self.redis, self.load_from_db = redis, load_from_db
        self.cache_timeout, self.degraded = cache_timeout, 0

    async def profile(self, rider_id):
        try:
            async with asyncio.timeout(self.cache_timeout):
                cached = await self.redis.get(f"rider:{rider_id}")
            if cached is not None:
                return cached
        except (ConnectionError, TimeoutError):
            self.degraded += 1  # the cache is optional: carry on without it
        return await self.load_from_db(rider_id)  # its errors reach the caller


async def main():
    async def load(rider_id):
        return {"id": rider_id, "name": "Annie Oakley"}

    redis = FakeRedis()
    lookout = Lookout(redis, load)
    redis.faults.script(ConnectionError("refused"), HANG)
    print(await lookout.profile(3))  # served from the database
    print(await lookout.profile(3))  # cache hung: gave up after 50 ms
    print("degraded requests:", lookout.degraded)  # 2

asyncio.run(main())`,
      explanation:
        "Executable (it repeats the fakes so it runs on its own). The first request meets a refused connection, the second a cache that never answers; both are served from the database, and the hung call costs at most 50 ms. Errors from load_from_db are not caught, so a database outage is never hidden.",
    },
    {
      type: "text",
      content:
        "5. Test the baseline, the fault and the recovery. One test per experiment, in three phases. Baseline: with no fault, confirm the normal behaviour, such as a cache hit that costs no database read; without this, the degraded assertions have nothing to compare against. Fault: inject it, and assert the hypothesis and every invariant (requests succeed, nothing is invented, nothing waits past the timeout, the degraded counter moves). Recovery: remove the fault and assert the system returns to the baseline by itself, for example that cache hits resume. Bugs that survive an outage, such as a cache client that never reconnects, only show up in that last phase.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


class FakeRedis:
    def __init__(self):
        self.down, self.data = False, {}

    async def get(self, key):
        if self.down:
            raise ConnectionError("redis refused")
        return self.data.get(key)


async def read_profile(redis, db, rider_id, stats):
    try:
        cached = await redis.get(rider_id)
        if cached is not None:
            stats["hits"] += 1
            return cached
    except ConnectionError:
        stats["degraded"] += 1
    stats["db_reads"] += 1
    return db[rider_id]


def test_cache_outage_baseline_degraded_recovered():
    redis, db = FakeRedis(), {3: "Annie Oakley"}
    redis.data[3] = "Annie Oakley"
    stats = {"hits": 0, "degraded": 0, "db_reads": 0}
    read = lambda: asyncio.run(read_profile(redis, db, 3, stats))

    assert read() == "Annie Oakley"  # baseline: a cache hit
    assert stats == {"hits": 1, "degraded": 0, "db_reads": 0}

    redis.down = True  # the injected fault
    assert read() == "Annie Oakley"  # still served, from the database
    assert stats["degraded"] == 1 and stats["db_reads"] == 1

    redis.down = False  # recovery
    assert read() == "Annie Oakley"
    assert stats["hits"] == 2, "cache hits resume once Redis is back"`,
      explanation:
        "Executable with pytest. The fault is a flag, not a stopped container, so the test runs in milliseconds and fails the same way every time. Each phase asserts against the counters, so a service that quietly stopped using the cache after the outage would fail the last line.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Start with deterministic fault injection in tests, where failures are repeatable and assertions are exact. Graduate to chaos experiments on running systems only once these pass, with a stated hypothesis and a small blast radius.",
    },
    {
      type: "text",
      content:
        "6. The Proving Grounds. Build the lookout's ProfileReader on top of a scripted cache and database: a read-through cache that bounds every cache call, serves from the database when the cache refuses or hangs, ignores failed cache writes, recovers when the cache returns, and lets database errors, bugs and cancellation through. The tests run a baseline, a fault and a recovery for each failure, exactly as in section 5.",
    },
    {
      type: "text",
      content:
        "7. Debrief. You don't know how a service handles a failure until you have caused one. Inject faults deterministically through fakes, state the hypothesis and the invariants first, and check the baseline, the degraded behaviour and the recovery in every experiment. Keep optional dependencies optional with timeouts and degradation, and never paper over a failure of the source of truth. The Crowded Claim, Rebuilding the Bridge and The Mutant in the Machine, later on the trail, apply the same habit of checking what you believe to hot partitions, migrations and mutation testing.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Break it on purpose before it breaks on its own. A failure you have injected, measured and recovered from is a failure you have designed for.",
    },
  ],
  simulationId: "sim-fault-injection",
  quizId: "quiz-fault-injection",
  tags: ["fault-injection", "chaos-engineering", "graceful-degradation", "caching", "testing"],
  published: true,
  version: 1,
});
