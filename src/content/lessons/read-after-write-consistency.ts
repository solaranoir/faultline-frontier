import { LessonSchema } from "../../schemas/lesson";

/** Issue 325: the read-after-write section of Out of Time, expanded, with its test corrected. */
export const readAfterWriteConsistencyLesson = LessonSchema.parse({
  id: "lesson-read-after-write-consistency",
  slug: "read-after-write-consistency",
  title: "Word Travels Slow: Read-After-Write Consistency",
  summary:
    "A rider changes her name, refreshes, and sees the old one: the write reached the primary, and the read came from a replica that hadn't heard yet. Name the guarantee you offer, implement read-your-writes, and write tests that can't pass by accident.",
  category: "distributed-systems",
  difficulty: "intermediate",
  codingChallengeId: "challenge-read-after-write",
  estimatedMinutes: 30,
  learningObjectives: [
    "Explain replica lag and why a successful write may not be visible to the next read",
    "Distinguish strong reads, read-your-writes and eventual consistency",
    "Implement read-your-writes for a session by tracking the versions it wrote",
    "Write a consistency test that can't pass because the value already existed",
    "Choose between an immediate assertion and bounded polling to match the documented guarantee",
  ],
  prerequisites: ["async/await fundamentals", "Basic pytest usage"],
  content: [
    {
      type: "text",
      content:
        "The Fort Ledger registry keeps rider profiles in a primary database with a read replica behind it: writes go to the primary, and most reads go to the replica, which copies the primary's changes a fraction of a second later. Calamity Jane updates her display name. POST /profile commits on the primary and returns 200. Her page reloads at once, GET /profile is routed to the replica, and the replica is 300 ms behind. The expected behaviour is that she sees the name she just saved. The actual behaviour: she sees her old name, assumes the save failed, and saves again. Nothing was lost, and nothing crashed. The registry just never said which reads would see which writes.",
    },
    {
      type: "text",
      content:
        "1. Primaries, replicas and lag. Replication copies each committed write from the primary to its replicas, usually asynchronously: the primary confirms the write first and ships it afterwards. The delay between the two is replica lag. It is normally milliseconds, and it grows when the replica is busy, the network is slow or a large transaction is being applied. During that window, the replica answers reads with the old value. A successful write tells you the data is durable on the primary. It doesn't tell you every copy can show it yet.",
    },
    {
      type: "text",
      content:
        "2. Which guarantee do you offer? Name it, because tests and code both depend on it. A strong (linearizable) read sees every write that completed before it started, from anyone; the simplest way to get one is to read the primary. Read-your-writes is narrower: a session always sees its own writes, while other sessions may briefly see older data. Eventual consistency promises only that, if writes stop, every replica eventually shows the same value, with no bound stated on when. Most profile pages need read-your-writes for the person editing and can tolerate eventual consistency for everyone else.",
    },
    {
      type: "text",
      content:
        "3. Implementing read-your-writes. Two common approaches. The simple one routes a session's reads to the primary for a short time after it writes (\"sticky to primary for 5 seconds\"), which works if lag is always shorter than the window. The precise one tracks versions: each write returns the version it created, the session remembers the newest version it wrote for each key, and a read goes to the replica only when the replica already has at least that version. Everyone else keeps reading the replica, so the primary only serves the reads that need it.",
    },
    {
      type: "code",
      language: "python",
      code: `class Registry:
    """A primary and a replica that only catches up when told to."""

    def __init__(self):
        self.primary, self.replica, self.pending = {}, {}, []

    def write(self, key, value):
        version = self.primary.get(key, (None, 0))[1] + 1
        self.primary[key] = (value, version)
        self.pending.append((key, value, version))
        return version

    def catch_up(self):
        for key, value, version in self.pending:
            self.replica[key] = (value, version)
        self.pending.clear()


class Session:
    def __init__(self, registry):
        self.registry, self.written = registry, {}

    def write(self, key, value):
        self.written[key] = self.registry.write(key, value)

    def read(self, key):
        needed = self.written.get(key, 0)
        value, version = self.registry.replica.get(key, (None, 0))
        if version >= needed:
            return value  # the replica already has this session's write
        return self.registry.primary[key][0]


registry = Registry()
registry.write("profile:9", "Jane")
registry.catch_up()

jane, other = Session(registry), Session(registry)
jane.write("profile:9", "Calamity Jane")
print(jane.read("profile:9"))   # Calamity Jane: her own write, from the primary
print(other.read("profile:9"))  # Jane: another session, from the lagging replica
registry.catch_up()
print(other.read("profile:9"))  # Calamity Jane: eventually`,
      explanation:
        "Executable. Replication only happens when catch_up() is called, so the lag is under the program's control. Jane's session compares versions, not values, so it knows exactly when the replica is safe to read.",
    },
    {
      type: "text",
      content:
        "4. Correcting the profile test. Out of Time's original test wrote the name \"Wyatt\", polled until a read returned \"Wyatt\", and passed. It has four weaknesses. It never checked the write succeeded: if the POST returned 500, the test could still pass. It used a fixed value: if the profile was already called Wyatt, the very first read matches and the test proves nothing. It never checked the read succeeded: a GET that returned an error page would fail confusingly, or not at all. And it polled even though the registry promises read-your-writes, so a broken guarantee would be hidden as long as replication eventually caught up. A sound test checks every response, writes a value that can't already be there, uses the same session for the write and the read, and asserts at once when the guarantee is immediate.",
    },
    {
      type: "code",
      language: "python",
      code: `import uuid

from fastapi.testclient import TestClient


def test_profile_update_is_visible_to_the_writer(app):
    client = TestClient(app)  # one client: one session, with its cookies
    name = f"Rider {uuid.uuid4().hex[:8]}"  # can't already be stored

    written = client.post("/profile", json={"name": name})
    assert written.status_code == 200, written.text

    read = client.get("/profile")
    assert read.status_code == 200, read.text
    assert read.json()["name"] == name  # read-your-writes: no polling`,
      explanation:
        "Illustrative: it needs FastAPI and your application. Every response is checked, the value is unique, and the same client carries the session. Because the documented guarantee is read-your-writes, the test asserts immediately; a retrying loop here would hide the very bug it exists to catch.",
    },
    {
      type: "text",
      content:
        "5. Eventual visibility, tested with bounded polling. Some reads are only promised eventually: another rider's view of Jane's profile, a search index, a report. For those, poll the normal read path until the value appears, with a short interval and a hard timeout. A fixed sleep(1) is both slow when replication is fast and flaky when it is slow; bounded polling finishes as soon as the value appears and fails clearly when it never does. Keep the two kinds of test apart. Polling is only correct where the guarantee really is eventual: never use it to make a test for a stronger guarantee pass.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio


async def eventually(check, *, timeout: float = 1.0, interval: float = 0.01):
    """Poll check() until it is true, for at most timeout seconds."""
    async with asyncio.timeout(timeout):
        while not await check():
            await asyncio.sleep(interval)


replica = {"profile:9": "Jane"}

async def replicate_later():
    await asyncio.sleep(0.05)  # 50 ms of replica lag
    replica["profile:9"] = "Calamity Jane"

async def main():
    asyncio.create_task(replicate_later())

    async def visible():
        return replica["profile:9"] == "Calamity Jane"

    await eventually(visible, timeout=1.0)
    print("visible to other readers")

    async def never():
        return False

    try:
        await eventually(never, timeout=0.1)
    except TimeoutError:
        print("never visible: the test fails after 100 ms")

asyncio.run(main())`,
      explanation:
        "Executable. The first wait ends about 50 ms in, as soon as the replica has the value; the second fails after its 100 ms bound instead of hanging. In a real test, check() would call the same read endpoint users call.",
    },
    {
      type: "text",
      content:
        "6. A replica you control. None of this needs a real database cluster to test. Model the primary and the replica in memory, as in section 3, and make replication an explicit step (catch_up()) instead of a background delay. Then a test can hold the replica behind on purpose, assert what each session sees, release replication, and assert again. The behaviour is the same every run, and the tests take milliseconds. Keep real replicas for a few integration tests that confirm the routing works against the actual database.",
    },
    {
      type: "text",
      content:
        "7. The Proving Grounds. You get the in-memory primary and replica. Implement a Session that gives its own writes read-your-writes by tracking versions, keeps every other read on the replica, and goes back to the replica once it has caught up; then write the bounded eventually() helper. Every test writes a value the store has never held, so nothing can pass by accident.",
    },
    {
      type: "text",
      content:
        "8. Debrief. A write that succeeded on the primary is durable, not necessarily visible. Decide which guarantee each read needs: strong reads go to the primary, the writing session gets read-your-writes, and everyone else may be eventually consistent. Test the guarantee you document: assert immediately for read-your-writes, poll with a bound only for eventual visibility, and make sure every test checks its responses and uses values that can't already be there. Copies Have Obligations, later on the trail, goes deeper into replication and quorums.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "PRINCIPLE: Persisted is not the same as visible. Promise a specific consistency guarantee, and write tests that would fail if you broke it.",
    },
  ],
  simulationId: "sim-read-after-write-consistency",
  quizId: "quiz-read-after-write-consistency",
  tags: ["consistency", "replication", "read-your-writes", "eventual-consistency", "testing"],
  published: true,
  version: 1,
});
