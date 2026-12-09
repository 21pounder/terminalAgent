# Anvil

[English](https://github.com/21pounder/terminalAgent/blob/main/v2/README.md)

Anvil 是一个在终端里运行的 AI 编码助手。告诉它你想做什么，它可以阅读仓库、修改文件、运行测试，并汇报改动和验证结果。你可以用它把一个粗略想法做成可运行的初版，也可以让它接手已有代码库里的任务。

![Anvil 终端欢迎界面，显示当前模型、工作目录和会话状态](https://raw.githubusercontent.com/21pounder/terminalAgent/main/v2/assets/anvil-terminal.png)

## 快速开始

```sh
npm install -g @21pounder/anvil
anvil
```

需要 Node.js 22 或更新版本。npm 包公开发布后可用。目前请[从 Git 克隆安装](#从-git-克隆安装)。

## 主要功能

- **读代码、改代码、跑测试。** 支持文件读取和搜索、代码编辑、Shell 命令和终端 diff。
- **恢复长会话。** 用 `anvil -c` 继续上次工作。长会话可以压缩较早的消息，任务列表和项目记忆会为后续工作提供上下文。
- **委派与扩展。** 支持后台子 Agent、可复用的 Skills、自定义斜杠命令、MCP、生命周期 Hooks 和插件。
- **自行选择模型。** 可使用内置服务商或 OpenAI 兼容网关，在终端切换账户和模型、查看 Token 与费用。
- **从终端完成工作。** 用方向键选择斜杠命令和文件，用 `@` 引用文件，用 Esc 中断当前回合，也可从脚本执行单次任务。

## 安装

### 从 Git 克隆安装

需要 **Node.js 22 或更新版本**、npm、Git，以及所选模型服务商的 API Key。从 `main` 分支下载源码并全局安装：

```sh
git clone --branch main https://github.com/21pounder/terminalAgent.git
cd terminalAgent/v2
npm ci
npm pack
npm install -g ./21pounder-anvil-2.0.0.tgz
anvil --version
```

本地开发可在 `v2/` 运行 `npm run dev`。如果电脑上有同名命令，PowerShell 可用 `Get-Command anvil -All` 检查命令来源，Unix Shell 可用 `command -v anvil`。

### 如何选择安装方式

| 方式 | 适用场景 | 命令来源 |
| --- | --- | --- |
| Git clone + npm pack | 现在就要安装、需要固定到某个提交，或准备修改源码 | npm 安装当前源码构建出的本地包 |
| npm 仓库 | 公开发布后，在新机器上直接安装，无需克隆和编译 | npm 从仓库下载 `@21pounder/anvil` |

### 更新和卸载

源码安装升级时，拉取所需分支，重新运行 `npm ci` 和 `npm pack`，再按打包输出的文件名安装新包。公开发布后可重新执行仓库安装命令升级。执行 `npm uninstall -g @21pounder/anvil` 可卸载命令，本地会话和账户数据会保留。

也可以在克隆命令中使用 `--branch v2`。两个分支共用同一套 Anvil 文档。请在 `terminalAgent/v2` 中运行 npm 命令，仓库根目录同时保留了原版实现。

## 使用方法

进入你想处理的项目目录，输入 `anvil`。首次启动时选择模型服务商并填入 API Key。使用兼容中转站时，选择 **Custom gateway (OpenAI-compatible)**，填写服务商的 API 基础地址并选择模型。查看目录信任提示后再决定是否加载项目设置和 Hooks。

```sh
anvil
anvil -c
anvil --help
anvil "运行测试，解释失败原因，先不要修改文件。"
```

| 输入 | 用途 |
| --- | --- |
| `/help` | 查看可用命令 |
| `/account`、`/model` | 选择账户或模型 |
| `/resume`、`/compact` | 恢复已保存的会话或压缩当前上下文 |
| `/memory`、`/cost` | 查看项目记忆或用量 |
| `@路径` | 查找并插入文件引用 |
| `Esc` | 中断当前回合 |

输入 `/` 浏览命令，也可以输入前缀筛选。用方向键选择，再按回车确认。对于 `@` 文件候选，用左右键选择，按 Tab 补全。`ANVIL.md` 用于记录项目指令。项目设置和 Hooks 位于 `.anvil/`，用户配置位于 `~/.anvil/`。目录信任和权限规则见[安全策略](https://github.com/21pounder/terminalAgent/blob/main/v2/SECURITY.md)。

### 首次完成一个编码任务

1. 在仓库里启动 `anvil`。先让它定位入口、概述相关文件，再找出应运行的测试命令。
2. 给出具体任务和验收条件。例如让它修复空输入处理，保持公共 API，并运行相关测试。
3. 可在编写消息时用 `@src/` 选择要引用的文件。使用 `/diff` 查看改动，并让 Anvil 汇报实际执行的检查及结果。
4. 用 `/exit` 退出。回到同一目录输入 `anvil -c` 继续最近一次会话，或者用 `anvil --continue <id>` 指定会话。

### 配置与扩展

| 要配置的内容 | 配置入口 |
| --- | --- |
| 模型账户与 API 凭据 | 首次启动引导或 `/account`。可用时优先使用系统钥匙串，否则使用本地配置 |
| 团队及个人项目指令 | `ANVIL.md`、`ANVIL.local.md` 和 `~/.anvil/ANVIL.md`。从 Git 根目录向当前目录逐级加载项目指令 |
| 权限规则 | `~/.anvil/settings.json`、`.anvil/settings.json` 和 `.anvil/settings.local.json`。用 `/config` 或 `/permissions` 查看生效配置 |
| MCP 服务 | 在用户或项目的 `.anvil/mcp.json` 中设置 `mcpServers`，用 `/mcp` 查看状态 |
| Hooks、自定义 Agent、Skills 和命令 | `.anvil/hooks.json`、`.anvil/agents/`、`.anvil/skills/<名称>/SKILL.md` 和 `.anvil/commands/` |
| 插件 | 用 `anvil plugin add <Git地址或本地路径>` 安装，用 `anvil plugin list` 查看 |

默认模式允许直接执行普通命令和工作区内编辑。越界写入、凭据文件访问及 MCP 调用等操作由权限规则决定是否需要确认。Shift+Tab 可在默认和免审批模式间切换。macOS 和 Linux 支持可选的系统级 Shell 沙箱。详见[安全策略](https://github.com/21pounder/terminalAgent/blob/main/v2/SECURITY.md)。

### 常见问题

| 现象 | 排查方法 |
| --- | --- |
| 找不到 `anvil`，或启动了另一个同名程序 | 用 `npm prefix -g` 查全局前缀。Windows 检查 PATH 中的 npm 前缀，Unix 检查该前缀下的 `bin` 目录 |
| 安装 scoped 包时 npm 返回 E404 | 公开发布前，请使用 Git 克隆并安装本地包 |
| 模型列表为空或认证失败 | 在 `/account` 核对服务商、Key 和基础地址。自定义网关需确认 OpenAI 兼容端点与服务商提供的精确模型 ID |
| 找不到历史会话 | 从原工作区启动，再用 `/resume` 查看。会话保存在该工作区的 `.anvil/sessions/` |
| Skill、Hook 或 MCP 工具未出现 | 用 `/skills`、`/hooks`、`/mcp` 和 `/doctor` 查看加载状态，检查配置位置与目录信任 |

## 架构与技术栈

终端界面显示 Agent 循环传回的模型流式响应。模型请求调用工具时，运行时先检查权限，再执行工具并将结果交回模型。会话事件保存在本地，用于恢复。

| 层级 | 技术与源码 |
| --- | --- |
| CLI 与运行时 | Node.js 22+、严格模式 TypeScript、ES 模块，使用 `tsx` 开发、`tsc` 构建 · [`src/index.ts`](https://github.com/21pounder/terminalAgent/blob/main/v2/src/index.ts)、[`src/cli/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/cli/) |
| 终端界面 | React 与 Ink，负责输入、候选选择、流式输出和 diff · [`src/tui/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/tui/) |
| Agent 与模型客户端 | 流式模型适配器、工具调用循环、后台任务和上下文压缩 · [`src/client/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/client/)、[`src/agent/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/agent/) |
| 工具与外部集成 | Zod 校验工具参数，MCP SDK 接入外部服务，JSON-RPC 连接语言服务器 · [`src/tools/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/tools/)、[`src/mcp/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/mcp/)、[`src/lsp/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/lsp/) |
| 本地数据 | JSONL 会话事件、JSON 状态快照、Markdown 记忆 · [`src/session/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/session/)、[`src/memory/`](https://github.com/21pounder/terminalAgent/tree/main/v2/src/memory/) |
| 测试和静态检查 | Vitest、ink-testing-library、ESLint · [`tests/`](https://github.com/21pounder/terminalAgent/tree/main/v2/tests/)、[`eslint.config.js`](https://github.com/21pounder/terminalAgent/blob/main/v2/eslint.config.js) |

### 一轮任务如何执行

1. CLI 确定当前工作目录、模型凭据和已启用的扩展，加载项目指令，并定位需要恢复的会话。
2. Agent 用指令、历史消息和可用工具构建模型请求。模型输出流式显示在 TUI 中，或通过单次任务模式输出。
3. 运行时校验工具参数并检查权限。文件、Shell 和外部工具的结果回到对话，模型可以据此继续执行或报告失败。
4. 会话状态记录进度。上下文增长时可以摘要较早消息，大型输出可保存到磁盘供后续读取。后台任务结束后，其结果可以回到主会话。

源码还包括负责权限裁决的 `src/permissions/`、接入生命周期的 `src/hooks/`、管理账户与设置的 `src/config/`，以及实现斜杠命令的 `src/commands/`。评测任务和运行器位于 `evals/`，结果受所选模型和运行环境影响。

进一步了解可读[架构概览](https://github.com/21pounder/terminalAgent/blob/main/v2/docs/architecture/overview.md)、[运行时文档](https://github.com/21pounder/terminalAgent/blob/main/v2/docs/harness/README.md)和[评测套件](https://github.com/21pounder/terminalAgent/blob/main/v2/evals/README.md)。

## 贡献与 Issue

1. 从 `main` 创建分支，在 `v2/` 执行 `npm ci` 安装依赖，执行 `npm run dev` 启动。
2. 提交前执行 `npm run typecheck`、`npm run lint`、`npm test` 和 `npm run build`。单独验证 CLI 帮助可运行 `npm test -- src/cli/help.test.ts`。
3. 提交聚焦单一问题的 PR，说明改了什么、如何验证，并关联相关 Issue。界面变更请附终端截图或录屏。

[新建 Issue](https://github.com/21pounder/terminalAgent/issues/new)前可先查阅[已有 Issue](https://github.com/21pounder/terminalAgent/issues)。报告 Bug 时请附上 Anvil 和 Node.js 版本、操作系统、终端、复现步骤及预期和实际结果，并删除日志中的密钥与私有数据。建议新功能时请描述具体工作流程和遇到的困难。安全问题请通过[安全策略](https://github.com/21pounder/terminalAgent/blob/main/v2/SECURITY.md)中的渠道提交。详见[贡献指南](https://github.com/21pounder/terminalAgent/blob/main/v2/CONTRIBUTING.md)和[行为准则](https://github.com/21pounder/terminalAgent/blob/main/v2/CODE_OF_CONDUCT.md)。

## 版本入口

| 版本 | 源码与文档 |
| --- | --- |
| **Anvil v2** | 本文介绍的终端编码助手。TypeScript 包位于 [main](https://github.com/21pounder/terminalAgent/tree/main/v2) 和 [v2](https://github.com/21pounder/terminalAgent/tree/v2/v2) 分支的 `v2/` 目录 |
| **Terminal Coding Agent v1** | 基于 Claude Agent SDK 的原版 TypeScript 编码助手。查看[原版源码与英文 README](https://github.com/21pounder/terminalAgent/tree/aa1ce171668aa5a5b3e8d9a536f615a82503358f)和[原版中文 README](https://github.com/21pounder/terminalAgent/blob/aa1ce171668aa5a5b3e8d9a536f615a82503358f/README_CN.md) |
| **Rust 版本** | [rust-terminal-coding-agent](https://github.com/21pounder/rust-terminal-coding-agent) |

## 打赏支持

如果 Anvil 帮到了你，可以通过 **TRON（TRC20）** 打赏支持项目开发。

`TN9o73UstatMsiLTxrrbityhpv43WV8EsJ`

<img src="https://raw.githubusercontent.com/21pounder/terminalAgent/main/v2/assets/trc20-qr.png" alt="Anvil 打赏地址二维码，TRON（TRC20）网络" width="180" />

## 许可证

`main` 分支仓库根目录采用 [Apache License 2.0](https://github.com/21pounder/terminalAgent/blob/main/LICENSE)。`v2/` 中的 Anvil npm 包附有自己的 [MIT 许可证和版权声明](https://github.com/21pounder/terminalAgent/blob/main/v2/LICENSE)。
