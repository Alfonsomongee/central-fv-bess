"""Network policy shared by the data clients: timeout, bounded retries and one User-Agent.

Only transient failures are retried (no answer, HTTP 429 and 5xx), with exponential backoff or the
provider's ``Retry-After`` capped at :data:`MAX_RETRY_AFTER_S`. Any other answer is definitive.
Error messages name the host and never the query string, which can carry a key.
"""

from __future__ import annotations

import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlsplit

import requests

from vega import __version__

PROJECT_URL = "https://github.com/Alfonsomongee/central-fv-bess"
MAX_RETRY_AFTER_S = 60.0  # literal-ok: longest wait a provider can ask for (s)

Params = Mapping[str, str | float | int]
Transport = Callable[..., requests.Response]


class InvalidPayloadError(ValueError):
    """The provider answered 200 with something that is not the expected document."""


@dataclass(frozen=True)
class RetryPolicy:
    """How long to wait for one provider and how many times to insist."""

    attempts: int = 3  # literal-ok: HTTP attempts
    backoff_s: float = 5.0  # literal-ok: first retry wait (s)
    timeout_s: float = 30.0  # literal-ok: HTTP timeout (s)

    def wait_s(self, attempt: int, retry_after: str | None) -> float:
        """Seconds to wait after failed ``attempt`` (1-based)."""
        if retry_after is not None:
            try:
                return min(max(float(retry_after), 0.0), MAX_RETRY_AFTER_S)
            except ValueError:
                pass  # An HTTP-date or garbage: the backoff is a safe answer to both.
        return float(self.backoff_s * 2 ** (attempt - 1))


DEFAULT_POLICY = RetryPolicy()


def user_agent() -> str:
    return f"vega-del-guadiana-sim/{__version__} (+{PROJECT_URL})"


def is_transient_status(status: int) -> bool:
    return status == 429 or status >= 500  # literal-ok: HTTP status classes


def request(
    method: str,
    url: str,
    *,
    params: Params | None = None,
    headers: Mapping[str, str] | None = None,
    json: Any = None,
    policy: RetryPolicy = DEFAULT_POLICY,
    transport: Transport | None = None,
    sleep: Callable[[float], None] | None = None,
) -> requests.Response:
    """One HTTP exchange under ``policy``; raises a ``requests`` exception when it fails."""
    # Looked up at call time so a test (or a caller) can replace them.
    send = transport if transport is not None else requests.request
    pause = sleep if sleep is not None else time.sleep
    host = urlsplit(url).hostname or "provider"
    all_headers = {"User-Agent": user_agent(), **(headers or {})}
    attempt = 0
    while True:
        attempt += 1
        retry_after: str | None = None
        failure: requests.RequestException
        try:
            response = send(
                method,
                url,
                params=params,
                headers=all_headers,
                json=json,
                timeout=policy.timeout_s,
            )
        except requests.Timeout as exc:
            failure = type(exc)(f"{host} did not answer: timed out")
        except requests.ConnectionError as exc:
            failure = type(exc)(f"{host} did not answer: connection failed")
        except requests.RequestException as exc:
            raise type(exc)(f"{host}: invalid request ({type(exc).__name__})") from None
        else:
            if response.status_code < 400:  # literal-ok: HTTP status class
                return response
            failure = requests.HTTPError(
                f"HTTP {response.status_code} from {host}", response=response
            )
            if not is_transient_status(response.status_code):
                raise failure
            retry_after = response.headers.get("Retry-After")
        if attempt >= policy.attempts:
            raise failure from None
        pause(policy.wait_s(attempt, retry_after))


def get_json(
    url: str,
    params: Params | None = None,
    *,
    headers: Mapping[str, str] | None = None,
    policy: RetryPolicy = DEFAULT_POLICY,
    transport: Transport | None = None,
    sleep: Callable[[float], None] | None = None,
) -> dict[str, Any]:
    """GET a JSON object; anything else is an :class:`InvalidPayloadError`."""
    response = request(
        "GET", url, params=params, headers=headers, policy=policy, transport=transport, sleep=sleep
    )
    host = urlsplit(url).hostname
    try:
        payload = response.json()
    except ValueError:
        raise InvalidPayloadError(f"{host} answered something that is not JSON") from None
    if not isinstance(payload, dict):
        raise InvalidPayloadError(f"{host} answered JSON that is not an object")
    return payload


def get_text(
    url: str,
    *,
    encoding: str,
    policy: RetryPolicy = DEFAULT_POLICY,
    transport: Transport | None = None,
    sleep: Callable[[float], None] | None = None,
) -> str:
    """GET a text file in a known ``encoding``."""
    response = request("GET", url, policy=policy, transport=transport, sleep=sleep)
    return response.content.decode(encoding)
