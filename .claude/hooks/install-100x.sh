#!/usr/bin/env bash
# Installs the pinned 100x command line tool in Claude Code cloud sessions.
# Runs at session start (.claude/settings.json). In a project thread, where startup
# hooks do not run, run it once by hand. Safe to run again.
# To update: change VERSION and SHA256 together, from the release's docs/install.md,
# and refresh the copies in .claude/skills with: 100x install --project --project-apps claude
set -euo pipefail

VERSION="0.2.0"
SHA256="cac676c7317f21c1a6bfa846460b706181edfcc3fbe3ac9e8b719312a50d8ed1"
FILE="100x-engineer-skill-${VERSION}.tgz"
URL="https://github.com/DeadInternetStudios/100x-engineer-skill/releases/download/v${VERSION}/${FILE}"

# Cloud sessions only: never touch someone's own computer.
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  echo "100x: not a cloud session, nothing installed."
  exit 0
fi

fail() {
  echo "100x: $1 Nothing was installed." >&2
  exit 1
}

# Dex's choice: the judge is Claude (Opus), started as this session's own subagent.
# A judge that is already set on this machine is kept.
set_judge() {
  if [ "$(100x config get review.model 2>/dev/null)" = "null" ]; then
    100x config role review --provider claude --model opus --option effort=medium --global >&2
  fi
  echo "100x judge: $(100x config get review.model)."
}

if [ "$(100x --version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -n 1)" = "$VERSION" ] && [ -f "$HOME/.100x/install.json" ]; then
  echo "100x ${VERSION} is already installed."
  set_judge
  exit 0
fi

command -v node >/dev/null 2>&1 || fail "Node 22 or newer is needed and Node is missing."
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || fail "Node 22 or newer is needed, this is $(node -v)."

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

curl -fsSL --retry 3 --max-time 90 -o "$tmp/$FILE" "$URL" || fail "The download failed."

if command -v sha256sum >/dev/null 2>&1; then
  actual="$(sha256sum "$tmp/$FILE" | cut -d ' ' -f 1)"
else
  actual="$(shasum -a 256 "$tmp/$FILE" | cut -d ' ' -f 1)"
fi
[ "$actual" = "$SHA256" ] || fail "The checksum does not match (expected ${SHA256}, got ${actual})."

# --ignore-scripts: nothing from the package runs during the npm install.
npm install -g --ignore-scripts --no-audit --no-fund --loglevel=error "$tmp/$FILE" >&2
hash -r
100x install >&2
echo "100x ${VERSION} installed."
set_judge
