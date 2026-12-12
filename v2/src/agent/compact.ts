import type { ChatMessage, ContentPart, ToolMessage } from "../client/types.js";

// 粗估 token:CJK 字符约 1 token/字,其余约 4 字符/token(实测 DeepSeek 中文接近 1:1,按 3 字符/token 会低估约 3 倍)。
const CJK = /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef\uac00-\ud7af]/g;
function textTokens(t: string): number {
  const cjk = t.match(CJK)?.length ?? 0;
  return cjk + (t.length - cjk) / 4;
}
export function estimateTokens(messages: ChatMessage[]): number {
  let n = 0;
  for (const m of messages) {
    if (typeof m.content === "string") n += textTokens(m.content);
    else if (Array.isArray(m.content)) {
      for (const part of m.content) n += part.type === "text" ? textTokens(part.text) : 100; // image_url 固定开销估算
    }
    if (m.role === "assistant" && m.tool_calls) {
      for (const tc of m.tool_calls) n += textTokens(tc.function.name + tc.function.arguments);
    }
  }
  return Math.ceil(n);
}

// 触发阈值 = 窗口 − 输出预留(封顶 20k)− 13k 余量;小窗口不低于一半。
export function compactThreshold(contextWindow: number, outputLimit: number): number {
  return Math.max(contextWindow - Math.min(outputLimit, 20_000) - 13_000, Math.floor(contextWindow / 2));
}

export const SUMMARY_MARK = "[早期对话摘要";
const LEGACY_PIN_MARK = "[当前任务清单";
const TOOL_RESULT_MAX_CHARS = 2000;
const TOOL_RESULT_HEAD_CHARS = 600;
const TOOL_RESULT_DIAGNOSTIC_CHARS = 500;
const TOOL_RESULT_GAP = "\n…[工具输出已截断]\n";
const TOOL_DIAGNOSTIC = /\b(?:fail(?:ed|ure)?|error|exception|panic|fatal|E_[A-Z0-9_]+|TS\d{4}|exit(?:\s+code)?[=:\s]+-?[1-9]\d*)\b/i;
const MAX_OVERFLOW_RETRIES = 3;

const str = (m: ChatMessage | undefined): string => (m && typeof m.content === "string" ? m.content : "");
const isSummary = (m: ChatMessage | undefined) => !!m && (m.role === "system" || m.role === "user") && str(m).startsWith(SUMMARY_MARK);

// 尾巴起点:从末尾往前累计不超过 budget 的消息;起点不落在 tool 上(工具结果不和它的调用拆开)。
export function selectTail(rest: ChatMessage[], minIndex: number, budget: number): number {
  let i = rest.length;
  let acc = 0;
  while (i > minIndex) {
    const cost = estimateTokens([rest[i - 1]!]);
    if (acc + cost > budget) break;
    acc += cost;
    i--;
  }
  while (i < rest.length && rest[i]!.role === "tool") i++;
  return i;
}

function clipToolResult(content: string): string {
  if (content.length <= TOOL_RESULT_MAX_CHARS) return content;

  const head = content.slice(0, TOOL_RESULT_HEAD_CHARS).replace(/[\uD800-\uDBFF]$/, "");
  const tailBudget = TOOL_RESULT_MAX_CHARS - head.length - TOOL_RESULT_GAP.length;
  const middle = content.slice(head.length, -tailBudget);
  const lines = middle.split(/\r?\n/);
  const excerpts: string[] = [];
  let used = 0;
  // 首尾切点可能落在行内。只从中段的完整行提取诊断，优先保留较晚的结果。
  for (let i = lines.length - 2; i > 0; i--) {
    if (!TOOL_DIAGNOSTIC.test(lines[i]!)) continue;
    const remaining = TOOL_RESULT_DIAGNOSTIC_CHARS - used - TOOL_RESULT_GAP.length;
    if (remaining <= 0) break;
    const line = lines[i]!;
    if (line.length > remaining) continue;
    const context = i > 1 ? `${lines[i - 1]}\n${line}` : line;
    const excerpt = context.length <= remaining ? context : line;
    excerpts.unshift(excerpt);
    used += excerpt.length + TOOL_RESULT_GAP.length;
    if (excerpt !== line) i--;
  }

  const tail = content.slice(-(tailBudget - used)).replace(/^[\uDC00-\uDFFF]/, "");
  return [head, ...excerpts, tail].join(TOOL_RESULT_GAP);
}

