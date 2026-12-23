import { useActingTeams } from "@/features/teams/useTeams";
import { AppText } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Link } from "expo-router";
import { Pressable } from "react-native";
import { useShopSellerEntry } from "./useSellerShop";

// "Shop" in the organizer area: only while the Shop is on for the person
// (it ships off, audience staff) and their role covers selling or orders.

export function SellerShopNavRow() {
  const t = useTranslations("shopAppSeller");
  const { can } = useActingTeams();
  const enabled = useShopSellerEntry();
  if (!enabled || !can("shop.manage", "orders.fulfil")) return null;
  return (
    <Link href="/(app)/organizer/shop" asChild>
      <Pressable className="flex-row items-center justify-between rounded-xl border border-border bg-card px-4 py-3 active:opacity-80">
        <AppText className="text-base text-foreground">{t("navEntry")}</AppText>
        <AppText className="text-muted-foreground">›</AppText>
      </Pressable>
    </Link>
  );
}
