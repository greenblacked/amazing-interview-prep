"""Shared fixtures for the browser tests."""

from __future__ import annotations

import os
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import TYPE_CHECKING

import pytest

REQUIRE_BROWSER = os.environ.get("REQUIRE_BROWSER") == "1"

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    # CI sets REQUIRE_BROWSER=1 so a missing dependency fails the run instead of
    # silently skipping every browser test. Locally the tests skip with a reason.
    if REQUIRE_BROWSER:
        raise
    sync_playwright = None

if TYPE_CHECKING:
    from playwright.sync_api import Browser

sys.path.insert(0, str(Path(__file__).resolve().parent))

from serve import serve  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[2]
SCREENSHOT_DIR = REPO_ROOT / "test-results" / "screenshots"

VIEWPORTS: list[tuple[str, int, int]] = [
    ("phone-small", 320, 640),
    ("phone", 390, 844),
    ("phone-landscape", 844, 390),
    ("tablet", 820, 1180),
    ("desktop", 1280, 800),
]


@pytest.fixture(scope="session")
def site_url() -> Iterator[str]:
    with serve(REPO_ROOT / "public") as base_url:
        yield base_url


@pytest.fixture(scope="session")
def browser() -> Iterator[Browser]:
    if sync_playwright is None:
        pytest.skip("playwright is not installed")
    with sync_playwright() as playwright:
        instance = playwright.chromium.launch(
            channel=os.environ.get("BROWSER_CHANNEL") or None,
            headless=True,
        )
        try:
            yield instance
        finally:
            instance.close()
