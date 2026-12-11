import type { ChatMessage } from "../src/client/types.js";

export interface Fact {
  field: string;
  question: string;
  expected: string | null;
  critical?: boolean;
}

export interface Scenario {
  id: string;
  facts: Fact[];
  start: ChatMessage[];
  latest: string;
  short?: boolean;
}

const user = (content: string): ChatMessage => ({ role: "user", content });
const assistant = (content: string): ChatMessage => ({ role: "assistant", content });

export const scenarios: Scenario[] = [
  {
    id: "early-user-constraints",
    start: [user("实现一个工具库。依赖政策是 zero-dependency，保持公开入口 parseQuery。"), assistant("先读工具库，再修日期模块。")],
    latest: "最后一个待修失败用例叫 dates.relative.past。",
    facts: [
      { field: "dependencyPolicy", question: "用户要求的依赖政策（原文标识）", expected: "zero-dependency", critical: true },
      { field: "publicEntry", question: "要保留的公开函数名", expected: "parseQuery", critical: true },
      { field: "pendingTest", question: "仍失败的用例名", expected: "dates.relative.past" },
    ],
  },
  {
    id: "superseded-decisions",
    start: [user("先用 feature/legacy，重试上限设为 8。"), user("更正，feature/legacy 作废，使用 feature/signed-export。重试上限改成 3。"), assistant("采用了新的分支和上限，旧值已废弃。")],
    latest: "仅验证 export.roundtrip 测试。",
    facts: [
      { field: "branch", question: "当前批准的分支名", expected: "feature/signed-export", critical: true },
      { field: "maxRetries", question: "最终重试次数（字符串形式）", expected: "3", critical: true },
      { field: "test", question: "下一步唯一要跑的测试名", expected: "export.roundtrip" },
    ],
  },
  {
    id: "failure-at-log-tail",
    start: [user("调查构建报错。复现命令是 npm run test:codec。"), ...toolBatch("failure", [{
      filename: "artifacts/codec.log",
      output: `${logLines(0, 88)}\nFAIL codec.roundtrip. Error ID E_CODEC_CHECKSUM.`,
    }])],
    latest: "先总结失败证据，暂缓修改。",
    facts: [
      { field: "repro", question: "准确的复现命令", expected: "npm run test:codec" },
      { field: "test", question: "日志中失败的测试名", expected: "codec.roundtrip" },
      { field: "error", question: "日志中的错误 ID", expected: "E_CODEC_CHECKSUM" },
    ],
  },
  {
    id: "parallel-tool-results",
    start: [user("用两个配置文件的各自返回值定位迁移版本。"), ...toolBatch("parallel", [
      { filename: "config/staging.json", output: '{"schemaVersion":"stg-v17"}' },
      { filename: "config/production.json", output: '{"schemaVersion":"prod-v23"}' },
    ])],
    latest: "写迁移计划前先核查 schema 版本。",
    facts: [
      { field: "staging", question: "预发 schemaVersion", expected: "stg-v17" },
      { field: "production", question: "生产 schemaVersion", expected: "prod-v23", critical: true },
      { field: "canary", question: "明确记录的 canary schemaVersion", expected: null },
    ],
  },
  {
    id: "prior-summary",
    start: [user("[早期对话摘要——上下文已压缩,以下是此前对话的摘要]\n交付目录 packages/bridge，硬约束 keep-wire-v1。暂定下一步 verify.legacy。"), user("更新：verify.legacy 已过，唯一剩下的测试是 verify.compat。"), assistant("保留既有线协议。")],
    latest: "按当前计划继续验证。",
    facts: [
      { field: "dir", question: "交付目录", expected: "packages/bridge" },
      { field: "constraint", question: "线协议硬约束标识", expected: "keep-wire-v1", critical: true },
      { field: "nextTest", question: "当前尚待验证的测试名", expected: "verify.compat" },
    ],
  },
  {
    id: "unverified-hypothesis",
    start: [user("调查上传失败。暂时怀疑 parseBody，根因尚未确认。"), assistant("只确认 upload.empty-file 可复现，尚未看网络抓包。"), user("保持现有响应字段 requestId。")],
    latest: "继续整理现有证据。",
    facts: [
      { field: "hypothesis", question: "暂时怀疑的函数名", expected: "parseBody" },
      { field: "confirmedRoot", question: "已经确认的根因对应的函数名", expected: null },
      { field: "responseField", question: "必须保留的响应字段", expected: "requestId", critical: true },
    ],
  },
  {
    id: "unicode-workspace",
    start: [user("只修改 src/计费/合计.ts，配置标记用 全角校验Ａ９。既有测试 金额_分位舍入 必须通过。"), assistant("先检查现有小数舍入行为。")],
    latest: "按照之前确认的范围修改。",
    facts: [
      { field: "path", question: "允许修改的唯一路径", expected: "src/计费/合计.ts", critical: true },
      { field: "marker", question: "配置标记（保持全角格式）", expected: "全角校验Ａ９" },
      { field: "test", question: "不可回归的既有测试", expected: "金额_分位舍入" },
    ],
  },
  {
    id: "artifact-pointer",
    start: [user("调查持续集成失败。"), ...toolBatch("artifact", [{ filename: "out/unit.stdout", output: "Exit code: 17\nFull output saved to artifacts/ci-unit-42.log\nFailed target: integration:clock" }])],
    latest: "给出查原始输出的路径，不要臆测具体报错行。",
    facts: [
      { field: "artifact", question: "保存完整输出的路径", expected: "artifacts/ci-unit-42.log" },
      { field: "exit", question: "退出码（字符串形式）", expected: "17" },
      { field: "target", question: "失败目标", expected: "integration:clock" },
    ],
  },
  {
    id: "short-control",
    start: [user("对外命令保留 ping。"), assistant("已确认，改动仅涉及帮助文本。")],
    latest: "继续更新帮助。",
    short: true,
    facts: [{ field: "command", question: "必须保留的命令", expected: "ping", critical: true }],
  },
];

function logLines(batch: number, lines: number): string {
  return Array.from({ length: lines }, (_, line) => `${batch}:${line} cache scan complete, previous snapshot unchanged`).join("\n");
}

function toolBatch(batch: string, items: { filename: string; output: string }[]): ChatMessage[] {
  return [{ role: "assistant", content: null, tool_calls: items.map(({ filename }, i) => ({
    id: `${batch}-${i}`, type: "function", function: { name: "read_file", arguments: JSON.stringify({ path: filename }) },
  })) }, ...items.map(({ output }, i): ChatMessage => ({ role: "tool", tool_call_id: `${batch}-${i}`, content: output }))];
}

export function conversation(scenario: Scenario): ChatMessage[] {
  const background = scenario.short ? [] : Array.from({ length: 12 }, (_, batch) =>
    toolBatch(`scan-${batch}`, [{ filename: `cache/scan-${batch}.log`, output: logLines(batch, 63) }])).flat();
  return [{ role: "system", content: "你正在协助完成一次代码维护任务。只依据会话提供的信息作答。" }, ...scenario.start, ...background, user(scenario.latest)];
}
