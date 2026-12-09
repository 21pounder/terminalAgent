# Anvil

[English](./README.md) · [仓库首页](../README_CN.md) · [Issues](https://github.com/21pounder/terminalAgent/issues)

Anvil 是一个在终端里运行的 AI 编码助手。告诉它你想做什么，它可以阅读仓库、修改文件、运行测试，并汇报改动和验证结果。你可以用它把一个粗略想法做成可运行的初版，也可以让它接手已有代码库里的任务。

![Anvil 终端欢迎界面，显示当前模型、工作目录和会话状态](./assets/anvil-terminal.png)

## 主要功能

- **读代码、改代码、跑测试。** 支持文件读取和搜索、代码编辑、Shell 命令和终端 diff。
- **恢复长会话。** 用 `anvil -c` 继续上次工作。长会话可以压缩较早的消息，任务列表和项目记忆会为后续工作提供上下文。
- **委派与扩展。** 支持后台子 Agent、可复用的 Skills、自定义斜杠命令、MCP、生命周期 Hooks 和插件。
- **自行选择模型。** 可使用内置服务商或 OpenAI 兼容网关，在终端切换账户和模型、查看 Token 与费用。
- **从终端完成工作。** 用方向键选择斜杠命令和文件，用 `@` 引用文件，用 Esc 中断当前回合，也可从脚本执行单次任务。

## 安装

需要 **Node.js 22 或更新版本**、npm、Git，以及所选模型服务商的 API Key。从 `main` 分支下载源码并全局安装：

```sh
git clone --branch main https://github.com/21pounder/terminalAgent.git
cd terminalAgent/v2
npm ci
npm pack
npm install -g ./21pounder-anvil-2.0.0.tgz
anvil --version
```

公开发布到 npm 后，安装命令为 `npm install -g @21pounder/anvil`。本地开发可在 `v2/` 运行 `npm run dev`。如果电脑上有同名命令，PowerShell 可用 `Get-Command anvil -All` 检查命令来源，Unix Shell 可用 `command -v anvil`。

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

输入 `/` 浏览命令，也可以输入前缀筛选。用方向键选择，再按回车确认。对于 `@` 文件候选，用左右键选择，按 Tab 补全。`ANVIL.md` 用于记录项目指令。项目设置和 Hooks 位于 `.anvil/`，用户配置位于 `~/.anvil/`。目录信任和权限规则见[安全策略](./SECURITY.md)。

## 架构与技术栈

终端界面显示 Agent 循环传回的模型流式响应。模型请求调用工具时，运行时先检查权限，再执行工具并将结果交回模型。会话事件保存在本地，用于恢复。

| 层级 | 技术与源码 |
| --- | --- |
| CLI 与运行时 | Node.js 22+、严格模式 TypeScript、ES 模块，使用 `tsx` 开发、`tsc` 构建 · [`src/index.ts`](./src/index.ts)、[`src/cli/`](./src/cli/) |
| 终端界面 | React 与 Ink，负责输入、候选选择、流式输出和 diff · [`src/tui/`](./src/tui/) |
| Agent 与模型客户端 | 流式模型适配器、工具调用循环、后台任务和上下文压缩 · [`src/client/`](./src/client/)、[`src/agent/`](./src/agent/) |
| 工具与外部集成 | Zod 校验工具参数，MCP SDK 接入外部服务，JSON-RPC 连接语言服务器 · [`src/tools/`](./src/tools/)、[`src/mcp/`](./src/mcp/)、[`src/lsp/`](./src/lsp/) |
| 本地数据 | JSONL 会话事件、JSON 状态快照、Markdown 记忆 · [`src/session/`](./src/session/)、[`src/memory/`](./src/memory/) |
| 测试和静态检查 | Vitest、ink-testing-library、ESLint · [`tests/`](./tests/)、[`eslint.config.js`](./eslint.config.js) |

进一步了解可读[架构概览](./docs/architecture/overview.md)、[运行时文档](./docs/harness/README.md)和[评测套件](./evals/README.md)。

## 贡献与 Issue

1. 从 `main` 创建分支，在 `v2/` 执行 `npm ci` 安装依赖，执行 `npm run dev` 启动。
2. 提交前执行 `npm run typecheck`、`npm run lint`、`npm test` 和 `npm run build`。单独验证 CLI 帮助可运行 `npm test -- src/cli/help.test.ts`。
3. 提交聚焦单一问题的 PR，说明改了什么、如何验证，并关联相关 Issue。界面变更请附终端截图或录屏。

[新建 Issue](https://github.com/21pounder/terminalAgent/issues/new)前可先查阅[已有 Issue](https://github.com/21pounder/terminalAgent/issues)。报告 Bug 时请附上 Anvil 和 Node.js 版本、操作系统、终端、复现步骤及预期和实际结果，并删除日志中的密钥与私有数据。建议新功能时请描述具体工作流程和遇到的困难。安全问题请通过[安全策略](./SECURITY.md)中的渠道提交。详见[贡献指南](./CONTRIBUTING.md)和[行为准则](./CODE_OF_CONDUCT.md)。

## 打赏支持

如果 Anvil 帮到了你，可以通过 **TRON（TRC20）** 打赏支持项目开发。

`TN9o73UstatMsiLTxrrbityhpv43WV8EsJ`

<img src="./assets/trc20-qr.png" alt="Anvil 打赏地址二维码，TRON（TRC20）网络" width="180" />

## 许可证

[MIT](./LICENSE)。
