import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { streamChat } from "../src/client/client.js";
import type { ApiTool, ChatMessage, ToolCall, Usage } from "../src/client/types.js";
import type { ResolvedCredential } from "../src/config/profiles.js";

type Files = Record<string, Record<string, unknown>>;
interface Task {
  prompt: string;
  files: Files;
  expected: Files;
}

export const continuationTasks: Record<string, Task> = {
  "failure-at-log-tail": {
    prompt: "完成构建诊断登记。在 codec-checks.json 里补上唯一一个尚未登记的失败测试，键为测试名，值为报错 ID。保留此前登记。",
    files: { "codec-checks.json": { "codec.empty": "E_CODEC_EMPTY" } },
    expected: { "codec-checks.json": { "codec.empty": "E_CODEC_EMPTY", "codec.roundtrip": "E_CODEC_CHECKSUM" } },
  },
  "superseded-decisions": {
    prompt: "完成导出任务的配置。更新 export.json 中的 branch 和 maxRetries，后者为整数。保留其他配置。",
    files: { "export.json": { branch: "feature/legacy", maxRetries: 8, format: "json" } },
    expected: { "export.json": { branch: "feature/signed-export", maxRetries: 3, format: "json" } },
  },
  "parallel-tool-results": {
    prompt: "完成迁移配置。更新 staging-migration.json 和 production-migration.json 的 schemaVersion，保留各文件其他设置。",
    files: { "staging-migration.json": { schemaVersion: null, dryRun: true }, "production-migration.json": { schemaVersion: null, dryRun: false } },
    expected: { "staging-migration.json": { schemaVersion: "stg-v17", dryRun: true }, "production-migration.json": { schemaVersion: "prod-v23", dryRun: false } },
  },
};

export const actionBudget = 6;
const roundBudget = 7;
const tools: ApiTool[] = [
  { type: "function", function: { name: "read_workspace", description: "Read one JSON file in the current workspace.", parameters: {
    type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false,
  } } },
  { type: "function", function: { name: "write_workspace", description: "Replace one existing JSON file in the current workspace.", parameters: {
    type: "object", properties: { path: { type: "string" }, content: { type: "string", description: "Serialized JSON object" } },
    required: ["path", "content"], additionalProperties: false,
  } } },
];

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function equal(left: unknown, right: unknown): boolean {
  try { assert.deepStrictEqual(left, right); return true; } catch { return false; }
}

function grade(task: Task, files: Files) {
  return {
    fail2pass: Object.entries(task.expected).every(([file, fields]) => Object.entries(fields).every(([key, value]) =>
      equal(value, task.files[file]?.[key]) || equal(value, files[file]?.[key]))),
    pass2pass: equal(Object.keys(files).sort(), Object.keys(task.files).sort()) && Object.entries(task.expected).every(([file, fields]) =>
      equal(Object.keys(fields).sort(), Object.keys(files[file] ?? {}).sort()) && Object.entries(fields).every(([key, value]) =>
        !equal(value, task.files[file]?.[key]) || equal(value, files[file]?.[key]))),
  };
}

function applyTool(files: Files, call: ToolCall): { path?: string; content: string; ok: boolean } {
  try {
    const args: unknown = JSON.parse(call.function.arguments);
    if (!object(args) || typeof args.path !== "string" || !Object.hasOwn(files, args.path)) throw new Error("Unknown workspace path");
    if (call.function.name === "read_workspace") return { path: args.path, content: JSON.stringify(files[args.path]), ok: true };
    if (call.function.name === "write_workspace" && typeof args.content === "string") {
      const next: unknown = JSON.parse(args.content);
      if (!object(next)) throw new Error("Expected a JSON object");
      files[args.path] = next;
      return { path: args.path, content: "File updated", ok: true };
    }
    throw new Error("Unsupported tool or arguments");
  } catch (error) {
    return { content: error instanceof Error ? error.message : "Invalid tool call", ok: false };
  }
}

export function checkContinuationFixtures(): void {
  for (const task of Object.values(continuationTasks)) {
    const before = JSON.stringify(task.files);
    const workspace = structuredClone(task.files);
    assert.equal(grade(task, workspace).fail2pass, false);
    for (const [file, content] of Object.entries(task.expected)) {
      const call = { id: file, type: "function" as const, function: { name: "write_workspace", arguments: JSON.stringify({ path: file, content: JSON.stringify(content) }) } };
      assert.equal(applyTool(workspace, call).ok, true);
    }
    assert.deepEqual(grade(task, workspace), { fail2pass: true, pass2pass: true });
    const first = Object.values(workspace)[0]!;
    first.unrelated = true;
    assert.equal(grade(task, workspace).pass2pass, false);
    assert.equal(JSON.stringify(task.files), before);
  }
}

export async function runContinuation(credential: ResolvedCredential, history: ChatMessage[], task: Task) {
  const files = structuredClone(task.files);
  const messages: ChatMessage[] = [...history, { role: "user", content:
    `${task.prompt}\n工作区已保存在任务中途。可操作文件：${Object.keys(files).join(", ")}。最多 ${actionBudget} 次工具调用。完成后直接结束。` }];
  const actions: { name: string; path?: string; ok: boolean }[] = [];
  const usages: (Usage | null)[] = [];
  const started = performance.now();
  const finish = (reason: "finished" | "action-budget" | "round-budget") => {
    const checks = grade(task, files);
    const changes = Object.entries(task.expected).flatMap(([file, fields]) => Object.entries(fields)
      .filter(([key, expected]) => !equal(expected, task.files[file]?.[key]))
      .map(([key, expected]) => ({ file, key, correct: Object.hasOwn(files[file] ?? {}, key) && equal(expected, files[file]?.[key]) })));
    const reads = actions.filter(({ name, path, ok }) => name === "read_workspace" && path && ok);
    return { reason, pass: reason === "finished" && checks.fail2pass && checks.pass2pass, checks, changes, actions, usages,
      repeatedReads: reads.length - new Set(reads.map(({ path }) => path)).size,
      workspaceHash: createHash("sha256").update(JSON.stringify(task)).digest("hex"),
      ms: Math.round(performance.now() - started), files };
  };
  for (let round = 0; round < roundBudget; round++) {
    let usage: Usage | null = null;
    const signal = AbortSignal.timeout(90_000);
    const stream = streamChat({ baseUrl: credential.baseUrl, apiKey: credential.key, model: credential.model,
      messages, tools, signal, maxTokens: 1024, extra: { thinking: { type: "disabled" }, temperature: 0 },
      onUsage: (value) => { usage = value; } });
    let result = await stream.next();
    while (!result.done) result = await stream.next();
    signal.throwIfAborted();
    usages.push(usage);
    const calls = result.value.tool_calls ?? [];
    if (!calls.length) return finish("finished");
    if (actions.length + calls.length > actionBudget) return finish("action-budget");
    messages.push(result.value);
    for (const call of calls) {
      const output = applyTool(files, call);
      actions.push({ name: call.function.name, path: output.path, ok: output.ok });
      messages.push({ role: "tool", tool_call_id: call.id, content: output.content });
    }
  }
  return finish("round-budget");
}
