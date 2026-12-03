#!/usr/bin/env bash
#
# Keeps the GitHub repository settings in line with the versioned files in
# .github/settings/: the branch ruleset, the release tag ruleset, the three
# deployment environments (deployment rules, plus a check that each holds its
# Cloudflare secret and variable), and the code scanning default setup. It also
# notices leftover repository-level Cloudflare secrets.
#
# It needs a gh login with admin rights on the repository, and jq.
# It never writes secrets or variables; it only reports which ones are missing.
# It manages only the deployment branch policy of an environment; required
# reviewers, wait timers and the self-review setting are kept as they are.
set -Eeuo pipefail

SCRIPT_NAME=$(basename "$0")
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SETTINGS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)/.github/settings"

mode=''
repo=''
drift=0
TMP_DIR=''

# Shared jq helpers. project($w) keeps from the live document only what the
# desired document $w describes, so server-side fields (ids, timestamps, links)
# never count as drift. Arrays of typed objects are matched by .type; other
# object arrays are projected element by element. canon sorts every array.
# The $variables inside are jq variables, expanded by jq and not by the shell.
# shellcheck disable=SC2016
JQ_LIB='
def project($w):
  . as $have
  | if ($w | type) == "object" and ($have | type) == "object" then
      reduce ($w | keys_unsorted[]) as $k ({}; .[$k] = ($have[$k] | project($w[$k])))
    elif ($w | type) == "array" and ($have | type) == "array" and ($w | length) > 0 then
      if ($w[0] | type) == "object" and ($w[0] | has("type")) then
        ([$w[] | . as $x
          | ([$have[] | select(type == "object" and .type == $x.type)] | .[0])
          | project($x)]
         + [$have[] | select(type != "object"
             or (.type as $t | ([$w[] | .type] | any(. == $t)) | not))])
      else
        $have | map(project($w[0]))
      end
    else
      $have
    end;
def ksort:
  if type == "object" then . as $o | reduce (keys[]) as $k ({}; .[$k] = $o[$k]) else . end;
def canon:
  walk(if type == "object" then ksort elif type == "array" then sort_by(tojson) else . end);
'

log() { printf '%s\n' "$*"; }
err() { printf 'error: %s\n' "$*" >&2; }
warn() { printf 'warning: %s\n' "$*" >&2; }
ok() { log "ok: $*"; }
mark_drift() { drift=1; log "drift: $*"; }

usage() {
  cat <<USAGE
Usage: $SCRIPT_NAME --check|--apply [--repo OWNER/NAME]

Compares (--check) or enforces (--apply) the GitHub repository settings kept in
.github/settings/. Exactly one of --check and --apply is required.

Options:
  --check          Report drift between the files and the repository.
  --apply          Create or update environments, rulesets and code scanning
                   setup, then run the full check.
  --repo OWNER/NAME
                   Repository to use. Default: the repository of the current
                   directory (gh repo view).
  -h, --help       Show this help.

Needs gh (logged in with admin rights on the repository) and jq.
Secrets and variables are never written; missing ones are reported.

Exit codes:
  0  in sync
  1  drift, or a missing environment secret or variable
  2  usage error
USAGE
}

usage_error() {
  err "$*"
  usage >&2
  exit 2
}

# shellcheck disable=SC2329 # invoked by trap
cleanup() {
  if [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]]; then
    rm -rf "$TMP_DIR"
  fi
}

# shellcheck disable=SC2329 # invoked by trap
on_error() {
  err "unexpected failure at line $1"
}

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --check | --apply)
        [[ -z "$mode" ]] || usage_error "use only one of --check and --apply"
        mode=${1#--}
        shift ;;
      --repo)
        [[ $# -ge 2 ]] || usage_error "--repo needs OWNER/NAME"
        repo=$2
        shift 2 ;;
      -h | --help)
        usage
        exit 0 ;;
      *)
        usage_error "unknown argument: $1" ;;
    esac
  done
  [[ -n "$mode" ]] || usage_error "choose --check or --apply"
}

require_tools() {
  local tool
  for tool in gh jq; do
    command -v "$tool" >/dev/null 2>&1 || { err "$tool is required but not installed"; exit 2; }
  done
  gh auth status >/dev/null 2>&1 || { err "gh is not logged in; run: gh auth login"; exit 2; }
}

