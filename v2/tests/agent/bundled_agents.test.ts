import { describe, it, expect, vi, afterEach } from "vitest";
import { BUNDLED_AGENTS, GENERAL_PURPOSE_AGENT, EXPLORE_AGENT } from "../../src/agent/bundled_agents.js";

describe("BUNDLED_AGENTS", () => {
  it("registers the three built-in roles", () => {
    expect(BUNDLED_AGENTS.map((a) => a.agentType)).toEqual(["general-purpose", "explore", "verify"]);
  });
  it("每个 agent 有 agentType 和 whenToUse", () => {
    for (const a of BUNDLED_AGENTS) {
      expect(a.agentType).toBeTruthy();
      expect(a.whenToUse).toBeTruthy();
      expect(a.source).toBe("built-in");
    }
  });
});

describe("EXPLORE_AGENT", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("exposes only the built-in repository reading tools", () => {
    expect(EXPLORE_AGENT.tools).toEqual(["Read", "Glob", "Grep"]);
  });
  it("omitClaudeMd = true", () => {
    expect(EXPLORE_AGENT.omitClaudeMd).toBe(true);
  });
  it("未配置模型时继承主模型，不猜测网关支持的模型名", () => {
    vi.stubEnv("ANVIL_EXPLORE_MODEL", "");
    expect(EXPLORE_AGENT.model).toBe("inherit");
  });
  it("显式模型配置保留完整网关 ID", () => {
    vi.stubEnv("ANVIL_EXPLORE_MODEL", " GLM-5.3-Flash-joybuilder ");
    expect(EXPLORE_AGENT.model).toBe("GLM-5.3-Flash-joybuilder");
  });
});

describe("GENERAL_PURPOSE_AGENT", () => {
  it("不带 agent memory(子代理不注入记忆)", () => {
    expect("memory" in GENERAL_PURPOSE_AGENT).toBe(false);
  });
  it("tools = undefined(全部)", () => {
    expect(GENERAL_PURPOSE_AGENT.tools).toBeUndefined();
  });
});
