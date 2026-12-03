"""End-to-end check of the practice studio at several viewport sizes."""

from __future__ import annotations

from typing import TYPE_CHECKING
from urllib.parse import urlsplit

import pytest
from conftest import SCREENSHOT_DIR, VIEWPORTS

if TYPE_CHECKING:
    from playwright.sync_api import Browser, ConsoleMessage

CSP_LISTENER = """
window.__csp = [];
document.addEventListener('securitypolicyviolation', (e) => {
  window.__csp.push(e.violatedDirective);
});
"""

NO_HORIZONTAL_SCROLL = """
document.documentElement.scrollWidth <= document.documentElement.clientWidth
"""

FIELD_IS_READABLE = """
(el) => parseFloat(getComputedStyle(el).fontSize) >= 16
"""

FOCUS_OUTLINE_IS_VISIBLE = """
(el) => {
  el.focus();
  const style = getComputedStyle(el);
  return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
}
"""

STORED_NOTE = """
([prefix, note]) => Object.keys(window.localStorage).some(
  (key) => key.startsWith(prefix) && (window.localStorage.getItem(key) || '').includes(note)
)
"""

FIELDS = ("#notes-input", "#strengths-input", "#improve-input", "#confidence-select")


@pytest.mark.parametrize("viewport", VIEWPORTS, ids=[name for name, _, _ in VIEWPORTS])
def test_studio(browser: Browser, site_url: str, viewport: tuple[str, int, int]) -> None:
    name, width, height = viewport
    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    context = browser.new_context(viewport={"width": width, "height": height})
    try:
        context.add_init_script(CSP_LISTENER)
        page = context.new_page()
        console_errors: list[str] = []
        page_errors: list[str] = []

        def on_console(message: ConsoleMessage) -> None:
            if message.type != "error":
                return
            if urlsplit(message.location.get("url", "")).path == "/favicon.ico":
                return
            console_errors.append(message.text)

        page.on("console", on_console)
        page.on("pageerror", lambda error: page_errors.append(str(error)))

        page.goto(site_url + "/")
        assert page.locator("#welcome-view").is_visible(), "welcome view is not visible"
        if width == 320:
            assert page.evaluate(NO_HORIZONTAL_SCROLL), "welcome view scrolls sideways at 320px"
        page.screenshot(path=str(SCREENSHOT_DIR / f"{name}-{width}x{height}-welcome.png"), full_page=True)

        track = page.locator('#track-grid [data-slug="coding"]')
        track.click()
        assert track.get_attribute("aria-checked") == "true", "coding track was not selected"
        page.click("#start-button")
        page.locator("#session-view").wait_for(state="visible")

        note = "Browser check note"
        page.fill("#notes-input", note)
        page.wait_for_function(STORED_NOTE, arg=["interview:session:coding:", note])

        page.click("#rubric-details > summary")
        for selector in FIELDS:
            field = page.locator(selector)
            assert field.evaluate(FIELD_IS_READABLE), f"{selector} font size is under 16px"
            assert field.evaluate(FOCUS_OUTLINE_IS_VISIBLE), f"{selector} has no visible focus outline"
        if width == 320:
            assert page.evaluate(NO_HORIZONTAL_SCROLL), "session view scrolls sideways at 320px"
        page.screenshot(path=str(SCREENSHOT_DIR / f"{name}-{width}x{height}-session.png"), full_page=True)

        violations = page.evaluate("window.__csp")
        page.reload()
        assert page.locator("#welcome-view").is_visible(), "welcome view is not visible after reload"
        resume = page.locator("#resume-callout .resume-button")
        assert resume.is_visible(), "resume button is not visible after reload"
        resume.click()
        page.locator("#session-view").wait_for(state="visible")
        assert page.input_value("#notes-input") == note, "saved note was not restored"

        assert not console_errors, f"console errors: {console_errors}"
        assert not page_errors, f"page errors: {page_errors}"
        violations += page.evaluate("window.__csp")
        assert violations == [], f"CSP violations: {violations}"
    finally:
        context.close()
