import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Runs the "Delete merged branches" step of cut-release.yml against a fake `gh`, with no network.
const workflow = readFileSync(new URL("../.github/workflows/cut-release.yml", import.meta.url), "utf8");

function extractStep() {
  const lines = workflow.split("\n");
  const start = lines.findIndex((l) => l.includes("name: Delete branches that main already contains"));
  assert.ok(start >= 0, "cleanup step not found");
  const run = lines.findIndex((l, i) => i > start && /^\s+run: \|\s*$/.test(l));
  assert.ok(run > start, "cleanup run block not found");
  const indent = lines[run].match(/^\s*/)[0].length + 2;
  const body = [];
  for (let i = run + 1; i < lines.length; i += 1) {
    if (lines[i].trim() !== "" && lines[i].match(/^\s*/)[0].length < indent) break;
    body.push(lines[i].slice(indent));
  }
  return body.join("\n");
}

const FAKE_GH = `#!/usr/bin/env bash
set -u
method=GET; path=""; shift
while [[ $# -gt 0 ]]; do
  case "$1" in
    -X) method=$2; shift 2 ;;
    --silent|--jq) [[ "$1" == --jq ]] && shift; shift ;;
    *) path=$1; shift ;;
  esac
done
echo "$method $path" >>"$FAKE_DIR/calls"
if [[ "$method" == DELETE ]]; then exit 0; fi
dec=$path
dec=\${dec//%3A/:}; dec=\${dec//%2F//}
case "$dec" in
  *"/git/ref/heads/"*) key="ref:\${dec##*/git/ref/heads/}" ;;
  *"pulls?state=open&head="*) key="head:\${dec##*head=*:}" ;;
  *"pulls?state=open&base="*) key="base:\${dec##*base=}" ;;
  *"/compare/main..."*) key="compare:\${dec##*...}" ;;
  *) key="other" ;;
esac
f="$FAKE_DIR/resp/\${key//\\//_}"
[[ -f "$f" ]] || { echo "gh: no scripted response for $key" >&2; exit 1; }
n=0; [[ -f "$f.n" ]] && n=$(<"$f.n")
echo $((n + 1)) >"$f.n"
total=$(wc -l <"$f")
line=$(sed -n "$((n + 1 > total ? total : n + 1))p" "$f")
status=\${line%%$'\\t'*}; body=\${line#*$'\\t'}
if [[ "$status" == 200 ]]; then printf '%s\\n' "$body"; exit 0; fi
if [[ "$status" == 404 ]]; then echo "gh: Not Found (HTTP 404)" >&2; exit 1; fi
echo "gh: HTTP $status" >&2
exit 1
`;

const SHA = "a".repeat(40);
const ok = (body) => `200\t${body}`;
const refOk = ok(JSON.stringify({ object: { sha: SHA } }));
const none = ok("[]");
const unavailable = "503\tService Unavailable";

