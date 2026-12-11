import { ToolRegistry } from "../tools/registry.js";
import type { ToolContext } from "../tools/types.js";

export type WorkMode = "plan" | "build";
export const DEFAULT_WORK_MODE: WorkMode = "build";

export function toggleWorkMode(
  state: { workMode: WorkMode }, canSwitch: boolean, hasBackgroundWork: () => boolean,
): "workMode.busy" | "workMode.background" | "workMode.plan" | "workMode.build" {
  if (!canSwitch) return "workMode.busy";
  if (state.workMode === "build" && hasBackgroundWork()) return "workMode.background";
  state.workMode = state.workMode === "build" ? "plan" : "build";
  return `workMode.${state.workMode}`;
}
export const READ_ONLY_TOOLS = ["Read", "Glob", "Grep"];
export const PLAN_TOOLS = [...READ_ONLY_TOOLS, "Agent", "AskUserQuestion"];

export function restrictTools(registry: ToolRegistry, names: readonly string[]): ToolRegistry {
  const restricted = new ToolRegistry();
  for (const name of names) {
    const tool = registry.get(name);
    if (tool) restricted.register(tool);
  }
  return restricted;
}

export function withoutToolHooks(ctx: ToolContext): ToolContext {
  return { ...ctx, preToolHook: undefined, postToolHook: undefined };
}

export const PLAN_INSTRUCTIONS = "Plan mode is active. Investigate and propose an implementation and validation plan. Only delegate read-only exploration to explore. The user can switch to Build to implement the plan.";
export const BUILD_INSTRUCTIONS = "Build mode is active. Handle small tasks directly. When useful, delegate independent investigations to explore in parallel. Wait for relevant findings before implementation. Delegate bounded implementation to general-purpose, one workspace writer at a time. After implementation, run the requested checks and delegate independent verification to verify with the actual commands in checks and acceptance criteria in the prompt. Report only observed check outcomes.";

export interface CheckEvidence {
  command: string;
  exitCode: number;
  output: string;
}

export function verificationResult(
  text: string, requested: readonly string[], evidence: readonly CheckEvidence[],
): string {
  const failed = evidence.some((check) => check.exitCode !== 0);
  const covered = requested.length > 0 && requested.every((command) => evidence.some((check) => check.command === command));
  const verdict = failed || /^FAIL\b/.test(text.trim()) ? "FAIL"
    : covered && /^PASS\b/.test(text.trim()) ? "PASS" : "INCOMPLETE";
  const missing = requested.filter((command) => !evidence.some((check) => check.command === command));
  const observed = evidence.map(({ command, exitCode, output }) => `${command} (exit ${exitCode})\n${output}`);
  const notes = text.trim().replace(/^(?:PASS|FAIL|INCOMPLETE)\b[\s:—-]*/, "");
  return [`Verification: ${verdict}`, ...observed, ...(missing.length ? [`Missing checks: ${missing.join(", ")}`] : []),
    ...(evidence.length ? [] : ["No recorded check executions."]),
    ...(notes ? ["", "Reviewer notes:", notes] : [])].join("\n");
}
