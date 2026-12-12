import { describe, it, expect } from "vitest";
import { buildWelcome, logoRows, type WelcomeInfo } from "../../src/tui/banner.js";
import type { Capabilities } from "../../src/tui/capabilities.js";

const info: WelcomeInfo = {
  model: "deepseek-v4-pro",
  thinking: "max",
  cwd: "/Users/x/code/anvil",
  version: "0.1.0",
  branch: "anvil-p1",
};
const caps = (tier: Capabilities["tier"]): Capabilities => ({ tier, isTTY: true, columns: 80 });
const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

describe("buildWelcome", () => {
  it("含品牌、模型、版本、上下文、分支、提示", () => {
    const out = strip(buildWelcome(info, caps("truecolor")));
    expect(out).toContain("ANVIL");
    expect(out).toContain("████████████");
    expect(out).toContain("deepseek-v4-pro");
    expect(out).toContain("0.1.0");
    expect(out).toContain("1M 上下文");
    expect(out).toContain("anvil-p1");
    expect(out).toContain("/help");
    expect(out).toContain("Esc");
  });
  it("窄屏显示纯文字品牌", () => {
    const out = strip(buildWelcome(info, { ...caps("none"), columns: 20 }));
    expect(out).toContain("ANVIL");
    expect(out).not.toContain("████");
  });
  it("none 档:整体无 ANSI 转义", () => {
    const out = buildWelcome(info, caps("none"));
     
    expect(/\x1b\[/.test(out)).toBe(false);
  });
  it("uses distinct grayscale shades for the face and shadow", () => {
    const out = buildWelcome(info, caps("truecolor"));
    expect(out).toMatch(/\x1b\[38;2;112;112;112m░/);
    expect(out).toMatch(/\x1b\[38;2;250;250;250m *█/);
  });
  it("offsets the shadow without overwriting the solid face", () => {
    const rows = logoRows(["█ ", "█▀"], "accent");
    expect(rows.map((row) => row.map(({ text }) => text).join(""))).toEqual([" █ ", "░█▀", "░░ "]);
  });
  it("无 branch 时不渲染分支段", () => {
    const { branch, ...noBranch } = info;
    const out = strip(buildWelcome(noBranch, caps("none")));
    expect(out).not.toContain("⎇");
  });
});
