# 维护者待办 / Maintainer setup

代码层面已就绪;以下是只能在 GitHub 网页/本地手动完成的事(按优先级)。

## 必做(发布前)
- [ ] **开启私密漏洞上报**:仓库 → Settings → Code security and analysis → 勾选 *Private vulnerability reporting*。(SECURITY.md 与 issue 模板已指向 `…/security/advisories/new`)
- [ ] 在发布前重新录制 Anvil 启动和终端交互演示。

## 建议
- [ ] **开 Discussions**:Settings → Features → 勾选 Discussions(issue 模板的"提问/讨论"链接指向它)。
- [ ] **加 repo topics**:如 `ai-agent` `coding-agent` `deepseek` `tui` `cli` `llm` `terminal`(仓库主页右侧齿轮)。
- [ ] **标几个 `good first issue` / `help wanted`**,方便新人切入。

## 发布
- [ ] 在 `v2/` 目录核对 `@21pounder/anvil` 的版本并运行 `npm ci`。
- [ ] 运行 `npm pack`，全局安装生成的压缩包，再从其他目录运行 `anvil --version` 和 `anvil --help`。
- [ ] 用有权发布到 `@21pounder` 的 npm 账号运行 `npm login`，然后用 `npm whoami` 确认账号。
- [ ] 运行 `npm publish --access public`。`prepack` 会先构建 CLI。
- [ ] 发布 GitHub Release 后，启动更新检查会读取该仓库的最新正式版本。
- [ ] 二进制发布使用 `anvil-<平台>-<架构>` 命名，与安装脚本一致。

## 备注
- 安全模型见 `SECURITY.md`;贡献流程见 `CONTRIBUTING.md`;变更记录见 `CHANGELOG.md`。
- 这些是一次性设置,做完可删本文件或留作记录。
