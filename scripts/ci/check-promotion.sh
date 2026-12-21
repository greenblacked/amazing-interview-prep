#!/usr/bin/env bash
set -Eeuo pipefail

case "$BASE" in
  dev) exit 0 ;;
  stage) source_branch=dev ;;
  main) source_branch=stage ;;
  *) exit 0 ;;
esac
if [[ "$HEAD" != "$source_branch" || "$SAME_REPO" != true ]]; then
  echo "::error::Promote $source_branch from this repository into $BASE."
  exit 1
fi

: "${SOURCE_SHA:?SOURCE_SHA is required}"
: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
attempts=${PROMOTION_WAIT_ATTEMPTS:-40}
interval=${PROMOTION_WAIT_INTERVAL:-30}
[[ "$attempts" =~ ^[1-9][0-9]*$ ]] || { echo '::error::PROMOTION_WAIT_ATTEMPTS must be a positive integer'; exit 1; }
[[ "$interval" =~ ^[1-9][0-9]*$ ]] || { echo '::error::PROMOTION_WAIT_INTERVAL must be a positive integer'; exit 1; }

# The preview only exists once the Deploy run for the source revision succeeded.
wait_for_deploy() {
  local attempt runs run status conclusion run_url
  for ((attempt = 1; attempt <= attempts; attempt++)); do
    if runs=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/deploy.yml/runs?head_sha=$SOURCE_SHA&branch=$source_branch&per_page=20"); then
      run=$(jq -c '.workflow_runs | sort_by(.created_at) | last // empty' <<<"$runs")
      if [[ -z "$run" ]]; then
        echo "Attempt $attempt of $attempts: waiting for Deploy to start"
      else
        status=$(jq -r '.status' <<<"$run")
        if [[ "$status" != completed ]]; then
          echo "Attempt $attempt of $attempts: Deploy is $status"
        else
          conclusion=$(jq -r '.conclusion // "unknown"' <<<"$run")
          if [[ "$conclusion" == success ]]; then
            return 0
          fi
          run_url=$(jq -r '.html_url' <<<"$run")
          echo "::error::Deploy of $source_branch at $SOURCE_SHA concluded $conclusion: $run_url"
          exit 1
        fi
      fi
    else
      echo "Attempt $attempt of $attempts: could not list Deploy runs, retrying"
    fi
    if ((attempt < attempts)); then
      sleep "$interval"
    fi
  done
  echo "::error::Timed out waiting for Deploy of $source_branch at $SOURCE_SHA to succeed"
  exit 1
}

wait_for_deploy
# The wait above (up to 20 minutes) plus this smoke check must fit the job timeout (45 minutes).
VERIFY_ATTEMPTS="${VERIFY_ATTEMPTS:-12}" scripts/verify-site.sh "https://$source_branch-amazing-interview-prep.zolotov.workers.dev" "$SOURCE_SHA"
