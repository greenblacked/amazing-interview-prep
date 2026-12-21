#!/usr/bin/env bash
#
# Keeps the GitHub repository settings in line with the versioned files in
# .github/settings/: the branch ruleset, the release tag ruleset, the four
# deployment environments (deployment rules and, where the file lists them,
# required reviewers, plus a check that each holds its secrets and variables),
# the code scanning default setup and the dependency graph. It also reports
# repository-level secrets that environments now replace, and can remove the
# removable ones once every environment holds its own.
#
# --check never writes. --apply first prints what differs (the planned changes,
# with a diff for each ruleset), then writes, then runs the full check again.
# Every ruleset is replaced as a whole (PUT), so the file is the single truth.
#
# It needs a gh login with admin rights on the repository, and jq.
# It never writes secrets or variables and never prints their values or the
# token; it only reads names and reports which ones are missing.
# Of an environment it manages the deployment branch policy and, only when the
# environment file lists them, the required reviewers and the self-review
# setting. Wait timers, and reviewers of an environment whose file entry does
# not list any, are kept as they are.
set -Eeuo pipefail

SCRIPT_NAME=$(basename "$0")
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SETTINGS_DIR="$(cd "$SCRIPT_DIR/.." && pwd)/.github/settings"

mode=''
repo=''
drift=0
missing=0
require_secrets=0
remove_secrets=0
drift_label=drift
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

# log prints a line and keeps a copy for the job summary once TMP_DIR exists.
log() {
  printf '%s\n' "$*"
  [[ -z "$TMP_DIR" ]] || printf '%s\n' "$*" >>"$TMP_DIR/run.log"
}
err() { printf 'error: %s\n' "$*" >&2; }
warn() { printf 'warning: %s\n' "$*" >&2; }
ok() { log "ok: $*"; }
mark_drift() { drift=1; log "$drift_label: $*"; }

usage() {
  cat <<USAGE
Usage: $SCRIPT_NAME --check|--apply [--repo OWNER/NAME] [--require-secrets]
       $SCRIPT_NAME --apply [--repo OWNER/NAME] --remove-repository-secrets

Compares (--check) or enforces (--apply) the GitHub repository settings kept in
.github/settings/. Exactly one of --check and --apply is required.

Options:
  --check          Report drift between the files and the repository.
  --apply          Print what would change, then create or update
                   environments, rulesets, the code scanning setup and the
                   dependency graph, then run the full check again.
  --repo OWNER/NAME
                   Repository to use. Default: the repository of the current
                   directory (gh repo view).
  --require-secrets
                   Exit 1 when an environment secret or variable is missing.
                   Without it, missing ones are only listed as action needed.
  --remove-repository-secrets
                   With --apply only: delete the repository-level secrets listed
                   as removable. Refused, before anything is written, unless
                   every environment that lists the secret holds its own copy.
  -h, --help       Show this help.

Needs gh (logged in with admin rights on the repository) and jq.
Secrets and variables are never written or printed; missing ones are listed.

Exit codes:
  0  in sync
  1  drift, or a missing secret or variable with --require-secrets
  2  usage error
USAGE
}

usage_error() {
  err "$*"
  usage >&2
  exit 2
}

# shellcheck disable=SC2317,SC2329 # invoked by trap
cleanup() {
  if [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]]; then
    rm -rf "$TMP_DIR"
  fi
}

# shellcheck disable=SC2317,SC2329 # invoked by trap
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
      --require-secrets)
        require_secrets=1
        shift ;;
      --remove-repository-secrets)
        remove_secrets=1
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
  if [[ "$remove_secrets" -eq 1 && "$mode" != apply ]]; then
    usage_error "--remove-repository-secrets works only with --apply"
  fi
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
  want_c="$TMP_DIR/ruleset-desired.json"
  live_c="$TMP_DIR/ruleset-live.json"
  jq -S "$JQ_LIB canon" "$file" >"$want_c"
  if [[ -z "$id" ]]; then
    mark_drift "ruleset '$name' is missing"
    diff -u --label desired --label live "$want_c" /dev/null || true
    return 0
  fi
  if ! live=$(gh api "repos/$repo/rulesets/$id" </dev/null); then
    mark_drift "cannot read ruleset '$name' (id $id)"
    return 0
  fi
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

