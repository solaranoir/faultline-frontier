import json
from collections.abc import Callable
from functools import partial
from typing import Any

# transport(url, *, timeout) returns the response body as bytes.
Transport = Callable[..., bytes]


class ProviderError(Exception):
    """Base class for failures of the solar data provider."""


class ProviderUnavailable(ProviderError):
    """The provider could not be reached in time."""


class ProviderResponseInvalid(ProviderError):
    """The provider answered with something we cannot read."""


def fetch_json(
    transport: Transport, base_url: str, path: str, *, timeout: float = 2.0
) -> dict[str, Any]:
    url = base_url + path
    try:
        body = transport(url, timeout=timeout)
    except (ConnectionError, TimeoutError) as exc:
        raise ProviderUnavailable(f"GET {url} failed") from exc
    try:
        data = json.loads(body)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise ProviderResponseInvalid(f"GET {url} returned invalid JSON") from exc
    if not isinstance(data, dict):
        raise ProviderResponseInvalid(f"GET {url} returned {type(data).__name__}, not an object")
    return data


def configure(
    transport: Transport, base_url: str, *, timeout: float = 2.0
) -> Callable[..., dict[str, Any]]:
    return partial(fetch_json, transport, base_url, timeout=timeout)


_UNAVAILABLE = "The solar data provider is unavailable"
_INVALID = "The solar data provider sent an unreadable response"
_INTERNAL = "Something went wrong on our side"


def to_problem(error: BaseException, request_id: str) -> tuple[int, dict[str, str]]:
    if isinstance(error, ProviderUnavailable):
        status, problem_type, title = 503, "provider-unavailable", _UNAVAILABLE
    elif isinstance(error, ProviderResponseInvalid):
        status, problem_type, title = 502, "provider-response-invalid", _INVALID
    else:
        status, problem_type, title = 500, "internal-error", _INTERNAL
    return status, {"type": problem_type, "title": title, "request_id": request_id}