const REREADABLE_TOOLS = new Set(["Read", "Grep", "Glob"]);
const PRUNED_RESULT_NOTE = "\n[Older tool output shortened. Refer to the original call arguments for a targeted reread if needed.]";
const RECENT_TOOL_BATCHES = 2;
const PROTECTED_RESULT = /^\s*(?:\d+\t)?(?:FAIL\b|Error\b)|\[(?:Recovered|已取消|已中断|超时)|已落盘:|Full output saved to|\bE_[A-Z0-9_]+\b/im;

export function createRequestPruner() {
  let history: ChatMessage[] | undefined;
  let replacements = new Map<number, ToolMessage>();

  return (messages: ChatMessage[], targetTokens: number): ChatMessage[] => {
    if (messages !== history) {
      history = messages;
      replacements = new Map();
    }
    const view = replacements.size ? messages.map((message, index) => replacements.get(index) ?? message) : messages;
    let used = estimateTokens(view);
    if (used <= targetTokens) return view;

    const candidates: { index: number; message: ToolMessage; content: string }[] = [];
    let batches = 0;
    for (let index = messages.length - 1; index >= 0; index--) {
      const message = messages[index]!;
      if (message.role !== "assistant" || !message.tool_calls?.length) continue;
      if (++batches <= RECENT_TOOL_BATCHES) continue;

      const calls = message.tool_calls;
      const results = messages.slice(index + 1, index + 1 + calls.length);
      if (results.length !== calls.length || messages[index + 1 + calls.length]?.role === "tool") continue;
      const names = new Map(calls.map((call) => [call.id, call.function.name]));
      const pending = new Set(names.keys());
      if (!results.every((result) => result.role === "tool" && pending.delete(result.tool_call_id))) continue;

      for (const [offset, result] of results.entries()) {
        const resultIndex = index + 1 + offset;
        if (replacements.has(resultIndex)) continue;
        if (result.role !== "tool" || !REREADABLE_TOOLS.has(names.get(result.tool_call_id) ?? "")
          || result.imageData || typeof result.content !== "string"
          || result.content.length <= TOOL_RESULT_MAX_CHARS + PRUNED_RESULT_NOTE.length
          || PROTECTED_RESULT.test(result.content)) continue;
        candidates.push({ index: resultIndex, message: result, content: result.content });
      }
    }

    if (!candidates.length) return view;
    const pruned = view === messages ? [...messages] : view;
    // 优先处理旧批次，保留调用顺序和原始会话。同一历史只应用一次替换。
    candidates.sort((a, b) => a.index - b.index);
    for (const { index, message, content } of candidates) {
      if (used <= targetTokens) break;
      const replacement = { ...message, content: clipToolResult(content) + PRUNED_RESULT_NOTE };
      pruned[index] = replacement;
      replacements.set(index, replacement);
      used -= estimateTokens([message]) - estimateTokens([replacement]);
    }
    return pruned;
  };
}

// 摘要输入:在字符预算内保留工具输出首尾与中段诊断，图片换成 [image]。
export function prepareSummaryInput(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((m) => {
    if (m.role === "tool") {
      const { imageData: _drop, ...rest } = m;
      const c = typeof m.content === "string" ? m.content : partsText(m.content);
      return { ...rest, content: clipToolResult(c) };
    }
    if (m.role === "user" && Array.isArray(m.content)) {
      return { ...m, content: m.content.map((p): ContentPart => (p.type === "image_url" ? { type: "text", text: "[image]" } : p)) };
    }
    return m;
  });
}

function partsText(parts: ContentPart[]): string {
  return parts.map((p) => (p.type === "text" ? p.text : "[image]")).join("\n");
}

interface Split {
  system: ChatMessage;
  prior?: ChatMessage; // 上次压缩留下的摘要(新旧格式皆可)
  body: ChatMessage[]; // 待摘要段
  tail: ChatMessage[]; // 近期原文
}

function split(messages: ChatMessage[], tailTokens: number): Split {
  const system = messages[0]!;
  const rest = messages.slice(1);
  let start = 0;
  let prior: ChatMessage | undefined;
  if (isSummary(rest[0])) { prior = rest[0]; start = 1; }
  if (rest[start]?.role === "system" && str(rest[start]).startsWith(LEGACY_PIN_MARK)) start++; // 旧格式的任务清单:重新生成
  const cut = selectTail(rest, start, tailTokens);
  return { system, prior, body: rest.slice(start, cut), tail: rest.slice(cut) };
}

function summaryMessage(summary: string, pinned?: string): ChatMessage {
  const pin = pinned?.trim() ? `\n\n[当前任务清单(请据此继续,勿偏离)]\n${pinned.trim()}` : "";
  return {
    role: "user",
    content: `${SUMMARY_MARK}——上下文已压缩,以下是此前对话的摘要]\n${summary}${pin}\n\n从中断处直接继续,不要复述摘要、不要寒暄,像没中断过一样接着上一个任务。`,
  };
}

export interface CompactOptions {
  // 收到 [system, 旧摘要?, ...待摘要段],返回合并后的完整新摘要。
  summarize: (messages: ChatMessage[]) => Promise<string>;
  tailTokens: number;
  pinned?: string; // 活的任务清单,随摘要穿越压缩
  isOverflow?: (e: unknown) => boolean; // 摘要请求本身超限 → 丢最老一段重试
}

// 压缩:旧摘要 + 待摘要段 → 一份新摘要;保留近期原文尾巴。
// 结构 [system, 摘要(user), ...尾巴]。无可摘要内容时原样返回同一数组;摘要失败抛出,由调用方决定策略。
export async function compactMessages(messages: ChatMessage[], opts: CompactOptions): Promise<ChatMessage[]> {
  if (messages.length <= 1) return messages;
  const { system, prior, body, tail } = split(messages, opts.tailTokens);
  if (body.length === 0) return messages;

  let input = prepareSummaryInput(body);
  let dropped = false;
  for (let attempt = 0; ; attempt++) {
    const head: ChatMessage[] = [system, ...(prior ? [prior] : [])];
    if (dropped) head.push({ role: "user", content: "[更早的对话过长已省略,未纳入本次摘要]" });
    try {
      const summary = await opts.summarize([...head, ...input]);
      return [system, summaryMessage(summary, opts.pinned), ...tail];
    } catch (e) {
      if (attempt >= MAX_OVERFLOW_RETRIES || !opts.isOverflow?.(e) || input.length <= 1) throw e;
      let i = Math.ceil(input.length / 4);
      while (i < input.length - 1 && input[i]!.role === "tool") i++;
      input = input.slice(i);
      dropped = true;
    }
  }
}

// 最后手段(真的超限且摘要失败):[system, 旧摘要+任务清单+截断说明, ...尾巴]。
export function hardTruncate(messages: ChatMessage[], tailTokens: number, pinned?: string): ChatMessage[] {
  if (messages.length <= 1) return messages;
  const { system, prior, tail } = split(messages, tailTokens);
  const priorText = prior ? str(prior).replace(/^\[早期对话摘要[^\]]*\]\n?/, "") + "\n\n" : "";
  const note = `${priorText}[更早的对话已截断(摘要暂不可用),对话细节已舍弃。如缺关键背景,请向用户确认。]`;
  return [system, summaryMessage(note, pinned), ...tail];
}