# Prints the desired reviewers of an environment as [{type, id}], resolving each
# login to its numeric id. Prints null when the file lists no reviewers for it.
# Only user reviewers are supported. Returns 1 when a login cannot be resolved.
desired_reviewers() {
  local desired=$1 line login id out='[]'
  if ! jq -e 'has("reviewers")' <<<"$desired" >/dev/null; then
    printf 'null\n'
    return 0
  fi
  while IFS= read -r line; do
    [[ -n "$line" ]] || continue
    [[ "$(jq -r .type <<<"$line")" == User ]] || { err "only User reviewers are supported"; return 1; }
    login=$(jq -r .login <<<"$line")
    [[ "$login" =~ ^[A-Za-z0-9-]+$ ]] || { err "invalid reviewer login: $login"; return 1; }
    id=$(gh api "users/$login" --jq .id </dev/null 2>/dev/null) || { err "cannot resolve reviewer $login"; return 1; }
    out=$(jq -c --argjson id "$id" '. + [{type: "User", id: $id}]' <<<"$out")
  done < <(jq -c '.reviewers[]' <<<"$desired")
  jq -c 'sort_by(tojson)' <<<"$out"
}

live_reviewers() {
  jq -c '[.protection_rules[]? | select(.type == "required_reviewers") | .reviewers[]? | {type, id: .reviewer.id}] | sort_by(tojson)' <<<"$1"
}

live_prevent_self_review() {
  jq -c '[.protection_rules[]? | select(.type == "required_reviewers") | .prevent_self_review] | first // false' <<<"$1"
}

check_environment_reviewers() {
  local name=$1 desired=$2 live=$3 want have psr_want psr_have
  if ! want=$(desired_reviewers "$desired"); then
    mark_drift "cannot resolve the reviewers of environment '$name'"
    return 0
  fi
  if [[ "$want" != null ]]; then
    have=$(live_reviewers "$live")
    if [[ "$want" == "$have" ]]; then
      ok "environment '$name' required reviewers match"
    else
      mark_drift "environment '$name' required reviewers are $have, want $want"
    fi
  fi
  if jq -e 'has("prevent_self_review")' <<<"$desired" >/dev/null; then
    psr_want=$(jq -c .prevent_self_review <<<"$desired")
    psr_have=$(live_prevent_self_review "$live")
    if [[ "$psr_want" == "$psr_have" ]]; then
      ok "environment '$name' prevent_self_review matches"
    else
      mark_drift "environment '$name' prevent_self_review is $psr_have, want $psr_want"
    fi
  fi
}

check_environment() {
  local name=$1 desired live want have item
  local err_file="$TMP_DIR/env-check-error"
  desired=$(env_json "$name")
  # Only a 404 means the environment is missing; any other failure (for
  # example a token without the right scope) is reported as unreadable.
  if live=$(gh api "repos/$repo/environments/$name" 2>"$err_file" </dev/null); then
    :
  elif grep -q 'HTTP 404' "$err_file"; then
    mark_drift "environment '$name' is missing"
    return 0
  else
    mark_drift "cannot read environment '$name': $(head -n 1 "$err_file")"
    return 0
  fi

  want=$(jq -S -c '.deployment_branch_policy' <<<"$desired")
  have=$(jq -S -c '.deployment_branch_policy' <<<"$live")
  if [[ "$want" == "$have" ]]; then
    ok "environment '$name' deployment rule matches"
  else
    mark_drift "environment '$name' deployment rule is $have, want $want"
  fi

  check_environment_reviewers "$name" "$desired" "$live"

  want=$(jq -c '[.policies[] | {name, type}] | sort_by(tojson)' <<<"$desired")
  if ! have=$(live_policies "$name"); then
    mark_drift "cannot read deployment policies of environment '$name'"
  elif [[ "$want" == "$have" ]]; then
    ok "environment '$name' deployment policies match"
  else
    mark_drift "environment '$name' deployment policies are $have, want $want"
  fi

  if have=$(gh api "repos/$repo/environments/$name/secrets?per_page=100" --jq '.secrets[].name' 2>"$err_file" </dev/null); then
    while IFS= read -r item; do
      [[ -n "$item" ]] || continue
      if printf '%s\n' "$have" | grep -Fxq -- "$item"; then
        ok "environment '$name' has secret $item"
      else
        missing=1
        log "action needed: add the secret $item to the $name environment"
      fi
    done < <(jq -r '.secrets[]' <<<"$desired")
  else
    mark_drift "cannot read secrets of environment '$name': $(head -n 1 "$err_file")"
  fi

  if have=$(gh api "repos/$repo/environments/$name/variables?per_page=100" --jq '.variables[].name' 2>"$err_file" </dev/null); then
    while IFS= read -r item; do
      [[ -n "$item" ]] || continue
      if printf '%s\n' "$have" | grep -Fxq -- "$item"; then
        ok "environment '$name' has variable $item"
      else
        missing=1
        log "action needed: add the variable $item to the $name environment"
      fi
    done < <(jq -r '.variables[]' <<<"$desired")
  else
    mark_drift "cannot read variables of environment '$name': $(head -n 1 "$err_file")"
  fi
}

