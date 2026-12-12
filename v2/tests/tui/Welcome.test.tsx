import React from "react";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { render } from "ink-testing-library";
import { Welcome } from "../../src/tui/Welcome.js";
import { ANVIL, WORDMARK } from "../../src/tui/banner.js";
import { displayWidth } from "../../src/tui/width.js";
import { setTimeout } from "node:timers/promises";
import { setLang } from "../../src/i18n/i18n.js";

// 页脚文案走 i18n(t()),默认随系统 locale → en；锁定 zh 以断言「快速开始」稳定。
beforeAll(() => setLang("zh"));
afterAll(() => setLang("en")); // 复位模块级 lang,避免泄漏(文件隔离下虽安全,仍保持自洽)。

const props = {
  info: { model: "deepseek-v4-pro", thinking: "max", cwd: "/x/y/z", version: "2.0.0", branch: "main" },
  caps: { tier: "none" as const, isTTY: true, columns: 80 },
  bg: "dark" as const,
};

describe("Welcome skipFooter", () => {
  it("renders the footer (快速开始) by default", () => {
    const { lastFrame } = render(<Welcome {...props} />);
    expect(lastFrame()).toContain("快速开始");
  });
  it("hides the footer when skipFooter", () => {
    const { lastFrame } = render(<Welcome {...props} skipFooter />);
    expect(lastFrame()).not.toContain("快速开始");
    expect(lastFrame()).toContain("ANVIL"); // banner 仍在
  });
  it("keeps the logo legible as the terminal narrows", async () => {
    const view = render(<Welcome {...props} />);
    const frameAt = async (columns: number) => {
      Object.defineProperty(view.stdout, "columns", { value: columns, configurable: true });
      view.stdout.emit("resize");
      view.rerender(<Welcome {...props} />);
      await setTimeout(75);
      return view.lastFrame()!;
    };
    try {
      const wide = await frameAt(100);
      const hasBothFaces = (line: string) => {
        const face = line.replaceAll("░", " ");
        return face.includes(ANVIL[1]!.trim()) && face.includes(WORDMARK[1]!.trim());
      };
      expect(wide.split("\n").some(hasBothFaces)).toBe(true);
      expect(wide).toContain("░░");
      const stacked = await frameAt(56);
      const stackedFaces = stacked.replaceAll("░", " ");
      expect(stacked).toContain(ANVIL[1]!.trim());
      expect(stackedFaces).toContain(WORDMARK[1]!.trim());
      expect(stacked.split("\n").some(hasBothFaces)).toBe(false);
      const compact = await frameAt(34);
      expect(compact).toContain("ANVIL  ·  v2.0.0");
      expect(compact.replaceAll("░", " ")).not.toContain(WORDMARK[1]!.trim());
      expect(compact.split("\n").every((line) => displayWidth(line) <= 34)).toBe(true);
    } finally {
      view.unmount();
    }
  });
});
