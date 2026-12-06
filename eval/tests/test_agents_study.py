"""Check promotion recovery and frozen candidate replay."""

from argparse import Namespace
import json
import subprocess
import sys

import pytest

from eval.agents.policies.reviser import revise
from eval.agents.study import Study
from eval.harness_ab.io import REPO, read


def test_promotion_resumes_after_two_interrupted_attempts(tmp_path, monkeypatch):
    directory = tmp_path / "results" / "glider"
    args = Namespace(output=tmp_path, staged=None, resume=True)
    attempts = []

    def evolve(package, attempt, *args):
        attempts.append(attempt)
        with (attempt / "selection.jsonl").open("x", encoding="utf-8") as log:
            log.write(attempt.name + "\n")
        if len(attempts) < 3:
            raise KeyboardInterrupt
        return {"champion": "candidate"}

    monkeypatch.setattr(Study, "evolve", staticmethod(evolve))
    directory.mkdir(parents=True)
    for _ in range(2):
        with pytest.raises(KeyboardInterrupt):
            Study(args).promote(tmp_path, directory)
    assert Study(args).promote(tmp_path, directory) == {"champion": "candidate"}
    assert [attempt.name for attempt in attempts] == ["evolution", "evolution-retry", "evolution-retry-2"]
    for attempt in attempts:
        assert (attempt / "selection.jsonl").read_text(encoding="utf-8") == attempt.name + "\n"


@pytest.mark.parametrize("version", ["v1", "v2"])
def test_generated_candidate_validates_and_replays_trained_slots(tmp_path, version):
    action_space = read(REPO / "harness/cli/test/fixtures/env-v2/ga.json")["env"]["actionSpace"]
    policy = tmp_path / "candidate.py"
    model = {
        "format": f"ga.baselines.{version}", "features": [],
        "qLearning": {"states": {"[]": {"1:send": 10, "0:wait": 1}}, "prior": {}},
    }
    revise(policy, 1, model, [])
    requests = [
        {"op": "reset", "policySeed": 7},
        {"op": "act", "observation": {}, "legal": [{"id": "send", **action_space["send"]}, {"id": "wait"}]},
    ]
    run = subprocess.run([sys.executable, "-B", policy], input="\n".join(map(json.dumps, requests)) + "\n",
                         capture_output=True, text=True, timeout=10)
    if version == "v1":
        assert run.returncode != 0
        assert run.stdout == ""
        assert "ga.baselines.v1: action slots are ambiguous" in run.stderr
    else:
        assert run.returncode == 0, run.stderr
        assert [json.loads(line) for line in run.stdout.splitlines()] == [
            None, {"id": "send", "params": {"chips": [2, 2, 2], "word": "aa"}},
        ]
