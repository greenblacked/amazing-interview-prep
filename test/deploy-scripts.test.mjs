import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";

// Runs scripts/verify-site.sh and scripts/deploy.sh against stubbed curl and wrangler.
// No network, no Cloudflare account and no real deployment.
const verifyScript = fileURLToPath(new URL("../scripts/verify-site.sh", import.meta.url));
const deployScript = fileURLToPath(new URL("../scripts/deploy.sh", import.meta.url));
const workflows = new URL("../.github/workflows/", import.meta.url);

const has = (command, args) => spawnSync(command, args, { stdio: "ignore" }).status === 0;
const hasBash = has("bash", ["--version"]);
const skipVerify = hasBash ? false : "bash is required";
const skipDeploy = hasBash && has("jq", ["--version"]) && has("git", ["--version"]) ? false : "bash, jq and git are required";

const SHA = "a".repeat(40);
const PREVIOUS_SHA = "c".repeat(40);
const OLD_VERSION = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const NEW_VERSION = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

function writeExecutable(path, lines) {
  writeFileSync(path, lines.join("\n") + "\n");
  chmodSync(path, 0o755);
}

function withTempDir(prefix, body) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  try {
    return body(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// A curl that serves one fake site from environment fixtures.
function verifyCurl(path) {
  writeExecutable(path, [
    "#!/usr/bin/env bash",
    "set -u",
    "head_file=''; body_file=''; write_out=''; url=''",
    "while [[ $# -gt 0 ]]; do",
    "  case \"$1\" in",
    "    -D) head_file=$2; shift 2 ;;",
    "    -o) body_file=$2; shift 2 ;;",
    "    -w) write_out=$2; shift 2 ;;",
    "    --max-time) shift 2 ;;",
    "    -*) shift ;;",
    "    *) url=$1; shift ;;",
    "  esac",
    "done",
    "case \"$url\" in",
    "  */revision.txt*) printf '%s' \"$FAKE_REV\" ;;",
    "  */app.mjs) [[ -n \"$write_out\" ]] && printf 'text/javascript; charset=utf-8' ;;",
    "  */styles.css) [[ -n \"$write_out\" ]] && printf 'text/css; charset=utf-8' ;;",
    "  *)",
    "    {",
    "      printf 'HTTP/2 200\\r\\ncontent-type: text/html\\r\\n'",
    "      if [[ \"${FAKE_NO_CSP:-}\" != 1 ]]; then printf 'content-security-policy: default-src self\\r\\n'; fi",
    "      printf '\\r\\n'",
    "    } >\"$head_file\"",
    "    printf '<title>Amazing Interview Prep \\u00b7 Practice Studio</title>\\n' >\"$body_file\" ;;",
    "esac",
    "exit 0",
  ]);
}

function runVerify(args, env) {
  return withTempDir("verify-site-", (dir) => {
    mkdirSync(join(dir, "bin"));
    verifyCurl(join(dir, "bin", "curl"));
    const res = spawnSync("bash", [verifyScript, ...args], {
      encoding: "utf8",
      input: "",
      timeout: 60000,
      env: {
        ...process.env,
        PATH: `${join(dir, "bin")}${delimiter}${process.env.PATH}`,
        VERIFY_ATTEMPTS: "1",
        VERIFY_INTERVAL: "1",
        FAKE_REV: SHA,
        FAKE_NO_CSP: "",
        ...env,
      },
    });
    return { code: res.status, out: res.stdout + res.stderr };
  });
}

test("verify-site passes when the revision, title, CSP and asset types are right", { skip: skipVerify }, () => {
  const r = runVerify(["https://example.test", SHA], {});
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Verified https:\/\/example\.test at a{40}/);
});

test("verify-site fails when the site serves another revision", { skip: skipVerify }, () => {
  const r = runVerify(["https://example.test", SHA], { FAKE_REV: PREVIOUS_SHA });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /revision\.txt does not match/);
});

test("verify-site fails when the Content-Security-Policy header is missing", { skip: skipVerify }, () => {
  const r = runVerify(["https://example.test", SHA], { FAKE_NO_CSP: "1" });
  assert.notEqual(r.code, 0);
  assert.match(r.out, /Content-Security-Policy header is missing/);
});

test("verify-site rejects a short revision and a zero attempt count with exit 2", { skip: skipVerify }, () => {
  assert.equal(runVerify(["https://example.test", "abc123"], {}).code, 2);
  assert.equal(runVerify(["https://example.test", SHA], { VERIFY_ATTEMPTS: "0" }).code, 2);
});

