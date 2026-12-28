#!/usr/bin/env bash
# Opens a pull request with a rebuilt data layer, and merges it when every check passes (JCE-448).
#
#   scripts/pipeline/propose-data.sh <branch prefix> <title> <summary file> <allowed paths, extended regex>
#
# Runs in a workflow with contents, pull-requests and actions write permission, GH_TOKEN and AUTO_MERGE.
set -euo pipefail
prefix="$1"; title="$2"; summary="$3"; allowed="$4"
cat "$summary" >> "$GITHUB_STEP_SUMMARY"
changed=$(git status --porcelain | cut -c4-)
if [ -z "$changed" ]; then echo "変更はありません。" >> "$GITHUB_STEP_SUMMARY"; exit 0; fi
outside=$(printf '%s\n' "$changed" | grep -vE "^($allowed)$" || true)
if [ -n "$outside" ]; then echo "::error::changes outside the allowed data: $outside"; exit 1; fi
node scripts/pipeline/layer-guard.mjs | tee -a "$GITHUB_STEP_SUMMARY"
branch="auto/${prefix}-$(date -u +%Y-%m-%d)-${GITHUB_RUN_ID}"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git switch -c "$branch"
git add -A -- src/data scripts/pipeline
git commit -m "$title"
git push origin "HEAD:refs/heads/${branch}"
url=$(gh pr create --base main --head "$branch" --title "$title" --body-file "$summary")
bash scripts/pipeline/merge-verified.sh "$url"
