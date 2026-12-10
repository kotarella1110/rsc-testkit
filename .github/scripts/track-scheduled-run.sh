#!/usr/bin/env bash
# Keeps one open issue per workflow for failures of scheduled, manual and main runs.
# Usage: track-scheduled-run.sh failure|success
# Environment: GH_TOKEN, GH_REPO, LABEL, LABEL_DESCRIPTION, TITLE, GUIDE_URL, RUN_ID, RUN_URL
set -euo pipefail

mode="$1"

if ! gh label list --limit 200 --json name --jq '.[].name' | grep -qxF "$LABEL"; then
  gh label create "$LABEL" --color d73a4a --description "$LABEL_DESCRIPTION"
fi

issue="$(gh issue list --label "$LABEL" --state open --limit 1 --json number --jq '.[0].number // empty')"
now="$(date -u +"%Y-%m-%d %H:%M UTC")"

case "$mode" in
  failure)
    failed_jobs="$(gh run view "$RUN_ID" --json jobs --jq '.jobs[] | select(.conclusion == "failure") | "- " + .name')"
    body="$(printf 'Failed at %s: %s\n\nFailed jobs:\n%s\n\nStart with %s.\n' "$now" "$RUN_URL" "${failed_jobs:-- (none reported)}" "$GUIDE_URL")"
    if [[ -n "$issue" ]]; then
      gh issue comment "$issue" --body "$body"
    else
      gh issue create --title "$TITLE" --label "$LABEL" --body "$body"
    fi
    ;;
  success)
    if [[ -n "$issue" ]]; then
      gh issue comment "$issue" --body "$(printf 'Passed again at %s: %s\n' "$now" "$RUN_URL")"
      gh issue close "$issue"
    fi
    ;;
  *)
    echo "Usage: $0 failure|success" >&2
    exit 2
    ;;
esac
