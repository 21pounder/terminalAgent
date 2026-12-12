import { describe, it, expect } from "vitest";
import { runBuiltinCommand, BUILTIN_COMMANDS } from "../../src/commands/builtin.js";

describe("runBuiltinCommand", () => {
  it("simplify → 质量清理 prompt", () => {
    expect(runBuiltinCommand("simplify", "")?.prompt).toContain("质量清理");
  });
  it("remember 无参 → 用法;有参 → 记住:<事实>", () => {
    expect(runBuiltinCommand("remember", "")?.output).toContain("用法");
    expect(runBuiltinCommand("remember", "foo")?.prompt).toBe("记住:foo");
  });
  it("debug-session → 读 .anvil/sessions,带问题描述", () => {
    const r = runBuiltinCommand("debug-session", "卡死了");
    expect(r?.prompt).toContain(".anvil/sessions");
    expect(r?.prompt).toContain("卡死了");
  });
  it("skillify → 写 .anvil/skills + anvil 工具名", () => {
    expect(runBuiltinCommand("skillify", "")?.prompt).toContain(".anvil/skills");
  });
  it("batch → 并行调查、串行修改工作区", () => {
    const r = runBuiltinCommand("batch", "把模块拆成微服务");
    expect(r?.prompt).toContain("并行调查");
    expect(r?.prompt).toContain("每次只派一个会写入工作区的子任务");
    expect(r?.prompt).not.toMatch(/isolate|tasks:|worktree/);
    expect(BUILTIN_COMMANDS.batch?.description).not.toContain("worktree");
    expect(r?.prompt).toContain("把模块拆成微服务");
    expect(runBuiltinCommand("batch", "")?.output).toContain("用法");
  });
  it("security-review → 含安全审查指引;PR 号走 gh", () => {
    expect(runBuiltinCommand("security-review", "")?.prompt).toContain("安全审查");
    expect(runBuiltinCommand("security-review", "42")?.prompt).toContain("gh pr diff 42");
  });
  it("未知命令 → null", () => {
    expect(runBuiltinCommand("nope", "")).toBeNull();
  });
  it("四个命令都有 description", () => {
    for (const k of ["simplify", "remember", "debug-session", "skillify", "batch"]) {
      expect(BUILTIN_COMMANDS[k]?.description).toBeTruthy();
    }
  });
});
