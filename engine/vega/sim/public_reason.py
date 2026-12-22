"""Text of an error that can be published (``index.json`` and the log of the workflow)."""

from __future__ import annotations

import os
import re

#: Longest reason published in ``index.json``.
_REASON_MAX_CHARS = 300
_URL = re.compile(r"https?://([^\s/?#'\"]+)[^\s'\"]*")
_ABSOLUTE_PATH = re.compile(r"(?:[A-Za-z]:[\\/]|(?<![\w./])/)[^\s'\":,;)]+")
_SECRET_NAME = re.compile(r"KEY|TOKEN|SECRET|PASSWORD", re.IGNORECASE)


def public_reason(exc: Exception) -> str:
    """Text of an error fit for the public ``index.json``: no secrets, no paths, no queries."""
    text = str(exc) or type(exc).__name__
    for name, value in os.environ.items():
        if value and _SECRET_NAME.search(name):
            text = text.replace(value, "***")
    text = _ABSOLUTE_PATH.sub(
        lambda m: re.split(r"[\\/]", m[0])[-1] or "…", _URL.sub(lambda m: m[1], text)
    )
    text = " ".join(text.split())
    return text if len(text) <= _REASON_MAX_CHARS else text[: _REASON_MAX_CHARS - 1] + "…"
