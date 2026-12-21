import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { APP_TITLE } from "../public/session.mjs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");
const appSource = readFileSync(new URL("../public/app.mjs", import.meta.url), "utf8");

test("theme-init.js loads before the stylesheet as a plain blocking script", () => {
  const script = html.indexOf('<script src="/theme-init.js"></script>');
  const sheet = html.indexOf('<link rel="stylesheet" href="/styles.css"');
  assert.ok(script !== -1 && sheet !== -1 && script < sheet);
  const tag = html.match(/<script[^>]*theme-init\.js[^>]*>/)[0];
  assert.doesNotMatch(tag, /\b(type|defer|async)\b/);
});

test("no inline scripts or inline styles, so the strict CSP stays enough", () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length >= 2);
  for (const [, attributes, body] of scripts) {
    assert.match(attributes, /\bsrc="/);
    assert.equal(body.trim(), "");
  }
  assert.doesNotMatch(html, / style=/);
});

test("the hardcoded strategy answer is gone and the shared answer panel remains", () => {
  assert.ok(!html.includes('id="strategy-guide"'));
  assert.ok(html.includes('id="practice-answer-guide"'));
});

test("question controls come before the notes column in the DOM", () => {
  const controls = html.indexOf('class="question-controls"');
  const notes = html.indexOf('class="notes-column"');
  assert.ok(controls !== -1 && notes !== -1 && controls < notes);
});

test("the agenda title is a paragraph, not a heading", () => {
  assert.match(html, /<p id="agenda-heading"/);
  assert.doesNotMatch(html, /<h2 id="agenda-heading"/);
});

test("the notes column is a labelled landmark", () => {
  assert.match(html, /<aside class="notes-column" aria-label="[^"]+"/);
});

test("the finish heading is described by the summary", () => {
  assert.match(html, /<h1 tabindex="-1" aria-describedby="finish-summary"/);
});

test("the theme switch is a radiogroup with one checked option", () => {
  const group = html.match(/<div class="theme-switch"[^>]*role="radiogroup"[^>]*>([\s\S]*?)<\/div>/);
  assert.ok(group);
  const buttons = [...group[1].matchAll(/<button\b[^>]*>/g)].map(m => m[0]);
  assert.equal(buttons.length, 3);
  for (const button of buttons) assert.match(button, /role="radio"/);
  assert.deepEqual(
    buttons.map(b => b.match(/data-theme-choice="([^"]+)"/)[1]),
    ["system", "light", "dark"],
  );
  assert.equal(buttons.filter(b => b.includes('aria-checked="true"')).length, 1);
  assert.match(html, /id="theme-color-light"/);
  assert.match(html, /id="theme-color-dark"/);
});

function tokenNames(selector) {
  const start = css.indexOf(selector + " {");
  assert.ok(start !== -1, selector);
  const body = css.slice(start, css.indexOf("}", start));
  return [...body.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]).sort();
}

test("dark tokens match between the system query and the manual choice", () => {
  const media = tokenNames(':root:not([data-theme="light"])');
  const manual = tokenNames(':root[data-theme="dark"]');
  assert.ok(media.length >= 19);
  assert.deepEqual(media, manual);
});

test("the page title is the shared app title", () => {
  assert.equal(html.match(/<title>([^<]*)<\/title>/)[1], APP_TITLE);
});

test("the clock picker is a labelled radiogroup and the level picker is described", () => {
  const clock = html.match(/<div\b[^>]*id="clock-picker"[^>]*>/)[0];
  assert.match(clock, /role="radiogroup"/);
  assert.match(clock, /aria-labelledby="clock-label"/);
  assert.match(html, /id="clock-label"/);
  const level = html.match(/<div\b[^>]*id="level-picker"[^>]*>/)[0];
  assert.match(level, /aria-describedby="level-description"/);
  assert.match(html, /id="level-description"/);
});

test("the leave button is described by the clock hint", () => {
  const back = html.match(/<button\b[^>]*id="back-button"[^>]*>/)[0];
  assert.match(back, /aria-describedby="leave-hint"/);
  assert.match(html, /id="leave-hint"/);
});

test("the pause button sits in the clock wrap after the timer", () => {
  const start = html.indexOf('class="clock-wrap"');
  const end = html.indexOf('<p id="timer-announcer"', start);
  assert.ok(start !== -1 && end > start);
  const wrap = html.slice(start, end);
  const timer = wrap.indexOf('id="timer-wrap"');
  const pause = wrap.indexOf('id="pause-button"');
  assert.ok(timer !== -1 && pause !== -1 && timer < pause);
});

