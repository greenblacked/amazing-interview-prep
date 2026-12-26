"""End-to-end checks of the practice studio across engines, viewports and colour schemes."""

from __future__ import annotations

import os
import re
from typing import TYPE_CHECKING

import pytest
from conftest import SCREENSHOT_DIR, VIEWPORTS

if os.environ.get("REQUIRE_BROWSER") != "1":
    # Locally the tests skip with a reason when Playwright is missing; CI sets
    # REQUIRE_BROWSER=1 so a missing dependency fails the run.
    pytest.importorskip("playwright.sync_api", reason="playwright is not installed")
from playwright.sync_api import expect  # noqa: E402

if TYPE_CHECKING:
    from playwright.sync_api import Page

    from conftest import NewPage

APP_TITLE_SUFFIX = "Amazing Interview Prep"

NO_HORIZONTAL_SCROLL = """
document.documentElement.scrollWidth <= document.documentElement.clientWidth
"""

FIELD_IS_READABLE = """
(el) => parseFloat(getComputedStyle(el).fontSize) >= 16
"""

IS_ACTIVE_ELEMENT = """
(el) => document.activeElement === el
"""

FOCUS_OUTLINE_IS_VISIBLE = """
(el) => {
  const style = getComputedStyle(el);
  return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
}
"""

STORED_NOTE = """
([key, note]) => (window.localStorage.getItem(key) || '').includes(note)
"""

BLOCK_STORAGE = """
Storage.prototype.setItem = function () {
  throw new DOMException("blocked", "QuotaExceededError");
};
"""

NO_WEB_LOCKS = """
Object.defineProperty(Navigator.prototype, "locks", { get: () => undefined, configurable: true });
"""

# Records the theme attribute when parsing finishes, which is before the module
# script and every DOMContentLoaded handler run. Only theme-init.js can have set it by then.
THEME_AT_INTERACTIVE = """
document.addEventListener("readystatechange", () => {
  if (document.readyState === "interactive" && !("__themeAtInteractive" in window)) {
    window.__themeAtInteractive = document.documentElement.getAttribute("data-theme");
  }
});
"""

# Lets a test flip document.visibilityState and fire visibilitychange by hand.
VISIBILITY_CONTROL = """
(() => {
  let state = "visible";
  Object.defineProperty(document, "visibilityState", { get: () => state, configurable: true });
  Object.defineProperty(document, "hidden", { get: () => state === "hidden", configurable: true });
  window.__setVisibility = (next) => {
    state = next;
    document.dispatchEvent(new Event("visibilitychange"));
  };
})();
"""

USED_TIME = re.compile(r"· (\d+):(\d{2}) used")

FIELDS = ("#notes-input", "#strengths-input", "#improve-input", "#confidence-select")

DARK_PAPER = "rgb(17, 23, 19)"
LIGHT_PAPER = "rgb(243, 239, 228)"
PAPER = "getComputedStyle(document.body).backgroundColor"
HAS_THEME = "document.documentElement.hasAttribute('data-theme')"
STORED_THEME = "window.localStorage.getItem('interview:theme')"


def shot(page: Page, engine: str, viewport: str, scheme: str, step: str) -> None:
    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    path = SCREENSHOT_DIR / f"{engine}-{viewport}-{scheme}-{step}.png"
    page.screenshot(path=str(path), full_page=True)


def choose(page: Page, slug: str, level: str, clock: str = "timed") -> None:
    page.locator(f'#track-grid [data-slug="{slug}"]').click()
    page.locator("#level-picker .level-option", has_text=re.compile(rf"^\s*{re.escape(level)}\s*$")).click()
    page.locator(f'#clock-picker [data-clock="{clock}"]').click()


