"""Shared fixtures for the browser tests."""

from __future__ import annotations

import os
import re
import sys
from collections.abc import Callable, Iterator, Sequence
from pathlib import Path
from typing import TYPE_CHECKING, Any
from urllib.parse import urlsplit

import pytest

REQUIRE_BROWSER = os.environ.get("REQUIRE_BROWSER") == "1"

try:
    from playwright.sync_api import Error as PlaywrightError
    from playwright.sync_api import sync_playwright
except ImportError:
    # CI sets REQUIRE_BROWSER=1 so a missing dependency fails the run instead of
    # silently skipping every browser test. Locally the tests skip with a reason.
    if REQUIRE_BROWSER:
        raise
    sync_playwright = None
    PlaywrightError = Exception  # type: ignore[assignment,misc]

if TYPE_CHECKING:
    from playwright.sync_api import Browser, ConsoleMessage, Page, Playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))

from serve import serve  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[2]
SCREENSHOT_DIR = REPO_ROOT / "test-results" / "screenshots"

ENGINES = os.environ.get("BROWSERS", "chromium").split()

VIEWPORTS: list[tuple[str, int, int]] = [
    ("phone-small", 320, 640),
    ("phone", 390, 844),
    ("phone-landscape", 844, 390),
    ("tablet", 820, 1180),
    ("desktop", 1280, 800),
]

CSP_LISTENER = """
window.__csp = [];
document.addEventListener('securitypolicyviolation', (e) => {
  window.__csp.push(e.violatedDirective);
});
"""

# WebKit and Firefox refuse the style element that Playwright injects while taking a
# screenshot (caret and animation handling) and log it to the console. The app has no
# inline styles. WebKit's text is matched exactly. Firefox words and quotes the message
# differently between releases, so it is matched by its Content-Security-Policy prefix
# and the style-src directive it names. Chromium logs nothing, so it has no entry and
# any console error there still fails the test.
SCREENSHOT_STYLE_REFUSALS: dict[str, re.Pattern[str]] = {
    "webkit": re.compile(
        "^"
        + re.escape(
            "Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' "
            "does not appear in the style-src directive of the Content Security Policy."
        )
        + "$"
    ),
    "firefox": re.compile(r"^Content-Security-Policy:.*style-src.*$", re.DOTALL),
}

# Drops only style-src violations recorded during one screenshot call: entries
# before `count` stay, and so does every other directive. It reports how many
# entries it dropped and how many were recorded during the call, so the fixture
# can check that the filter never removes more than the call itself caused.
TRIM_CSP_VIOLATIONS = """
(count) => {
  const all = window.__csp;
  if (!all) return { dropped: 0, recorded: 0 };
  const kept = all.slice(0, count).concat(all.slice(count).filter((d) => !String(d).startsWith('style-src')));
  window.__csp = kept;
  return { dropped: all.length - kept.length, recorded: Math.max(0, all.length - count) };
}
"""

NewPage = Callable[..., "Page"]


@pytest.fixture(scope="session")
def site_url() -> Iterator[str]:
    with serve(REPO_ROOT / "public") as base_url:
        yield base_url


@pytest.fixture(scope="session")
def playwright() -> Iterator[Playwright]:
    if sync_playwright is None:
        pytest.skip("playwright is not installed")
    with sync_playwright() as instance:
        yield instance


@pytest.fixture(scope="session", params=ENGINES, ids=ENGINES)
def browser(playwright: Playwright, request: pytest.FixtureRequest) -> Iterator[Browser]:
    engine = str(request.param)
    instance = getattr(playwright, engine).launch(headless=True)
    try:
        yield instance
    finally:
        instance.close()


@pytest.fixture
def engine(browser: Browser) -> str:
    return browser.browser_type.name


@pytest.fixture
def new_page(browser: Browser) -> Iterator[NewPage]:
    """Factory for pages, each in its own context, checked for errors at teardown."""
    contexts: list = []
    pages: list[Page] = []
    console_errors: list[str] = []
    page_errors: list[str] = []

    def create(
        viewport: tuple[int, int] = (1280, 800),
        color_scheme: str = "light",
        forced_colors: str = "none",
        init_scripts: Sequence[str] = (),
        install_clock: bool = False,
    ) -> Page:
        if forced_colors == "active" and browser.browser_type.name == "webkit":
            pytest.skip("WebKit does not support forced-colors emulation")
        context = browser.new_context(
            viewport={"width": viewport[0], "height": viewport[1]},
            color_scheme=color_scheme,  # type: ignore[arg-type]
            forced_colors=forced_colors,  # type: ignore[arg-type]
        )
        contexts.append(context)
        context.add_init_script(CSP_LISTENER)
        for script in init_scripts:
            context.add_init_script(script)
        page = context.new_page()
        pages.append(page)
        screenshots_in_flight = 0

        def on_console(message: ConsoleMessage) -> None:
            if message.type != "error":
                return
            refusal = SCREENSHOT_STYLE_REFUSALS.get(browser.browser_type.name)
            if screenshots_in_flight and refusal and refusal.search(message.text):
                return
            if urlsplit(message.location.get("url", "")).path == "/favicon.ico":
                return
            console_errors.append(message.text)

        page.on("console", on_console)

        take_screenshot = page.screenshot

        def screenshot(*args: Any, **kwargs: Any) -> bytes:
            """Screenshot that ignores only Playwright's own injected-style CSP refusal."""
            nonlocal screenshots_in_flight
            violations_before = page.evaluate("(window.__csp || []).length")
            screenshots_in_flight += 1
            trimmed: dict[str, int] | None = None
            try:
                image = take_screenshot(*args, **kwargs)
            finally:
                try:
                    # Console and CSP events arrive asynchronously: round-trip to
                    # flush them while the flag is still set, then drop the
                    # violations the screenshot itself caused.
                    # A failed flush can only cause a false failure, never hide a violation.
                    trimmed = page.evaluate(TRIM_CSP_VIOLATIONS, violations_before)
                except PlaywrightError:
                    pass
                screenshots_in_flight -= 1
            if trimmed is not None:
                assert trimmed["dropped"] <= trimmed["recorded"], (
                    f"dropped {trimmed['dropped']} CSP entries but only "
                    f"{trimmed['recorded']} were recorded during the screenshot"
                )
            return image

        page.screenshot = screenshot  # type: ignore[method-assign]
        page.on("pageerror", lambda error: page_errors.append(str(error)))
        # Accept any beforeunload prompt so teardown and reloads never hang.
        page.on("dialog", lambda dialog: dialog.accept())
        if install_clock:
            page.clock.install()
        return page

    violations: list[str] = []
    try:
        yield create
        for page in pages:
            try:
                violations.extend(page.evaluate("window.__csp || []"))
            except PlaywrightError:
                pass
    finally:
        for context in contexts:
            try:
                context.close()
            except PlaywrightError:
                pass
    assert not console_errors, f"console errors: {console_errors}"
    assert not page_errors, f"page errors: {page_errors}"
    assert violations == [], f"CSP violations: {violations}"
