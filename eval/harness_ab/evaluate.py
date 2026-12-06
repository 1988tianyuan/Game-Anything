"""Capture, judge and score blind game submissions."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from .environment import run_worker
from .generate import EFFORT, MODEL, codex
from .io import REPO, command_output, compact, hash_file, inventory, read, require, sha, write
from .replay import capture, read_replay
from .scoring import paired_summary, score_cell
from .study import AFTER_SCHEMA, FIRSTLOOK_AFTER, OPENING_SCHEMA, REVIEW_SCHEMA
from .study import firstlook_opening, review_prompt, scoring_version, study_roster

ORDER = ("opening-desktop-en.png", "opening-desktop-zh-CN.png", "opening-phone-en.png", "opening-phone-zh-CN.png",
         "after-first-input.png", "mid-play.png", "result.png", "alternate.png", "retry.png")
FIRSTLOOK = (ORDER[0], ORDER[3], ORDER[4])

def collect(run, cell, version):
    entry = run / "entries" / cell
    generation, root = read(entry / "generation.json"), entry / "submission"
    target, packet = run / "evaluator" / cell, run / "blind" / cell
    for directory in (target, packet):
        directory.mkdir()
    files, machine = {}, dict(assetError=generation.get("artifactError"), browser=None, environment=None)
    if root.exists():
        try:
            require(inventory(root) == generation.get("files"), "Submission changed since generation")
            meta, frames = read(root / "submission.json"), target / "frames"
            replay = read_replay(root, meta["replay"])
            browser = capture(root, meta, replay, frames)
            if "Timeout" in compact(browser["errors"]):
                browser = capture(root, meta, replay, frames)
            machine["browser"] = browser
            main, alternate = browser["main"] or {}, browser["alternate"] or {}
            after, end = main.get("after", []), main.get("end")
            flags = (after, len(after) > (len(replay["actions"]) - 1) // 2, end and end["status"] != "playing",
                     alternate.get("end"), main.get("retry"))
            allowed = {shot["file"] for shot in browser["openings"].values() if shot}
            allowed.update(name for name, flag in zip(ORDER[4:], flags) if flag)
            for file in filter(allowed.__contains__, ORDER):
                shutil.copyfile(frames / file, packet / file)
                files[file] = hash_file(packet / file)
            for attempt in range(2):
                try:
                    machine["environment"] = run_worker(root)
                    break
                except (ValueError, OSError, subprocess.TimeoutExpired) as error:
                    timeout = isinstance(error, subprocess.TimeoutExpired) or "timed out" in str(error)
                    message = "Environment evaluation timed out" if timeout else str(error).partition("\n")[0]
                    machine.setdefault("environmentAttempts", []).append(message)
                    if attempt or not timeout:
                        machine.update(environmentError=message, environmentUnavailable=timeout)
                        break
        except Exception as error:
            machine["assetError"] = str(error).split("\n", 1)[0]
    digest = sha(compact(files))
    write(packet / "frames.json", dict(version=1, id=cell, frames=files, digest=digest))
    write(target / "machine.json", dict(machine, artifact=artifact(generation), rubric=version, packet=digest))
    print(compact(dict(packet=cell, frames=len(files), environment=bool(machine["environment"]),
                       assetError=machine["assetError"], environmentError=machine.get("environmentError"))), flush=True)

def artifact(generation):
    files = generation.get("files")
    return None if files is None else sha(compact(files))

def verified_packet(directory):
    packet = read(directory / "frames.json")
    require(sha(compact(packet["frames"])) == packet["digest"], "Invalid blind packet digest")
    for file, digest in packet["frames"].items():
        require(file in ORDER and hash_file(directory / file) == digest, "Blind packet changed")
    return packet

def parse_review(value, schema):
    def valid(item, shape):
        if shape["type"] == "string":
            return isinstance(item, str) and bool(item.strip()) and ("enum" not in shape or item in shape["enum"])
        return isinstance(item, dict) and set(item) == set(shape["required"]) and all(
            valid(item[key], field) for key, field in shape["properties"].items())
    require(valid(value, schema), "Judge reply does not conform to the scoring schema")
    return value

def review_cell(run, cell, brief, version, args, scratch):
    packet_dir = run / "blind" / cell
    packet = verified_packet(packet_dir)
    if not (frames := packet["frames"]):
        return
    images, target = scratch / cell, run / "evaluator" / cell
    images.mkdir()
    for file in frames:
        shutil.copyfile(packet_dir / file, images / file)

    def review_once(name, prompt, files, schema):
        directory = target / name
        directory.mkdir()
        schema_file = directory / "schema.json"
        write(schema_file, schema)
        result = codex(cwd=images, prompt=prompt, model=args.model, effort=args.effort, schema=schema_file,
                       timeout=110_000, output=directory, images=[images / file for file in files], deny=[REPO, run])
        message = result.pop("message")
        write(directory / "host.json", result)
        require(result["completed"] and message, f"Judge did not complete ({name})")
        return parse_review(json.loads(message), schema)

    firstlook = visual = firstlook_error = review_error = None
    if all(file in frames for file in FIRSTLOOK):
        with ThreadPoolExecutor(max_workers=3) as pool:
            jobs = dict(en=pool.submit(review_once, "firstlook-en", firstlook_opening("English"), FIRSTLOOK[:1], OPENING_SCHEMA),
                        zh=pool.submit(review_once, "firstlook-zh", firstlook_opening("Simplified Chinese"),
                                       FIRSTLOOK[1:2], OPENING_SCHEMA),
                        after=pool.submit(review_once, "firstlook-after", FIRSTLOOK_AFTER, FIRSTLOOK[::2], AFTER_SCHEMA))
        errors = [str(error) for job in jobs.values() if (error := job.exception()) is not None]
        firstlook_error = "; ".join(errors) if errors else None
        if not errors:
            firstlook = {key: job.result() for key, job in zip(("en", "zh-CN", "after"), jobs.values())}
    domain_file = run / "entries" / cell / "submission" / "DOMAIN.md"
    domain = domain_file.read_text(encoding="utf-8", errors="replace")[:4000] if domain_file.exists() else None
    files = [file for file in ORDER if file in frames]
    try:
        visual = review_once("visual", review_prompt(brief["text"], brief["criteria"], firstlook, domain, files),
                             files, REVIEW_SCHEMA)
        if firstlook is None:
            visual = dict(visual, newcomer=dict(status="pending", note="Independent first-look answers unavailable"))
    except Exception as error:
        review_error = str(error)
    write(target / "review.json", dict(model=args.model, effort=args.effort, codex=args.host_version, rubric=version,
          packet=packet["digest"], firstlook=firstlook, firstlookError=firstlook_error, visual=visual, reviewError=review_error))
    print(compact(dict(packet=cell, firstlook=bool(firstlook), visual=bool(visual),
                       firstlookError=firstlook_error, reviewError=review_error)), flush=True)

def score(run, cells, plan, version):
    data, judges = [], set()
    for cell in cells:
        cell_id = cell["id"]
        entry, target = run / "entries" / cell_id, run / "evaluator" / cell_id
        generation, machine = read(entry / "generation.json"), read(target / "machine.json")
        root = entry / "submission"
        require(not root.exists() or inventory(root) == generation.get("files"),
                f"Submission changed since generation for {cell_id}")
        digest = verified_packet(run / "blind" / cell_id)["digest"]
        require((machine["rubric"], machine["packet"], machine["artifact"]) == (version, digest, artifact(generation)),
                f"Stale score evidence for {cell_id}")
        review_file = target / "review.json"
        review = read(review_file) if review_file.exists() else None
        if review is not None:
            require((review["rubric"], review["packet"]) == (version, digest), f"Stale visual review for {cell_id}")
            judges.add(tuple(review.get(key) for key in ("model", "effort", "codex")))
        row = {key: generation[key] for key in ("status", "usage", "elapsedMs") if key in generation}
        data.append(dict(cell, **row, **score_cell(**machine, status=generation["status"], review=(review or {}).get("visual"))))
    require(len(judges) <= 1, "Judge configuration changed within the run")
    result = dict(rubric=version, model=plan["model"], effort=plan["effort"], budgetMs=plan["timeoutMs"],
                  judge=next(iter(judges), None), data=data, paired=paired_summary(data))
    write(run / "scores.json", result)
    print(json.dumps(result, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=("capture", "judge", "score"))
    parser.add_argument("--run", type=Path, required=True)
    parser.add_argument("--cell")
    for name, default in (("model", MODEL), ("effort", EFFORT)):
        parser.add_argument(f"--{name}", default=default)
    args = parser.parse_args()
    require(args.phase != "score" or not args.cell, "Score consumes the full paired run")
    run, version = args.run.resolve(), scoring_version()
    plan = read(run / "plan.json")
    briefs = {brief["id"]: brief for brief in study_roster(run, plan, version)}
    cells = [cell for cell in plan["cells"] if not args.cell or cell["id"] == args.cell]
    require(cells, "Unknown cell")
    if args.phase == "score":
        score(run, cells, plan, version)
    elif args.phase == "capture":
        for name in ("blind", "evaluator"):
            (run / name).mkdir(exist_ok=True)
        for cell in cells:
            collect(run, cell["id"], version)
    else:
        args.host_version = command_output("codex", "--version")
        with TemporaryDirectory(prefix="ga-ab-judge-") as scratch:
            for cell in sorted(cells, key=lambda cell: cell["id"]):
                review_cell(run, cell["id"], briefs[cell["brief"]], version, args, Path(scratch))