# Body for PUT environments/<name>: the desired deployment_branch_policy plus
# the reviewers, wait timer and self-review setting, because the endpoint
# replaces the whole protection configuration. Reviewers and the self-review
# setting come from the file when it lists them ($3 and $4 are JSON, or null),
# otherwise from the live environment, so a transient gap never clears them.
environment_put_body() {
  local live=$1 policy=$2 reviewers=$3 self_review=$4
  jq -c --argjson policy "$policy" --argjson revs "$reviewers" --argjson psr "$self_review" '{
    wait_timer: ([.protection_rules[]? | select(.type == "wait_timer") | .wait_timer] | first // 0),
    prevent_self_review: (if $psr == null then
      ([.protection_rules[]? | select(.type == "required_reviewers") | .prevent_self_review] | first // false)
      else $psr end),
    reviewers: (if $revs == null then
      [.protection_rules[]? | select(.type == "required_reviewers") | .reviewers[]? | {type, id: .reviewer.id}]
      else $revs end),
    deployment_branch_policy: $policy
  }' <<<"$live"
}

apply_environment() {
  local name=$1 desired live line pname ptype pid policy want have
  local reviewers self_review need_put=0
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
  [[ "$want" == "$have" ]] || need_put=1

  reviewers=$(desired_reviewers "$desired") || exit 1
  if [[ "$reviewers" != null && "$reviewers" != "$(live_reviewers "$live")" ]]; then
    need_put=1
  fi
  self_review=null
  if jq -e 'has("prevent_self_review")' <<<"$desired" >/dev/null; then
    self_review=$(jq -c .prevent_self_review <<<"$desired")
    [[ "$self_review" == "$(live_prevent_self_review "$live")" ]] || need_put=1
  fi

  if [[ "$need_put" -eq 0 ]]; then
    log "apply: environment '$name' protection already matches"
  else
    log "apply: configuring environment '$name'"
    environment_put_body "$live" "$policy" "$reviewers" "$self_review" |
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

# -------------------------------------------------------- dependency graph

# Dependency review reads dependency-graph/compare, which answers an error while
# the dependency graph is off. The sbom endpoint answers 404 in that state, so it
# is the probe. Prints on, off or unknown. Whether any other 404 cause exists is
# not confirmed in GitHub's documentation, so a 404 is reported as "off".
dependency_graph_state() {
  local errf="$TMP_DIR/dependency-graph-error"
  if gh api "repos/$repo/dependency-graph/sbom" </dev/null >/dev/null 2>"$errf"; then
    printf 'on\n'
  elif grep -q 'HTTP 404' "$errf"; then
    printf 'off\n'
  else
    printf 'unknown\n'
  fi
}

check_dependency_graph() {
  local want state
  want=$(jq -r '.dependency_graph // "unmanaged"' "$SETTINGS_DIR/code-scanning.json")
  [[ "$want" == enabled ]] || return 0
  state=$(dependency_graph_state)
  case "$state" in
    on) ok "dependency graph is on" ;;
    off) log "action needed: the dependency graph is off (the sbom endpoint answers 404); turn it on in the repository security settings. Reported only, it is not drift until dependency review returns" ;;
    *) warn "cannot read the dependency graph state; check it by hand" ;;
  esac
}

