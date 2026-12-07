import asyncio
import uuid
from collections.abc import Awaitable, Callable
from contextvars import ContextVar
from typing import Any

request_id: ContextVar[str | None] = ContextVar("request_id", default=None)

HEADER = "X-Request-ID"


async def handle_request(headers: dict[str, str], handler: Callable[[], Awaitable[Any]]) -> Any:
    token = request_id.set(headers.get(HEADER) or uuid.uuid4().hex)
    try:
        return await handler()
    finally:
        request_id.reset(token)


def outgoing_headers() -> dict[str, str]:
    current = request_id.get()
    return {HEADER: current} if current is not None else {}


def enqueue(queue: asyncio.Queue, payload: Any) -> None:
    # Context doesn't travel through a queue: carry the ID in the message.
    queue.put_nowait((request_id.get(), payload))


async def consume_one(queue: asyncio.Queue, process: Callable[[Any], Awaitable[None]]) -> None:
    origin, payload = await queue.get()
    token = request_id.set(origin)
    try:
        await process(payload)
    finally:
        request_id.reset(token)
        queue.task_done()
