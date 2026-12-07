# Host entries and independent review

## Choose your coding agent

Use Node.js 20.10 or later. For a packaged install, get the release archive and run these commands
with the flag for your tool.

```sh
mkdir -p "$HOME/my-games"
cd "$HOME/my-games"
npm i --prefix . --ignore-scripts /path/to/game-anything.tgz
bash node_modules/game-anything/scripts/install.sh . --codex
npx playwright install chromium
npx ga where
npx ga doctor
```

`npm i` installs the CLI and skill files. The installer adds workspace instructions and host
skill links. You can also point your agent directly to
`node_modules/game-anything/harness/skills/game-anything/SKILL.md`.

From a source checkout, run the installer with the same host flag.

```sh
bash scripts/install.sh "$HOME/my-games" --codex
cd "$HOME/my-games"
npx playwright install chromium
npx ga doctor
```

Open that folder as a workspace in your agent. The installer preserves existing instructions.
Describe your game in one sentence. If you set `PLAYWRIGHT_BROWSERS_PATH`, use the same setting
for installation and checks.

| Tool | Flag | How to start |
| --- | --- | --- |
| Codex | `--codex` | Open the folder in the app or run `codex` there. |
| WorkBuddy | `--workbuddy` | Open the local folder in the WorkBuddy desktop app. Check sign-in there. |
| Claude Code | `--claude` | Run `claude` in the folder. |
| Gemini CLI | `--gemini` | Run `gemini` and trust the workspace. |
| Cursor | `--cursor` | Open the folder and start an Agent session. |
| OpenCode | `--opencode` | Run `opencode` and describe the game in chat. `/game-anything` also opens the workflow. |
| GitHub Copilot | `--copilot` | Open the workspace as a Git repo in a Copilot client that reads project skills. |
| nanobot | `--nanobot` | Open the folder as the nanobot project. nanobot skips linked skills, so this flag copies them into `.agents/skills`; Codex reads the same copies. Rerun it after an upgrade to refresh them. |

The setup check lists all supported tools. Focus on the CLI runtime, the local browser and the host you selected. Code-drawn art works locally. Open assets need a usable license. Generated media is optional and depends on the tools available to your agent.

If your host cannot find the skill, open `node_modules/game-anything/harness/skills/game-anything/SKILL.md` directly.

## Plugin manifests and templates

Edit [manifest.json](manifest.json) for the shared metadata and host settings. Keep its
version in sync with `package.json`. Set `homepage` there once a public URL is available.
Run `node scripts/sync-host-manifests.mjs` from the source checkout to regenerate the six
host manifests. Run `node scripts/sync-host-manifests.mjs --check` to check for drift.

| Host | Entry in the source checkout | How it is used |
| --- | --- | --- |
| Claude Code | `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` | The repository is both the marketplace and the plugin selected by `source: "./"`. |
| Codex | `.codex-plugin/plugin.json` | The Codex compatibility manifest is relative to the plugin root, which is this repository. |
| CodeBuddy / WorkBuddy Code | `.codebuddy-plugin/plugin.json` and `.codebuddy-plugin/marketplace.json` | The repository is both the marketplace and the plugin selected by `source: "./"`. |
| Gemini CLI | `gemini-extension.json` and `integrations/templates/GEMINI.md` | Gemini finds the root manifest and loads the nested context file. The workspace installer also copies it to `GEMINI.md`. |
| Cursor | `integrations/templates/game-anything.mdc` | The installer copies it to `.cursor/rules/game-anything.mdc` in the target workspace. |
| OpenCode | `integrations/templates/game-anything.md` | The installer copies it to `.opencode/commands/game-anything.md` in the target workspace. |

The [templates directory](templates/) also holds the shared `AGENTS.md` and the workspace
instructions for the three hosts that use project instructions files.

## Show and review a Game-Anything build

Use the same [start skill](../harness/skills/ga-start/SKILL.md) on every host. Open `ga checkpoint` in a
long-running terminal. Share its review URL and revision. For the style review, show the actual
mock-up in chat if the client supports it and include its path. For the two-minute round, share
the review page and the two locale links it provides. Keep the server up while the owner
plays. A loopback URL works on the machine running the server. If the owner is on another
machine, use an existing workspace preview they can reach or give them a local launch
command and the still. Local evidence stays in the workspace.