def begin(page: Page, slug: str, level: str, clock: str = "timed") -> None:
    """Choose a track, level and clock, start, and accept a replace prompt if one appears."""
    choose(page, slug, level, clock)
    page.click("#start-button")
    page.locator("#session-view:not([hidden]), #confirm-dialog[open]").first.wait_for(state="visible")
    if page.locator("#confirm-dialog[open]").count():
        page.click("#confirm-accept")
    expect(page.locator("#session-view")).to_be_visible()


def open_welcome(page: Page, site_url: str) -> None:
    page.goto(site_url + "/")
    expect(page.locator("#welcome-view")).to_be_visible()


def wait_for_stored_note(page: Page, slug: str, level: str, note: str) -> None:
    page.wait_for_function(STORED_NOTE, arg=[f"interview:session:{slug}:{level}", note])


@pytest.mark.parametrize("scheme", ["light", "dark"])
@pytest.mark.parametrize("viewport", VIEWPORTS, ids=[name for name, _, _ in VIEWPORTS])
def test_welcome_and_session_layout(
    new_page: NewPage, site_url: str, engine: str, viewport: tuple[str, int, int], scheme: str
) -> None:
    name, width, height = viewport
    if engine == "webkit" and name not in {"phone", "desktop"}:
        pytest.skip("WebKit runs the phone and desktop viewports only")
    page = new_page(viewport=(width, height), color_scheme=scheme)
    open_welcome(page, site_url)
    if width == 320:
        assert page.evaluate(NO_HORIZONTAL_SCROLL), "welcome view scrolls sideways at 320px"
    shot(page, engine, name, scheme, "welcome")

    choose(page, "coding", "Senior")
    page.click("#start-button")
    expect(page.locator("#session-view")).to_be_visible()

    expect(page.locator("#back-button")).to_have_text("Leave session")
    expect(page.locator("#leave-hint")).to_have_text("Clock keeps running")
    assert page.locator("#rubric-details").get_attribute("open") is None, "scorecard starts open"
    expect(page.locator("#reviewed-check")).to_be_hidden()

    page.fill("#notes-input", "Layout check note")
    page.click("#rubric-details > summary")
    expect(page.locator("#reviewed-check")).to_be_visible()
    for selector in FIELDS:
        field = page.locator(selector)
        assert field.evaluate(FIELD_IS_READABLE), f"{selector} font size is under 16px"
        # Reach the field the way a keyboard user does: the outline is drawn for
        # :focus-visible only, which engines apply after key presses but not
        # reliably after a script call to focus().
        field.focus()
        page.keyboard.press("Shift+Tab")
        page.keyboard.press("Tab")
        assert field.evaluate(IS_ACTIVE_ELEMENT), f"{selector} is not reachable by keyboard"
        assert field.evaluate(FOCUS_OUTLINE_IS_VISIBLE), f"{selector} has no visible focus outline"
    if width == 320:
        assert page.evaluate(NO_HORIZONTAL_SCROLL), "session view scrolls sideways at 320px"
    shot(page, engine, name, scheme, "session")


def test_notes_survive_reload_and_last_focus_is_remembered(
    new_page: NewPage, site_url: str, engine: str
) -> None:
    page = new_page()
    open_welcome(page, site_url)
    begin(page, "coding", "Senior")
    note = "Remember this note"
    page.fill("#notes-input", note)
    wait_for_stored_note(page, "coding", "Senior", note)

    page.reload()
    expect(page.locator("#welcome-view")).to_be_visible()
    expect(page.locator('#track-grid [data-slug="coding"]')).to_have_attribute("aria-checked", "true")
    expect(
        page.locator("#level-picker .level-option", has_text=re.compile(r"^\s*Senior\s*$"))
    ).to_have_attribute("aria-checked", "true")
    last = page.evaluate("window.localStorage.getItem('interview:last')")
    assert last is not None, "last active choice was not stored"
    assert '"coding"' in last and '"Senior"' in last, f"unexpected last active value: {last}"
    shot(page, engine, "desktop", "light", "after-reload")

    page.locator('#resume-callout [data-key="coding:Senior"]').click()
    expect(page.locator("#session-view")).to_be_visible()
    expect(page.locator("#notes-input")).to_have_value(note)


