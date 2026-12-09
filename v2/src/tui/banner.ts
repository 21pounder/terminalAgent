import type { Capabilities } from "./capabilities.js";
import type { Background } from "./background.js";
import { paint } from "./theme.js";
import type { Semantic } from "./theme.js";
import { displayWidth } from "./width.js";

export interface WelcomeInfo {
  model: string;
  thinking: string;
  cwd: string;
  version: string;
  branch?: string;
}

// Each row occupies the same number of terminal cells.
export const WORDMARK = [
  " ████   ██   ██  ██   ██  ████  ██    ",
  "██  ██  ███  ██  ██   ██   ██   ██    ",
  "██  ██  ████ ██  ██   ██   ██   ██    ",
  "██████  ██ ████   ██ ██    ██   ██    ",
  "██  ██  ██  ███   █████    ██   ██    ",
  "██  ██  ██   ██    ███    ████  ██████",
];

export const ANVIL = [
  "        ▄████████████▄▄ ",
  "▀▀▀▀███████████████████ ",
  "  ▀▀▀██████████████▀▀   ",
  "        ███████         ",
  "       ▄████████▄       ",
  "     ▄████████████▄     ",
];

export function logoRows(art: readonly string[], face: Semantic): { text: string; tone: Semantic }[][] {
  const width = Math.max(...art.map((row) => row.length)) + 1;
  // Move the shadow one cell left and one row down. The solid face covers any overlap.
  return Array.from({ length: art.length + 1 }, (_, y) => {
    let row = "";
    for (let x = 0; x < width; x++) {
      const solid = art[y]?.[x - 1];
      const shadow = art[y - 1]?.[x];
      row += solid && solid !== " " ? solid : shadow && shadow !== " " ? "░" : " ";
    }
    return row.split(/(░+)/).filter(Boolean).map((text) => ({
      text, tone: text.startsWith("░") ? "shadow" : face,
    }));
  });
}

export const anvilRows = logoRows(ANVIL, "dim");
export const wordmarkRows = logoRows(WORDMARK, "accent");

export function shortenPath(p: string): string {
  const segments = p.split(/[\\/]/).filter(Boolean);
  return segments.length <= 3 ? p : "…/" + segments.slice(-3).join("/");
}

// 居中一行:按"可见宽度"(去 ANSI,用 displayWidth 处理 CJK)算缩进。
function centerColored(line: string, visibleLen: number, columns: number): string {
  const pad = Math.max(0, Math.floor((columns - visibleLen) / 2));
  return " ".repeat(pad) + line;
}

export function buildWelcome(
  info: WelcomeInfo,
  caps: Capabilities,
  bg: Background = "dark",
): string {
  const cols = caps.columns;
  const out: string[] = [];
  const blank = () => out.push("");
  const P = (t: string, sem: Parameters<typeof paint>[1]) => paint(t, sem, caps, bg);

  blank();
  for (const art of [anvilRows, wordmarkRows]) {
    const width = art[0]!.reduce((total, { text }) => total + displayWidth(text), 0);
    if (cols >= width) {
      for (const row of art) {
        out.push(centerColored(row.map(({ text, tone }) => P(text, tone)).join(""), width, cols));
      }
    }
  }

  blank();
  const sealRaw = `ANVIL  ·  v${info.version}`;
  const sealLine = `${P("ANVIL", "ink")}  ${P("·", "dim")}  ${P(`v${info.version}`, "dim")}`;
  out.push(centerColored(sealLine, displayWidth(sealRaw), cols));

  blank();
  // 信息块(整块居中):模型/上下文 一行,目录/分支 一行
  const l1Raw = `模型 ${info.model} · ${info.thinking} · 1M 上下文`;
  const branchPart = info.branch ? `   ⎇ ${info.branch}` : "";
  const l2Raw = `目录 ${shortenPath(info.cwd)}${branchPart}`;
  const blockW = Math.max(displayWidth(l1Raw), displayWidth(l2Raw));
  const indent = " ".repeat(Math.max(0, Math.floor((cols - blockW) / 2)));
  const l1 =
    `${P("模型", "dim")} ${P(info.model, "ink")}` +
    ` ${P("·", "dim")} ${P(info.thinking, "ink")}` +
    ` ${P("·", "dim")} ${P("1M 上下文", "ink")}`;
  const l2 =
    `${P("目录", "dim")} ${P(shortenPath(info.cwd), "ink")}` +
    (info.branch ? `   ${P(`⎇ ${info.branch}`, "accent")}` : "");
  out.push(indent + l1);
  out.push(indent + l2);

  blank();
  // 分隔线(随终端加宽,填得更满)+ 提示
  const ruleW = Math.max(0, Math.min(cols - 8, 100));
  const ruleRaw = "╌".repeat(ruleW);
  out.push(centerColored(P(ruleRaw, "dim"), ruleW, cols));
  const tipRaw = "输入消息开始 · /help 命令 · @ 引用文件 · Esc 打断";
  out.push(centerColored(P(tipRaw, "dim"), displayWidth(tipRaw), cols));
  blank();

  return out.join("\n");
}
