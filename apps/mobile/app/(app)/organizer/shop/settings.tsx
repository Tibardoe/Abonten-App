import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { ShopSettingsForm } from "@/features/shop/seller/ShopSettingsForm";
import {
  useSellerHome,
  useSellerShopDetail,
} from "@/features/shop/seller/useSellerShop";
import { useQueryView } from "@/lib/useQueryView";
import { DEFAULT_SHOP_PROGRAM } from "@abonten/core/shop/rules";
import { EmptyState } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

// A shop's details (?shop=<id>): the same form that opens a shop.
export default function ShopSettingsScreen() {
  const t = useTranslations("shopAppSeller");
  const { shop: shopId } = useLocalSearchParams<{ shop?: string }>();
  const q = useSellerShopDetail(shopId ?? "");
  const home = useSellerHome();
  const view = useQueryView(q);
  const shop = q.data?.status === 200 ? q.data.data : null;
  const program =
    home.data?.status === 200 ? home.data.data.program : DEFAULT_SHOP_PROGRAM;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: t("settings.title") }} />
      {q.data && q.data.status !== 200 ? (
        <EmptyState
          icon="alert-circle-outline"
          title={t("settings.couldNotLoad")}
          description={q.data.message}
          actionLabel={t("retry")}
          onAction={() => q.refetch()}
        />
      ) : !shop || !home.data ? (
        <QueryUnavailable
          view={view}
          subject={t("settings.subject")}
          onRetry={() => q.refetch()}
        />
      ) : (
        <ShopSettingsForm
          mode={{ kind: "edit", shop }}
          program={program}
          currency={shop.currency}
          onSaved={() => router.back()}
        />
      )}
    </View>
  );
}