def test_pause_and_untimed(new_page: NewPage, site_url: str, engine: str) -> None:
    page = new_page()
    open_welcome(page, site_url)
    begin(page, "coding", "Mid-level")

    page.click("#pause-button")
    expect(page.locator("#pause-button")).to_have_text("Resume clock")
    expect(page.locator("#leave-hint")).to_have_text("Clock paused")
    shot(page, engine, "desktop", "light", "paused")
    page.click("#pause-button")
    expect(page.locator("#pause-button")).to_have_text("Pause clock")

    page.click("#back-button")
    expect(page.locator("#welcome-view")).to_be_visible()
    begin(page, "sql", "Mid-level", clock="untimed")

    expect(page.locator("#timer-label")).to_have_text("Practiced")
    expect(page.locator("#pause-button")).to_be_hidden()
    expect(page.locator("#leave-hint")).to_have_text("Practice time stops")
    expect(page).to_have_title(f"Untimed session · {APP_TITLE_SUFFIX}")
    shot(page, engine, "desktop", "light", "untimed")


def test_dialogs_and_past_attempts(new_page: NewPage, site_url: str, engine: str) -> None:
    page = new_page()
    open_welcome(page, site_url)
    begin(page, "coding", "Senior")

    page.click("#back-button")
    expect(page.locator("#welcome-view")).to_be_visible()
    choose(page, "coding", "Senior")
    page.click("#start-button")
    expect(page.locator("#confirm-dialog")).to_have_attribute("open", "")
    expect(page.locator("#confirm-extra")).to_have_text("Resume session")
    shot(page, engine, "desktop", "light", "replace-dialog")
    page.click("#confirm-extra")
    expect(page.locator("#session-view")).to_be_visible()

    page.click("#finish-early")
    expect(page.locator("#confirm-dialog")).to_have_attribute("open", "")
    page.click("#confirm-accept")
    expect(page.locator("#finish-view")).to_have_attribute("data-mode", "live")
    expect(page).to_have_title(f"Session complete · {APP_TITLE_SUFFIX}")
    shot(page, engine, "desktop", "light", "finish")

    page.click("#finish-history")
    expect(page.locator("#history-view")).to_be_visible()
    expect(page.locator("#history-list li.history-item")).to_have_count(1)
    page.locator(".history-view-button").first.click()
    expect(page.locator("#finish-view")).to_have_attribute("data-mode", "past")

    page.click("#finish-back-history")
    expect(page.locator("#history-view")).to_be_visible()
    page.locator(".history-delete").first.click()
    page.click("#confirm-accept")
    expect(page.locator("#history-empty")).to_be_visible()
    shot(page, engine, "desktop", "light", "history-empty")

    page.click("#history-back")
    expect(page.locator("#welcome-view")).to_be_visible()
    begin(page, "coding", "Senior")
    page.click("#back-button")
    expect(page.locator("#welcome-view")).to_be_visible()
    page.click("#start-button")
    expect(page.locator("#confirm-dialog")).to_have_attribute("open", "")
    page.keyboard.press("Escape")
    expect(page.locator("#confirm-dialog")).not_to_have_attribute("open", "")
    expect(page.locator("#welcome-view")).to_be_visible()
    expect(page.locator("#start-button")).to_be_focused()