# GitHub's REST documentation was not confirmed to offer a call that switches the
# dependency graph on. This enables Dependabot alerts (PUT vulnerability-alerts,
# which needs the graph) and then re-reads the sbom probe; whether that turns the
# graph on is unconfirmed, so a graph that stays off is reported, not assumed.
apply_dependency_graph() {
  local want state attempt
  want=$(jq -r '.dependency_graph // "unmanaged"' "$SETTINGS_DIR/code-scanning.json")
  [[ "$want" == enabled ]] || return 0
  state=$(dependency_graph_state)
  if [[ "$state" == on ]]; then
    log "apply: dependency graph is already on"
    return 0
  fi
  log "apply: enabling Dependabot alerts so the dependency graph is on"
  if ! gh api -X PUT "repos/$repo/vulnerability-alerts" </dev/null >/dev/null 2>&1; then
    warn "cannot enable Dependabot alerts; turn the dependency graph on in the repository security settings"
    return 0
  fi
  for ((attempt = 1; attempt <= 6; attempt++)); do
    [[ "$(dependency_graph_state)" == on ]] && return 0
    sleep 5
  done
  warn "the dependency graph is still off; turn it on in the repository security settings"
}

# ------------------------------------------------------ repository secrets

# Prints the names of the repository-level secrets. Returns 1 when the list
# cannot be read.
repository_secret_names() {
  gh api "repos/$repo/actions/secrets?per_page=100" --paginate --jq '.secrets[].name' </dev/null 2>/dev/null
}

notice_repository_secrets() {
  local present item
  if ! present=$(repository_secret_names); then
    warn "cannot list repository secrets; check them by hand"
    return 0
  fi
  while IFS= read -r item; do
    [[ -n "$item" ]] || continue
    if printf '%s\n' "$present" | grep -Fxq -- "$item"; then
      log "notice: the repository secret $item can be removed once every environment has its own"
    fi
  done < <(jq -r '.removable_repository_secrets[]' "$SETTINGS_DIR/environments.json")
  while IFS= read -r item; do
    [[ -n "$item" ]] || continue
    if printf '%s\n' "$present" | grep -Fxq -- "$item"; then
      log "notice: $item is still a repository secret and can be set as an environment or repository variable instead"
    fi
  done < <(jq -r '.reported_repository_secrets[]' "$SETTINGS_DIR/environments.json")
}

# True when environment $2 holds a secret named $1.
environment_has_secret() {
  local secret=$1 env_name=$2 have
  have=$(gh api "repos/$repo/environments/$env_name/secrets?per_page=100" --paginate --jq '.secrets[].name' </dev/null 2>/dev/null) ||
    return 1
  printf '%s\n' "$have" | grep -Fxq -- "$secret"
}

# Returns 0 when every environment that lists secret $1 in environments.json
# holds its own copy. Prints the environments that do not, and returns 1.
secret_in_every_environment() {
  local item=$1 env_name failed=0
  while IFS= read -r env_name; do
    [[ -n "$env_name" ]] || continue
    if ! environment_has_secret "$item" "$env_name"; then
      err "environment '$env_name' does not hold $item (or its secrets cannot be read)"
      failed=1
    fi
  done < <(jq -r --arg s "$item" '.environments[] | select(.secrets | index($s)) | .name' "$SETTINGS_DIR/environments.json")
  return "$failed"
}

# Runs before anything is written. Refuses the whole run when a removable
# repository secret exists but an environment that lists it does not hold its own
# copy, or when the repository secrets cannot be listed.
preflight_secret_removal() {
  local present item
  present=$(repository_secret_names) ||
    { err "cannot list repository secrets; refusing --remove-repository-secrets"; exit 1; }
  while IFS= read -r item; do
    [[ -n "$item" ]] || continue
    printf '%s\n' "$present" | grep -Fxq -- "$item" || continue
    secret_in_every_environment "$item" ||
      { err "refusing to remove repository secret $item: add it to every environment above first"; exit 1; }
  done < <(jq -r '.removable_repository_secrets[]' "$SETTINGS_DIR/environments.json")
  log "preflight: every environment holds its own copy of each removable secret"
}

# Deletes each removable repository secret, after checking again that every
# environment that lists it in environments.json holds its own copy. Reported
# names are never touched.
remove_repository_secrets() {
  local present item
  present=$(repository_secret_names) ||
    { err "cannot list repository secrets; not removing any"; exit 1; }
  while IFS= read -r item; do
    [[ -n "$item" ]] || continue
    printf '%s\n' "$present" | grep -Fxq -- "$item" || continue
    secret_in_every_environment "$item" ||
      { err "refusing to remove repository secret $item"; exit 1; }
    gh api -X DELETE "repos/$repo/actions/secrets/$item" </dev/null >/dev/null
    log "apply: removed repository secret $item"
  done < <(jq -r '.removable_repository_secrets[]' "$SETTINGS_DIR/environments.json")
}

