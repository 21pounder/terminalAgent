# Anvil v2

中文 · [English](./README.md)

Anvil 是一个在终端中运行的编码助手，可以浏览仓库、修改代码和运行测试。它支持会话恢复、项目记忆、子 Agent，以及用方向键选择斜杠命令和 `@` 文件。源码位于 `main` 分支的 `v2/` 目录。

![Anvil 终端界面](./v2/assets/anvil-terminal.png)

[完整文档](./v2/README.zh-CN.md) · [贡献指南](./v2/CONTRIBUTING.md) · [提交 Issue](https://github.com/21pounder/terminalAgent/issues) · [打赏支持](./v2/README.zh-CN.md#打赏支持)

## 快速开始

需要 Node.js 22 或更新版本。用以下命令从本仓库全局安装：

```sh
git clone --branch main https://github.com/21pounder/terminalAgent.git
cd terminalAgent/v2
npm ci
npm pack
npm install -g ./21pounder-anvil-2.0.0.tgz
anvil
```

安装后，在要处理的项目目录输入 `anvil` 即可启动。发布到 npm 后，可直接运行 `npm install -g @21pounder/anvil`。

首次启动时，选择模型服务商并填写 API Key。使用 OpenAI 兼容的中转站时，选择 **Custom gateway**，再填写 API 基础地址并选择模型。

## 版本入口

| 版本 | 源码与文档 |
| --- | --- |
| **Anvil v2** | [源码](./v2) · [中文使用文档](./v2/README.zh-CN.md) |
| **Terminal Coding Agent v1** | 原先基于 Claude Agent SDK 的 TypeScript 版本。[源码快照](https://github.com/21pounder/terminalAgent/tree/aa1ce171668aa5a5b3e8d9a536f615a82503358f) · [中文文档](https://github.com/21pounder/terminalAgent/blob/aa1ce171668aa5a5b3e8d9a536f615a82503358f/README_CN.md) · [English docs](https://github.com/21pounder/terminalAgent/blob/aa1ce171668aa5a5b3e8d9a536f615a82503358f/README.md) |
| **Rust 版本** | [21pounder/rust-terminal-coding-agent](https://github.com/21pounder/rust-terminal-coding-agent) |