def test_time_warnings_and_time_up(new_page: NewPage, site_url: str, engine: str) -> None:
    page = new_page(install_clock=True)
    open_welcome(page, site_url)
    begin(page, "coding", "Mid-level")

    page.clock.fast_forward("01:31:00")
    expect(page.locator("#time-warning")).to_contain_text("Less than 30 minutes left.")
    shot(page, engine, "desktop", "light", "warning-30")

    page.clock.fast_forward("00:19:30")
    expect(page.locator("#time-warning")).to_contain_text("Less than 10 minutes left")
    expect(page).to_have_title(re.compile(rf"^\d+ min left · {APP_TITLE_SUFFIX}$"))

    page.clock.fast_forward("00:10:00")
    expect(page.locator("#time-up")).to_be_visible()
    expect(page.locator("#time-up-title")).to_be_focused()
    assert page.evaluate("document.querySelector('#notes-input').readOnly") is True
    expect(page.locator("#pause-button")).to_be_disabled()
    expect(page.locator("#leave-hint")).to_have_text("Time is up")
    expect(page).to_have_title(f"Time is up · {APP_TITLE_SUFFIX}")
    shot(page, engine, "desktop", "light", "time-up")

    page.click("#time-up-continue")
    expect(page.locator("#finish-view")).to_have_attribute("data-mode", "live")


def test_storage_blocked_keeps_notes_downloadable(
    new_page: NewPage, site_url: str, engine: str
) -> None:
    page = new_page(init_scripts=[BLOCK_STORAGE])
    open_welcome(page, site_url)
    begin(page, "coding", "Senior")

    page.fill("#notes-input", "Unsaved note")
    state = page.locator("#save-state")
    expect(state).to_have_attribute("data-tone", "error")
    expect(state).to_contain_text(re.compile(r"^Not saved on this device"))
    shot(page, engine, "desktop", "light", "storage-blocked")

    if engine == "webkit":
        pytest.skip("WebKit may not emit download events")
    with page.expect_download() as download:
        page.click("#download-notes")
    name = download.value.suggested_filename
    assert re.match(r"^interview-notes-coding-[a-z-]+-\d{4}-\d{2}-\d{2}\.md$", name), name


def test_without_web_locks_saves(new_page: NewPage, site_url: str, engine: str) -> None:
    page = new_page(init_scripts=[NO_WEB_LOCKS])
    open_welcome(page, site_url)
    begin(page, "coding", "Senior")

    note = "Saved without locks"
    page.fill("#notes-input", note)
    expect(page.locator("#save-state")).to_have_text("Saved on this device")
    wait_for_stored_note(page, "coding", "Senior", note)

    page.reload()
    expect(page.locator("#welcome-view")).to_be_visible()
    page.locator('#resume-callout [data-key="coding:Senior"]').click()
    expect(page.locator("#session-view")).to_be_visible()
    expect(page.locator("#notes-input")).to_have_value(note)


def test_forced_colors(new_page: NewPage, site_url: str, engine: str) -> None:
    page = new_page(forced_colors="active", install_clock=True)
    open_welcome(page, site_url)
    begin(page, "coding", "Mid-level")
    shot(page, engine, "desktop", "forced-colors", "session")

    page.clock.fast_forward("02:01:00")
    expect(page.locator("#time-up")).to_be_visible()
    style = page.locator("#time-up").evaluate("(el) => getComputedStyle(el).borderTopStyle")
    assert style != "none", "time-up panel has no visible border in forced colors"
    shot(page, engine, "desktop", "forced-colors", "time-up")


def test_phone_clock_strip_stays_in_view(new_page: NewPage, site_url: str, engine: str) -> None:
    page = new_page(viewport=(320, 640))
    open_welcome(page, site_url)
    begin(page, "coding", "Senior")
    assert page.evaluate(NO_HORIZONTAL_SCROLL)

    position = page.locator("#timer-wrap").evaluate("(el) => getComputedStyle(el).position")
    assert "sticky" in position

    page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_function("window.scrollY > 0")
    # The session view fades in with a 5px translateY entrance animation (animateEntrance in
    # app.mjs). It moves the sticky strip with it, so measure once it has settled.
    page.evaluate(
        """async () => {
            const running = document.getAnimations ? document.getAnimations() : [];
            await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
        }"""
    )
    box = page.locator("#timer-wrap").bounding_box()
    assert box is not None
    assert abs(box["y"]) <= 1, f"clock strip left the top edge: y={box['y']}"
    assert box["height"] <= 80, f"clock strip too tall: {box['height']}"
    expect(page.locator("#back-button")).to_have_text("Leave session")

    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(SCREENSHOT_DIR / f"{engine}-phone-small-light-session-scrolled.png"))


