import { describe, it, expect } from "vitest";
import { auditEnabled } from "../../src/session/audit_switch.js";

const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;

describe("auditEnabled", () => {
  it("默认开:ANVIL_AUDIT 未设 → true", () => {
    expect(auditEnabled(env({}), "MEMORY")).toBe(true);
  });
  it("ANVIL_AUDIT=0 → 全关", () => {
    expect(auditEnabled(env({ ANVIL_AUDIT: "0" }), "TOOL")).toBe(false);
  });
  it("ANVIL_<X>_AUDIT 覆盖优先", () => {
    expect(auditEnabled(env({ ANVIL_AUDIT: "0", ANVIL_TOOL_AUDIT: "1" }), "TOOL")).toBe(true);
    expect(auditEnabled(env({ ANVIL_AUDIT: "1", ANVIL_CACHE_AUDIT: "0" }), "CACHE")).toBe(false);
  });
});
