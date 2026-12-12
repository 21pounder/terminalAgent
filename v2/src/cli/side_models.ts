// 主回合之外的两类模型调用:WebFetch 页面提取与压缩摘要。都关思考、温度 0,用量记入会话与缓存审计。
import { streamChat } from "../client/client.js";
import { resolveExtractModel } from "../tools/fetch_extract.js";
import { getAgentModel } from "../config/model_selection.js";
import type { Provider } from "../config/profiles.js";
import type { Session } from "../session/session.js";
import type { CacheAuditInput } from "../session/cache_audit.js";
import type { ChatMessage } from "../client/types.js";

export interface SideModelDeps {
  /** 活引用:账号切换后下一次调用即用新凭证。 */
  cfg: { apiKey: string; baseUrl: string; provider: Provider };
  session: Session;
  audit(record: CacheAuditInput): void;
}

async function complete(deps: SideModelDeps, agent: CacheAuditInput["agent"], model: string, messages: ChatMessage[]): Promise<string> {
  const gen = streamChat({
    baseUrl: deps.cfg.baseUrl,
    apiKey: deps.cfg.apiKey,
    model,
    messages,
    extra: { thinking: { type: "disabled" }, temperature: 0 },
    onUsage: (u) => {
      deps.session.addUsage(u, model, false);
      deps.audit({ agent, depth: 0, turn: 0, model, usage: u, sys: "", tools: "", tail: "" });
    },
  });
  let out = "";
  let r = await gen.next();
  while (!r.done) {
    if (r.value.kind === "content") out += r.value.text;
    r = await gen.next();
  }
  return out.trim() || (typeof r.value.content === "string" ? r.value.content.trim() : "");
}

const EXTRACT_INSTRUCTION = "下面是一个网页的纯文本内容,请严格按照<提取要求>从中提取相关信息,只输出提取结果," +
  "不要复述原文、不要寒暄、不要输出提取要求之外的内容。如果页面里确实没有<提取要求>要的信息,明确说明没有,不要编造。";

// WebFetch 每次调用读取当前账号/模型,自定义网关默认继承主模型。
export function createExtractor(deps: SideModelDeps) {
  return (text: string, prompt: string): Promise<string> => {
    const model = resolveExtractModel(process.env.ANVIL_FETCH_EXTRACT_MODEL, deps.cfg.provider, deps.session.model, deps.cfg.baseUrl);
    return complete(deps, "fetch-extract", model, [{ role: "user", content: `${EXTRACT_INSTRUCTION}\n\n<页面内容>\n${text}\n</页面内容>\n\n<提取要求>\n${prompt}\n</提取要求>` }]);
  };
}

// 摘要交接保留可执行的任务状态与证据。
const COMPACT_INSTRUCTION = `将以上对话整理成中文任务交接摘要。后续 Agent 会依据这份摘要和保留的近期原文继续工作。

将早期对话摘要与后续消息合并。按时间判断哪些用户要求和决策仍有效，以用户最近一次明确确认的内容为准。用户只更改一项时，保留其余仍有效的约束。已经撤销的方案只有在能防止重复工作时才记录，并明确标为已废弃。

将实际观察到的证据、待验证的假设和未知项分别标清。完成状态以已执行的动作和结果为准，保留失败、部分完成以及尚未执行的验收。给出下一条可执行动作，并引用能定位它的文件、测试或命令。

路径、命令、测试名、错误码、配置值、产物指针及用户要求精确匹配的文本逐字保留，包括大小写、空格和 Unicode 全角字符。工具输出有截断时，只记录可见的证据与原文指针。

只输出一个 <摘要>...</摘要> 块。使用以下小节，条目简洁，缺失信息写“未确认”，同一事实只记录一次。

1. 目标与验收:当前交付物、验收条件及必要的用户原话
2. 约束与偏好:仍有效的硬约束、禁止事项和偏好
3. 已完成:已执行的工作及其结果，注明已通过的验证
4. 进行中:当前文件或阶段、已经做到的位置、尚未完成的验收
5. 关键决策:当前生效的方案及理由，必要时注明它替代了什么
6. 错误与修复:已观察的失败、复现命令、错误码、日志指针及单独标注的待验证假设
7. 下一步:从当前进度接手的第一条动作和之后的验证
8. 关键数据:继续工作需要且上文尚未记录的精确值
9. 文件:相关文件的路径和状态，例如已读、已改或待处理`;

// 压缩用:compact.ts 传来 [system, ...待摘要],尾部追加压缩指令。待摘要段逐字节 = 主循环上次已发的前缀,
// 故用主模型时命中主对话热缓存。默认主模型是为摘要质量/长任务续接更稳;ANVIL_SUMMARY_MODEL 可覆盖(冷发、不命中缓存)。
export function createSummarizer(deps: SideModelDeps) {
  return async (msgs: ChatMessage[]): Promise<string> => {
    const model = getAgentModel(process.env.ANVIL_SUMMARY_MODEL, deps.session.model);
    const out = await complete(deps, "summary", model, [...msgs, { role: "user", content: COMPACT_INSTRUCTION }]);
    // 优先提取摘要块，兼容未使用标签的回复。
    const m = out.match(/<摘要>([\s\S]*?)<\/摘要>/);
    return (m ? m[1]! : out).trim() || "(摘要为空)";
  };
}