def test_short_phone_keeps_one_sticky_bar(new_page: NewPage, site_url: str, engine: str) -> None:
    page = new_page(viewport=(667, 375))
    open_welcome(page, site_url)
    begin(page, "coding", "Senior")
    controls = page.locator(".question-controls").evaluate("(el) => getComputedStyle(el).position")
    assert controls == "static"
    timer = page.locator("#timer-wrap").evaluate("(el) => getComputedStyle(el).position")
    assert "sticky" in timer


@pytest.mark.parametrize(
    ("width", "height"),
    [(320, 640), (844, 390)],
    ids=["phone-small", "phone-landscape"],
)
def test_help_dialog_fits_small_viewports(
    new_page: NewPage, site_url: str, engine: str, width: int, height: int
) -> None:
    page = new_page(viewport=(width, height))
    open_welcome(page, site_url)
    page.click("#help-button")
    expect(page.locator("#help-dialog")).to_have_attribute("open", "")
    dialog = page.locator("#help-dialog").bounding_box()
    assert dialog is not None
    assert dialog["height"] <= height

    done = page.locator("#help-done")
    done.scroll_into_view_if_needed()
    box = done.bounding_box()
    assert box is not None
    assert box["y"] >= 0
    assert box["y"] + box["height"] <= height

    done.click()
    expect(page.locator("#help-dialog")).not_to_have_attribute("open", "")


def test_theme_switch_applies_and_persists(new_page: NewPage, site_url: str, engine: str) -> None:
    page = new_page(color_scheme="light")
    open_welcome(page, site_url)
    system = page.locator('[data-theme-choice="system"]')
    dark = page.locator('[data-theme-choice="dark"]')
    expect(system).to_have_attribute("aria-checked", "true")
    assert page.evaluate(HAS_THEME) is False

    dark.click()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    expect(dark).to_have_attribute("aria-checked", "true")
    expect(system).to_have_attribute("aria-checked", "false")
    assert page.evaluate(PAPER) == DARK_PAPER
    assert page.evaluate(STORED_THEME) == "dark"
    expect(page.locator("#theme-color-light")).to_have_attribute("content", "#111713")

    page.reload()
    expect(page.locator("#welcome-view")).to_be_visible()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    expect(page.locator('[data-theme-choice="dark"]')).to_have_attribute("aria-checked", "true")

    page.locator('[data-theme-choice="dark"]').focus()
    page.keyboard.press("Home")
    expect(page.locator('[data-theme-choice="system"]')).to_be_focused()
    expect(page.locator('[data-theme-choice="system"]')).to_have_attribute("aria-checked", "true")
    assert page.evaluate(HAS_THEME) is False
    assert page.evaluate(STORED_THEME) is None

    page.keyboard.press("ArrowRight")
    expect(page.locator("html")).to_have_attribute("data-theme", "light")


def test_manual_light_overrides_dark_system(new_page: NewPage, site_url: str, engine: str) -> None:
    page = new_page(color_scheme="dark")
    open_welcome(page, site_url)
    assert page.evaluate(PAPER) == DARK_PAPER

    page.click('[data-theme-choice="light"]')
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    assert page.evaluate(PAPER) == LIGHT_PAPER


