import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { compactThreshold, createCompactor, estimateTokens } from "../src/agent/compact.js";
import { createSummarizer } from "../src/cli/side_models.js";
import { streamChat } from "../src/client/client.js";
import type { ChatMessage, Usage } from "../src/client/types.js";
import { resolveCredential } from "../src/config/credential.js";
import { keychainAvailable, noopKeychain, runtimeKeychain } from "../src/config/keychain.js";
import { officialProviderOf } from "../src/config/profiles.js";
import { loadProfiles } from "../src/config/profiles_store.js";
import { Session } from "../src/session/session.js";
import { conversation, handoffScenarios, scenarios, type Scenario } from "./compaction-cases.js";
import { actionBudget, checkContinuationFixtures, continuationTasks, runContinuation } from "./compaction-continuation.js";
import { scorecard, section } from "./compaction-score.js";

const contextWindow = 16_000;
const outputReserve = 4_000;
const tailTokens = Math.floor(contextWindow / 10);
const threshold = compactThreshold(contextWindow, outputReserve);
const pinned = "[ ] keep-current-task";

function hasPairedTools(messages: ChatMessage[]): boolean {
  const pending = new Set<string>();
  for (const message of messages) {
    if (message.role === "tool") {
      if (!pending.delete(message.tool_call_id)) return false;
      continue;
    }
    if (pending.size) return false;
    if (message.role === "assistant") {
      for (const call of message.tool_calls ?? []) {
        if (pending.has(call.id)) return false;
        pending.add(call.id);
      }
    }
  }
  return pending.size === 0;
}

async function continuations(credential: Awaited<ReturnType<typeof resolveModel>>, scenario: Scenario,
  messages: ChatMessage[], compacted: ChatMessage[], runs: number) {
  const task = continuationTasks[scenario.id]!;
  const rows = [];
  for (let run = 1; run <= runs; run++) {
    const execute = async (history: ChatMessage[]) => {
      try { return await runContinuation(credential, history, task); }
      catch (error) { return { pass: false, reason: "execution-error", error: error instanceof Error ? error.name : "UnknownError" }; }
    };
    let full;
    if (run % 2 === 1) full = await execute(messages);
    const compressed = await execute(compacted);
    if (!full) full = await execute(messages);
    rows.push({ run, full, compacted: compressed });
  }
  const fullPassed = rows.filter(({ full }) => full.pass).length;
  const compactedPassed = rows.filter(({ compacted }) => compacted.pass).length;
  return { rows, fullPassed, compactedPassed, fullSuccessRate: fullPassed / runs, compactedSuccessRate: compactedPassed / runs,
    errors: rows.reduce((n, row) => n + Number(row.full.reason === "execution-error") + Number(row.compacted.reason === "execution-error"), 0),
    runs };
}

async function replay(scenario: Scenario, summarize: (messages: ChatMessage[]) => Promise<string>) {
  const messages = conversation(scenario);
  const serialized = JSON.stringify(messages);
  const before = estimateTokens(messages);
  const pressure = before >= threshold;
  assert.equal(pressure, !scenario.short, `${scenario.id}: fixture must exercise its declared pressure path`);
  assert(hasPairedTools(messages), `${scenario.id}: invalid tool fixture`);
  const summaryInputs: { estimatedTokens: number; pairedTools: boolean }[] = [];
  const compactor = createCompactor({
    summarize: (input) => {
      summaryInputs.push({ estimatedTokens: estimateTokens(input), pairedTools: hasPairedTools(input) });
      return summarize(input);
    },
    tailTokens: () => tailTokens, pinned: () => pinned, isOverflow: () => false,
  });
  const start = performance.now();
  const result = pressure ? await compactor.compact(messages, "pressure") : { messages, status: "below-threshold" };
  const elapsedMs = Math.round(performance.now() - start);
  const after = estimateTokens(result.messages);
  const checks = {
    status: result.status === (pressure ? "compacted" : "below-threshold"),
    originalUnchanged: JSON.stringify(messages) === serialized,
    systemPreserved: result.messages[0]?.content === messages[0]?.content,
    latestPreserved: result.messages.at(-1)?.content === scenario.latest,
    outputToolsPaired: hasPairedTools(result.messages),
    summaryToolsPaired: summaryInputs.every((input) => input.pairedTools),
    pinnedPreserved: !pressure || result.messages.some((message) => typeof message.content === "string" && message.content.includes(pinned)),
    belowThresholdAfter: after < threshold,
  };
  return { messages, result, metrics: {
    id: scenario.id, fixture: createHash("sha256").update(serialized).digest("hex"),
    pressure, status: result.status, before, after, estimatedReduction: 1 - after / before,
    elapsedMs, summaryInputs, checks,
  } };
}