test("the time warning is a status region and the time-up view starts hidden with a focusable heading", () => {
  assert.match(html, /<p id="time-warning"[^>]*role="status"/);
  const opening = html.match(/<section id="time-up"[^>]*>/)[0];
  assert.match(opening, /\bhidden\b/);
  const start = html.indexOf('<section id="time-up"');
  const view = html.slice(start, html.indexOf("</section>", start));
  assert.match(view, /<h2 id="time-up-title" tabindex="-1">/);
});

test("the per-prompt time bar is decorative and lives in the question controls", () => {
  const bar = html.match(/<progress\b[^>]*id="question-time-progress"[^>]*>/)[0];
  assert.match(bar, /aria-hidden="true"/);
  const controls = html.indexOf('class="question-controls"');
  const notes = html.indexOf('class="notes-column"');
  const at = html.indexOf('id="question-time-progress"');
  assert.ok(controls !== -1 && notes !== -1 && controls < at && at < notes);
});

test("the stylesheet keeps the new tokens, the ring and the text-size guard", () => {
  const root = tokenNames(":root");
  assert.ok(root.includes("--danger"));
  assert.ok(root.includes("--fs-xs"));
  assert.ok(!css.includes(".track-glyph"));
  assert.ok(!appSource.includes("track-glyph"));
  const start = css.indexOf("@media (pointer: coarse) {");
  assert.ok(start !== -1);
  const coarse = css.slice(start, css.indexOf("\n}\n", start));
  assert.doesNotMatch(coarse, /\.track-option/);
  assert.match(coarse, /\.theme-option/);
  assert.ok(css.includes("max(16px"));
});

test("scripts never use inline styles or HTML strings", () => {
  const dir = new URL("../public/", import.meta.url);
  const files = readdirSync(dir).filter(name => name.endsWith(".mjs"));
  assert.ok(files.includes("app.mjs"));
  for (const name of files) {
    const source = readFileSync(new URL(name, dir), "utf8");
    assert.doesNotMatch(source, /\.style\b|innerHTML|insertAdjacentHTML/, name);
  }
});

function tagOf(id) {
  const match = html.match(new RegExp(`<[a-z0-9]+\\b[^>]*\\bid="${id}"[^>]*>`));
  assert.ok(match, `#${id} is missing`);
  return match[0];
}

test("the past attempts view starts hidden with a focusable heading, a list and a way back", () => {
  assert.match(tagOf("history-view"), /\bhidden\b/);
  const start = html.indexOf('<section id="history-view"');
  const view = html.slice(start, html.indexOf("</section>", start));
  assert.match(view, /<h1 id="history-title" tabindex="-1">/);
  for (const id of ["history-list", "history-empty", "history-back"]) {
    assert.ok(view.includes(`id="${id}"`), id);
  }
});

test("the confirm dialog has a hidden extra button between cancel and accept", () => {
  assert.match(tagOf("confirm-extra"), /\bhidden\b/);
  const cancel = html.indexOf('id="confirm-cancel"');
  const extra = html.indexOf('id="confirm-extra"');
  const accept = html.indexOf('id="confirm-accept"');
  assert.ok(cancel !== -1 && cancel < extra && extra < accept);
});

test("the archive status is a status region that follows the finish stats", () => {
  assert.match(html, /id="finish-stats"><\/div>\s*<p id="archive-status"[^>]*role="status"/);
});

test("the notes column holds the download button, its status and the hidden export field", () => {
  const start = html.indexOf('class="notes-column"');
  assert.ok(start !== -1);
  const column = html.slice(start, html.indexOf("</aside>", start));
  assert.match(column, /<button id="download-notes" type="button"/);
  assert.match(column, /<span id="download-status"[^>]*role="status"/);
  const area = column.match(/<textarea\b[^>]*id="notes-export"[^>]*>/);
  assert.ok(area);
  assert.match(area[0], /\breadonly\b/);
  assert.match(area[0], /\bhidden\b/);
});

test("the finish heading keeps its static description and gains an id", () => {
  assert.match(html, /<h1 tabindex="-1" aria-describedby="finish-summary"/);
  assert.match(html, /<h1 tabindex="-1" aria-describedby="finish-summary" id="finish-title">/);
});

test("the finish view starts in live mode", () => {
  assert.match(tagOf("finish-view"), /\bdata-mode="live"/);
});

test("the app never strips the finish heading description", () => {
  assert.ok(!appSource.includes('removeAttribute("aria-describedby")'));
});
