# Anvil v2

English · [中文](./README_CN.md)

Anvil is a terminal coding agent for exploring repositories, editing code, and running tests. It supports resumable sessions, project memory, subagents, and keyboard navigation for slash commands and `@` file references. The source lives in the `v2/` directory on the `v2` branch.

## Quick start

Requires Node.js 20 or later.

```sh
git clone --branch v2 https://github.com/21pounder/terminalAgent.git
cd terminalAgent/v2
npm ci
npm run dev
```

On first launch, select a model provider and enter your API key. For an OpenAI-compatible gateway, choose **Custom gateway** and enter its base URL and model.

## Versions

| Version | Source and documentation |
| --- | --- |
| **Anvil v2** | [Source and setup guide](https://github.com/21pounder/terminalAgent/tree/v2/v2) · [中文文档](https://github.com/21pounder/terminalAgent/blob/v2/v2/README.zh-CN.md) |
| **Terminal Coding Agent v1** | Original TypeScript implementation based on Claude Agent SDK. [Source snapshot](https://github.com/21pounder/terminalAgent/tree/aa1ce171668aa5a5b3e8d9a536f615a82503358f) · [English docs](https://github.com/21pounder/terminalAgent/blob/aa1ce171668aa5a5b3e8d9a536f615a82503358f/README.md) · [中文文档](https://github.com/21pounder/terminalAgent/blob/aa1ce171668aa5a5b3e8d9a536f615a82503358f/README_CN.md) |
| **Rust edition** | [21pounder/rust-terminal-coding-agent](https://github.com/21pounder/rust-terminal-coding-agent) |
