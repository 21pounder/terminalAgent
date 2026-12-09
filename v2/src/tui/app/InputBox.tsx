import React from "react";
import { Box, Text } from "ink";
import { t, tips } from "../../i18n/i18n.js";
import type { CompletionMenu } from "./editor.js";
import type { Paint } from "./types.js";

function Candidates({ menu, c }: { menu: CompletionMenu; c: Paint }) {
  const { candidates, selected, kind } = menu;
  if (!candidates.length) return <Text color={c("dim")}>{t("ui.cmd.noMatch")}</Text>;
  const command = kind === "command";
  const pageSize = command ? 10 : 6;
  const start = Math.floor(selected / pageSize) * pageSize;
  const visible = candidates.slice(start, start + pageSize);
  const width = command ? Math.max(...visible.map(({ value }) => value.length)) + 2 : 0;
  return (
    <Box flexDirection="column">
      {visible.map(({ value, description }, index) => {
        const active = start + index === selected;
        return (
          <Text key={value}>
            <Text color={c(active ? "accent" : "dim")} bold={active} backgroundColor={active ? c("panel") : undefined}>
              {active ? "› " : "  "}{value.padEnd(width)}
            </Text>
            {description && <Text color={c("dim")}>{description}</Text>}
          </Text>
        );
      })}
      <Text color={c("dim")}>
        {"  "}{t(command ? "ui.complete.command" : "ui.complete.file")}
        {candidates.length > 1 ? `  ·  ${selected + 1}/${candidates.length}` : ""}
      </Text>
    </Box>
  );
}

export function InputBox({ input, cursor, busy, exitArmed, tick, menu, c }: {
  input: string;
  cursor: number;
  busy: boolean;
  exitArmed: boolean;
  tick: number;
  menu: CompletionMenu | undefined;
  c: Paint;
}) {
  // 带密钥的旧账户命令(/account add <key>)在输入框里遮住密钥。
  const displayedInput = input.replace(/^(\s*\/accounts?\s+add\s+)(\S+)/, (_, prefix: string, key: string) => prefix + "•".repeat(key.length));
  return (
    <Box flexDirection="column" marginTop={1}>
      {/* 输入框通过边框明暗区分空闲和运行状态。 */}
      <Box borderStyle="single" borderColor={busy ? c("dim") : c("accent")} paddingX={1}>
        <Text color={c("ink")}>
          <Text color={busy ? c("dim") : c("accent")}>{busy ? "⏎ " : "› "}</Text>
          {displayedInput.slice(0, cursor)}
          <Text color={c("accent")}>▎</Text>
          {displayedInput.slice(cursor)}
        </Text>
      </Box>
      {menu && <Candidates menu={menu} c={c} />}
      {/* 底部提示(CC 风格,克制的暗色一行,无 emoji):Ctrl+C 武装态优先;运行中=可排队;空闲=轮换一条 tip。 */}
      <Text color={exitArmed ? c("emphasis") : c("dim")}>
        {"  "}
        {exitArmed
          ? t("ui.hint.ctrlcExit")
          : busy
            ? t("ui.hint.running")
            : input
              ? ""
              : tips()[Math.floor(tick / 110) % tips().length]}
      </Text>
    </Box>
  );
}
