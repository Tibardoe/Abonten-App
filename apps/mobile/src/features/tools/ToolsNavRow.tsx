import { AppText } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Link } from "expo-router";
import { Pressable } from "react-native";

// "Tools" in the organizer area: the hub of everything that helps the
// account acting reach more people and sell more. Always there — the hub
// itself shows only what the account and its role can use.

export function ToolsNavRow() {
  const t = useTranslations("toolsApp");
  return (
    <Link href="/(app)/organizer/tools" asChild>
      <Pressable className="flex-row items-center justify-between rounded-xl border border-border bg-card px-4 py-3 active:opacity-80">
        <AppText className="text-base text-foreground">{t("navEntry")}</AppText>
        <AppText className="text-muted-foreground">›</AppText>
      </Pressable>
    </Link>
  );
}