export type CompactReason = "pressure" | "overflow" | "manual";
export type CompactStatus = "compacted" | "skipped" | "failed" | "disabled" | "truncated";

export interface CompactorDeps {
  summarize: (messages: ChatMessage[]) => Promise<string>;
  tailTokens: () => number;
  pinned: () => string | undefined;
  isOverflow: (e: unknown) => boolean;
}

const MAX_PRESSURE_FAILURES = 3;

// 压缩策略:
// - pressure:失败保持原样;连续 3 次失败后本会话停用自动压缩,成功即清零。
// - overflow:摘要失败 → 硬截断(保留尾巴),否则请求无法继续。
// - manual:失败抛出给用户。
export function createCompactor(deps: CompactorDeps) {
  let failures = 0;
  return {
    async compact(messages: ChatMessage[], reason: CompactReason): Promise<{ messages: ChatMessage[]; status: CompactStatus; error?: Error }> {
      if (reason === "pressure" && failures >= MAX_PRESSURE_FAILURES) return { messages, status: "disabled" };
      const opts = { summarize: deps.summarize, tailTokens: deps.tailTokens(), pinned: deps.pinned(), isOverflow: deps.isOverflow };
      try {
        let out = await compactMessages(messages, opts);
        // 超阈值/超限但尾巴装下了全部内容:不留尾巴,整段摘要。
        if (out === messages && reason !== "manual" && opts.tailTokens > 0) out = await compactMessages(messages, { ...opts, tailTokens: 0 });
        if (out === messages) return { messages, status: "skipped" };
        failures = 0;
        return { messages: out, status: "compacted" };
      } catch (e) {
        const error = e instanceof Error ? e : new Error(String(e));
        if (reason === "manual") throw error;
        if (reason === "overflow") return { messages: hardTruncate(messages, opts.tailTokens, opts.pinned), status: "truncated", error };
        failures++;
        return { messages, status: "failed", error };
      }
    },
  };
}
