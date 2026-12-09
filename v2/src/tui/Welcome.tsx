import React, { useEffect, useState } from "react";
import { Box, Text, useStdout } from "ink";
import type { Capabilities } from "./capabilities.js";
import type { Background } from "./background.js";
import type { WelcomeInfo } from "./banner.js";
import { anvilRows, wordmarkRows, shortenPath } from "./banner.js";
import { semHex } from "./theme.js";
import { truncateWidth } from "./width.js";
import { t } from "../i18n/i18n.js";

// 订阅终端列宽:resize 时触发重渲染。会话开始前欢迎屏在动态区,跟随窗口重排;
// 固化进 <Static> 后(首条消息起)Ink 不再重绘它,订阅自然失效。
function useTermWidth(fallback: number): number {
  const { stdout } = useStdout();
  const [cols, setCols] = useState(stdout?.columns || fallback);
  useEffect(() => {
    if (!stdout) return;
    const onResize = () => setCols(stdout.columns || fallback);
    stdout.on("resize", onResize);
    return () => { stdout.off("resize", onResize); };
  }, [stdout, fallback]);
  return cols || fallback; // 0/undefined 回退(终端偶尔报 0)
}

// The lockup and workspace details reflow with the terminal.
export function Welcome({
  info,
  caps,
  bg,
  skipFooter,
}: {
  info: WelcomeInfo;
  caps: Capabilities;
  bg: Background;
  skipFooter?: boolean;
}) {
  // 订阅 resize:列宽变化触发重渲染,使整宽边框与两栏随终端重排。
  const columns = useTermWidth(caps.columns);
  const compact = columns < 44;
  const sideBySide = columns >= 76;
  const narrow = columns < 88;
  const detailsWidth = narrow ? columns - (compact ? 4 : 6) : (columns - 12) / 2;
  const c = (sem: Parameters<typeof semHex>[0]) => semHex(sem, bg);
  const draw = (art: typeof anvilRows) => art.map((row, index) => (
    <Text key={index}>
      {row.map(({ text, tone }, part) => <Text key={part} color={c(tone)}>{text}</Text>)}
    </Text>
  ));
  const sealLine = (
    <Text color={c("dim")}>
      <Text bold color={c("ink")}>ANVIL</Text>{"  ·  "}v{info.version}
    </Text>
  );

  return (
    <Box
      borderStyle="single"
      borderColor={c("dim")}
      width={columns}
      flexDirection="column"
      paddingX={compact ? 1 : 2}
      paddingY={1}
    >
      <Box
        flexDirection={sideBySide ? "row" : "column"}
        justifyContent="center"
        alignItems={sideBySide ? "flex-start" : "center"}
      >
        {columns >= 30 && (
          <Box flexDirection="column" marginRight={sideBySide ? 4 : 0} marginBottom={sideBySide ? 0 : 1}>
            {draw(anvilRows)}
          </Box>
        )}
        <Box flexDirection="column" alignItems="center">
          {!compact && draw(wordmarkRows)}
        </Box>
      </Box>
      <Box justifyContent="center" marginTop={compact ? 0 : 1}>{sealLine}</Box>

      {/* 页脚两栏:左信息 / 右快速开始(窄屏堆叠) */}
      {!skipFooter && (
      <Box marginTop={1} flexDirection={narrow ? "column" : "row"}>
        <Box flexDirection="column" flexBasis={narrow ? undefined : 0} flexGrow={1}>
          <Text>
            <Text color={c("dim")}>{t("welcome.model")}</Text>
            <Text color={c("ink")}>
              {info.model} · {info.thinking} · {t("welcome.ctx")}
            </Text>
          </Text>
          <Text>
            <Text color={c("dim")}>{t("welcome.dir")}</Text>
            <Text color={c("ink")}>{truncateWidth(shortenPath(info.cwd), Math.max(4, Math.floor(detailsWidth) - 6))}</Text>
          </Text>
          {info.branch ? <Text color={c("dim")}>{"⎇ "}{info.branch}</Text> : null}
        </Box>

        {!narrow && (
          <Box
            borderStyle="single"
            borderColor={c("dim")}
            borderTop={false}
            borderBottom={false}
            borderRight={false}
            marginX={2}
          />
        )}

        <Box flexDirection="column" flexBasis={narrow ? undefined : 0} flexGrow={1} marginTop={narrow ? 1 : 0}>
          <Text color={c("dim")}>{t("welcome.quickstart")}</Text>
          <Text color={c("dim")}>{t("welcome.hint")}</Text>
        </Box>
      </Box>
      )}
    </Box>
  );
}
