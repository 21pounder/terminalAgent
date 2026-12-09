# Anvil

[中文](./README.zh-CN.md) · [Repository home](../README.md) · [Issues](https://github.com/21pounder/terminalAgent/issues)

Anvil is an AI coding agent that runs in your terminal. Describe what you want to build or fix, and it can explore the repository, edit files, run checks, and report what changed. Use it to turn a rough idea into a first implementation or to pick up work in an existing codebase.

![Anvil welcome screen showing the active model, workspace, and session status](./assets/anvil-terminal.png)

## What Anvil can do

- **Work in your repository.** Read and search files, apply edits, run shell commands and tests, and review diffs in the terminal.
- **Pick up where you left off.** Resume a saved session with `anvil -c`. Long sessions can compact earlier messages, while project memory and a task list carry useful context forward.
- **Delegate and extend.** Run background subagents, define reusable skills and slash commands, connect MCP servers, and configure lifecycle hooks and plugins.
- **Choose your model.** Use a built-in provider or an OpenAI-compatible gateway. Review account and model selection, token usage, and cost from the terminal.
- **Stay in the terminal.** Navigate slash commands and file suggestions with the keyboard, reference files with `@`, interrupt a turn with Esc, or run a one-shot task from a script.

## Installation

Use Node.js **22 or later**, npm, Git, and an API key for your chosen provider. From a checkout of `main`, build and install the CLI globally:

```sh
git clone --branch main https://github.com/21pounder/terminalAgent.git
cd terminalAgent/v2
npm ci
npm pack
npm install -g ./21pounder-anvil-2.0.0.tgz
anvil --version
```

Once the package is published to npm, the registry install command is `npm install -g @21pounder/anvil`. For development, run `npm run dev` in `v2/`. If another executable is named `anvil`, check which one your shell resolves with `Get-Command anvil -All` in PowerShell or `command -v anvil` in a Unix shell.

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

Type `/` to browse commands or filter by prefix, then select with the arrow keys and confirm with Enter. For `@` file suggestions, use Left/Right to select and Tab to complete. `ANVIL.md` holds project instructions. Settings and hooks live under `.anvil/`; user configuration lives under `~/.anvil/`. See the [security policy](./SECURITY.md) for folder trust and permissions.

## Architecture and technology stack

The terminal UI streams model responses from the agent loop. When a model requests a tool, the runtime checks permissions, executes the tool, and feeds the result back to the model. Session events are saved locally for resumption.

| Layer | Technology and source |
| --- | --- |
| CLI and runtime | Node.js 22+, strict TypeScript with ES modules, `tsx` for local development, `tsc` for builds · [`src/index.ts`](./src/index.ts), [`src/cli/`](./src/cli/) |
| Terminal UI | React and Ink for rendering, input, pickers, streaming output, and diffs · [`src/tui/`](./src/tui/) |
| Agent and model clients | Streaming model adapters, tool-call loop, background tasks, context compaction · [`src/client/`](./src/client/), [`src/agent/`](./src/agent/) |
| Tools and integrations | Zod schemas, MCP SDK, and JSON-RPC for language servers · [`src/tools/`](./src/tools/), [`src/mcp/`](./src/mcp/), [`src/lsp/`](./src/lsp/) |
| Local state | JSONL session events, JSON state snapshots, and Markdown memory · [`src/session/`](./src/session/), [`src/memory/`](./src/memory/) |
| Tests and lint | Vitest, ink-testing-library, and ESLint · [`tests/`](./tests/), [`eslint.config.js`](./eslint.config.js) |

See the [architecture overview](./docs/architecture/overview.md), [runtime documentation](./docs/harness/README.md), and [evaluation suite](./evals/README.md).

## Contributing and reporting issues

1. Create a branch from `main`, install dependencies in `v2/` with `npm ci`, and launch the CLI with `npm run dev`.
2. Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`. For a focused run, use `npm test -- src/cli/help.test.ts`.
3. Open a focused pull request. Explain the change and how you tested it, link the related issue, and include a terminal screenshot or recording for visible UI changes.

Search [existing issues](https://github.com/21pounder/terminalAgent/issues) before [opening one](https://github.com/21pounder/terminalAgent/issues/new). For a bug, include the Anvil and Node.js versions, OS, terminal, reproduction steps, and expected and actual behavior. Remove API keys and private data from logs. For a feature request, describe the workflow and where you get stuck. Send security reports through the channel in the [security policy](./SECURITY.md). See the [contributing guide](./CONTRIBUTING.md) and [code of conduct](./CODE_OF_CONDUCT.md).

## Support Anvil

If Anvil helps with your work, you can support its development via **TRON (TRC20)**.

`TN9o73UstatMsiLTxrrbityhpv43WV8EsJ`

<img src="./assets/trc20-qr.png" alt="Anvil donation address QR code for TRON (TRC20)" width="180" />

## License

[MIT](./LICENSE).
