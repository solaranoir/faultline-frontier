import asyncio
import uuid
from collections.abc import Awaitable, Callable
from contextvars import ContextVar
from typing import Any

# The logger reads this to stamp every line with the request's ID.
# Keep its name and default: the tests read it the same way.
request_id: ContextVar[str | None] = ContextVar("request_id", default=None)


async def handle_request(
    headers: dict[str, str], handler: Callable[[], Awaitable[Any]]
) -> Any:
    """Run handler() as one request, with request_id set for everything it does.

    Use the X-Request-ID header if there is one; otherwise make a new ID
    (uuid.uuid4().hex). Return the handler's result, or let its error reach
    the caller. Either way, request_id is back to what it was afterwards.
    """
    pass


def outgoing_headers() -> dict[str, str]:
    """Headers for a call to another service, carrying the current request's ID.

    Outside any request, return no headers.
    """
    pass


def enqueue(queue: asyncio.Queue, payload: Any) -> None:
    """Put payload on the queue for a worker to process later."""
    pass


async def consume_one(
    queue: asyncio.Queue, process: Callable[[Any], Awaitable[None]]
) -> None:
    """Take one item from the queue and await process(payload).

    The worker runs outside any request, so everything process() logs must
    carry the ID of the request that enqueued the payload.
    """
    pass
