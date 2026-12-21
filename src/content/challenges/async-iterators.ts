import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Signals on the Wind: Async Iterators and Streaming (issue 322): pull-based streams, cleanup and resumption. */
export const asyncIteratorsChallenge = CodingChallengeSchema.parse({
  id: "challenge-async-iterators",
  title: "Signals on the Wind: Stream, Stop Early, Resume",
  description:
    "Stream a paged feed with an async generator that always closes its connection, stop early without leaking it, and resume from a checkpoint without delivering a record twice.",
  difficulty: "intermediate",
  language: "python",
  pythonVersion: "3.12",
  starterCode:
    'from collections.abc import AsyncIterator\nfrom contextlib import aclosing  # noqa: F401  (you will want this)\nfrom typing import Any\n\n\nasync def readings(station: Any, start: int = 0) -> AsyncIterator[dict]:\n    """Stream records from station, one page at a time, as an async generator.\n\n    - conn = await station.connect(start) opens a connection; conn.close()\n      closes it. Close it on every exit: finished, failed or abandoned.\n    - await conn.next_page() returns the next list of records (dicts with\n      an "id"); an empty list means the stream is finished.\n    - Fetch a page only when the consumer asks for more (pull-based).\n    - A ConnectionError from next_page() propagates to the consumer, who\n      keeps every record already yielded.\n    """\n    yield {}  # replace with your implementation\n\n\nasync def take(stream: AsyncIterator[dict], n: int) -> list[dict]:\n    """Return the first n records of stream and close it straight away.\n\n    Stopping early must still run the stream\'s cleanup before take() returns.\n    """\n    pass\n\n\nasync def follow(station: Any, *, reconnects: int) -> AsyncIterator[dict]:\n    """Stream every record once, reconnecting after a ConnectionError.\n\n    - Keep a checkpoint: the id after the last record delivered. Reconnect\n      with readings(station, checkpoint).\n    - A reconnected station may resend records you already delivered: skip\n      any record whose id is below the checkpoint.\n    - Allow at most `reconnects` reconnections in total; after that,\n      re-raise the ConnectionError.\n    """\n    yield {}  # replace with your implementation\n',
  instructions:
    'Implement three async functions against the fake station the tests provide. readings(station, start=0) is an async generator: conn = await station.connect(start) opens a connection, await conn.next_page() returns the next list of records (dicts with an "id"), and an empty list means the stream is finished. Yield records one at a time, fetch a page only when the consumer asks for more, and close the connection with conn.close() on every exit: finished, failed or abandoned. A ConnectionError propagates, and the consumer keeps what was already yielded. take(stream, n) returns the first n records and closes the stream before it returns. follow(station, *, reconnects) yields every record once: it keeps a checkpoint (the id after the last record delivered), reconnects with readings(station, checkpoint) after a ConnectionError, skips records below the checkpoint that a reconnected station may resend, and after `reconnects` reconnections in total re-raises the ConnectionError. Do not change the signatures.',
  expectedFunction: "follow",
  hints: [
    "A try/finally around the loop in an async generator runs its finally when the generator finishes, fails or is closed.",
    "Breaking out of async for does not close the generator; contextlib.aclosing() does, when its block exits.",
    "Advance the checkpoint only after a record is yielded, and compare ids with it to drop resent records.",
  ],
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    {
      id: "order",
      name: "Records in order",
      description:
        "Seven records arrive in order across three pages, from the start or from id 4, and the connection is closed at the end.",
      visibility: "public",
      testId: "stream_yields_in_order",
      points: 15,
    },
    {
      id: "pull",
      name: "Pull-based",
      description: "Taking the first record fetches only the first page.",
      visibility: "public",
      testId: "stream_is_pull_based",
      points: 15,
    },
    {
      id: "partial",
      name: "Partial delivery, then failure",
      description:
        "When the second page fails, the consumer keeps records 0 to 2, sees the ConnectionError, and the connection is closed.",
      visibility: "public",
      testId: "stream_partial_delivery_then_failure",
      points: 15,
    },
    {
      id: "early",
      name: "Stopping early closes the stream",
      description:
        "take(stream, 2) returns two records with the connection already closed and only one page fetched.",
      visibility: "public",
      testId: "take_closes_early",
      points: 20,
    },
    {
      id: "resume",
      name: "Resume from the checkpoint",
      description:
        "Two dropped connections and a station that resends two records on reconnecting still deliver records 0 to 7 exactly once, in order.",
      visibility: "public",
      testId: "follow_resumes_from_checkpoint",
      points: 20,
    },
    {
      id: "giveup",
      name: "Give up after the limit",
      description:
        "With every page after the first failing, follow(reconnects=2) reconnects twice from id 3 and then re-raises.",
      visibility: "hidden",
      testId: "follow_gives_up_after_reconnects",
      points: 15,
    },
  ],
  tags: [
    "async-iterators",
    "async-generators",
    "aclosing",
    "streaming",
    "checkpoints",
  ],
});
