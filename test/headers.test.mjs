import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const headersText = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
const deployText = readFileSync(new URL("../scripts/deploy.sh", import.meta.url), "utf8");
const ROBOTS_LINE = "  X-Robots-Tag: noindex, nofollow";

function parseHeaders(text) {
  const rules = [];
  let current = null;
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    if (!/^\s/.test(line)) {
      current = { path: line.trim(), headers: [] };
      rules.push(current);
      continue;
    }
    assert.ok(current, "header line before any rule");
    const trimmed = line.trim();
    const at = trimmed.indexOf(": ");
    assert.ok(at > 0, `malformed header line: ${line}`);
    current.headers.push([trimmed.slice(0, at), trimmed.slice(at + 2)]);
  }
  return rules;
}

function headerMap(rule) {
  return new Map(rule.headers.map(([name, value]) => [name.toLowerCase(), value]));
}

const rules = parseHeaders(headersText);
const allRule = rules.find((rule) => rule.path === "/*");
assert.ok(allRule, "missing /* rule");
const all = headerMap(allRule);

test("/* rule has each header once and the required security headers", () => {
  const names = allRule.headers.map(([name]) => name.toLowerCase());
  assert.equal(new Set(names).size, names.length);
  assert.equal(all.get("x-content-type-options"), "nosniff");
  assert.ok(all.has("referrer-policy"));
  assert.ok(all.has("permissions-policy"));
  assert.ok(all.has("strict-transport-security"));
  assert.equal(all.get("cross-origin-opener-policy"), "same-origin");
  assert.ok(all.has("content-security-policy"));
});

test("CSP locks down objects, framing, base, forms, scripts and styles", () => {
  const csp = all.get("content-security-policy");
  const directives = new Map();
  for (const part of csp.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const space = trimmed.indexOf(" ");
    const name = space === -1 ? trimmed : trimmed.slice(0, space);
    const value = space === -1 ? "" : trimmed.slice(space + 1).trim();
    directives.set(name, value);
  }
  assert.equal(directives.get("object-src"), "'none'");
  assert.equal(directives.get("frame-ancestors"), "'none'");
  assert.equal(directives.get("base-uri"), "'none'");
  assert.equal(directives.get("form-action"), "'none'");
  assert.equal(directives.get("script-src"), "'self'");
  assert.equal(directives.get("style-src"), "'self'");
  assert.ok(!csp.includes("unsafe-"));
});

test("HSTS is at least one year with no includeSubDomains or preload", () => {
  const hsts = all.get("strict-transport-security");
  const match = /^max-age=(\d+)$/.exec(hsts);
  assert.ok(match, `unexpected HSTS value: ${hsts}`);
  assert.ok(Number(match[1]) >= 31536000);
  assert.ok(!/includesubdomains/i.test(hsts));
  assert.ok(!/preload/i.test(hsts));
});

test("/revision.txt is never cached", () => {
  const rule = rules.find((r) => r.path === "/revision.txt");
  assert.ok(rule, "missing /revision.txt rule");
  assert.equal(headerMap(rule).get("cache-control"), "no-store");
});

test("the tracked file keeps production indexable", () => {
  assert.ok(!/x-robots-tag/i.test(headersText));
});

test("deploy.sh guards the noindex append so it is idempotent", () => {
  const lines = deployText.split("\n");
  const printfIndex = lines.findIndex((line) => line.includes("printf") && line.includes("X-Robots-Tag"));
  assert.ok(printfIndex > 0, "noindex printf line not found");
  const before = lines.slice(0, printfIndex).join("\n");
  assert.match(before, /grep -qx '  X-Robots-Tag: noindex, nofollow' public\/_headers/);

  const append = (text) => {
    if (text.split("\n").includes(ROBOTS_LINE)) return text;
    return `${text}\n/*\n${ROBOTS_LINE}\n`;
  };
  const twice = append(append(headersText));
  const parsed = parseHeaders(twice);
  const robots = parsed.flatMap((rule) => rule.headers).filter(([name]) => name.toLowerCase() === "x-robots-tag");
  assert.equal(robots.length, 1);
  const firstAll = parsed.find((rule) => rule.path === "/*");
  assert.deepEqual(firstAll, allRule);
});
