import { LessonSchema } from "../../schemas/lesson";

/** Distributed Systems & Python Daily, November 13. Issue #39. */
export const phantomCommitLesson = LessonSchema.parse({
  id: "lesson-phantom-commit-01",
  slug: "phantom-commit",
  title: "The Phantom Commit: When a Timeout Is Not a Failure",
  summary:
    "A short module about ambiguous outcomes: a commit whose response is lost, idempotency keys with payload fingerprints, and read-after-write tested against a documented contract. It links back for the outbox, deadlines, and cleanup, and ends with a graded challenge.",
  category: "distributed-systems",
  difficulty: "intermediate",
  estimatedMinutes: 30,
  learningObjectives: [
    "Explain why a client timeout does not mean the operation failed",
    "Use an idempotency key so a retry after a lost response returns the original result",
    "Reject a reused key with a different payload, using a canonical fingerprint",
    "Keep the key, the business record, and the outbox event in one transaction",
    "Test read-after-write against the consistency contract the API documents",
  ],
  prerequisites: [
    "Duplicate Writes: The Phantom POST",
    "The Dispatch That Never Left: Transactional Outboxes",
    "What Happened vs What Is Known: Delivery Gaps, Skewed Clocks, and Read-Your-Writes",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: A customer orders an antenna kit. The Radio Atlas store commits the order, and the response is lost somewhere between the load balancer and the phone. The app shows a timeout, the customer taps Retry, and the warehouse ships two kits. Nothing failed except the network, and it failed after the work was done. This short module covers what is new in the November 13 brief and links back for the rest; most of it is practice, in the graded challenge The Phantom Commit.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Already covered, so not repeated here: the transactional outbox and duplicate-tolerant consumers (The Dispatch That Never Left, The Echo That Arrived Twice, What Happened vs What Is Known), shared deadlines with asyncio.timeout() (Out of Time, The Stampede at Cache Creek), AsyncExitStack cleanup (Redundancy Is Not Resilience, The Vanishing Checkpoint), and except* routing (The Overloaded Outpost).",
    },

    // 1. Ambiguous outcomes
    {
      type: "text",
      content:
        "1. A timeout is an ambiguous outcome. When a request times out, the client knows only that it did not hear back. The server may have failed, may still be working, or may have finished and lost the reply. Treating the timeout as a failure and retrying blindly duplicates work; treating it as success loses work. The way out is to make the retry safe: send the same idempotency key, and let the server return the original result.",
    },
    {
      type: "code",
      language: "python",
      code: `import asyncio

import pytest


class OrderServer:
    def __init__(self, commit_delay):
        self.commit_delay = commit_delay
        self.orders, self.by_key = [], {}

    async def create(self, payload, key=None):
        await asyncio.sleep(self.commit_delay)  # slow, but it gets there
        if key in self.by_key:
            return self.by_key[key]
        self.orders.append(payload)
        order_id = f"order-{len(self.orders)}"
        if key:
            self.by_key[key] = order_id
        return order_id


async def client_call(server, payload, key=None, timeout=0.01):
    # shield(): the client gives up waiting, but the server keeps working, as over a network
    return await asyncio.wait_for(asyncio.shield(server.create(payload, key)), timeout)


def test_a_timeout_hides_a_commit():
    async def scenario():
        server = OrderServer(commit_delay=0.03)
        with pytest.raises(TimeoutError):
            await client_call(server, {"item": "antenna"})
        await asyncio.sleep(0.05)
        return server.orders

    assert asyncio.run(scenario()) == [{"item": "antenna"}]  # it failed for the client only


def test_retrying_without_a_key_duplicates():
    async def scenario():
        server = OrderServer(commit_delay=0.03)
        with pytest.raises(TimeoutError):
            await client_call(server, {"item": "antenna"})
        return await client_call(server, {"item": "antenna"}, timeout=1), server.orders

    order_id, orders = asyncio.run(scenario())
    assert len(orders) == 2  # the customer is charged twice


def test_retrying_with_the_same_key_returns_the_original():
    async def scenario():
        server = OrderServer(commit_delay=0.03)
        with pytest.raises(TimeoutError):
            await client_call(server, {"item": "antenna"}, key="k-1")
        return await client_call(server, {"item": "antenna"}, key="k-1", timeout=1), server.orders

    order_id, orders = asyncio.run(scenario())
    assert order_id == "order-1" and len(orders) == 1`,
      explanation:
        "The client waits 10 ms; the server needs 30 ms but keeps going, as a real server would after the client disconnects (shield() models that here). The first test shows the order was created even though the client saw a timeout. Retrying without a key creates a second order. Retrying with the same key returns order-1, and there is still only one order.",
    },

    // 2. Fingerprints
    {
      type: "text",
      content:
        "2. A key belongs to one request. If a client reuses a key for a different request, by bug or by design, replaying the stored result would be wrong: they asked for five kits and got back the order for one. Store a fingerprint of the request with the key, and reject a mismatch (409 Conflict is the usual response). The fingerprint must be canonical, so the same request with its fields in a different order still matches.",
    },
    {
      type: "code",
      language: "python",
      code: `import hashlib
import json


def fingerprint(payload):
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode()).hexdigest()


def test_same_request_in_a_different_key_order():
    a = {"customer": "ada", "item": "antenna-kit", "quantity": 1}
    b = {"quantity": 1, "item": "antenna-kit", "customer": "ada"}
    assert fingerprint(a) == fingerprint(b)


def test_a_different_request_has_a_different_fingerprint():
    a = {"customer": "ada", "item": "antenna-kit", "quantity": 1}
    assert fingerprint(a) != fingerprint({**a, "quantity": 5})
    assert repr(a) != repr(dict(reversed(list(a.items()))))  # why repr() is not enough`,
      explanation:
        "json.dumps with sort_keys=True and fixed separators gives one byte string per logical payload, and SHA-256 makes it a fixed-size column. repr() is not canonical: the same dict built in a different order prints differently. Decide what is part of the request (the body, perhaps the path and the user) and fingerprint exactly that.",
    },

    // 3. One transaction
    {
      type: "text",
      content:
        "3. The key, the record, and the event commit together. If the key is stored first and the order insert then fails, every retry is told the request already happened, and the order never exists. If the event is published after the commit, a crash in between loses it. Insert the order, the key, and the outbox row in one transaction: either all three exist, or none do and the retry starts fresh. Two concurrent requests with the same key also need care: take the write lock before checking for the key, or rely on the key's unique constraint and handle the conflict.",
    },

    // 4. Read-after-write contract
    {
      type: "text",
      content:
        "4. Read-after-write, tested against a contract. An API that writes to the primary and reads from a replica can lose a write for a moment: POST succeeds, and an immediate GET returns 404. Whether that is a bug depends on what the API promises. The brief's test runs a two-second replica delay and checks the documented contract, whichever one it is.",
    },
    {
      type: "code",
      language: "python",
      code: `import pytest

LAG = 2.0  # the replica applies writes two seconds late


class Store:
    def __init__(self):
        self.now, self.primary, self.log = 0.0, {}, []

    def write(self, key, value):
        self.primary[key] = value
        self.log.append((self.now, key, value))
        return len(self.log)  # a version number for this write

    def replica_read(self, key):
        visible = [v for t, k, v in self.log if k == key and t + LAG <= self.now]
        return visible[-1] if visible else None

    def replica_version(self):
        return sum(1 for t, _, _ in self.log if t + LAG <= self.now)


def get_profile(store, key, contract, min_version=0):
    if contract == "primary":
        return store.primary.get(key)
    if contract == "version-aware" and store.replica_version() < min_version:
        return store.primary.get(key)  # the replica is behind this client's write
    return store.replica_read(key)


@pytest.mark.parametrize("contract, right_after, after_lag", [
    ("primary", "ada", "ada"),
    ("version-aware", "ada", "ada"),
    ("eventual", None, "ada"),  # allowed only if the API documents it
])
def test_post_then_get_meets_the_documented_contract(contract, right_after, after_lag):
    store = Store()
    version = store.write("profile-7", "ada")  # POST /profiles
    assert get_profile(store, "profile-7", contract, version) == right_after
    store.now += LAG
    assert get_profile(store, "profile-7", contract, version) == after_lag`,
      explanation:
        "Three contracts, one test. Reading from the primary always sees the write. Version-aware routing uses the version returned by the write and falls back to the primary while the replica is behind. Eventual consistency returns nothing for up to two seconds, which is fine only if the API documentation says so. What Happened vs What Is Known built the consistency-token version of the second option.",
    },

    // Lab
    {
      type: "text",
      content:
        "15-MINUTE LAB: The Phantom Commit, a graded challenge in the Proving Grounds. Implement OrderService.create_order(idempotency_key, payload) and find_by_key() over SQLite. Public tests: a retry after a lost response returns the original order with status replayed; the committed order can be found by its key; a reused key with a different payload raises KeyReused, while the same payload with its keys reordered is accepted; a database failure before the commit leaves no order and no key, so the retry can create it; and each order writes exactly one outbox event, in the same transaction. A hidden test sends concurrent retries of the same request, and concurrent requests that reuse one key with different payloads.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Bonus (not graded): put the service behind FastAPI, read the key from an Idempotency-Key header, return 201 for created, 200 with the same body for replayed, and 409 for KeyReused. Then give keys an expiry, and decide what a retry should get after the key has expired.",
    },

    // Interview and principle
    {
      type: "text",
      content:
        "INTERVIEW: A mobile client times out while creating an order. Should it retry, and how do you make that safe? It should retry, because the order may or may not exist, and only the server knows. The client generates an idempotency key once per logical order and sends it with every attempt. The server stores the key with a fingerprint of the request and the result, in the same transaction as the order, so a retry gets the original result, a different request with the same key is rejected, and a failed attempt leaves nothing behind. Add a way to look the order up by its key, so support and the client can check what happened, and test it by committing, dropping the response, and retrying.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A transport failure is not proof of a business-operation failure. Design every write so that asking again is safe, and every outcome so that it can be looked up.",
    },
  ],
  simulationId: "sim-phantom-commit-01",
  quizId: "quiz-phantom-commit-01",
  codingChallengeId: "challenge-phantom-commit",
  tags: [
    "idempotency",
    "timeouts",
    "outbox",
    "consistency",
    "sqlite",
  ],
  published: true,
  version: 1,
});
