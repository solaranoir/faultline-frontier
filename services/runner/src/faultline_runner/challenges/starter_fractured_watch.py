import asyncio
from collections.abc import Awaitable, Callable

EXPECTED = (ConnectionError, TimeoutError)


async def check_all(checks: dict[str, Callable[[], Awaitable[bool]]]) -> dict[str, bool]:
    """Run every health check at the same time and report each result.

    checks maps a dependency name to an async function returning True
    (healthy) or False (unhealthy).

    - All checks run concurrently, in an asyncio.TaskGroup.
    - A check that raises one of EXPECTED is reported as False; the other
      checks carry on.
    - Any other exception is a bug: the remaining checks are cancelled and
      the error reaches the caller in the ExceptionGroup TaskGroup raises.
    - If check_all itself is cancelled, every running check is cancelled
      and the cancellation propagates.
    - Return a dict with every name in checks.
    """
    pass
