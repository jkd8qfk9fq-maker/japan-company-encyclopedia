#!/usr/bin/env bash
# Merges a pull request a workflow opened from checked data, and starts the deploy (JCE-448).
#
#   scripts/pipeline/merge-verified.sh <pull request url>
#
# GitHub starts no other workflow for what a workflow's own token does: PR checks do not run on this pull request, and
# the merge does not start deploy-static.yml. So the same checks run here first, and the deploy is asked for by name.
# Set the repository variable AUTO_MERGE_FINANCIALS to "0" and every pull request waits for a person instead.
set -euo pipefail
url="$1"
if [ "${AUTO_MERGE:-}" = "0" ]; then
  echo "自動マージは変数 AUTO_MERGE_FINANCIALS=0 で止めてあります: $url" | tee -a "$GITHUB_STEP_SUMMARY"
  exit 0
fi
npx next typegen
npx tsc --noEmit -p .
# Without the job's EDINET keys and cache paths: the index tests build their own cache and answers, as in PR checks, and with
# these set they read the real one (the first unattended run, 2026-12-28, stopped here on 20 of them).
env -u EDINET_API_KEY -u EDINETDB_API_KEY -u RESEARCH_CACHE -u RESEARCH_INDEX_CACHE NODE_OPTIONS=--max-old-space-size=6144 npx vitest run --maxWorkers=2
gh pr merge "$url" --squash --delete-branch --match-head-commit "$(git rev-parse HEAD)"
gh workflow run deploy-static.yml --ref main
echo "全テストに合格したため、マージして公開を始めました: $url" | tee -a "$GITHUB_STEP_SUMMARY"
