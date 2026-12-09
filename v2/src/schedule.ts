import { execFile } from "node:child_process";
import { promisify } from "node:util";
const exec = promisify(execFile);

const MARK = "# anvil-schedule";
const LEGACY_MARK = "# dao-schedule";
const isScheduled = (line: string) => line.endsWith(MARK) || line.endsWith(LEGACY_MARK);
const shq = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`; // 单引号转义

// 构造一条 crontab 行:到点 cd 到工作区、headless 跑 anvil、输出落 ~/.anvil/schedule.log。纯函数,可测。
export function buildCronLine(cron: string, prompt: string, cwd: string, anvilBin: string): string {
  return `${cron.trim()} cd ${shq(cwd)} && ${shq(anvilBin)} ${shq(prompt)} >> "$HOME/.anvil/schedule.log" 2>&1 ${MARK}`;
}

async function readCrontab(): Promise<string[]> {
  try {
    const { stdout } = await exec("crontab", ["-l"]);
    return stdout.split("\n").filter((l) => l.length > 0);
  } catch {
    return []; // 无 crontab → 空
  }
}

async function writeCrontab(lines: string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = execFile("crontab", ["-"], (err) => (err ? reject(err) : resolve()));
    child.stdin?.end(lines.join("\n") + "\n");
  });
}

export async function scheduleAdd(cron: string, prompt: string, cwd: string, anvilBin: string, write: (s: string) => void): Promise<void> {
  if (!/^(\S+\s+){4}\S+/.test(cron.trim())) {
    write(`cron 表达式应为 5 字段(分 时 日 月 周),如 "0 9 * * *"。收到:${cron}\n`);
    return;
  }
  const lines = await readCrontab();
  lines.push(buildCronLine(cron, prompt, cwd, anvilBin));
  await writeCrontab(lines);
  write(`✓ 已添加定时任务:[${cron.trim()}] 在 ${cwd} 跑 anvil "${prompt}"\n  输出 → ~/.anvil/schedule.log;查看 /用 anvil schedule list,删 anvil schedule remove <n>\n`);
}

export async function scheduleList(write: (s: string) => void): Promise<void> {
  const jobs = (await readCrontab()).filter(isScheduled);
  if (jobs.length === 0) { write("(暂无 Anvil 定时任务)\n"); return; }
  write("Anvil 定时任务:\n" + jobs.map((line, i) => {
    const marker = line.endsWith(MARK) ? MARK : LEGACY_MARK;
    return `  ${i + 1}. ${line.slice(0, -marker.length).trim()}`;
  }).join("\n") + "\n");
}

export async function scheduleRemove(n: number, write: (s: string) => void): Promise<void> {
  const all = await readCrontab();
  const anvilIdx = all.map((l, i) => (isScheduled(l) ? i : -1)).filter((i) => i >= 0);
  if (n < 1 || n > anvilIdx.length) { write(`序号越界(共 ${anvilIdx.length} 条)。先 anvil schedule list 看序号。\n`); return; }
  const removeAt = anvilIdx[n - 1]!;
  await writeCrontab(all.filter((_, i) => i !== removeAt));
  write(`✓ 已删除第 ${n} 条定时任务。\n`);
}
