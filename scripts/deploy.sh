#!/usr/bin/env bash
# Deploy the checked-out revision to one environment and verify it.
# Production keeps a rollback target and restores it when a check fails.
set -Eeuo pipefail

readonly production_url=https://amazing-interview-prep.zolotov.workers.dev
readonly custom_domain_url=https://interview.szolotov.com
readonly wrangler=./node_modules/.bin/wrangler

worker=''
revision=''
previous_version=''
previous_revision=''
output=''
# 1 while a production deploy may be live but not yet verified.
deploying=0
# Pid of the long-running child started by run_child, so a signal can stop it.
child_pid=''

# Bounded production verification: at most about 10 minutes per verify run, so
# the deploy, its rollback and the custom domain check fit the job timeout.
readonly production_verify_attempts=12
readonly production_verify_interval=10

usage() {
  cat <<'USAGE'
Usage: scripts/deploy.sh dev|stage|production

Deploys the current checkout to the named environment and verifies the live
site serves this revision. For production, the active Worker version is
recorded first and restored automatically if the deploy or its checks fail.
A cancelled run restores it on a best-effort basis only.

Environment:
  CLOUDFLARE_API_TOKEN   required
  CLOUDFLARE_ACCOUNT_ID  optional, looked up from the zone when empty
USAGE
}

die() {
  echo "::error::$*"
  exit 1
}

# shellcheck disable=SC2317,SC2329 # invoked by trap
cleanup() {
  if [[ -n "$output" ]]; then
    rm -f -- "$output"
  fi
}
trap cleanup EXIT

# Run a long command in the background and wait for it, so that a signal is
# handled at once instead of after the foreground child exits (bash defers a
# trap while a foreground command runs). Returns the command's exit status.
run_child() {
  local status=0
  "$@" &
  child_pid=$!
  wait "$child_pid" || status=$?
  child_pid=''
  return "$status"
}

# Best effort: a cancelled or terminated run tries to restore the previous
# version when a production deploy is in flight. The runner gives the entry
# process only a few seconds after SIGINT and SIGTERM before it kills the tree,
# so the rollback may not finish. After a cancellation, check the active
# version by hand (see the README); the "Production deploy failed" issue marks
# such a run.
# shellcheck disable=SC2317,SC2329 # invoked by trap
on_signal() {
  local current
  trap '' INT TERM
  if [[ -n "$child_pid" ]]; then
    kill "$child_pid" 2>/dev/null || true
    child_pid=''
  fi
  if ((deploying)); then
    deploying=0
    echo "::error::Deploy interrupted by $1; rolling back to $previous_version"
    current=$(active_version || true)
    if [[ "$current" != "$previous_version" ]]; then
      "$wrangler" rollback "$previous_version" --name "$worker" \
        --message "Automatic rollback: deploy of $revision was interrupted" ||
        echo "::error::Rollback after interruption failed; check the active version"
    fi
  fi
  exit 1
}
trap 'on_signal INT' INT
trap 'on_signal TERM' TERM

cf_api() {
  printf 'Authorization: Bearer %s\n' "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN is required}" |
    curl --fail --silent --show-error --retry 2 --max-time 20 --header @- \
      "https://api.cloudflare.com/client/v4/$1"
}

require_account_id() {
  local zone
  if [[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ]]; then
    return 0
  fi
  zone=$(cf_api 'zones?name=szolotov.com&status=active') || die 'Cannot look up the Cloudflare zone'
  CLOUDFLARE_ACCOUNT_ID=$(jq -er 'select(.success and (.result | length == 1)) | .result[0].account.id | strings | select(length > 0)' <<<"$zone") ||
    die 'Cannot determine the Cloudflare account id'
  export CLOUDFLARE_ACCOUNT_ID
}

# Version id that serves 100% of production traffic; empty (and failing) otherwise.
active_version() {
  cf_api "accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts/$worker/deployments" |
    jq -er '.result.deployments[0].versions | map(select(.percentage == 100)) | if length == 1 then .[0].version_id else empty end | strings | select(test("^[0-9a-f-]{36}$"))'
}

# Git revision the site at URL reports; prints nothing when it is not a full SHA.
live_revision() {
  local body
  body=$(curl -fsS --max-time 8 "$1/revision.txt?ts=$(date +%s)") || return 1
  if [[ "$body" =~ ^[0-9a-f]{40}$ ]]; then
    printf '%s\n' "$body"
  fi
}

