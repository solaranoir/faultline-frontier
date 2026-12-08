"""Deterministic test support for The Land Office Rush (ADR 0005 §8, #179).
Read-only, server-side: shipped with the tests, never to the browser.

Every scenario is driven by a seed, and the same seed gives the same run:

- named streams: each part of a test draws from its own stream, derived from the
  seed and a stable name, so adding a draw in one place never shifts another
  (the Failure Range labs' rule, ADR 0002);
- a fake clock: slow responses and timeouts advance it; nothing really sleeps;
- a fault transport for httpx2 over the app's ASGI interface: dropped
  connections, 503s, timeouts after the app has done its work, slow replies;
- the rush: N filings at once, with every filer made to read before anyone
  writes: the check-then-write race of the Last Item lab, on purpose, every time.

A verification uses the seed the run was given (FRONTIER_SEED), so verifying
again replays exactly the same scenarios. Failures name the seed and scenario.
"""

import asyncio
import os
import random
import sqlite3
import threading
from collections.abc import AsyncIterator, Callable, Iterator, Sequence
from contextlib import asynccontextmanager, contextmanager, suppress
from dataclasses import dataclass, field
from typing import Any, Literal

import httpx2
from app import faults

DEFAULT_SEED = 1849


def seed() -> int:
    """The run's seed: FRONTIER_SEED if set, else the expedition's fixed default."""
    try:
        return int(os.environ.get("FRONTIER_SEED", DEFAULT_SEED))
    except ValueError:
        return DEFAULT_SEED


def stream(name: str, run_seed: int | None = None) -> random.Random:
    """A seeded stream for one named purpose ("plots", "faults", ...)."""
    return random.Random(f"{seed() if run_seed is None else run_seed}:{name}")


@contextmanager
def scenario(description: str) -> Iterator[None]:
    """Name the seed and scenario in any failure inside, so it can be replayed."""
    try:
        yield
    except AssertionError as error:
        raise AssertionError(f"{error}\n[scenario: {description}; seed {seed()}]") from None


class FakeClock:
    """Time that only moves when told to. Starts at an arbitrary fixed instant."""

    def __init__(self, start: float = 1_000_000.0) -> None:
        self.now = start

    def time(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


# Faults on the wire ----------------------------------------------------------------

Fault = Literal["drop", "unavailable", "timeout_after", "slow"]
FAULTS: tuple[Fault, ...] = ("drop", "unavailable", "timeout_after", "slow")


@dataclass
class FaultPlan:
    """Which fault, if any, hits each request in turn. None means deliver normally."""

    faults: list[Fault | None]
    slow_seconds: float = 5.0
    seen: list[tuple[str, Fault | None]] = field(default_factory=list)

    @classmethod
    def seeded(cls, requests: int, rate: float, kinds: Sequence[Fault] = FAULTS) -> "FaultPlan":
        rng = stream("wire-faults")
        return cls([rng.choice(kinds) if rng.random() < rate else None for _ in range(requests)])

    def next(self) -> Fault | None:
        index = len(self.seen)
        return self.faults[index] if index < len(self.faults) else None


class FaultTransport(httpx2.AsyncBaseTransport):
    """Delivers requests to an inner transport, injecting the plan's faults:

    - drop: the connection fails before the request arrives; the app never sees it;
    - unavailable: a 503 from "the proxy"; the app never sees it;
    - timeout_after: the app handles the request, but the reply is lost;
    - slow: the reply arrives, `slow_seconds` later on the fake clock.
    """

    def __init__(self, inner: httpx2.AsyncBaseTransport, plan: FaultPlan, clock: FakeClock) -> None:
        self.inner, self.plan, self.clock = inner, plan, clock

    async def handle_async_request(self, request: httpx2.Request) -> httpx2.Response:
        fault = self.plan.next()
        self.plan.seen.append((f"{request.method} {request.url.path}", fault))
        if fault == "drop":
            raise httpx2.ConnectError("connection dropped (injected)", request=request)
        if fault == "unavailable":
            return httpx2.Response(503, json={"detail": "unavailable (injected)"}, request=request)
        response = await self.inner.handle_async_request(request)
        if fault == "timeout_after":
            await response.aread()
            raise httpx2.ReadTimeout(
                "reply lost after the app answered (injected)", request=request
            )
        if fault == "slow":
            self.clock.advance(self.plan.slow_seconds)
        return response


@asynccontextmanager
async def app_client(
    app: Any, plan: FaultPlan | None = None, clock: FakeClock | None = None
) -> AsyncIterator[httpx2.AsyncClient]:
    """An async client for the app, in process, with its lifespan run, optionally faulty."""
    inner: httpx2.AsyncBaseTransport = httpx2.ASGITransport(app=app)
    transport = FaultTransport(inner, plan, clock or FakeClock()) if plan else inner
    async with (
        app.router.lifespan_context(app),
        httpx2.AsyncClient(transport=transport, base_url="http://land-office") as client,
    ):
        yield client


# The rush ---------------------------------------------------------------------------

_READS = ("SELECT", "WITH")
_WRITES = ("INSERT", "UPDATE", "DELETE", "REPLACE")
_LOCK_FIRST = ("BEGIN IMMEDIATE", "BEGIN EXCLUSIVE")


@contextmanager
def everyone_reads_first(filers: int, patience: float = 0.25) -> Iterator[None]:
    """Hold each filer at its first write, once it has read, until every filer has read.

    A store that checks then writes outside a write lock lets every filer see the
    plot free: all of them then try to claim it, on every run. A filer whose
    transaction takes the write lock before its first read (BEGIN IMMEDIATE) can't
    race that way, so it is never held: the others simply queue for the lock.
    If some filers never read (they're queued), the hold gives up after `patience`
    seconds. Either way the outcome is the same on every run; only the duration changes.
    """
    barrier = threading.Barrier(filers)
    has_read: set[int] = set()
    locked_first: set[int] = set()
    held: set[int] = set()
    lock = threading.Lock()

    def hook(sql: str) -> None:
        verb = " ".join(sql.split()[:2]).upper()
        me = threading.get_ident()
        with lock:
            if verb.startswith(_LOCK_FIRST) and me not in has_read:
                locked_first.add(me)
                return
            if verb.startswith(_READS):
                has_read.add(me)
                return
            if not verb.startswith(_WRITES) or me not in has_read:
                return
            if me in held or me in locked_first:
                return
            held.add(me)
        with suppress(threading.BrokenBarrierError):
            barrier.wait(timeout=patience)

    with faults.watching_statements(hook):
        yield


def rush(filers: int, file: Callable[[int], Any], *, seeded_order: bool = True) -> list[Any]:
    """Run file(i) for every filer in its own thread, all released at once.

    Threads start in a seeded order. Returns each filer's result (or the exception
    it raised), indexed by filer.
    """
    order = list(range(filers))
    if seeded_order:
        stream("rush-order").shuffle(order)
    start = threading.Barrier(filers)
    results: list[Any] = [None] * filers

    def run(i: int) -> None:
        start.wait()
        try:
            results[i] = file(i)
        except Exception as error:  # reported, not raised: the test decides
            results[i] = error

    threads = [threading.Thread(target=run, args=(i,), daemon=True) for i in order]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=15)
    return results


