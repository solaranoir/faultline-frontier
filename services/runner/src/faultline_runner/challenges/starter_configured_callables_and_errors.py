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
    """Call transport(base_url + path, timeout=timeout) and return the JSON object.

    Translate narrowly, and keep the cause with raise ... from:
    - ConnectionError or TimeoutError from the transport: ProviderUnavailable.
    - A body that is not valid JSON (JSONDecodeError, UnicodeDecodeError):
      ProviderResponseInvalid. Valid JSON that is not an object (a list,
      a number) is also ProviderResponseInvalid.
    - Anything else, such as a TypeError from a bug, a ValueError raised by
      the transport itself, KeyboardInterrupt or CancelledError, propagates
      unchanged.
    """
    pass


def configure(transport: Transport, base_url: str, *, timeout: float = 2.0) -> Callable[..., dict[str, Any]]:
    """Return fetch_json with transport, base_url and timeout already supplied.

    configured("/kp") fetches base_url + "/kp" with the configured timeout,
    and configured("/kp", timeout=0.5) overrides it for that call only.
    """
    pass


def to_problem(error: BaseException, request_id: str) -> tuple[int, dict[str, str]]:
    """Map an error to a public (status, body) for the API response.

    - ProviderUnavailable: 503, type "provider-unavailable".
    - ProviderResponseInvalid: 502, type "provider-response-invalid".
    - Any other error: 500, type "internal-error".
    The body is {"type": ..., "title": <fixed text for the type>, "request_id": request_id}.
    Never put the error's message or its cause in the body: hosts, file
    paths and SQL belong in the server's logs, found by request_id.
    """
    pass
