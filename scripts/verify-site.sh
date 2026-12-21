#!/usr/bin/env bash
# Poll a deployed site until it serves the given revision and passes smoke checks.
set -Eeuo pipefail

usage() {
  cat <<'USAGE'
Usage: scripts/verify-site.sh URL REVISION

Waits for URL to serve REVISION (40-character Git SHA) in /revision.txt, a
home page with the expected title and a Content-Security-Policy header, and
correct content types for /app.mjs and /styles.css.

Environment:
  VERIFY_ATTEMPTS  number of attempts, default 30
  VERIFY_INTERVAL  seconds between attempts, default 10
USAGE
}

case "${1:-}" in
  -h|--help) usage; exit 0 ;;
esac
if [[ $# -ne 2 ]]; then
  usage >&2
  exit 2
fi

url=${1%/}
revision=$2
attempts=${VERIFY_ATTEMPTS:-30}
interval=${VERIFY_INTERVAL:-10}
reason=''
tmp=''

[[ "$url" =~ ^https?://[^[:space:]]+$ ]] || { echo "::error::URL must start with http:// or https://" >&2; exit 2; }
[[ "$revision" =~ ^[0-9a-f]{40}$ ]] || { echo "::error::REVISION must be a 40-character lowercase Git SHA" >&2; exit 2; }
[[ "$attempts" =~ ^[1-9][0-9]*$ ]] || { echo "::error::VERIFY_ATTEMPTS must be a positive integer" >&2; exit 2; }
[[ "$interval" =~ ^[1-9][0-9]*$ ]] || { echo "::error::VERIFY_INTERVAL must be a positive integer" >&2; exit 2; }

tmp=$(mktemp -d)
# shellcheck disable=SC2317,SC2329 # invoked by trap
cleanup() {
  rm -rf -- "$tmp"
}
trap cleanup EXIT

asset() {
  local path=$1 pattern=$2 type
  type=$(curl -fsS --max-time 8 -o /dev/null -w '%{content_type}' "$url$path") || {
    reason="$path is not reachable"
    return 1
  }
  if ! grep -qiE "$pattern" <<<"$type"; then
    reason="$path has an unexpected content type"
    return 1
  fi
}

check_once() {
  local live
  live=$(curl -fsS --max-time 8 "$url/revision.txt?sha=$revision") || {
    reason='revision.txt is not reachable'
    return 1
  }
  if [[ "$live" != "$revision" ]]; then
    reason='revision.txt does not match the expected revision'
    return 1
  fi
  curl -fsS --max-time 8 -D "$tmp/head" -o "$tmp/body" "$url/" || {
    reason='home page is not reachable'
    return 1
  }
  grep -Fq '<title>Amazing Interview Prep' "$tmp/body" || {
    reason='home page title is missing'
    return 1
  }
  grep -qi '^content-security-policy:' "$tmp/head" || {
    reason='Content-Security-Policy header is missing'
    return 1
  }
  asset /app.mjs javascript || return 1
  asset /styles.css text/css || return 1
}

for ((attempt = 1; attempt <= attempts; attempt++)); do
  if check_once; then
    echo "Verified $url at $revision"
    exit 0
  fi
  echo "Attempt $attempt of $attempts: $reason"
  if ((attempt < attempts)); then
    sleep "$interval"
  fi
done
echo "::error::Smoke check failed for $url at $revision: $reason"
exit 1
