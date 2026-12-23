"""Common HTTP policy of the data clients: no network and no real waiting."""

from __future__ import annotations

from typing import Any

import pytest
import requests

from vega import __version__
from vega.data.http import (
    MAX_RETRY_AFTER_S,
    InvalidPayloadError,
    RetryPolicy,
    get_json,
    get_text,
    request,
    user_agent,
)

URL = "https://example.test/data"


def _response(status: int, body: bytes = b"{}", headers: dict[str, str] | None = None) -> Any:
    resp = requests.Response()
    resp.status_code = status
    resp._content = body
    resp.headers.update(headers or {})
    resp.url = URL
    return resp


class FakeTransport:
    """Answers with a scripted list; records what it was asked and how long it was told to wait."""

    def __init__(self, *script: Any) -> None:
        self.script = list(script)
        self.calls: list[dict[str, Any]] = []
        self.waits: list[float] = []

    def __call__(self, method: str, url: str, **kwargs: Any) -> requests.Response:
        self.calls.append({"method": method, "url": url, **kwargs})
        item = self.script.pop(0)
        if isinstance(item, Exception):
            raise item
        assert isinstance(item, requests.Response)
        return item

    def sleep(self, seconds: float) -> None:
        self.waits.append(seconds)


POLICY = RetryPolicy(attempts=3, backoff_s=2.0, timeout_s=7.0)


def _get(t: FakeTransport) -> requests.Response:
    return request("GET", URL, policy=POLICY, transport=t, sleep=t.sleep)


def test_user_agent_carries_the_real_engine_version() -> None:
    assert f"/{__version__} " in user_agent()
    assert "0.0.0" not in user_agent()
    t = FakeTransport(_response(200))
    _get(t)
    assert t.calls[0]["headers"]["User-Agent"] == user_agent()
    assert t.calls[0]["timeout"] == 7.0


@pytest.mark.parametrize(
    "failure",
    [
        _response(429),
        _response(500),
        _response(503),
        requests.ReadTimeout("read timed out"),
        requests.ConnectionError("reset"),
    ],
    ids=["429", "500", "503", "timeout", "connection"],
)
def test_transient_failures_are_retried_with_exponential_backoff(failure: Any) -> None:
    t = FakeTransport(failure, failure, _response(200, b'{"ok": 1}'))
    assert _get(t).json() == {"ok": 1}
    assert len(t.calls) == 3
    assert t.waits == [2.0, 4.0]


@pytest.mark.parametrize("status", [400, 401, 403, 404])
def test_a_definitive_client_error_is_not_retried(status: int) -> None:
    t = FakeTransport(_response(status))
    with pytest.raises(requests.HTTPError) as err:
        _get(t)
    assert err.value.response is not None and err.value.response.status_code == status
    assert t.waits == []


def test_the_last_transient_failure_is_raised() -> None:
    t = FakeTransport(_response(503), _response(503), _response(503))
    with pytest.raises(requests.HTTPError, match="503"):
        _get(t)
    assert len(t.calls) == 3
    t = FakeTransport(*[requests.ReadTimeout("slow")] * 3)
    with pytest.raises(requests.ReadTimeout):
        _get(t)


def test_retry_after_is_honoured_and_capped() -> None:
    t = FakeTransport(
        _response(429, headers={"Retry-After": "9"}),
        _response(429, headers={"Retry-After": "86400"}),
        _response(200),
    )
    _get(t)
    assert t.waits == [9.0, MAX_RETRY_AFTER_S]


def test_an_unreadable_retry_after_falls_back_to_the_backoff() -> None:
    t = FakeTransport(_response(503, headers={"Retry-After": "soon"}), _response(200))
    _get(t)
    assert t.waits == [2.0]


def test_invalid_content_is_reported_and_not_retried() -> None:
    t = FakeTransport(_response(200, b"<html>maintenance</html>"))
    with pytest.raises(InvalidPayloadError, match=r"example\.test"):
        get_json(URL, policy=POLICY, transport=t, sleep=t.sleep)
    t = FakeTransport(_response(200, b"[1, 2]"))
    with pytest.raises(InvalidPayloadError, match="object"):
        get_json(URL, policy=POLICY, transport=t, sleep=t.sleep)
    assert len(t.calls) == 1


def test_text_is_decoded_with_the_given_encoding() -> None:
    t = FakeTransport(_response(200, "Península".encode("latin-1")))
    assert get_text(URL, encoding="latin-1", policy=POLICY, transport=t) == "Península"


def test_errors_never_show_the_query_string() -> None:
    """Some providers take the key as a parameter: it must not reach a log or index.json."""
    t = FakeTransport(_response(401))
    with pytest.raises(requests.HTTPError) as err:
        request("GET", URL, params={"token": "s3cret"}, policy=POLICY, transport=t, sleep=t.sleep)
    assert "s3cret" not in str(err.value)
