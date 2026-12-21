import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");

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

test("theme options are 44px targets in their base rule", () => {
  const start = css.indexOf("\n.theme-option {");
  assert.ok(start !== -1);
  const body = css.slice(start, css.indexOf("}", start));
  assert.match(body, /min-height:\s*2\.75rem/);
  assert.match(body, /min-width:\s*2\.75rem/);
});
