import { describe, it, expect } from "vitest";
import { buildCronLine } from "../src/schedule.js";

describe("buildCronLine", () => {
  it("拼出带 cd + headless anvil + 日志 + 标记的 crontab 行", () => {
    const l = buildCronLine("0 9 * * *", "检查 PR", "/proj/x", "/usr/bin/anvil");
    expect(l.startsWith("0 9 * * * ")).toBe(true);
    expect(l).toContain("cd '/proj/x'");
    expect(l).toContain("'/usr/bin/anvil' '检查 PR'");
    expect(l).toContain("schedule.log");
    expect(l).toContain("# anvil-schedule");
  });
  it("单引号被安全转义", () => {
    const l = buildCronLine("* * * * *", "it's a test", "/a", "/anvil");
    expect(l).toContain(`'it'\\''s a test'`);
  });
});