// A temporary checkout with the real deploy.sh, a stub verify-site.sh, wrangler and curl.
// The curl stub reports the active Worker version from the wrangler log: the old
// version until `wrangler deploy` ran, the new one after it, the old one again after a rollback.
function runProductionDeploy(env) {
  return withTempDir("deploy-rollback-", (dir) => {
    mkdirSync(join(dir, "scripts"));
    mkdirSync(join(dir, "public"));
    mkdirSync(join(dir, "node_modules", ".bin"), { recursive: true });
    mkdirSync(join(dir, "bin"));
    copyFileSync(deployScript, join(dir, "scripts", "deploy.sh"));
    writeFileSync(join(dir, "wrangler.json"), JSON.stringify({ name: "w" }));
    writeFileSync(join(dir, "public", "_headers"), "");
    const log = join(dir, "wrangler.log");

    writeExecutable(join(dir, "scripts", "verify-site.sh"), [
      "#!/usr/bin/env bash",
      "[[ \"$2\" == \"$FAKE_GOOD_REV\" ]]",
    ]);
    writeExecutable(join(dir, "node_modules", ".bin", "wrangler"), [
      "#!/usr/bin/env bash",
      "echo \"$*\" >>\"$WRANGLER_LOG\"",
      "if [[ \"${1:-}\" == deploy ]]; then",
      `  printf '{"type":"deploy","version_id":"${NEW_VERSION}"}\\n' >>"$WRANGLER_OUTPUT_FILE_PATH"`,
      "fi",
      "exit 0",
    ]);
    writeExecutable(join(dir, "bin", "curl"), [
      "#!/usr/bin/env bash",
      "cat >/dev/null",
      "url=''",
      "for arg in \"$@\"; do url=$arg; done",
      "case \"$url\" in",
      "  */deployments*)",
      "    if [[ \"${FAKE_DEPLOYMENTS_FAIL:-}\" == 1 ]]; then exit 22; fi",
      `    version=${OLD_VERSION}`,
      "    last=''",
      "    if [[ -f \"$WRANGLER_LOG\" ]]; then last=$(grep -E '^(deploy|rollback)' \"$WRANGLER_LOG\" | tail -n 1 || true); fi",
      `    if [[ "$last" == deploy* ]]; then version=${NEW_VERSION}; fi`,
      "    printf '{\"result\":{\"deployments\":[{\"versions\":[{\"percentage\":100,\"version_id\":\"%s\"}]}]}}' \"$version\" ;;",
      "  */revision.txt*) printf '%s' \"$FAKE_PREV_REV\" ;;",
      "  *) exit 22 ;;",
      "esac",
    ]);

    const git = (...args) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
    assert.equal(git("init", "-q").status, 0);
    assert.equal(git("commit", "-q", "--allow-empty", "-m", "x").status, 0);
    const head = git("rev-parse", "HEAD").stdout.trim();
    assert.match(head, /^[0-9a-f]{40}$/);

    const res = spawnSync("bash", ["scripts/deploy.sh", "production"], {
      cwd: dir,
      encoding: "utf8",
      input: "",
      timeout: 60000,
      env: {
        ...process.env,
        PATH: `${join(dir, "bin")}${delimiter}${process.env.PATH}`,
        CLOUDFLARE_API_TOKEN: "x",
        CLOUDFLARE_ACCOUNT_ID: "acc",
        FAKE_GOOD_REV: PREVIOUS_SHA,
        FAKE_PREV_REV: PREVIOUS_SHA,
        FAKE_DEPLOYMENTS_FAIL: "",
        WRANGLER_LOG: log,
        ...env,
      },
    });
    const calls = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean) : [];
    return { code: res.status, out: res.stdout + res.stderr, calls, head };
  });
}

test("a failed production verification rolls back to the previous version", { skip: skipDeploy }, () => {
  const r = runProductionDeploy({});
  assert.notEqual(r.code, 0, r.out);
  const deployAt = r.calls.indexOf("deploy");
  const rollbackAt = r.calls.findIndex((line) => line.startsWith(`rollback ${OLD_VERSION} --name w`));
  assert.ok(deployAt >= 0, `no deploy call in ${JSON.stringify(r.calls)}`);
  assert.ok(rollbackAt > deployAt, `no rollback after the deploy in ${JSON.stringify(r.calls)}`);
  assert.match(r.out, /production is back on aaaaaaaa/);
});

test("production is not deployed without a rollback target", { skip: skipDeploy }, () => {
  const r = runProductionDeploy({ FAKE_DEPLOYMENTS_FAIL: "1" });
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /refusing to deploy without a rollback target/);
  assert.ok(!r.calls.some((line) => line.startsWith("deploy")), `unexpected wrangler calls ${JSON.stringify(r.calls)}`);
});

test("the Deploy workflow has no schedule or bootstrap path", () => {
  const text = readFileSync(new URL("deploy.yml", workflows), "utf8");
  assert.ok(!/^\s*schedule:/m.test(text), "deploy.yml has a schedule");
  assert.ok(!/bootstrap/i.test(text), "deploy.yml mentions the bootstrap");
});

test("the environment workflow checks without credentials, then deploys", () => {
  const text = readFileSync(new URL("environment.yml", workflows), "utf8");
  const checkStart = text.indexOf("\n  check:\n");
  const deployStart = text.indexOf("\n  deploy:\n");
  assert.ok(checkStart >= 0 && deployStart > checkStart, "check and deploy jobs not found in order");
  const check = text.slice(checkStart, deployStart);
  const deploy = text.slice(deployStart);
  assert.ok(!/^\s*environment:/m.test(check), "the check job must not use an environment");
  assert.match(deploy, /^ {4}needs: check$/m);
  assert.match(deploy, /^ {4}environment: \$\{\{ inputs\.environment \}\}$/m);
});
