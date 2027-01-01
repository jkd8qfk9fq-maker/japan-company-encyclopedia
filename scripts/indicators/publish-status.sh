#!/usr/bin/env bash
# Keeps the record of the indicator fetches (JCE-467) on a branch that holds nothing else, one commit per run.
#
#   scripts/indicators/publish-status.sh fetch <file>   the last record, if there is one
#   scripts/indicators/publish-status.sh push  <file>   this run's record
#
# Not main: every commit there deploys the whole site, and a run whose update was refused must be recorded too.
# The branch is written without a checkout, so the working tree the other steps use is not touched.
set -euo pipefail
branch="records/indicators"; name="indicator-status.json"; file="$2"
parent=""
if git ls-remote --exit-code --heads origin "refs/heads/$branch" > /dev/null; then
  git fetch -q --depth=1 origin "refs/heads/$branch"
  parent=$(git rev-parse FETCH_HEAD)
fi
case "$1" in
  fetch)
    mkdir -p "$(dirname "$file")"
    if [ -n "$parent" ]; then git show "$parent:$name" > "$file"; fi ;;
  push)
    export GIT_AUTHOR_NAME="github-actions[bot]" GIT_AUTHOR_EMAIL="41898282+github-actions[bot]@users.noreply.github.com"
    export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
    tree=$(printf '100644 blob %s\t%s\n' "$(git hash-object -w "$file")" "$name" | git mktree)
    commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "経済指標の取得の記録")
    git push -q origin "$commit:refs/heads/$branch" ;;
  *) echo "fetch or push"; exit 2 ;;
esac
