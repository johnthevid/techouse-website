#!/usr/bin/env bash
# Builds the next production tree for deploy/techouse in a separate worktree:
# main's files, plus the deploy-only files in deploy-overlay.txt, with fresh
# asset versions and the release id in platform/release.mjs.
# Writes skip=true|false and reason=... to $GITHUB_OUTPUT.
# Usage: prepare-release.sh <worktree-dir> [force]
set -euo pipefail

WT="$1"
FORCE="${2:-false}"
OUT="${GITHUB_OUTPUT:-/dev/stdout}"
MAIN_SHA="$(git rev-parse HEAD)"
OVERLAY="deployments/techouse-1.0/deploy-overlay.txt"
LIVE_FILES="deployments/techouse-1.0/live-files"
# Paths that never change what the live site serves.
DOCS_ONLY='(\.md$|^deliverables/|^releases/|^\.github/ISSUE_TEMPLATE/)'

skip() {
  echo "skip=true" >> "$OUT"
  echo "reason=$1" >> "$OUT"
  echo "Skipping release: $1"
  exit 0
}

git worktree add -q -B deploy/techouse "$WT" origin/deploy/techouse

# Which main commit did the last successful release come from?
LAST="$(git -C "$WT" log -1 --format='%(trailers:key=Released-From,valueonly)' HEAD | tr -d '[:space:]')"
echo "last_release=${LAST:-unknown}" >> "$OUT"
if [ "$FORCE" != "true" ] && [ -n "$LAST" ] && git cat-file -e "$LAST^{commit}" 2>/dev/null; then
  CHANGED="$(git diff --name-only "$LAST" "$MAIN_SHA")"
  [ -z "$CHANGED" ] && skip "main has not changed since the last release (${LAST:0:7})"
  if ! grep -qvE "$DOCS_ONLY" <<< "$CHANGED"; then
    skip "only documentation changed since the last release (${LAST:0:7})"
  fi
fi

# Replace the deploy tree with main's, then put back the deploy-only files.
mapfile -t KEEP < <(grep -vE '^\s*(#|$)' "$OVERLAY")
cd "$WT"
git rm -rq --cached .
find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
git checkout -q "$MAIN_SHA" -- .
for f in "${KEEP[@]}"; do
  # A reviewed copy in live-files/ on main wins over the one already on deploy/techouse.
  if [ -f "$LIVE_FILES/$f" ]; then
    cp "$LIVE_FILES/$f" "$f"
  elif git cat-file -e "HEAD:$f" 2>/dev/null; then
    git checkout -q HEAD -- "$f"
  fi
done
node deployments/techouse-1.0/refresh-assets.mjs
sed -i "s/^export default .*/export default '${MAIN_SHA:0:7}';/" platform/release.mjs
git add -A

# The release id alone is not a change.
if git diff --cached --quiet -- . ':(exclude)platform/release.mjs'; then
  [ "$FORCE" = "true" ] || skip "production already matches main"
fi
echo "Files changing on deploy/techouse:"
git diff --cached --stat | tail -n 40
echo "skip=false" >> "$OUT"
echo "main_sha=$MAIN_SHA" >> "$OUT"