def test_theme_switch_fits_phone_and_themes_clock_strip(
    new_page: NewPage, site_url: str, engine: str
) -> None:
    page = new_page(viewport=(320, 640))
    open_welcome(page, site_url)
    assert page.evaluate(NO_HORIZONTAL_SCROLL)
    # The help button is 44px square. The theme options are text buttons that only
    # reach 44px on coarse pointers, so they must meet the 24px WCAG 2.2 minimum here.
    for selector, minimum in (
        ('[data-theme-choice="system"]', 24),
        ('[data-theme-choice="light"]', 24),
        ('[data-theme-choice="dark"]', 24),
        ("#help-button", 44),
    ):
        box = page.locator(selector).bounding_box()
        assert box is not None, selector
        assert box["width"] >= minimum, f"{selector} too narrow: {box['width']}"
        assert box["height"] >= minimum, f"{selector} too short: {box['height']}"
        assert box["x"] >= 0, f"{selector} starts off screen: {box['x']}"
        assert box["x"] + box["width"] <= 320, f"{selector} overflows: {box['x'] + box['width']}"

    page.click('[data-theme-choice="dark"]')
    begin(page, "coding", "Senior")
    assert page.evaluate(NO_HORIZONTAL_SCROLL)
    timer = page.locator("#timer-wrap")
    assert "sticky" in timer.evaluate("(el) => getComputedStyle(el).position")
    assert timer.evaluate("(el) => getComputedStyle(el).backgroundColor") == DARK_PAPER

    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(SCREENSHOT_DIR / f"{engine}-phone-small-dark-manual-session.png"))


@pytest.mark.parametrize(
    "viewport",
    [view for view in VIEWPORTS if view[0] in {"phone", "desktop"}],
    ids=["phone", "desktop"],
)
def test_theme_switch_persists_without_flash(
    new_page: NewPage, site_url: str, engine: str, viewport: tuple[str, int, int]
) -> None:
    name, width, height = viewport
    page = new_page(
        viewport=(width, height), color_scheme="light", init_scripts=[THEME_AT_INTERACTIVE]
    )
    open_welcome(page, site_url)
    system = page.locator('[data-theme-choice="system"]')
    dark = page.locator('[data-theme-choice="dark"]')

    dark.click()
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")

    page.reload()
    expect(page.locator("#welcome-view")).to_be_visible()
    assert page.evaluate("window.__themeAtInteractive") == "dark", (
        "the dark theme was not on the root element before the document finished parsing"
    )
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    expect(dark).to_have_attribute("aria-checked", "true")
    shot(page, engine, name, "dark", "theme-after-reload")

    system.click()
    expect(system).to_have_attribute("aria-checked", "true")
    assert page.evaluate(HAS_THEME) is False
    assert page.evaluate(STORED_THEME) is None

    page.reload()
    expect(page.locator("#welcome-view")).to_be_visible()
    assert page.evaluate("window.__themeAtInteractive") is None
    assert page.evaluate(HAS_THEME) is False


def test_hidden_time_is_not_credited_to_the_prompt(
    new_page: NewPage, site_url: str, engine: str
) -> None:
    page = new_page(install_clock=True, init_scripts=[VISIBILITY_CONTROL])
    open_welcome(page, site_url)
    begin(page, "coding", "Mid-level")
    hint = page.locator("#question-time-hint")

    page.clock.fast_forward("00:01:00")
    expect(hint).to_have_text(re.compile(r"· 1:\d{2} used"))

    # Ten minutes pass while the page is hidden. The prompt must not be charged for them.
    page.evaluate("window.__setVisibility('hidden')")
    page.clock.fast_forward("00:10:00")
    page.evaluate("window.__setVisibility('visible')")
    page.clock.fast_forward("00:01:00")

    expect(hint).to_have_text(re.compile(r"· 2:\d{2} used"))
    match = USED_TIME.search(hint.inner_text())
    assert match is not None, hint.inner_text()
    seconds = int(match.group(1)) * 60 + int(match.group(2))
    assert 120 <= seconds < 180, f"the hidden ten minutes were credited: {seconds}s used"
    expect(hint).not_to_contain_text("over time")
