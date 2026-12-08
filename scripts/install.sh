#!/usr/bin/env bash
# Install Game-Anything into a workspace for every supported coding agent.
#   scripts/install.sh <workspace> [--archive <tarball>]
# npm installs the release package; scripts/install-skills.mjs then adds AGENTS.md and the skills.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd -P)"
USAGE="usage: install.sh <workspace> [--archive <tarball>] (installs for every supported coding agent)"
WS="${1:?$USAGE}"; shift

source_archive=""
if [ "${1:-}" = --archive ]; then
  source_archive="${2:?--archive needs a local package tarball}"
  shift 2
fi
if [ "$#" -gt 0 ]; then
  echo "$USAGE" >&2
  exit 2
fi

mkdir -p -- "$WS"
WS="$(cd -- "$WS" && pwd -P)"
for relative in package.json package-lock.json npm-shrinkwrap.json node_modules node_modules/.bin node_modules/game-anything .ga-tmp .ga-tmp/install; do
  if [ -L "$WS/$relative" ]; then
    echo "installation path must be inside the workspace: $relative" >&2
    exit 2
  fi
done
[ -f "$WS/package.json" ] || (set -C; printf '{ "name": "ga-workspace", "private": true }\n' > "$WS/package.json")
# Install the same archive used for release. The immutable local archive keeps
# repeat installs and the workspace's file dependency usable.
PACKAGE="$WS/node_modules/game-anything"
if [ -n "$source_archive" ] || [ "$REPO" != "$PACKAGE" ] ||
   [ ! "$WS/node_modules/.bin/ga" -ef "$PACKAGE/harness/cli/ga.mjs" ] || [ ! -x "$WS/node_modules/.bin/ga" ]; then
  archives="$WS/.ga-tmp/install"
  mkdir -p "$archives"
  stage="$(mktemp -d "$archives/pack.XXXXXXXX")"
  trap 'rm -rf -- "$stage"' EXIT
  if [ -n "$source_archive" ]; then
    pack=source.tgz
    cp -- "$source_archive" "$stage/$pack"
  else
    pack="$(node "$REPO/scripts/pack-npm.mjs" --pack-destination "$stage")"
  fi
  digest="$(node -e 'const fs = require("node:fs"); const crypto = require("node:crypto"); process.stdout.write(crypto.createHash("sha256").update(fs.readFileSync(process.argv[1])).digest("hex"))' "$stage/$pack")"
  archive="$archives/$digest.tgz"
  if [ -L "$archive" ]; then
    echo "installation archive must be inside the workspace" >&2
    exit 2
  fi
  mv -f -- "$stage/$pack" "$archive"
  npm install --prefix "$WS" --ignore-scripts --no-audit --no-fund "$archive"
fi

node "$PACKAGE/scripts/install-skills.mjs" "$WS"
# Without a browser the agent cannot see its own game: every screen, layout and art check is skipped.
# GA_SKIP_BROWSER=1 skips the download (CI and tests that bring their own browser).
if [ "${GA_SKIP_BROWSER:-}" != 1 ]; then
  if ! (cd -- "$WS" && npx --no-install playwright install chromium); then
    echo "warning: Chromium did not install, so screenshots and visual checks will not run." >&2
    echo "         Retry in $WS with: npx --no-install playwright install chromium" >&2
  fi
fi
echo "ready: open $WS in your agent and describe the game in one sentence (entry: ga-start)"
