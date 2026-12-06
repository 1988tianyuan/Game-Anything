# Harness evaluations

Run these commands from a source checkout with the project's CLI runtime dependencies installed.
The Python studies require Python 3.10 or later. For browser replay, install Python Playwright and run
`python3 -m playwright install chromium`.

| Directory | What it measures or prepares | How to run it |
| --- | --- | --- |
| [interview/](interview/README.md) | Kickoff cases for testing an agent's clarification questions. | List cases with `node eval/interview/run.mjs --list`. Run one with `node eval/interview/run.mjs --case fishing --host codex`. |
| `harness_ab/` | Paired game builds with and without the harness, followed by replay and blind scoring. | With `codex` and `Chromium` available, run `python3 -m eval.harness_ab.generate --out .ga-tmp/harness-ab-run`. Then run `python3 -m eval.harness_ab.evaluate capture --run .ga-tmp/harness-ab-run` and repeat with `judge` and `score`. |
| `agents/` | Legal random, informed and learned policies on staged environments. | With the CLI verification browser available, run `python3 -m eval.agents.study` or select one game with `python3 -m eval.agents.study .ga-tmp/glider-study --only glider`. |
| `octave/` | Adapter for preparing matched harness and control workspaces and staging games for the OCTAVE judge. | Run `python3 -B eval/octave/adapter.py --help` for the `fetch`, `list`, `prepare` and `pack` commands. |

To rerun an agent study that used `ga.baselines.v1`, give the command a new output
directory so it fits v2 models and generates matching candidate policies.

## Model-call fixture

`agents/llm/run/glider/package/` freezes the headless inputs for
`node --test harness/cli/test/model-calls.test.mjs`. To refresh it from the launch game, copy
`ga.json`, `game/ga-kernel.js`, `game/rules.js` and `agents/informed.mjs` from
`games/glider/` into the fixture, preserving relative paths. The test uses the informed
policy on difficulty 1 to exercise prompt compaction over long traces.
