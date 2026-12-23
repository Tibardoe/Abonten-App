import { AppText, Icon, PressableScale } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { useShopEnabled } from "./useShop";

// Explore's way into the Shop: one card, shown only once the server said
// the Shop is on for this person.

export function ShopExploreEntry({ className }: { className?: string }) {
  const t = useTranslations("shopApp");
  const router = useRouter();
  const enabled = useShopEnabled();
  if (!enabled) return null;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={t("shopEntryLabel")}
      activeScale={0.98}
      onPress={() => router.push("/(app)/shop")}
      className={`flex-row items-center gap-3 rounded-2xl border border-border bg-card p-4 ${className ?? ""}`}
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-accent">
        <Icon name="bag-handle-outline" size={20} tone="primary" />
      </View>
      <View className="flex-1 gap-0.5">
        <AppText variant="bodyStrong">{t("shopEntryTitle")}</AppText>
        <AppText variant="meta">{t("shopEntryBody")}</AppText>
      </View>
      <Icon name="chevron-forward" size={18} tone="muted" />
    </PressableScale>
  );
}
