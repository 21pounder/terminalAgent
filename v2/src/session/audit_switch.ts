// 审计总开关判定。默认开:ANVIL_AUDIT 未设即启用;ANVIL_AUDIT=0 一键全关。
// 每流细粒度覆盖优先:ANVIL_<KEY>_AUDIT=0/1。
export type AuditKey = "MEMORY" | "TOOL" | "PERM" | "CACHE" | "SKILL";

export function auditEnabled(env: NodeJS.ProcessEnv, key: AuditKey): boolean {
  const specific = env[`ANVIL_${key}_AUDIT`];
  if (specific === "0") return false;
  if (specific === "1") return true;
  return env.ANVIL_AUDIT !== "0"; // 默认开
}