async def rush_async(tasks: Sequence[Callable[[], Any]]) -> list[Any]:
    """Await every coroutine factory at once, in a seeded order; exceptions are returned."""
    order = list(range(len(tasks)))
    stream("rush-async-order").shuffle(order)
    gathered = await asyncio.gather(*(tasks[i]() for i in order), return_exceptions=True)
    results: list[Any] = [None] * len(tasks)
    for position, i in enumerate(order):
        results[i] = gathered[position]
    return results


# The ledger, read directly ---------------------------------------------------------


def plot_is_unique(path: Any) -> bool:
    """Whether the database itself allows only one row per plot in `claims`:
    plot is the sole primary key, or has a full (not partial) unique index of its own."""
    conn = sqlite3.connect(path)
    try:
        columns = {row[1]: row[5] for row in conn.execute("PRAGMA table_info(claims)")}
        if "plot" not in columns:
            return False
        if columns["plot"] and sum(1 for pk in columns.values() if pk) == 1:
            return True
        for _, name, unique, _, partial in conn.execute("PRAGMA index_list(claims)"):
            if unique and not partial:
                quoted = name.replace("'", "''")
                if [r[2] for r in conn.execute(f"PRAGMA index_info('{quoted}')")] == ["plot"]:
                    return True
        return False
    finally:
        conn.close()


def claim_rows(path: Any, plot: int) -> list[str]:
    """The prospectors the claims table holds for a plot (it should be at most one)."""
    conn = sqlite3.connect(path)
    try:
        return [r[0] for r in conn.execute("SELECT prospector FROM claims WHERE plot = ?", (plot,))]
    except sqlite3.OperationalError as error:
        raise AssertionError(
            f"The ledger has no claims table with plot and prospector columns ({error})."
        ) from None
    finally:
        conn.close()


def is_answer(result: Any) -> bool:
    """A filing's result that isn't an error."""
    return not isinstance(result, BaseException)


def describe(error: BaseException) -> str:
    return f"{type(error).__name__}: {error}" if str(error) else type(error).__name__
