# Anvil

[中文](https://github.com/21pounder/terminalAgent/blob/main/v2/README.zh-CN.md)

Anvil is an AI coding agent that runs in your terminal. Describe what you want to build or fix, and it can explore the repository, edit files, run checks, and report what changed. Use it to turn a rough idea into a first implementation or to pick up work in an existing codebase.

![Anvil welcome screen showing the active model, workspace, and session status](https://raw.githubusercontent.com/21pounder/terminalAgent/main/v2/assets/anvil-terminal.png)

## Quick Start

```sh
npm install -g @21pounder/anvil
anvil
```

Requires Node.js 22 or later. The npm command will work after publication. To install today, [build from a Git checkout](#from-a-git-checkout).

## What Anvil can do

- **Work in your repository.** Read and search files, apply edits, run shell commands and tests, and review diffs in the terminal.
- **Pick up where you left off.** Resume a saved session with `anvil -c`. Long sessions can compact earlier messages, while project memory and a task list carry useful context forward.
- **Delegate and extend.** Run background subagents, define reusable skills and slash commands, connect MCP servers, and configure lifecycle hooks and plugins.
- **Choose your model.** Use a built-in provider or an OpenAI-compatible gateway. Review account and model selection, token usage, and cost from the terminal.
- **Stay in the terminal.** Navigate slash commands and file suggestions with the keyboard, reference files with `@`, interrupt a turn with Esc, or run a one-shot task from a script.

## Installation

### From a Git checkout

Use Node.js **22 or later**, npm, Git, and an API key for your chosen provider. From a checkout of `main`, build and install the CLI globally:

```sh
git clone --branch main https://github.com/21pounder/terminalAgent.git
cd terminalAgent/v2
npm ci
npm pack
npm install -g ./21pounder-anvil-2.0.0.tgz
anvil --version
```

For development, run `npm run dev` in `v2/`. If another executable is named `anvil`, check which one your shell resolves with `Get-Command anvil -All` in PowerShell or `command -v anvil` in a Unix shell.

### Which installation method should I use?

| Method | When to use it | Where the command comes from |
| --- | --- | --- |
| Git clone + npm pack | Install from the repository today, use a specific commit, or build your own changes | npm installs a local build of the checked-out source |
| npm registry | Install on another machine without cloning or building, once a public package is available | npm downloads `@21pounder/anvil` from the registry |

### Updates and removal

For a later source update, pull the desired branch, run `npm ci` and `npm pack` again, then install the newly generated tarball using its printed filename. After a registry release, rerun the registry command to update. Run `npm uninstall -g @21pounder/anvil` to remove the executable. Local session and account files remain on disk.

The same Git clone steps work with `--branch v2`. Both branches use the same Anvil documentation. Run npm commands from `terminalAgent/v2`; the repository root also contains the original implementation.

## Usage

Open the project directory you want Anvil to work in and run `anvil`. On first launch, choose a provider and enter your API key. For a compatible gateway, choose **Custom gateway (OpenAI-compatible)** and enter the provider's API base URL and model. Review the folder trust prompt before loading project settings and hooks.

```sh
anvil
anvil -c
anvil --help
anvil "Run the tests and explain any failures without editing files."
```

| Input | What it does |
| --- | --- |
| `/help` | Lists supported commands |
| `/account`, `/model` | Opens account or model selection |
| `/resume`, `/compact` | Opens a saved session or compresses current context |
| `/memory`, `/cost` | Shows project memory or usage |
| `@path` | Finds and inserts a file reference |
| `Esc` | Interrupts the current turn |

Type `/` to browse commands or filter by prefix, then select with the arrow keys and confirm with Enter. For `@` file suggestions, use Left/Right to select and Tab to complete. `ANVIL.md` holds project instructions. Settings and hooks live under `.anvil/`; user configuration lives under `~/.anvil/`. See the [security policy](https://github.com/21pounder/terminalAgent/blob/main/v2/SECURITY.md) for folder trust and permissions.

### A first coding session

1. Start `anvil` in the repository. Ask it to locate the entry point, summarize the relevant files, and identify the test command.
2. Give it a concrete task and acceptance criteria. For example, ask it to fix empty-input handling, preserve the public API, and run the relevant tests.
3. Use `@src/` to add a file reference as you compose a message. Use `/diff` to inspect changes and ask for the exact checks run and their results.
4. Use `/exit` to leave. Return to the same directory and run `anvil -c` to continue the latest session, or use `anvil --continue <id>` to select one.

### Configuration and extensions

| What you want to configure | Where to do it |
| --- | --- |
| Model accounts and API credentials | Onboarding or `/account`. The system keychain is preferred where available, with a local configuration fallback |
| Shared and personal project instructions | `ANVIL.md`, `ANVIL.local.md`, and `~/.anvil/ANVIL.md`. Anvil collects instructions from the Git root toward the current directory |
| Permission rules | `~/.anvil/settings.json`, `.anvil/settings.json`, and `.anvil/settings.local.json`. Inspect active settings with `/config` or `/permissions` |
| MCP servers | User or project `.anvil/mcp.json` with an `mcpServers` object. Inspect status with `/mcp` |
| Hooks, custom agents, skills, and commands | `.anvil/hooks.json`, `.anvil/agents/`, `.anvil/skills/<name>/SKILL.md`, and `.anvil/commands/` |
| Plugins | Manage local or Git-based plugins with `anvil plugin add <git-url-or-path>` and `anvil plugin list` |

Review the scope of the default mode before delegating edits. Ordinary commands and in-workspace edits can run directly. Defined cases such as out-of-workspace file writes, credential-file access, and MCP calls are subject to permission rules. Shift+Tab toggles default and bypass mode. The optional OS shell sandbox is available on macOS and Linux. See the [security policy](https://github.com/21pounder/terminalAgent/blob/main/v2/SECURITY.md).

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| `anvil` is missing or opens a different program | Check `npm prefix -g` and shell command resolution. On Windows the npm prefix should be in PATH. On Unix, check the prefix's `bin` directory |
| npm returns E404 for the scoped package | Use the Git clone and local tarball method until the package is publicly available |
| Model list is empty or authentication fails | Check the provider, key, and base URL in `/account`. For a custom gateway, verify the OpenAI-compatible endpoint and the exact model ID it accepts |
| A saved session is missing | Run `anvil` from the same workspace and check `/resume`. Sessions are stored under the workspace's `.anvil/sessions/` |
| A skill, hook, or MCP tool is unavailable | Use `/skills`, `/hooks`, `/mcp`, and `/doctor` to check what loaded. Confirm the configuration path and workspace trust |

## Architecture and technology stack

The terminal UI streams model responses from the agent loop. When a model requests a tool, the runtime checks permissions, executes the tool, and feeds the result back to the model. Session events are saved locally for resumption.

| Layer | Technology and source |
| --- | --- |
| CLI and runtime | Node.js 22+, strict TypeScript with ES modules, `tsx` for local development, `tsc` for builds · [`src/index.ts`](https://github.com/21pounder/terminalAgent/blob/main/v2/src/index.ts), [`src/cli/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/cli/) |
| Terminal UI | React and Ink for rendering, input, pickers, streaming output, and diffs · [`src/tui/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/tui/) |
| Agent and model clients | Streaming model adapters, tool-call loop, background tasks, context compaction · [`src/client/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/client/), [`src/agent/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/agent/) |
| Tools and integrations | Zod schemas, MCP SDK, and JSON-RPC for language servers · [`src/tools/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/tools/), [`src/mcp/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/mcp/), [`src/lsp/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/lsp/) |
| Local state | JSONL session events, JSON state snapshots, and Markdown memory · [`src/session/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/session/), [`src/memory/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/memory/) |
| Tests and lint | Vitest, ink-testing-library, and ESLint · [`tests/`](https://github.com/21pounder/terminalAgent/tree/main/v2/tests/), [`eslint.config.js`](https://github.com/21pounder/terminalAgent/blob/main/v2/eslint.config.js) |

### How a turn runs

1. The CLI resolves the working directory, credentials, and enabled extensions. It loads project instructions and locates any session being resumed.
2. The agent builds the request from instructions, conversation history, and available tools. Model output is streamed to the TUI or printed in one-shot mode.
3. The runtime validates tool inputs and checks permissions. File, shell, and external-tool results are added to the conversation so the model can act on them or report an error.
4. Session state records progress. Context compaction summarizes older material as the session grows, and large outputs can be saved to disk for later retrieval. Background results can return to the main session while work continues.

The source tree also includes `src/permissions/` for approval decisions, `src/hooks/` for lifecycle integration, `src/config/` for accounts and settings, and `src/commands/` for slash commands. Benchmarks and their runners are kept in `evals/`; their results depend on the selected model and test environment.

See the [architecture overview](https://github.com/21pounder/terminalAgent/blob/main/v2/docs/architecture/overview.md), [runtime documentation](https://github.com/21pounder/terminalAgent/blob/main/v2/docs/harness/README.md), and [evaluation suite](https://github.com/21pounder/terminalAgent/blob/main/v2/evals/README.md).

## Contributing and reporting issues

1. Create a branch from `main`, install dependencies in `v2/` with `npm ci`, and launch the CLI with `npm run dev`.
2. Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`. For a focused run, use `npm test -- src/cli/help.test.ts`.
3. Open a focused pull request. Explain the change and how you tested it, link the related issue, and include a terminal screenshot or recording for visible UI changes.

Search [existing issues](https://github.com/21pounder/terminalAgent/issues) before [opening one](https://github.com/21pounder/terminalAgent/issues/new). For a bug, include the Anvil and Node.js versions, OS, terminal, reproduction steps, and expected and actual behavior. Remove API keys and private data from logs. For a feature request, describe the workflow and where you get stuck. Send security reports through the channel in the [security policy](https://github.com/21pounder/terminalAgent/blob/main/v2/SECURITY.md). See the [contributing guide](https://github.com/21pounder/terminalAgent/blob/main/v2/CONTRIBUTING.md) and [code of conduct](https://github.com/21pounder/terminalAgent/blob/main/v2/CODE_OF_CONDUCT.md).

## Repository versions

| Version | Source and documentation |
| --- | --- |
| **Anvil v2** | The terminal coding agent documented here. The TypeScript package lives in `v2/` on [main](https://github.com/21pounder/terminalAgent/tree/main/v2) and [v2](https://github.com/21pounder/terminalAgent/tree/v2/v2) |
| **Terminal Coding Agent v1** | The original TypeScript agent based on Claude Agent SDK. See the [original source and English README](https://github.com/21pounder/terminalAgent/tree/aa1ce171668aa5a5b3e8d9a536f615a82503358f) or [original Chinese README](https://github.com/21pounder/terminalAgent/blob/aa1ce171668aa5a5b3e8d9a536f615a82503358f/README_CN.md) |
| **Rust edition** | [rust-terminal-coding-agent](https://github.com/21pounder/rust-terminal-coding-agent) |

## Support Anvil

If Anvil helps with your work, you can support its development via **TRON (TRC20)**.

`TN9o73UstatMsiLTxrrbityhpv43WV8EsJ`

<img src="https://raw.githubusercontent.com/21pounder/terminalAgent/main/v2/assets/trc20-qr.png" alt="Anvil donation address QR code for TRON (TRC20)" width="180" />

## License

The repository root on `main` contains the [Apache License 2.0](https://github.com/21pounder/terminalAgent/blob/main/LICENSE). The Anvil package in `v2/` includes its [MIT license and copyright notice](https://github.com/21pounder/terminalAgent/blob/main/v2/LICENSE).
