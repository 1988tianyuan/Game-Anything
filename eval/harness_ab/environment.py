"""Measure benchmark rules through a closeable ga_env transport."""

import json
from pathlib import Path
import re
import sys

from .io import REPO, compact, communicate, inside, inventory, read, require, sample_rng
from .replay import read_replay, recorded_moves, text, witness

sys.path.insert(0, str(REPO / "harness/agent-api/python"))
from ga_env import Env

LEAK = re.compile(r"^(answer|answerKey|solution|plan|bestAction|optimalAction|winningPath|hiddenState|privileged)s?$", re.I)
SAMPLES, DECISIONS, ROLLOUTS = 24, 36, 8

def leaks(value):
    if isinstance(value, dict):
        return any(LEAK.fullmatch(key) or leaks(item) for key, item in value.items())
    return isinstance(value, list) and any(map(leaks, value))

def measure(root):
    inventory(root)
    meta, guest = read(root / "submission.json"), Path(__file__).with_name("benchmark-rules.js")
    replay = read_replay(root, meta["replay"])
    command = ["node", "--experimental-vm-modules", "--max-old-space-size=192", guest, inside(root, meta["environment"])]
    with Env(command=command) as env:
        return collect(env.request, env.description, replay)

def collect(request, description, replay):
    difficulties = description.get("difficulties")
    require(isinstance(description.get("capability"), str) and description["capability"].strip()
            and isinstance(difficulties, list) and 2 <= len(difficulties) <= 6
            and all(text(difficulty, 60) for difficulty in difficulties) and len(set(difficulties)) == len(difficulties),
            "Environment must declare a capability and at least two distinct difficulties")

    def reset(seed, difficulty, split="train"):
        request("reset", seed=seed, split=split, difficulty=difficulty)

    def legal():
        actions = request("legal")
        require(isinstance(actions, list) and len(actions) <= 128 and all(text(action, 120) for action in actions)
                and len(actions) == len(set(actions)), "Environment must return unique string action IDs")
        require(witness(request("verify"))["status"] != "playing" or actions, "Playing episode has no legal action")
        return actions

    def step(move):
        require(move in legal(), f"Illegal recorded move {move}")
        request("step", action=move)
        return witness(request("verify"))

    def test(seed, difficulty, split, policy_seed, policy):
        reset(seed, difficulty, split)
        rng = sample_rng(policy_seed)
        start, result, sequence = json.loads(request("observe")), witness(request("verify")), []
        for _ in range(DECISIONS):
            if result["status"] != "playing":
                break
            options = legal()
            move = policy.get((request("observe"), tuple(options)))
            if move not in options:
                move = options[int(next(rng) * len(options))]
            sequence.append(((request("observe"), tuple(options)), move))
            result = step(move)
        return start, result, sequence

    def has_leak(start, _, sequence):
        return leaks(start) or any(leaks(json.loads(key[0])) for key, _ in sequence)

    rows = []
    for tier, difficulty in enumerate(difficulties):
        learned, leak = {}, False
        for trial in range(SAMPLES * ROLLOUTS):
            index, roll = divmod(trial, ROLLOUTS)
            start, result, sequence = test(31001 + index * 13, difficulty, "train", 621 + index * 37 + roll * 193, {})
            leak = leak or has_leak(start, result, sequence)
            reward = 1 if result["status"] == "won" else result["progress"] / 2
            for key, move in sequence:
                stats = learned.setdefault(key, {}).setdefault(move, [0, 0])
                stats[0] += reward
                stats[1] += 1
        ranks = dict(request("collate", actions=list({action for scores in learned.values() for action in scores})))
        policy = {key: min(scores, key=lambda move: (-scores[move][0] / scores[move][1], ranks[move]))
                  for key, scores in learned.items()}
        held, deterministic, differences = [], True, 0
        for index in range(SAMPLES):
            seed, policy_seed = 81101 + index * 17 + tier * 59, 4501 + index * 113
            args = seed, difficulty, "held-out", policy_seed
            start, random, _ = test(*args, {})
            trained = test(*args, policy)
            deterministic = test(*args, policy) == trained and deterministic
            leak = leak or has_leak(*trained)
            reset(seed, difficulty)
            differences += json.loads(request("observe")) != start
            held.append(dict(seed=seed, random=random, trained=trained[1]))
        rows.append(dict(difficulty=difficulty, leak=leak, deterministic=deterministic, differences=differences,
                         trainedStates=len(policy), held=held))

    traces, errors = {}, {}
    for name, actions in (("main", replay["actions"]), ("alternate", replay.get("alternate"))):
        if actions is None:
            continue
        try:
            reset(replay["seed"], difficulties[0])
            before, after = witness(request("verify")), []
            for action in actions:
                for move in recorded_moves(action):
                    step(move)
                after.append(witness(request("verify")))
            traces[name] = dict(before=before, after=after, end=after[-1])
        except ValueError as error:
            errors[name] = str(error)
    return dict(description=description, rows=rows, samples=SAMPLES, maxDecisions=DECISIONS, rollouts=ROLLOUTS,
                traces=traces, traceErrors=errors)

def run_worker(root):
    """Enforce the overall deadline across the Python and Node processes."""
    code, stdout, stderr = communicate([sys.executable, "-m", __spec__.name, str(root)], timeout=90, cwd=REPO)
    require(max(len(stdout), len(stderr)) <= 2 * 1024**2, "Environment output exceeded 2 MiB")
    if code:
        raise ValueError(stderr.decode("utf-8", "replace").strip().rpartition("\n")[-1] or "Environment worker exited")
    return json.loads(stdout)

if __name__ == "__main__":
    try:
        print(compact(measure(Path(sys.argv[1]))))
    except (ValueError, OSError, RuntimeError) as error:
        sys.exit(str(error))
