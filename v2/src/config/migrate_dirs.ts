import { promises as fs } from "node:fs";
import path from "node:path";

export type MigrateResult = "migrated" | "skipped" | "absent";

// 新目录已存在说明已迁移过(或用户手动建了),不动旧目录,避免覆盖。
export async function migrateLegacyDir(oldDir: string, newDir: string): Promise<MigrateResult> {
  const oldStat = await fs.lstat(oldDir).catch(() => undefined);
  if (!oldStat?.isDirectory()) return "absent";
  const newStat = await fs.lstat(newDir).catch(() => undefined);
  if (newStat) return "skipped";
  try {
    await fs.rename(oldDir, newDir);
  } catch (error) {
    if (await fs.lstat(newDir).catch(() => undefined)) return "skipped";
    throw error;
  }
  return "migrated";
}

export async function migrateAnvilHome(base: string): Promise<string | undefined> {
  const target = path.join(base, ".anvil");
  for (const name of [".dao", ".codeds"]) {
    const legacy = path.join(base, name);
    const result = await migrateLegacyDir(legacy, target);
    if (result === "migrated") return legacy;
    if (result === "skipped" && await moveMissingEntries(legacy, target)) return legacy;
  }
}

// A newer installation may already have created a cache or other data.
// Keep existing entries authoritative and move only entries that are missing.
async function moveMissingEntries(source: string, target: string): Promise<boolean> {
  if (!(await fs.lstat(target)).isDirectory()) return false;
  let moved = false;
  for (const entry of await fs.readdir(source, { withFileTypes: true })) {
    if (!entry.isDirectory() && !entry.isFile()) continue;
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) {
      const result = await migrateLegacyDir(from, to);
      if (result === "migrated" || (result === "skipped" && await moveMissingEntries(from, to))) moved = true;
      continue;
    }
    try {
      await fs.link(from, to);
      await fs.unlink(from).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      });
      moved = true;
    } catch (error) {
      if (!["EEXIST", "ENOENT"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
    }
  }
  return moved;
}

export function applyLegacyEnvironment(env: NodeJS.ProcessEnv): void {
  for (const [key, value] of Object.entries(env)) {
    if (key.startsWith("DAO_")) env[`ANVIL_${key.slice(4)}`] ??= value;
  }
}
