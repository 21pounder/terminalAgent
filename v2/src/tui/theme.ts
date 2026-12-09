import type { Capabilities } from "./capabilities.js";
import type { Background } from "./background.js";
import { DEFAULT_THEME, type Theme } from "cli-highlight";

const plain = (text: string) => text;
const bold = (text: string) => `\x1b[1m${text}\x1b[22m`;
const faint = (text: string) => `\x1b[2m${text}\x1b[22m`;

export const syntaxTheme: Theme = {
  ...Object.fromEntries(Object.keys(DEFAULT_THEME).map((token) => [token, plain])),
  keyword: bold,
  title: bold,
  literal: bold,
  comment: faint,
  quote: faint,
};

export type Semantic = "ink" | "accent" | "error" | "dim" | "emphasis" | "panel" | "shadow";

type RGB = [number, number, number];
interface ColorSpec { rgb: RGB; ansi256: number; ansi16: string } // ansi16:SGR 数字串如 "36"

// Neutral colors for both terminal backgrounds. Status labels carry their meaning in text.
const PALETTES: Record<Background, Record<Semantic, ColorSpec>> = {
  dark: {
    ink:       { rgb: [224, 224, 224], ansi256: 254, ansi16: "37" },
    accent:      { rgb: [250, 250, 250], ansi256: 255, ansi16: "97" },
    error: { rgb: [232, 232, 232], ansi256: 254, ansi16: "97" },
    dim:       { rgb: [155, 155, 155], ansi256: 247, ansi16: "90" },
    emphasis:      { rgb: [198, 198, 198], ansi256: 251, ansi16: "37" },
    panel:     { rgb: [48, 48, 48], ansi256: 236, ansi16: "90" },
    shadow:    { rgb: [112, 112, 112], ansi256: 243, ansi16: "90" },
  },
  light: {
    ink:       { rgb: [31, 31, 31],    ansi256: 234, ansi16: "30" },
    accent:      { rgb: [16, 16, 16],    ansi256: 233, ansi16: "30" },
    error: { rgb: [35, 35, 35],    ansi256: 235, ansi16: "30" },
    dim:       { rgb: [95, 95, 95],    ansi256: 240,  ansi16: "90" },
    emphasis:      { rgb: [61, 61, 61],    ansi256: 237, ansi16: "30" },
    panel:     { rgb: [232, 232, 232], ansi256: 254, ansi16: "37" },
    shadow:    { rgb: [138, 138, 138], ansi256: 245, ansi16: "90" },
  },
};

// 语义色的 #rrggbb(供 Ink <Text color> 直接使用,按背景取深/浅版)。
export function semHex(sem: Semantic, bg: Background = "dark"): string {
  const [r, g, b] = PALETTES[bg][sem].rgb;
  const h = (n: number) => n.toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

const FG_RESET = "\x1b[39m";

function fg(rgb: RGB): string {
  return `\x1b[38;2;${rgb[0]};${rgb[1]};${rgb[2]}m`;
}

// 用语义色包裹一段文本(单行)。none 档返回原文。
export function paint(text: string, sem: Semantic, caps: Capabilities, bg: Background = "dark"): string {
  const c = PALETTES[bg][sem];
  switch (caps.tier) {
    case "none": return text;
    case "truecolor": return `${fg(c.rgb)}${text}${FG_RESET}`;
    case "ansi256": return `\x1b[38;5;${c.ansi256}m${text}${FG_RESET}`;
    case "ansi16": return `\x1b[${c.ansi16}m${text}${FG_RESET}`;
  }
}

// 线性插值两 RGB。
function lerp(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

// 对多行块做 from→to 的横向真彩渐变(按列位置插值,逐行一致)。
// 非 truecolor 退化:整体用 from 语义单色;none 原样。
export function gradientBlock(
  lines: string[],
  from: Semantic,
  to: Semantic,
  caps: Capabilities,
  bg: Background = "dark",
): string[] {
  if (caps.tier === "none") return [...lines];
  if (caps.tier !== "truecolor") return lines.map((l) => paint(l, from, caps, bg));
  const a = PALETTES[bg][from].rgb;
  const b = PALETTES[bg][to].rgb;
  const maxLen = Math.max(1, ...lines.map((l) => [...l].length));
  return lines.map((line) => {
    const chars = [...line];
    let out = "";
    chars.forEach((ch, i) => {
      const t = chars.length > 1 ? i / (maxLen - 1 || 1) : 0;
      out += `${fg(lerp(a, b, Math.min(1, t)))}${ch}`;
    });
    return out + FG_RESET;
  });
}