roll_back() {
  local reason=$1 current
  deploying=0
  echo "::error::$reason; rolling back to $previous_version"
  current=$(active_version || true)
  if [[ "$current" != "$previous_version" ]]; then
    "$wrangler" rollback "$previous_version" --name "$worker" \
      --message "Automatic rollback: release check of $revision failed" || die 'Rollback command failed'
  fi
  if [[ -n "$previous_revision" ]]; then
    run_child env VERIFY_ATTEMPTS="$production_verify_attempts" VERIFY_INTERVAL="$production_verify_interval" \
      scripts/verify-site.sh "$production_url" "$previous_revision" || die 'Rollback did not restore the previous revision'
  else
    current=$(active_version || true)
    [[ "$current" == "$previous_version" ]] || die 'Rollback did not restore the previous version'
  fi
  die "Production deploy of $revision failed ($reason); production is back on $previous_version"
}

deploy_production() {
  local new_version current
  previous_version=$(active_version) ||
    die 'Cannot read the active production version; refusing to deploy without a rollback target'
  previous_revision=$(live_revision "$production_url" || true)
  echo "Rollback target: version $previous_version, revision ${previous_revision:-unknown}"

  output=$(mktemp)
  deploying=1
  if ! run_child env WRANGLER_OUTPUT_FILE_PATH="$output" "$wrangler" deploy; then
    roll_back 'wrangler deploy failed'
  fi
  new_version=$(jq -sr '[.[] | select(.type == "deploy")] | last | .version_id // empty' "$output" 2>/dev/null || true)

  if ! run_child env VERIFY_ATTEMPTS="$production_verify_attempts" VERIFY_INTERVAL="$production_verify_interval" \
    scripts/verify-site.sh "$production_url" "$revision"; then
    roll_back 'production verification failed'
  fi
  if [[ -n "$new_version" ]]; then
    current=$(active_version || true)
    if [[ -z "$current" ]]; then
      # A failed read says nothing about the release, which already passed the check.
      echo '::warning::Could not read the active production version; keeping the verified release'
    elif [[ "$current" != "$new_version" ]]; then
      roll_back 'production verification failed'
    fi
  else
    echo '::warning::wrangler did not report the new version id; skipping the active version check'
  fi
  # Verified and active: an interruption from here on must not undo the release.
  deploying=0

  if ! run_child env VERIFY_ATTEMPTS=6 scripts/verify-site.sh "$custom_domain_url" "$revision"; then
    echo "::warning title=Custom domain::$custom_domain_url did not serve $revision. Bot protection may block runners; check it in a browser."
  fi
}

deploy_preview() {
  local environment=$1 url
  output=$(mktemp)
  # Idempotent: a second run on the same checkout must not add a second header.
  if ! grep -qx '  X-Robots-Tag: noindex, nofollow' public/_headers; then
    printf '\n/*\n  X-Robots-Tag: noindex, nofollow\n' >>public/_headers
  fi
  WRANGLER_OUTPUT_FILE_PATH="$output" "$wrangler" preview --name "$environment" --tag "$revision"
  # shellcheck disable=SC2016
  url=$(jq -ser --arg prefix "https://$environment-$worker." '
    [.[] | select(.type == "preview")] | last | .preview_urls[]
    | select(startswith($prefix)) | select(test("^https://[a-z0-9-]+\\.[a-z0-9-]+\\.workers\\.dev$"))
  ' "$output") || die "No $environment preview URL in the wrangler output"
  scripts/verify-site.sh "$url" "$revision"
}

main() {
  local environment
  case "${1:-}" in
    -h|--help) usage; exit 0 ;;
  esac
  if [[ $# -ne 1 ]]; then
    usage >&2
    exit 2
  fi
  environment=$1
  case "$environment" in
    dev|stage|production) ;;
    *) die "Unknown deployment environment: $environment" ;;
  esac
  require_account_id
  worker=$(jq -er '.name' wrangler.json)
  revision=$(git rev-parse HEAD)
  printf '%s\n' "$revision" >public/revision.txt
  if [[ "$environment" == production ]]; then
    deploy_production
  else
    deploy_preview "$environment"
  fi
}

main "$@"