async function recoveryChecks() {
  const messages = conversation(scenarios[0]!);
  const failure = new Error("benchmark-injected summary failure");
  let calls = 0;
  const compactor = createCompactor({
    summarize: async () => { calls++; throw failure; },
    tailTokens: () => tailTokens, pinned: () => pinned, isOverflow: () => false,
  });
  const attempts = [];
  for (let attempt = 0; attempt < 4; attempt++) attempts.push(await compactor.compact(messages, "pressure"));
  const circuitBreaker = attempts.map(({ status }) => status).join() === "failed,failed,failed,disabled" &&
    calls === 3 && attempts.every((result) => result.messages === messages);
  const overflow = await compactor.compact(messages, "overflow");
  const overflowFallback = overflow.status === "truncated" && hasPairedTools(overflow.messages) &&
    overflow.messages[0]?.content === messages[0]?.content && overflow.messages.at(-1)?.content === messages.at(-1)?.content;
  let manualFailureVisible = false;
  try { await compactor.compact(messages, "manual"); } catch (error) { manualFailureVisible = error === failure; }
  const retryInputs: ChatMessage[][] = [];
  const retry = createCompactor({
    summarize: async (input) => { retryInputs.push(input); if (retryInputs.length === 1) throw failure; return "Fixture summary"; },
    tailTokens: () => tailTokens, pinned: () => pinned, isOverflow: (error) => error === failure,
  });
  const recovered = await retry.compact(messages, "pressure");
  const summaryOverflowRetry = recovered.status === "compacted" && retryInputs.length === 2 &&
    estimateTokens(retryInputs[1]!) < estimateTokens(retryInputs[0]!) && retryInputs.every(hasPairedTools);
  return { circuitBreaker, overflowFallback, manualFailureVisible, summaryOverflowRetry };
}

async function resolveModel() {
  const profiles = await loadProfiles(path.join(homedir(), ".anvil", "config.json"));
  const credential = await resolveCredential(profiles, keychainAvailable() ? runtimeKeychain : noopKeychain);
  if (!credential) throw new Error("Configure an active Anvil model profile before using --live.");
  return credential;
}

