import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import {
  THEME_KEY, THEME_CHOICES, parseTheme, readTheme, writeTheme, applyTheme, themeColorFor,
} from "../public/theme.mjs";

test("parseTheme accepts only light and dark", () => {
  assert.equal(parseTheme("light"), "light");
  assert.equal(parseTheme("dark"), "dark");
  assert.equal(parseTheme("system"), "system");
  assert.equal(parseTheme(null), "system");
  assert.equal(parseTheme("bogus"), "system");
  assert.equal(parseTheme("DARK"), "system");
  assert.deepEqual(THEME_CHOICES, ["system", "light", "dark"]);
});

test("readTheme falls back to system when storage throws", () => {
  assert.equal(readTheme({ getItem() { throw new Error("blocked"); } }), "system");
  assert.equal(readTheme({ getItem: key => (key === THEME_KEY ? "dark" : null) }), "dark");
});

test("writeTheme removes for system, stores otherwise, and reports failures", () => {
  const calls = [];
  const storage = {
    removeItem: key => calls.push(["remove", key]),
    setItem: (key, value) => calls.push(["set", key, value]),
  };
  assert.equal(writeTheme(storage, "system"), true);
  assert.equal(writeTheme(storage, "dark"), true);
  assert.deepEqual(calls, [["remove", THEME_KEY], ["set", THEME_KEY, "dark"]]);
  assert.equal(writeTheme({ setItem() { throw new Error("quota"); } }, "dark"), false);
});

test("applyTheme sets or removes data-theme", () => {
  const calls = [];
  const root = {
    setAttribute: (name, value) => calls.push(["set", name, value]),
    removeAttribute: name => calls.push(["remove", name]),
  };
  applyTheme(root, "light");
  applyTheme(root, "dark");
  applyTheme(root, "system");
  assert.deepEqual(calls, [
    ["set", "data-theme", "light"], ["set", "data-theme", "dark"], ["remove", "data-theme"],
  ]);
});

test("themeColorFor maps choices to browser colors", () => {
  assert.equal(themeColorFor("light"), "#f3efe4");
  assert.equal(themeColorFor("dark"), "#111713");
  assert.equal(themeColorFor("system"), null);
});

const initSource = readFileSync(new URL("../public/theme-init.js", import.meta.url), "utf8");

function runInit(getItem) {
  const attributes = [];
  const context = {
    document: { documentElement: { setAttribute: (name, value) => attributes.push([name, value]) } },
    window: { localStorage: { getItem } },
  };
  vm.runInNewContext(initSource, context);
  return attributes;
}

test("theme-init.js sets data-theme from a stored manual choice", () => {
  assert.deepEqual(runInit(() => "dark"), [["data-theme", "dark"]]);
  assert.deepEqual(runInit(() => "light"), [["data-theme", "light"]]);
});

test("theme-init.js leaves the attribute alone for system, junk and blocked storage", () => {
  assert.deepEqual(runInit(() => "system"), []);
  assert.deepEqual(runInit(() => "bogus"), []);
  assert.deepEqual(runInit(() => null), []);
  assert.deepEqual(runInit(() => { throw new Error("blocked"); }), []);
});
