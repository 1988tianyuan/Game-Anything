#!/usr/bin/env bash
# Install Game-Anything into a workspace for one or more coding agents.
#   scripts/install.sh <workspace> [--archive <tarball>] [--codex] [--claude] [--workbuddy] [--gemini] [--cursor] [--opencode] [--copilot] [--nanobot]
# Every host uses the same release package and project-scoped skills.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd -P)"
WS="${1:?usage: install.sh <workspace> [--archive <tarball>] [--codex] [--claude] [--workbuddy] [--gemini] [--cursor] [--opencode] [--copilot] [--nanobot]}"; shift

source_archive=""
if [ "${1:-}" = --archive ]; then
  source_archive="${2:?--archive needs a local package tarball}"
  shift 2
fi

for host in "$@"; do
  case "$host" in
    --codex|--claude|--workbuddy|--gemini|--cursor|--opencode|--copilot|--nanobot) ;;
    *) echo "unknown host $host" >&2; exit 2 ;;
  esac
done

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

link_skills() {
  local dest="$WS/$1" file name skill
  if [ -L "$dest" ] || [ -L "$(dirname "$dest")" ]; then
    echo "kept existing skill directory: $dest"
    return
  fi
  mkdir -p "$dest"
  for file in "$PACKAGE"/harness/skills/*/SKILL.md; do
    [ -f "$file" ] || continue
    skill="${file%/SKILL.md}"
    name="${skill##*/}"
    if [ -e "$dest/$name" ] || [ -L "$dest/$name" ]; then
      echo "kept existing skill: $dest/$name"
    else
      ln -s "../../node_modules/game-anything/${skill#"$PACKAGE"/}" "$dest/$name"
      echo "linked $dest/$name"
    fi
  done
}

# nanobot reads .agents/skills but drops any skill whose real path leaves that folder, so it needs copies.
copy_skills() {
  local dest="$WS/$1"
  if [ -L "$dest" ] || [ -L "$(dirname "$dest")" ]; then
    echo "kept existing skill directory: $dest"
    return
  fi
  node "$PACKAGE/scripts/copy-skills.mjs" "$PACKAGE" "$dest"
}

copy_adapter() {
  local source="$1" relative="${2:-$1}" dest parent
  dest="$WS/$relative"
  parent="$(dirname "$relative")"
  while [ "$parent" != "." ]; do
    if [ -L "$WS/$parent" ]; then
      echo "kept existing adapter directory: $WS/$parent"
      return
    fi
    parent="$(dirname "$parent")"
  done
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    echo "kept existing instructions: $dest (Game-Anything entry: ga-start)"
    return
  fi
  mkdir -p "$(dirname "$dest")"
  cp "$PACKAGE/$source" "$dest"
  echo "wrote $dest"
}

copy_adapter integrations/templates/AGENTS.md AGENTS.md
for host in "$@"; do
  case "$host" in
    # Codex reads the nanobot copies too, so one install serves both.
    --codex) case " $* " in *" --nanobot "*) ;; *) link_skills .agents/skills ;; esac ;;
    --nanobot) copy_skills .agents/skills ;;
    --claude) link_skills .claude/skills; copy_adapter integrations/templates/CLAUDE.md CLAUDE.md ;;
    --workbuddy) link_skills .codebuddy/skills; copy_adapter integrations/templates/CODEBUDDY.md CODEBUDDY.md ;;
    --gemini) link_skills .gemini/skills; copy_adapter integrations/templates/GEMINI.md GEMINI.md ;;
    --cursor) link_skills .cursor/skills; copy_adapter integrations/templates/game-anything.mdc .cursor/rules/game-anything.mdc ;;
    --opencode) link_skills .opencode/skills; copy_adapter integrations/templates/game-anything.md .opencode/commands/game-anything.md ;;
    --copilot) link_skills .github/skills; copy_adapter integrations/templates/copilot-instructions.md .github/copilot-instructions.md ;;
  esac
done
echo "ready: open $WS in your agent and describe the game in one sentence (entry: ga-start)"