# The branch ruleset requires codeql, which needs the code scanning default setup
# in its wanted state. The apply step above only warns on failure, so read the
# state back here and refuse to write the ruleset unless it is met: a required
# check that cannot pass would block every pull request, including the one that
# fixes it. The dependency graph is reported by apply and check but does not gate
# the ruleset, because no required context depends on it yet; the pull request
# that restores dependency review adds that gate. Exits 1 with the unmet
# prerequisite; writes nothing.
require_branch_ruleset_prerequisites() {
  local want state failed=0
  want=$(jq -r .default_setup_state "$SETTINGS_DIR/code-scanning.json")
  if ! state=$(gh api "repos/$repo/code-scanning/default-setup" --jq .state </dev/null 2>/dev/null); then
    err "cannot read the code scanning default setup; not writing the branch ruleset"
    failed=1
  elif [[ "$state" != "$want" ]]; then
    err "code scanning default setup is $state, want $want; not writing the branch ruleset"
    failed=1
  fi
  if [[ "$failed" -ne 0 ]]; then
    err "fix the prerequisite above, then run apply again; the branch ruleset is unchanged"
    exit 1
  fi
  log "apply: code scanning is in the wanted state"
}

# -------------------------------------------------------------------- flow

apply_all() {
  local name
  while IFS= read -r name; do
    [[ -n "$name" ]] || continue
    apply_environment "$name"
  done < <(env_names)
  apply_code_scanning
  apply_dependency_graph
  # The tag ruleset and the secret removal do not depend on the scanners, so they
  # run before the gate; the branch ruleset runs only when the gate passes.
  apply_ruleset "$SETTINGS_DIR/ruleset-release-tags.json"
  if [[ "$remove_secrets" -eq 1 ]]; then
    remove_repository_secrets
  fi
  require_branch_ruleset_prerequisites
  apply_ruleset "$SETTINGS_DIR/ruleset-branches.json"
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
  check_dependency_graph
  notice_repository_secrets
}

# Appends a short Markdown summary to the job summary when one is available.
write_summary() {
  local result=$1 out=$2
  [[ -n "${GITHUB_STEP_SUMMARY:-}" ]] || return 0
  {
    printf '### Repository settings\n\n'
    printf '%s\n\n' "$result"
    if grep -q '^planned: ' <<<"$out"; then
      printf 'Planned changes (apply only):\n\n'
      grep '^planned: ' <<<"$out" | sed 's/^planned: /- /'
      printf '\n'
    fi
    if grep -q '^drift: ' <<<"$out"; then
      printf 'Drift:\n\n'
      grep '^drift: ' <<<"$out" | sed 's/^drift: /- /'
      printf '\n'
    fi
    if grep -q '^action needed: ' <<<"$out"; then
      printf 'Action needed:\n\n'
      grep '^action needed: ' <<<"$out" | awk '!seen[$0]++' | sed 's/^action needed: /- /'
      printf '\n'
    fi
  } >>"$GITHUB_STEP_SUMMARY" || true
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

  local result code=0
  if [[ "$mode" == apply ]]; then
    # Refuse a secret removal that is not safe before any write, then show the
    # plan (the same comparison as --check, labelled as planned changes), then
    # write, then run the real check below.
    if [[ "$remove_secrets" -eq 1 ]]; then
      preflight_secret_removal
    fi
    log "plan: what apply is about to change"
    drift_label=planned
    check_all
    drift=0
    missing=0
    drift_label=drift
    log "plan: end"
    apply_all
  fi
  check_all

  if [[ "$drift" -eq 1 ]]; then
    result="result: drift found"
    code=1
  elif [[ "$missing" -eq 1 && "$require_secrets" -eq 1 ]]; then
    result="result: in sync, but secrets or variables are missing"
    code=1
  elif [[ "$missing" -eq 1 ]]; then
    result="result: in sync; secrets or variables are still to be added"
  else
    result="result: in sync"
  fi
  log "$result"
  write_summary "$result" "$(cat "$TMP_DIR/run.log" 2>/dev/null || true)"
  exit "$code"
}

main "$@"
