"""Render the benchmark's recorded gate, arena and curriculum results as Markdown."""

import json
import os
import sys
from pathlib import Path

def load(folder, name):
    return json.loads((folder / f"{name}.json").read_text())

def table(headers, alignment, rows):
    for row in (headers, alignment, *rows):
        print("| " + " | ".join(row) + " |")
def win_cell(record):
    lo, hi = record["interval"]
    return f'{record["wins"]}/{record["n"]} {record["rate"]:.1%} [{lo:.1%}, {hi:.1%}]'

def delta_cell(record):
    lo, hi = record["interval"]
    return f'{100 * record["delta"]:+.1f} [{100 * lo:+.1f}, {100 * hi:+.1f}]'

def curriculum_rows(summary):
    for row in summary:
        curve = row["curriculum"]
        difficulty = ", ".join(str(point["difficulty"]) for point in curve["random"]["curve"])
        cells = []
        for key in ("random", "q", "informed"):
            wins = ", ".join(str(point["wins"]) for point in curve[key]["curve"])
            selected = curve[key]["selected"]
            cells.append(f'{wins} ({selected if selected is not None else "—"})')
        yield row["id"], difficulty, *cells

def render(folder, report_dir):
    """Print the study report from recorded results."""
    gates = load(folder, "eligibility")
    summary = load(folder, "summary")
    blocked_rows = load(folder, "blocked") if (folder / "blocked.json").exists() else []
    blocked = {row["id"]: row["reason"] for row in blocked_rows}
    passed = {row["id"] for row in gates if row["status"] == "PASS"}
    measured = {row["id"] for row in summary}
    assert not measured & blocked.keys() and measured | blocked.keys() == passed
    print("# Agent growth across Game-Anything environments\n")
    positive = [row["id"] for row in summary if row["effects"]["q vs random"]["interval"][0] > 0]
    evolved = [row["id"] for row in summary if row["effects"]["evolved vs random"]["interval"][0] > 0]
    if summary:
        print(
            f"Tabular Q-learning improved held-out verifier success over legal random with a "
            f"positive 95% paired interval in **{len(positive)}/{len(summary)}** environments"
            + (f' ({", ".join(positive)}).' if positive else ".")
            + f" The policy selected on the promotion folds improved over its random starting policy "
            f"in **{len(evolved)}/{len(summary)}**"
            + (f' ({", ".join(evolved)}).' if evolved else ".")
        )
    else:
        print("No environment completed all policy trials.")
    print("\n## Eligibility\n")
    table(("Package", "`env`", "Gate evidence"), ("---",) * 3,
          [(row["id"], row["status"], row["summary"].replace("|", "\\|")) for row in gates])
    if blocked:
        print("\nThe following packages passed the gate and then failed during policy trials. Their failed stages are recorded without a final rate.\n")
        for game, reason in blocked.items():
            print(f"- **{game}** — `{reason}`")
    print("\n## Held-out verifier success\n")
    print("Each cell shows wins / distinct seeds, win rate and pointwise Wilson 95% interval.")
    difficulty = ("With `--window-tier`, each environment uses the lowest tier witnessed by its env gate."
                  if any(row.get("windowWitnesses") for row in summary)
                  else "Each environment uses its manifest's default difficulty.")
    print(difficulty, "The study uses the first declared scenario, or the default scenario when the "
          "manifest has no list. All measured scenarios had one seat.\n")
    policies = {"random": "Random", "greedy": "Greedy", "informed": "Informed", "q": "Q-learning", "evolved": "Evolved"}
    table(("Package", "Scenario / difficulty", *policies.values()), ("---", "---", *["---:"] * len(policies)),
          [(row["id"], f'{row["scenario"]} / {row["difficulty"]}',
            *(win_cell(row["rates"][policy]) for policy in policies)) for row in summary])

    print("\n## Paired differences\n")
    print("Values are percentage points with pointwise 95% bounded Hoeffding intervals. "
          "Each pair uses the same task seed. The promoted-generation column records selection-fold decisions. "
          "When neither proposal passes, the evolved arm reuses the random policy and its exact trajectories. "
          "For those identical arms the zero difference is by construction.\n")
    effects = ["q vs random", "q vs greedy", "q vs informed", "evolved vs random"]
    table(("Package", "Train episodes / decisions", "Q − random", "Q − greedy", "Q − informed",
           "Evolved − random", "Promoted generations"), ("---", *["---:"] * 5, "---"),
          [(row["id"], f'{row["trainN"]} / {row["decisions"]}', *(delta_cell(row["effects"][key]) for key in effects),
            ", ".join(str(i) for i, accepted in enumerate(row["selected"], 1) if accepted) or "None") for row in summary])

    unchanged = [row["id"] for row in summary
                 if all(row["effects"][key]["delta"] <= 0 for key in ("q vs random", "evolved vs random"))]
    inconclusive = [row["id"] for row in summary
                    if row["id"] not in set(positive) | set(evolved) | set(unchanged)]
    if unchanged:
        print("\nNeither learner increased the measured win rate over random in " + ", ".join(unchanged) + ".")
    if inconclusive:
        print("\nObserved increases over random had intervals crossing zero in " + ", ".join(inconclusive) + ".")

    print("\n## Curriculum window\n")
    print("`ga window` uses 32 training seeds per difficulty. The cells show verifier wins in "
          "ascending difficulty order. The selected band is the in-window rate closest to 40%. "
          "An em dash means no rate landed in [20%, 80%]. The Q curve can overlap the learner's "
          "training seeds. These descriptive curves do not choose the final evaluation difficulty. "
          "The raw JSON records the Wilson 95% intervals, full windows and selected bands.\n")
    table(("Package", "Difficulty order", "Random wins (selected)", "Q-learning wins (selected)",
           "Informed wins (selected)"), ("---",) * 5, curriculum_rows(summary))

    print("\n" + f"""## Method

1. Stage the market fixture and the launch packages under `games/`. Generate fresh plain, realtime and 3D packages with `ga init`. Run the `env` gate on each staged package, serially in the verification browser. Gate probes qualify packages, and their held-out seeds are excluded from arena evaluation. All policy trials run headless.
2. Call `harness/agent-api/baselines/train.py` once per eligible package. It explores 768 distinct train seeds for market and 256 for each other package. From the same data it fits the greedy mean immediate-reward table and the tabular Q learner (discount 0.9, learning rate 0.22). Numeric feature buckets for the market fixture and templates are in `study.py`. Random samples legal actions. Informed uses the package's public-observation policy or the template heuristics in `policies/`.
3. Start promotion from the same random policy. The first proposal exports the trained Q table. The second adds a small action-level terminal-return correction estimated from the incumbent's training examples. The reviser sees training evidence on the first 16 train seeds. The two promotion folds have 128 distinct seeds each after the entire fit sample in the training shuffle, or use `validation` when declared. The native promotion rule uses a 95% familywise budget across both comparisons. Neither candidate generation nor promotion uses held-out arena results.
4. Freeze the policies and play 128 seeds from the held-out shuffle at offset 1024. `ga arena` runs four batches of 32 with identical task order and policy RNG schedule across arms within each batch. A seed contributes +1 when only the learned arm succeeds, −1 when only the reference succeeds, and zero on agreement. Report pointwise 95% intervals and avoid a cross-game aggregate since rewards and game dynamics differ. The claims concern these single-seat scenarios, the declared difficulty and these policy implementations.
5. Independently finish a training-split episode through `harness/agent-api/python/ga_env.py` for each eligible package. Replay the client's moves in a fresh runtime session and require exact agreement with the terminal verifier. This is a transport check with a separate policy RNG.

## Reproduce

From the repository root with Node.js 20.10+, Python 3.10+ and the verification browser:

```bash
npm ci
npx playwright install chromium
python3 -m eval.agents.study
```

The runner uses a fresh directory under `.ga-tmp/` and prints its path. Pass a fresh output directory as the first argument to choose a location. To resume an interrupted run without refitting completed policies, repeat that path with `--resume`. It produces raw JSON and a rendered copy of this report. The CLI command ledger records the exact arguments, model environment variable and exit status. The verification browser runs serially for eligibility. Training, promotion, curriculum and evaluation use the CLI arena and Python policies.

Use `--only` after an explicit output directory to select package IDs. If local input overrides exist in `eval/agents/snapshots/`, `--live` selects current package sources. Add `--window-tier` to use the lowest difficulty witnessed by the env gate.

Each completed package directory contains seed lists, frozen tables, promotion records, curriculum results, the .py transport replay and per-seed arena outcomes including verifier scores and episode lengths. Gate JSON records parity steps. The summary records hashes of each benchmarked manifest, rules and kernel. [Eligibility]({os.path.relpath(folder / "eligibility.json", report_dir)}), [aggregate data]({os.path.relpath(folder / "summary.json", report_dir)}), [CLI ledger]({os.path.relpath(folder / "commands.json", report_dir)}), [runtime provenance]({os.path.relpath(folder / "provenance.json", report_dir)}).
""".strip())


if __name__ == "__main__":
    render(Path(sys.argv[1]), Path(sys.argv[2] if len(sys.argv) > 2 else "docs"))