// scenario: { [branch]: { ref: [...], head: [...], base: [...], compare: [...] } }
function run(scenario, { dry = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "cut-release-"));
  try {
    mkdirSync(join(dir, "resp"));
    mkdirSync(join(dir, "bin"));
    const gh = join(dir, "bin", "gh");
    writeFileSync(gh, FAKE_GH);
    chmodSync(gh, 0o755);
    for (const [branch, parts] of Object.entries(scenario)) {
      const put = (key, lines) => lines && writeFileSync(join(dir, "resp", key.replaceAll("/", "_")), lines.join("\n") + "\n");
      put(`ref:${branch}`, parts.ref ?? [refOk]);
      put(`head:${branch}`, parts.head);
      put(`base:${branch}`, parts.base);
      put(`compare:${SHA}`, parts.compare);
    }
    const script = join(dir, "step.sh");
    writeFileSync(script, extractStep());
    const summary = join(dir, "summary.md");
    writeFileSync(summary, "");
    const res = spawnSync("bash", [script], {
      encoding: "utf8",
      env: {
        PATH: `${join(dir, "bin")}:${process.env.PATH}`,
        FAKE_DIR: dir,
        GH_TOKEN: "x",
        GH_REPO: "o/r",
        OWNER: "o",
        DEFAULT_BRANCH: "main",
        BRANCHES: Object.keys(scenario).join(" "),
        DRY_RUN: dry ? "true" : "false",
        GITHUB_STEP_SUMMARY: summary,
        RETRY_SLEEP: "true",
      },
    });
    const calls = existsSync(join(dir, "calls")) ? readFileSync(join(dir, "calls"), "utf8") : "";
    return { code: res.status, out: res.stdout + res.stderr, summary: readFileSync(summary, "utf8"), calls };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const clean = { head: [none], base: [none], compare: [ok('{"ahead_by":0}')] };

test("the step takes inputs from env only", () => {
  assert.ok(!extractStep().includes("${{"));
});

test("a pulls API outage keeps the branch, reports it and still processes the rest", () => {
  const r = run({ "feature/a": { ...clean, head: [unavailable] }, "feature/b": clean });
  assert.equal(r.code, 1);
  assert.match(r.summary, /`feature\/a`: check failed, kept/);
  assert.match(r.summary, /`feature\/b`: would delete/);
  assert.doesNotMatch(r.out, /invalid character/);
});

test("a non-JSON 200 reply is treated as a failed check", () => {
  const r = run({ "feature/a": { ...clean, base: ["200\tService Unavailable"] } });
  assert.equal(r.code, 1);
  assert.match(r.summary, /check failed, kept/);
});

test("one 503 is retried and then succeeds", () => {
  const r = run({ "feature/a": { ...clean, head: [unavailable, none] } });
  assert.equal(r.code, 0);
  assert.match(r.summary, /`feature\/a`: would delete/);
});

test("a missing branch is skipped", () => {
  const r = run({ "feature/a": { ref: ["404\tNot Found"] } });
  assert.equal(r.code, 0);
  assert.match(r.summary, /`feature\/a`: not found, skipped/);
});

test("a failed ref lookup fails the job", () => {
  const r = run({ "feature/a": { ref: [unavailable] } });
  assert.equal(r.code, 1);
  assert.match(r.summary, /`feature\/a`: lookup failed/);
});

test("commits not on main keep the branch", () => {
  const r = run({ "feature/a": { ...clean, compare: [ok('{"ahead_by":2}')] } });
  assert.equal(r.code, 0);
  assert.match(r.summary, /`feature\/a`: kept, 2 commit\(s\) not on main/);
});

test("an open pull request keeps the branch", () => {
  const r = run({ "feature/a": { ...clean, head: [ok("[{}]")] } });
  assert.equal(r.code, 0);
  assert.match(r.summary, /`feature\/a`: kept, open pull request/);
});

test("long-lived branches are refused", () => {
  const r = run({ stage: clean });
  assert.equal(r.code, 1);
  assert.match(r.summary, /refused, long-lived branch/);
});

test("nothing is deleted on a dry run or after a failed check", () => {
  const dry = run({ "feature/a": clean });
  assert.doesNotMatch(dry.calls, /DELETE/);
  const failed = run({ "feature/a": { ...clean, compare: [unavailable] } }, { dry: false });
  assert.equal(failed.code, 1);
  assert.doesNotMatch(failed.calls, /DELETE/);
});

test("a clean branch is deleted when not a dry run, after a re-read", () => {
  const r = run({ "feature/a": clean }, { dry: false });
  assert.equal(r.code, 0);
  assert.match(r.summary, /`feature\/a`: deleted/);
  assert.equal((r.calls.match(/GET .*git\/ref\/heads\/feature\/a/g) ?? []).length, 2);
  assert.match(r.calls, /DELETE repos\/o\/r\/git\/refs\/heads\/feature\/a/);
});
