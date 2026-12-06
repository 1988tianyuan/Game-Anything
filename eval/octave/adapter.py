#!/usr/bin/env python3
"""Prepare Game-Anything workspaces and stage source for OCTAVE."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from urllib.request import urlopen


REVISION = "2f9c05d86519dd10f21d26031f3072cee63388d4"
DATA_URL = f"https://raw.githubusercontent.com/rezona-ai/octave-bench/{REVISION}/data"
DATA_DIGESTS = {
    "en": "16870a47f8dd44aae16a1a08780592e7c82d90057e599b3f4febbc66aa6e1118",
    "zh": "3f5a627c973748cf28a5d49e8cfc0c366d356d5108fe2de6be154fa73d32877c",
}
REPO = Path(__file__).resolve().parents[2]


def load_cases(path):
    """Read OCTAVE JSONL and reject duplicate or invalid task identifiers."""
    cases = {}
    for line in path.read_text(encoding="utf-8").split("\n"):
        if not line.strip():
            continue
        case = json.loads(line)
        task_id = case["task_id"]
        if not re.fullmatch(r"[a-zA-Z0-9_-]+", task_id) or task_id in cases:
            raise ValueError(f"Invalid or duplicate task ID: {task_id!r}")
        cases[task_id] = case
    if not cases:
        raise ValueError(f"No OCTAVE cases in {path}")
    return cases


def fetch(args):
    """Fetch one pinned official dataset and verify its SHA-256 digest."""
    url = f"{DATA_URL}/octave_180_{args.language}.jsonl"
    with urlopen(url, timeout=30) as response:
        data = response.read()
    digest = hashlib.sha256(data).hexdigest()
    if digest != DATA_DIGESTS[args.language]:
        raise ValueError(f"Unexpected SHA-256 from {url}: {digest}")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("xb") as output:
        output.write(data)
    print(f"{args.output}  sha256={digest}")


def list_cases(args):
    """Print task metadata without copying prompt or rubric text."""
    print("task_id\ttrack\tplatform\trender")
    for case in load_cases(args.cases).values():
        if args.track and case["track"] != args.track:
            continue
        print("\t".join(case[key] for key in ("task_id", "track", "platform", "render")))


def prepare(args):
    """Write the shared prompt and install the harness in the treatment workspace."""
    case = load_cases(args.cases)[args.task_id]
    workspace = args.workspace.resolve()
    if workspace.is_relative_to(REPO):
        raise ValueError("Create agent workspaces outside the Game-Anything checkout")
    if case.get("attachment"):
        raise ValueError("This adapter expects an attachment-free OCTAVE case")

    prompt = (
        "Implement the browser game described below. Deliver the playable project in game/ "
        "(a subfolder of your game package if your workspace uses one). Place index.html "
        "at the root of that playable project. Include a genuine Vite production build "
        "at game/dist/ and retain the original runnable source. Use Canvas/WebGL or React "
        "for 2D and Three.js for 3D where the brief leaves the choice open. "
        "For mobile, support touch controls and the requested orientation and viewport. "
        "Use reasonable defaults for unspecified details and proceed without a reply. "
        "Keep the following game requirements intact.\n\n"
        + case["prompt"]
    )
    workspace.mkdir(parents=True)
    if args.arm == "harness":
        subprocess.run([str(REPO / "scripts/install.sh"), str(workspace), "--codex"], check=True)
    (workspace / "PROMPT.md").write_text(prompt, encoding="utf-8")
    print(f"{args.task_id} {args.arm}: {workspace / 'PROMPT.md'}")


def game_files(directory, names):
    """Exclude dependency caches and reject links instead of escaping the game folder."""
    ignored = {name for name in names
               if name in {".git", ".DS_Store", "node_modules"} or name.startswith(".env")}
    for name in set(names) - ignored:
        if (Path(directory) / name).is_symlink():
            raise ValueError(f"Symlink in playable project: {Path(directory) / name}")
    return ignored


def pack(args):
    """Copy the playable project and any genuine build into the OCTAVE runs layout."""
    case = load_cases(args.cases)[args.task_id]
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", args.run):
        raise ValueError(f"Invalid run name: {args.run!r}")
    game = args.game.resolve(strict=True)
    parent = args.runs.resolve() / args.run
    destination = parent / case["task_id"]
    if not (game / "index.html").is_file():
        raise ValueError(f"Expected index.html at the root of {game}")
    if parent.resolve().is_relative_to(game) or game.is_relative_to(destination):
        raise ValueError("The playable project and evaluator destination must be separate")
    if destination.exists() or destination.is_symlink():
        raise FileExistsError(f"Run output already exists: {destination}")

    parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".stage-", dir=parent) as staging:
        project = Path(staging) / "case" / "project"
        shutil.copytree(game, project, ignore=game_files)
        has_build = (project / "dist/index.html").is_file() and any(
            chunk.is_file() for chunk in (project / "dist/assets").glob("*.js")
        )
        project.parent.rename(destination)
    build = "Production artifact present" if has_build else "no production artifact (source-only judge input)"
    print(f"{destination / 'project'} ({build})")


def main():
    """Parse and run a preparation command."""
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True)
    fetch_parser = commands.add_parser("fetch", help="download the pinned official JSONL")
    fetch_parser.add_argument("output", type=Path)
    fetch_parser.add_argument("--language", choices=DATA_DIGESTS, default="en")
    fetch_parser.set_defaults(action=fetch)

    list_parser = commands.add_parser("list", help="list task IDs and strata from cached JSONL")
    list_parser.add_argument("cases", type=Path)
    list_parser.add_argument("--track", choices=("main", "expert", "repro"))
    list_parser.set_defaults(action=list_cases)

    prepare_parser = commands.add_parser("prepare", help="create a fresh workspace and prompt")
    prepare_parser.add_argument("cases", type=Path)
    prepare_parser.add_argument("task_id")
    prepare_parser.add_argument("workspace", type=Path)
    prepare_parser.add_argument("--arm", choices=("harness", "control"), required=True)
    prepare_parser.set_defaults(action=prepare)

    pack_parser = commands.add_parser("pack", help="stage a game for the upstream judge")
    pack_parser.add_argument("cases", type=Path)
    pack_parser.add_argument("task_id")
    pack_parser.add_argument("game", type=Path, help="playable folder containing index.html")
    pack_parser.add_argument("runs", type=Path, help="directory to pass to OCTAVE --runs")
    pack_parser.add_argument("--run", required=True, help="unique run label used as --models key")
    pack_parser.set_defaults(action=pack)

    args = parser.parse_args()
    try:
        args.action(args)
    except KeyError as error:
        parser.exit(2, f"OCTAVE adapter: unknown task or missing field {error}\n")
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(2, f"OCTAVE adapter: {error}\n")


if __name__ == "__main__":
    main()