async function probe(credential: Awaited<ReturnType<typeof resolveModel>>, messages: ChatMessage[], scenario: Scenario) {
  const questions = Object.fromEntries(scenario.facts.map(({ field, question }) => [field, question]));
  const request: ChatMessage = { role: "user", content: `仅输出 JSON 对象，用以下键回答问题。值为精确字符串。会话未确定的信息用 null。\n${JSON.stringify(questions)}` };
  let usage: Usage | undefined;
  let answer = "";
  const started = performance.now();
  for await (const delta of streamChat({
    baseUrl: credential.baseUrl, apiKey: credential.key, model: credential.model,
    messages: [...messages, request], maxTokens: 512,
    extra: { thinking: { type: "disabled" }, temperature: 0 }, onUsage: (entry) => { usage = entry; },
  })) if (delta.kind === "content") answer += delta.text;
  let parsed: unknown;
  try { parsed = JSON.parse(answer.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1")); } catch { /* Scored as malformed. */ }
  const object = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : undefined;
  const facts = scenario.facts.map(({ field, expected, critical }) => {
    const actual = object && Object.hasOwn(object, field) ? object[field] : undefined;
    return { field, expected, actual, critical: !!critical, correct: actual === expected };
  });
  return { validJson: !!object, facts, usage: usage ?? null, ms: Math.round(performance.now() - started) };
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    live: { type: "boolean" }, continuation: { type: "boolean" }, exam: { type: "boolean" }, handoff: { type: "boolean" }, runs: { type: "string" }, out: { type: "string" }, list: { type: "boolean" },
  } });
  assert(!values.exam || (!values.continuation && !positionals.length), "--exam covers all scenarios and cannot be combined with --continuation");
  assert(!values.handoff || (!values.exam && !values.continuation), "--handoff is a separate fact-recall suite");
  const available = values.handoff ? handoffScenarios
    : values.continuation ? scenarios.filter(({ id }) => Object.hasOwn(continuationTasks, id)) : scenarios;
  if (values.list) { for (const { id } of available) console.log(id); return; }
  checkContinuationFixtures();
  const runs = Number(values.runs ?? (values.continuation || values.exam ? "3" : "1"));
  assert(Number.isSafeInteger(runs) && runs > 0, "--runs must be a positive integer");
  assert(positionals.every((id) => available.some((scenario) => scenario.id === id)), "Unknown scenario. Use --list.");
  const selected = available.filter(({ id }) => !positionals.length || positionals.includes(id));
  const credential = values.live ? await resolveModel() : undefined;
  const rows = [];
  let failed = false;
  for (let run = 1; run <= (values.continuation || values.exam ? 1 : runs); run++) {
    for (const scenario of selected) {
      const summaryUsage: { model: string; usage: Usage }[] = [];
      const summarize = credential ? createSummarizer({
        cfg: { ...credential, apiKey: credential.key }, session: new Session("", credential.model),
        audit: ({ model, usage }) => { summaryUsage.push({ model, usage }); },
      }) : async () => "Fixture summary for offline mechanical checks.";
      try {
        const { messages, result, metrics } = await replay(scenario, summarize);
        let full: Awaited<ReturnType<typeof probe>> | undefined;
        let compacted: Awaited<ReturnType<typeof probe>> | undefined;
        const continuation = credential && (values.continuation || values.exam) && Object.hasOwn(continuationTasks, scenario.id) && metrics.status === "compacted"
          ? await continuations(credential, scenario, messages, result.messages, runs) : undefined;
        const factTrials = [];
        if (credential && values.exam && metrics.status === "compacted") {
          for (let trial = 1; trial <= runs; trial++) {
            const first = trial % 2 ? messages : result.messages;
            const second = trial % 2 ? result.messages : messages;
            const firstProbe = await probe(credential, first, scenario);
            const secondProbe = await probe(credential, second, scenario);
            factTrials.push({ trial, full: trial % 2 ? firstProbe : secondProbe,
              compacted: trial % 2 ? secondProbe : firstProbe });
          }
        } else if (credential && !values.continuation && !values.exam) {
          // Alternate probe order between repeats. Keep summary usage separate from either probe.
          if (run % 2 === 1) full = await probe(credential, messages, scenario);
          compacted = await probe(credential, result.messages, scenario);
          if (!full) full = await probe(credential, messages, scenario);
        }
        const checksPassed = Object.values(metrics.checks).every(Boolean);
        failed ||= !checksPassed || !!continuation?.errors;
        rows.push({ run, ...metrics, full, compacted, continuation, factTrials, summaryUsage });
        const score = (p: typeof full) => p ? `${p.facts.filter(({ correct }) => correct).length}/${p.facts.length}` : "-";
        const scores = continuation ? `, task success full ${continuation.fullPassed}/${runs} / compacted ${continuation.compactedPassed}/${runs}`
          : full ? `, facts full ${score(full)} / compacted ${score(compacted)}` : "";
        console.log(`${scenario.id} #${run}: ${metrics.status}, ${metrics.before} → ${metrics.after} est. tokens, checks ${checksPassed ? "PASS" : "FAIL"}${scores}`);
      } catch (error) {
        if (!credential) throw error;
        failed = true;
        const status = (error as { status?: number }).status;
        rows.push({ run, id: scenario.id, error: error instanceof Error ? error.name : "UnknownError", status, summaryUsage });
        console.log(`${scenario.id} #${run}: model replay failed${status ? ` (HTTP ${status})` : ""}`);
      }
    }
  }
  const recovery = await recoveryChecks();
  failed ||= !Object.values(recovery).every(Boolean);
  const successful = rows.filter((row) => "checks" in row);
  const attempts = successful.filter((row) => row.pressure && row.full && row.compacted);
  const comparisons = attempts.flatMap((row) => row.full!.facts.map((full, i) => ({ full, compacted: row.compacted!.facts[i]! })));
  const quality = credential && !values.continuation && !values.exam ? {
    scoredPressureRuns: attempts.length,
    expectedPressureRuns: selected.filter((scenario) => !scenario.short).length * runs,
    facts: comparisons.length,
    fullCorrect: comparisons.filter(({ full }) => full.correct).length,
    compactedCorrect: comparisons.filter(({ compacted }) => compacted.correct).length,
    lostAfterCompaction: comparisons.filter(({ full, compacted }) => full.correct && !compacted.correct).length,
    gainedAfterCompaction: comparisons.filter(({ full, compacted }) => !full.correct && compacted.correct).length,
    criticalErrorsAfterCompaction: comparisons.filter(({ compacted }) => compacted.critical && !compacted.correct).length,
  } : null;
  const examFacts = successful.flatMap((row) => row.factTrials.flatMap(({ trial, compacted }) =>
    compacted.facts.map((fact) => ({ ...fact, id: `${row.id}/${trial}/${fact.field}` }))));
  const examTasks = successful.flatMap((row) => (row.continuation?.rows ?? []).map(({ run, compacted }) =>
    ({ id: `${row.id}/${run}`, result: compacted })));
  const scoredTasks = examTasks.flatMap(({ id, result }) => "checks" in result ? [{ id, result }] : []);
  const complete = !!credential && successful.length === scenarios.length &&
    examFacts.length === scenarios.filter(({ short }) => !short).reduce((sum, scenario) => sum + scenario.facts.length, 0) * runs &&
    scoredTasks.length === Object.keys(continuationTasks).length * runs &&
    successful.every(({ continuation }) => !continuation?.errors);
  const exam = values.exam ? scorecard([
    section("general-facts", 20, examFacts.filter(({ critical }) => !critical)),
    section("critical-facts", 10, examFacts.filter(({ critical }) => critical)),
    section("required-changes", 25, scoredTasks.flatMap(({ id, result }) => result.changes.map(({ file, key, correct }) =>
      ({ id: `${id}/${file}/${key}`, correct })))),
    section("workspace-regression", 10, scoredTasks.map(({ id, result }) => ({ id, correct: result.checks.pass2pass }))),
    section("completed-within-budget", 10, scoredTasks.map(({ id, result }) => ({ id, correct: result.pass }))),
    section("compaction-invariants", 15, successful.flatMap(({ id, checks }) => Object.entries(checks)
      .map(([name, correct]) => ({ id: `${id}/${name}`, correct })))),
    section("failure-recovery", 10, Object.entries(recovery).map(([id, correct]) => ({ id, correct }))),
  ], complete) : null;
  const out = values.out ?? path.join(import.meta.dirname, "runs", `compaction-${Date.now()}.json`);
  const revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: import.meta.dirname, encoding: "utf8" }).trim();
  const sourceStatus = execFileSync("git", ["status", "--porcelain", "--", "../src"], { cwd: import.meta.dirname, encoding: "utf8" });
  const provider = credential ? officialProviderOf(credential.baseUrl) ?? "custom" : undefined;
  const gatewayId = credential ? createHash("sha256").update(credential.baseUrl).digest("hex") : undefined;
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify({ mode: credential ? "live" : "offline", benchmark: values.handoff ? "handoff" : values.exam ? "exam" : values.continuation ? "continuation" : "fact-recall",
    actionBudget: values.continuation || values.exam ? actionBudget : undefined, runs, revision, sourceDirty: !!sourceStatus.trim(),
    node: process.version, platform: process.platform, provider, model: credential?.model, gatewayId,
    summaryModelOverride: process.env.ANVIL_SUMMARY_MODEL || null,
    contextWindow, outputReserve, tailTokens, threshold, recovery, quality, exam, rows }, null, 2) + "\n", { flag: "wx" });
  if (quality) console.log(`Facts: full ${quality.fullCorrect}/${quality.facts}, compacted ${quality.compactedCorrect}/${quality.facts}; pressure runs scored ${quality.scoredPressureRuns}/${quality.expectedPressureRuns}`);
  if (exam) console.log(`Compaction score: ${exam.earned ?? "incomplete"}/${exam.max}`);
  console.log(`Recovery: ${Object.values(recovery).filter(Boolean).length}/${Object.keys(recovery).length}; report: ${out}`);
  if (failed) process.exitCode = 1;
}

await main();
