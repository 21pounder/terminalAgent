import React from "react";
import { Box, Text, useInput } from "ink";
import type { Background } from "../../background.js";
import { semHex } from "../../theme.js";
import { Select } from "../Select.js";
import { t } from "../../../i18n/i18n.js";
import { PROVIDER_MENU, type Provider } from "../../../config/profiles.js";

export function ProviderStep({ bg, onPick, onLanguage }: { bg: Background; onPick: (provider: Provider | "custom") => void; onLanguage?: () => void }) {
  useInput((_ch, key) => { if (key.tab) onLanguage?.(); });
  return (
    <Box flexDirection="column">
      <Text color={semHex("dim", bg)}>{t("onboard.provider.title")}</Text>
      <Select
        bg={bg}
        items={PROVIDER_MENU.map((value) => ({ value, label: t(`ui.account.providerLabel.${value}`) }))}
        onSelect={(v) => onPick(v as Provider | "custom")}
      />
      {onLanguage && <Text color={semHex("dim", bg)}>Tab · 中文 / English</Text>}
    </Box>
  );
}