| Host | Show the owner | Tools to check before planning | Fresh session |
| --- | --- | --- | --- |
| Codex | Open the review page in the browser if connected. Show the still in chat where supported. In the CLI, give the URL and absolute PNG path. | Check for an enabled image tool, a connected browser or local Chromium, and the ability to spawn agents in this session. | Run with `--host codex --run --trusted-package`. |
| Claude Code | Share the review URL and image path in the terminal. Open the page in a local browser and show the still if the client can render it. | Use local Chromium or a configured browser tool. Check for a configured image provider and the Agent tool before assigning work. | Run with `--host claude --run --trusted-package`. |
| WorkBuddy | Show the page in the desktop preview if it can reach the URL. Use the chat image preview if available, then give the URL and path. | Check which desktop tools the session exposes. Try the image, browser and delegation paths the build would use. The bundled CLI may expose different tools. | Run with `--host workbuddy --run --trusted-package` if the bundled CLI works. Otherwise open a new desktop chat and use manual review. |
| Gemini CLI | Print the URL, revision and absolute image path. Ask the owner to open the page in their browser. | Use local Chromium or a configured browser extension. Check for an image provider and enabled subagents before assigning work. | Start a new `gemini` process in the printed folder and use manual review. |
| Cursor | Open the review URL in Agent's browser if available. Share the link and show or open the still in the editor. | Check for browser, image generation and subagents in the current Cursor client. Use local Chromium when the harness needs it. | Open a new Agent chat in the printed folder and use manual review. |
| OpenCode | Give the URL and image path in the terminal. Open the page in a local browser. | Try local Chromium or a configured browser tool. Check for a working image provider and whether the task tool can start a subagent. | Start a new `opencode` session in the printed folder and use manual review. |
| GitHub Copilot | Give the review URL and PNG path. Open the page and still in the editor or browser where available. | Try local Chromium or a connected browser. Image and delegation tools depend on the Copilot client and workspace. | Open a new Copilot chat or CLI session in the printed folder and use manual review. |

Feed the studio planner capabilities actually measured in this workspace. Only attest image,
video or mesh generation after a working provider has been confirmed. Check that the owner
wants generated assets before choosing that route. Code-drawn and licensed pack assets give
the team a local option. If the host lacks subagents, one builder can fill several production
roles. Start reviews in fresh sessions and keep the builder's chat out of their context.

The `--workbuddy` install option writes the CodeBuddy-compatible workspace entry.
The automated `workbuddy` session uses the bundled CLI. Standalone `CodeBuddy`
can use the manual review flow when it can read the workspace entry.

## Same-host independent review

In an installed workspace, give each review its own context and use the real builder ID.
The manual command works across these hosts. Reviewers can also be separate people
following the generated prompt. If your host supports review execution, replace
`--host manual` with its flags in the table above.

For manual review, prepare one ticket for each review:

```sh
npx ga session review <game> --builder <builder-id> --host manual
npx ga session art-review <game> --builder <builder-id> --host manual
npx ga session blind <game> --host manual
```

Open a fresh session in the working folder printed by the command. Give it the printed
prompt and let it save the requested report. The blind reviewer uses the isolated game
copy. Import each finished report with
`npx ga session <review|art-review|blind> <game> --finish <session.json>`.
When a review cannot open or play the current build, keep the result pending and identify the
blocker.

### Any other agent CLI

Set `GA_AGENT_COMMAND` to the agent CLI command. The prompt is appended as the last
argument. The command runs in `GA_REVIEW_CWD` and can write its final message to
`GA_REVIEW_OUT`. The adapter passes `--model` in `GA_AGENT_MODEL` when supplied.
[Session adapter environment](../harness/cli/lib/session.mjs)

```sh
export GA_AGENT_COMMAND='my-agent run --yes'
npx ga session blind my-game --host command --run --trusted-package
```

## Model hosts

First-look (`--firstlook-provider`), visual judge (`--judge-host`), independent
review sessions (`--host`), arena policies (`--policies`) and evolution
(`--reviser`) accept `codex`, `claude` and `command:<argv>`. For example:

```sh
npx ga verify my-game --only firstlook --firstlook-provider 'command:["node","/absolute/path/judge.mjs"]'
npx ga evolve my-game --reviser 'command:node /absolute/path/reviser.mjs'
```

The command is an executable and argument vector, with no shell expansion.
Arena accepts a JSON list of policy strings when an argument contains commas.
The host reads the prompt on stdin and emits one JSON value on stdout before the
timeout. Use a JSON array for arguments with spaces or punctuation. Screenshot
reviews supply `GA_REVIEW_DIR` with `prompt.md`, `schema.json` and `images/`.
Return an object matching the schema. First-look treats invalid responses and a
judge that accepts its planted wrong answer as pending. Independent sessions still
need the linked browser preflight and real evidence. The command is selected by
the operator and receives only standard environment values and operation metadata.

`ga doctor` lists installed model hosts and the configured `GA_HOST_ADAPTER`
shortcut. Setting that variable to an operator-owned JSON file with
`{"version":1,"command":["node","./judge.mjs"]}` enables the bare `command`
host for model calls such as first-look and arena policies. Use `inherit` to
name any additional environment variables the adapter needs.
Existing screenshot integrations can also use `GA_REVIEW_COMMAND` and
`GA_REVIEW_OUT`.
