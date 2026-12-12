import assert from "node:assert/strict";
import { mkdir, mkdtemp, rmdir, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { compactThreshold, createCompactor, createRequestPruner, estimateTokens } from "../src/agent/compact.js";
import { runTurn } from "../src/agent/loop.js";
import { createSummarizer } from "../src/cli/side_models.js";
import { isContextLengthError, streamChat } from "../src/client/client.js";
import type { AssistantMessage, ToolMessage, Usage } from "../src/client/types.js";
import { resolveCredential } from "../src/config/credential.js";
import { keychainAvailable, noopKeychain, runtimeKeychain } from "../src/config/keychain.js";
import { loadProfiles } from "../src/config/profiles_store.js";
import { Session } from "../src/session/session.js";
import { executeToolCalls } from "../src/tools/execute.js";
import { readFileTool } from "../src/tools/read_file.js";
import { ToolRegistry } from "../src/tools/registry.js";

const expected = "E_RELAY_CHECKSUM wire-2847";
const budget = compactThreshold(8_000, 2_000);
const snapshots = ["east", "west", "north", "south"] as const;

async function compare(workspaceRoot: string, credential: NonNullable<Awaited<ReturnType<typeof resolveCredential>>>, prune: boolean) {
  const session = new Session("Report observed relay errors using the evidence in the conversation and workspace.", credential.model);
  const registry = new ToolRegistry();
  registry.register(readFileTool);
  const calls = [{ name: "Read", file: "logs/snapshot.txt", content: Array.from({ length: 180 }, (_, i) =>
    `${i + 1}\t${snapshots[i % snapshots.length]} relay inventory entry unchanged; review complete and no action required on this item.`).join("\n") },
    { name: "Bash", file: "relay-health", content: "FAIL relay.compat: Error E_RELAY_CHECKSUM" },
    { name: "Read", file: "logs/fixture.txt", content: "1\tFixture ready" },
    { name: "Read", file: "logs/next.txt", content: "1\tRead logs/verification.txt to find the current verification code." },
  ];
  for (const [index, entry] of calls.entries()) {
    const id = `history-${index}`;
    const args = entry.name === "Read" ? { file_path: entry.file } : { command: entry.file };
    const call: AssistantMessage = { role: "assistant", content: null, tool_calls: [{ id, type: "function", function: { name: entry.name, arguments: JSON.stringify(args) } }] };
    const result: ToolMessage = { role: "tool", tool_call_id: id, content: entry.content };
    session.messages.push(call, result);
  }
  session.addUser("Use Read on logs/verification.txt once. Then reply with the recorded relay failure ID and the verification code, separated by a space.");
  const original = structuredClone(session.messages);
  const config = { ...credential, apiKey: credential.key };
  const summaries: Usage[] = [];
  let summaryCalls = 0;
  const summarize = createSummarizer({ cfg: config, session, audit: ({ usage }) => summaries.push(usage) });
  const compactor = createCompactor({
    summarize: (messages) => { summaryCalls++; return summarize(messages); },
    tailTokens: () => 800, pinned: () => undefined, isOverflow: isContextLengthError,
  });
  const usage: Usage[] = [];
  const requests: { originalTokens: number; sentTokens: number; prunedResults: number }[] = [];
  const reads: string[] = [];
  const started = performance.now();
  const outcome = await runTurn({
    session, registry, config, contextBudget: () => budget,
    ...(prune ? { pruneRequest: createRequestPruner() } : {}),
    ctx: { workspaceRoot }, gate: {
      decide: (tool, args) => tool === "Read" && JSON.parse(args).file_path === "logs/verification.txt" ? "allow" : "deny",
      requestBatch: async () => new Map(),
    },
    reasoningEffort: "none", write: () => {}, signal: AbortSignal.timeout(120_000),
    compact: async (reason) => {
      const result = await compactor.compact(session.messages, reason);
      if (result.messages === session.messages) return;
      session.messages = result.messages;
      session.lastPromptTokens = undefined;
      session.lastEstimatedRequestTokens = undefined;
    },
    streamChat: (opts) => {
      if (requests.length >= 6) throw new Error("Runtime benchmark request budget exhausted");
      requests.push({
        originalTokens: estimateTokens(session.messages), sentTokens: estimateTokens(opts.messages),
        prunedResults: opts.messages.filter((message) => message.role === "tool" &&
          session.messages.some((original) => original.role === "tool" &&
            original.tool_call_id === message.tool_call_id && original.content !== message.content)).length,
      });
      return streamChat({ ...opts, maxTokens: 512, onUsage: (entry) => { usage.push(entry); opts.onUsage?.(entry); } });
    },
    executeToolCalls: async (toolCalls, tools, ctx, gate) => {
      reads.push(...toolCalls.map((call) => call.function.arguments));
      return executeToolCalls(toolCalls, tools, ctx, gate);
    },
  });
  const answer = session.messages.at(-1)?.content;
  return {
    mode: prune ? "pruning" : "summary-first", outcome: outcome.kind, answer,
    pass: outcome.kind === "completed" && typeof answer === "string" && answer.trim() === expected &&
      reads.some((args) => args.includes("logs/verification.txt")),
    historyPreserved: JSON.stringify(session.messages.slice(0, original.length)) === JSON.stringify(original),
    elapsedMs: Math.round(performance.now() - started),
    summaryCalls, summaries, requests, reads, usage,
    totalInput: [...usage, ...summaries].reduce((sum, entry) => sum + entry.prompt_tokens, 0),
    cachedInput: [...usage, ...summaries].reduce((sum, entry) => sum + (entry.prompt_cache_hit_tokens ?? 0), 0),
  };
}

const out = process.argv[2];
const runs = Number(process.argv[3] ?? "3");
assert(out && Number.isSafeInteger(runs) && runs > 0, "Usage: node --import tsx evals/compaction-runtime.ts <report.json> [runs]");
const credential = await resolveCredential(await loadProfiles(path.join(homedir(), ".anvil", "config.json")),
  keychainAvailable() ? runtimeKeychain : noopKeychain);
assert(credential, "Configure an active Anvil profile first.");
const workspaceRoot = await mkdtemp(path.join(tmpdir(), "anvil-compaction-runtime-"));
try {
  // The only live tool is Read, and only the generated fixture is available.
  await mkdir(path.join(workspaceRoot, "logs"));
  await writeFile(path.join(workspaceRoot, "logs", "verification.txt"), "wire-2847\n");
  const rows = [];
  for (let run = 1; run <= runs; run++) {
    for (const prune of run % 2 ? [false, true] : [true, false]) {
      const result = await compare(workspaceRoot, credential, prune);
      rows.push({ run, ...result });
      console.log(`${result.mode} #${run}: ${result.pass ? "PASS" : "FAIL"}, ${result.summaryCalls} summaries, ${result.totalInput} input tokens`);
    }
  }
  await writeFile(out, JSON.stringify({ model: credential.model, budget, runs, rows }, null, 2) + "\n", { flag: "wx" });
  if (rows.some((row) => !row.pass)) process.exitCode = 1;
} finally {
  await rm(path.join(workspaceRoot, "logs", "verification.txt"), { force: true });
  await rmdir(path.join(workspaceRoot, "logs"));
  await rmdir(workspaceRoot);
}