resolve_repo() {
  if [[ -z "$repo" ]]; then
    repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner 2>/dev/null) ||
      { err "cannot detect the repository; pass --repo OWNER/NAME"; exit 2; }
  fi
  [[ "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] ||
    { err "repository must look like OWNER/NAME, not $repo"; exit 2; }
}

require_settings_files() {
  local f
  for f in ruleset-branches.json ruleset-release-tags.json environments.json code-scanning.json; do
    [[ -r "$SETTINGS_DIR/$f" ]] || { err "missing settings file: $SETTINGS_DIR/$f"; exit 2; }
    jq -e . "$SETTINGS_DIR/$f" >/dev/null 2>&1 || { err "invalid JSON: $SETTINGS_DIR/$f"; exit 2; }
  done
}

# ---------------------------------------------------------------- rulesets

ruleset_id() {
  local name=$1
  gh api "repos/$repo/rulesets?includes_parents=false&per_page=100" --paginate </dev/null |
    jq -r --arg n "$name" '.[] | select(.name == $n) | .id' |
    sed -n '1p'
}

check_ruleset() {
  local file=$1 name id live want_c live_c
  name=$(jq -r .name "$file")
  if ! id=$(ruleset_id "$name"); then
    mark_drift "cannot list rulesets, so '$name' was not checked"
    return 0
  fi
  if [[ -z "$id" ]]; then
    mark_drift "ruleset '$name' is missing"
    return 0
  fi
  if ! live=$(gh api "repos/$repo/rulesets/$id" </dev/null); then
    mark_drift "cannot read ruleset '$name' (id $id)"
    return 0
  fi
  want_c="$TMP_DIR/ruleset-desired.json"
  live_c="$TMP_DIR/ruleset-live.json"
  jq -S "$JQ_LIB canon" "$file" >"$want_c"
  printf '%s' "$live" | jq -S --slurpfile w "$file" "$JQ_LIB project(\$w[0]) | canon" >"$live_c"
  if cmp -s "$want_c" "$live_c"; then
    ok "ruleset '$name' matches"
  else
    mark_drift "ruleset '$name' differs from $file"
    diff -u --label desired --label live "$want_c" "$live_c" || true
  fi
}

apply_ruleset() {
  local file=$1 name id
  name=$(jq -r .name "$file")
  id=$(ruleset_id "$name")
  if [[ -n "$id" ]]; then
    log "apply: updating ruleset '$name' (id $id)"
    gh api -X PUT "repos/$repo/rulesets/$id" --input "$file" </dev/null >/dev/null
  else
    log "apply: creating ruleset '$name'"
    gh api -X POST "repos/$repo/rulesets" --input "$file" </dev/null >/dev/null
  fi
}

# ------------------------------------------------------------ environments

env_names() {
  jq -r '.environments[].name' "$SETTINGS_DIR/environments.json"
}

env_json() {
  jq -c --arg n "$1" '.environments[] | select(.name == $n)' "$SETTINGS_DIR/environments.json"
}

live_policies() {
  gh api "repos/$repo/environments/$1/deployment-branch-policies?per_page=100" </dev/null |
    jq -c '[.branch_policies[] | {name, type: (.type // "branch")}] | sort_by(tojson)'
}

check_environment() {
  local name=$1 desired live want have item
  desired=$(env_json "$name")
  if ! live=$(gh api "repos/$repo/environments/$name" </dev/null 2>/dev/null); then
    mark_drift "environment '$name' is missing"
    return 0
  fi

  want=$(jq -S -c '.deployment_branch_policy' <<<"$desired")
  have=$(jq -S -c '.deployment_branch_policy' <<<"$live")
  if [[ "$want" == "$have" ]]; then
    ok "environment '$name' deployment rule matches"
  else
    mark_drift "environment '$name' deployment rule is $have, want $want"
  fi

  want=$(jq -c '[.policies[] | {name, type}] | sort_by(tojson)' <<<"$desired")
  if ! have=$(live_policies "$name"); then
    mark_drift "cannot read deployment policies of environment '$name'"
  elif [[ "$want" == "$have" ]]; then
    ok "environment '$name' deployment policies match"
  else
    mark_drift "environment '$name' deployment policies are $have, want $want"
  fi

  have=$(gh api "repos/$repo/environments/$name/secrets?per_page=100" --jq '.secrets[].name' </dev/null) ||
    have=''
  while IFS= read -r item; do
    [[ -n "$item" ]] || continue
    if printf '%s\n' "$have" | grep -Fxq -- "$item"; then
      ok "environment '$name' has secret $item"
    else
      mark_drift "environment '$name' has no secret $item"
      log "  fix: gh secret set $item --env $name --repo $repo"
    fi
  done < <(jq -r '.secrets[]' <<<"$desired")

  have=$(gh api "repos/$repo/environments/$name/variables?per_page=100" --jq '.variables[].name' </dev/null) ||
    have=''
  while IFS= read -r item; do
    [[ -n "$item" ]] || continue
    if printf '%s\n' "$have" | grep -Fxq -- "$item"; then
      ok "environment '$name' has variable $item"
    else
      mark_drift "environment '$name' has no variable $item"
      log "  fix: gh variable set $item --env $name --body <value> --repo $repo"
    fi
  done < <(jq -r '.variables[]' <<<"$desired")
}

# Body for PUT environments/<name>: the desired deployment_branch_policy plus the
# reviewers, wait timer and self-review setting of the live environment, because
# the endpoint replaces the whole protection configuration.
environment_put_body() {
  local live=$1 policy=$2
  jq -c --argjson policy "$policy" '{
    wait_timer: ([.protection_rules[]? | select(.type == "wait_timer") | .wait_timer] | first // 0),
    prevent_self_review: ([.protection_rules[]? | select(.type == "required_reviewers") | .prevent_self_review] | first // false),
    reviewers: [.protection_rules[]? | select(.type == "required_reviewers") | .reviewers[]? | {type, id: .reviewer.id}],
    deployment_branch_policy: $policy
  }' <<<"$live"
}

apply_environment() {
  local name=$1 desired live line pname ptype pid policy want have
  desired=$(env_json "$name")

  # Read the live environment first. A 404 means it does not exist yet; any
  # other failure aborts, so a transient error never resets reviewers.
  if live=$(gh api "repos/$repo/environments/$name" 2>"$TMP_DIR/env-error" </dev/null); then
    :
  elif grep -q 'HTTP 404' "$TMP_DIR/env-error"; then
    live='{}'
  else
    err "cannot read environment '$name': $(head -n 1 "$TMP_DIR/env-error")"
    exit 1
  fi

  policy=$(jq -c '.deployment_branch_policy' <<<"$desired")
  want=$(jq -S -c . <<<"$policy")
  have=$(jq -S -c '.deployment_branch_policy' <<<"$live")
  if [[ "$want" == "$have" ]]; then
    log "apply: environment '$name' deployment rule already matches"
  else
    log "apply: configuring environment '$name'"
    environment_put_body "$live" "$policy" |
      gh api -X PUT "repos/$repo/environments/$name" --input - >/dev/null
  fi

  live=$(gh api "repos/$repo/environments/$name/deployment-branch-policies?per_page=100" </dev/null |
    jq -c '[.branch_policies[] | {id, name, type: (.type // "branch")}]')

  # Add every wanted policy that is not there yet.
  while IFS= read -r line; do
    [[ -n "$line" ]] || continue
    pname=$(jq -r .name <<<"$line")
    ptype=$(jq -r .type <<<"$line")
    if jq -e --arg n "$pname" --arg t "$ptype" 'any(.[]; .name == $n and .type == $t)' <<<"$live" >/dev/null; then
      continue
    fi
    log "apply: environment '$name': adding $ptype policy '$pname'"
    jq -nc --arg n "$pname" --arg t "$ptype" '{name: $n, type: $t}' |
      gh api -X POST "repos/$repo/environments/$name/deployment-branch-policies" --input - >/dev/null
  done < <(jq -c '.policies[]' <<<"$desired")

  # Remove every policy that is not wanted.
  while IFS= read -r line; do
    [[ -n "$line" ]] || continue
    pname=$(jq -r .name <<<"$line")
    ptype=$(jq -r .type <<<"$line")
    pid=$(jq -r .id <<<"$line")
    if jq -e --arg n "$pname" --arg t "$ptype" 'any(.policies[]; .name == $n and .type == $t)' <<<"$desired" >/dev/null; then
      continue
    fi
    log "apply: environment '$name': removing $ptype policy '$pname'"
    gh api -X DELETE "repos/$repo/environments/$name/deployment-branch-policies/$pid" </dev/null >/dev/null
  done < <(jq -c '.[]' <<<"$live")
}

# ----------------------------------------------------------- code scanning

check_code_scanning() {
  local file="$SETTINGS_DIR/code-scanning.json" want state
  want=$(jq -r .default_setup_state "$file")
  if ! state=$(gh api "repos/$repo/code-scanning/default-setup" --jq .state </dev/null 2>/dev/null); then
    warn "cannot read the code scanning default setup; check it by hand"
    return 0
  fi
  if [[ "$state" == "$want" ]]; then
    ok "code scanning default setup is $state"
  else
    mark_drift "code scanning default setup is $state, want $want"
  fi
}

apply_code_scanning() {
  local want state attempt
  want=$(jq -r .default_setup_state "$SETTINGS_DIR/code-scanning.json")
  if ! state=$(gh api "repos/$repo/code-scanning/default-setup" --jq .state </dev/null 2>/dev/null); then
    warn "cannot read the code scanning default setup; not changing it"
    return 0
  fi
  if [[ "$state" == "$want" ]]; then
    log "apply: code scanning default setup is already $want"
    return 0
  fi
  log "apply: setting code scanning default setup to $want"
  if ! gh api -X PATCH "repos/$repo/code-scanning/default-setup" -f state="$want" </dev/null >/dev/null 2>&1; then
    warn "cannot change the code scanning default setup; change it by hand"
    return 0
  fi
  # The change can be applied asynchronously: wait a little for it to show.
  for ((attempt = 1; attempt <= 6; attempt++)); do
    state=$(gh api "repos/$repo/code-scanning/default-setup" --jq .state </dev/null 2>/dev/null) || state=''
    [[ "$state" == "$want" ]] && return 0
    sleep 5
  done
  warn "code scanning default setup is still not $want; run --check again in a minute"
}

# ------------------------------------------------- leftover repository secrets

notice_repository_secrets() {
  local present item
  if ! present=$(gh api "repos/$repo/actions/secrets?per_page=100" --jq '.secrets[].name' </dev/null 2>/dev/null); then
    warn "cannot list repository secrets; check them by hand"
    return 0
  fi
  while IFS= read -r item; do
    [[ -n "$item" ]] || continue
    if printf '%s\n' "$present" | grep -Fxq -- "$item"; then
      log "notice: repository secret $item still exists; delete it after every environment has deployed with its own secret"
    fi
  done < <(jq -r '.absent_repository_secrets[]' "$SETTINGS_DIR/environments.json")
}

# -------------------------------------------------------------------- flow

apply_all() {
  local name
  while IFS= read -r name; do
    [[ -n "$name" ]] || continue
    apply_environment "$name"
  done < <(env_names)
  apply_ruleset "$SETTINGS_DIR/ruleset-branches.json"
  apply_ruleset "$SETTINGS_DIR/ruleset-release-tags.json"
  apply_code_scanning
}

check_all() {
  local name
  while IFS= read -r name; do
    [[ -n "$name" ]] || continue
    check_environment "$name"
  done < <(env_names)
  check_ruleset "$SETTINGS_DIR/ruleset-branches.json"
  check_ruleset "$SETTINGS_DIR/ruleset-release-tags.json"
  check_code_scanning
  notice_repository_secrets
}

main() {
  trap cleanup EXIT
  trap 'on_error "$LINENO"' ERR
  parse_args "$@"
  require_tools
  resolve_repo
  require_settings_files
  TMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/repo-settings.XXXXXX")
  log "repository: $repo (mode: $mode)"

  if [[ "$mode" == apply ]]; then
    apply_all
  fi
  check_all

  if [[ "$drift" -eq 0 ]]; then
    log "result: in sync"
  else
    log "result: drift or missing secrets/variables found"
  fi
  exit "$drift"
}

main "$@"
