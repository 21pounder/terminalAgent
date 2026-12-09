import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

// 项目指令文件。规则:
//   用户级 ~/.anvil/ANVIL.md 始终加载(anvil 自己的跨项目偏好);
//   项目级——从 cwd【向上溯到 git 根】逐级收集(monorepo:外层通用 + 内层特定),越靠近 cwd 越具体、优先级越高;
//   每级优先读 ANVIL.md，兼容旧版项目指令文件。
//   再叠加同级 ANVIL.local.md(私有、不提交 git 的本地指令,优先级高于该级 ANVIL.md);
//   按内容去重(symlink/复制/上下级重复只取一次),带来源标签拼接,注入系统 prompt 的项目指令插槽。
//
// 输出顺序 = 低→高优先级(通用在前、具体在后):用户级 → git根 … → cwd;同级里 ANVIL.md 在前、ANVIL.local.md 在后。

// 从 start 向上找 git 根:返回 [git根, …, start](start 最后=最具体)。
// 没找到 .git(到文件系统根仍无)→ 不上溯,只用 start(避免扫到无关父目录)。
function projectChain(start: string): string[] {
  const chain: string[] = [];
  let dir = path.resolve(start);
  for (;;) {
    chain.push(dir);
    if (existsSync(path.join(dir, ".git"))) break; // 到 git 根,停(含本级)
    const parent = path.dirname(dir);
    if (parent === dir) return [path.resolve(start)]; // 到根仍无 .git → 只用 start
    dir = parent;
  }
  return chain.reverse();
}

export function loadProjectInstructions(workspaceRoot: string): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  const read = (label: string, file: string) => {
    try {
      const c = readFileSync(file, "utf8").trim();
      if (c && !seen.has(c)) { seen.add(c); parts.push(`### ${label}\n${c}`); }
    } catch { /* 不存在/读不了 */ }
  };

  const readInstructions = (dir: string, label: string, current: string, legacy: string) => {
    const preferred = path.join(dir, current);
    read(label, existsSync(preferred) ? preferred : path.join(dir, legacy));
  };
  readInstructions(path.join(os.homedir(), ".anvil"), "用户级项目指令", "ANVIL.md", "DAO.md");

  for (const dir of projectChain(workspaceRoot)) {
    const rel = path.relative(workspaceRoot, dir) || "."; // cwd 本级标 ".",祖先标相对路径
    readInstructions(dir, `ANVIL.md @ ${rel}`, "ANVIL.md", "DAO.md");
    readInstructions(dir, `ANVIL.local.md @ ${rel}`, "ANVIL.local.md", "DAO.local.md");
  }
  return parts.join("\n\n");
}
