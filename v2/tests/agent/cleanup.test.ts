import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { cleanup, maybeCleanup } from "../../src/agent/cleanup.js";

// afterEach 里 fs.rm(root) 在 macOS 上偶尔和 git 后台 gc/文件句柄竞态报 ENOTEMPTY
// (git worktree remove 后 .git/refs、.git/objects 等目录可能还有后台句柄未释放)。
// 加有限重试:遇到 ENOTEMPTY/EBUSY 退避后重试,规避 flaky。
async function rmWithRetry(target: string, retries = 5): Promise<void> {
  for (let i = 0; i < retries; i++) {
    try {
      await fs.rm(target, { recursive: true, force: true });
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if ((code === "ENOTEMPTY" || code === "EBUSY") && i < retries - 1) {
        await new Promise((r) => setTimeout(r, 50 * (i + 1)));
        continue;
      }
      throw e;
    }
  }
}

let root: string;
const NOW = 1_900_000_000_000; // 固定时间戳(避免依赖 Date.now)
beforeEach(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), "anvil-clean-")); });
afterEach(async () => { await rmWithRetry(root); });

async function mk(rel: string, ageDays: number) {
  const p = path.join(root, rel);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, "x");
  const t = (NOW - ageDays * 86_400_000) / 1000;
  await fs.utimes(p, t, t);
}


describe("cleanup", () => {
  it("删过期的 spill/subagents/sessions,保留近期", async () => {
    await mk(".anvil/spill/old.txt", 40);
    await mk(".anvil/spill/new.txt", 1);
    await mk(".anvil/subagents/old.md", 40);
    await mk(".anvil/sessions/old-sess/state.json", 40);
    const r = await cleanup(root, 30, NOW);
    expect(r.spill).toBe(1);
    expect(existsSync(path.join(root, ".anvil/spill/old.txt"))).toBe(false);
    expect(existsSync(path.join(root, ".anvil/spill/new.txt"))).toBe(true); // 近期保留
    expect(existsSync(path.join(root, ".anvil/subagents/old.md"))).toBe(false);
    expect(existsSync(path.join(root, ".anvil/sessions/old-sess"))).toBe(false);
  });

  it("maybeCleanup 节流:24h 内只清一次", async () => {
    await mk(".anvil/spill/old.txt", 40);
    await maybeCleanup(root, NOW); // 第一次:清
    expect(existsSync(path.join(root, ".anvil/spill/old.txt"))).toBe(false);
    await mk(".anvil/spill/old2.txt", 40);
    await maybeCleanup(root, NOW + 3_600_000); // 1h 后:节流跳过
    expect(existsSync(path.join(root, ".anvil/spill/old2.txt"))).toBe(true);
    await maybeCleanup(root, NOW + 2 * 86_400_000); // 2 天后:再清
    expect(existsSync(path.join(root, ".anvil/spill/old2.txt"))).toBe(false);
  });

  it("ANVIL_NO_CLEANUP=1 → 不清", async () => {
    process.env.ANVIL_NO_CLEANUP = "1";
    await mk(".anvil/spill/old.txt", 40);
    await maybeCleanup(root, NOW);
    expect(existsSync(path.join(root, ".anvil/spill/old.txt"))).toBe(true);
    delete process.env.ANVIL_NO_CLEANUP;
  });
});
