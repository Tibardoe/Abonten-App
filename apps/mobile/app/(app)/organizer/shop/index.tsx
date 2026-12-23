import { SellerShopHome } from "@/features/shop/seller/SellerShopHome";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Stack } from "expo-router";
import { View } from "react-native";

// The seller's Shop (docs/architecture/shop.md): ?shop=<id>&tab=orders|
// products|settings|insights, the links the shop notices use.
export default function SellerShopScreen() {
  const t = useTranslations("shopAppSeller");
  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: t("title") }} />
      <SellerShopHome />
    </View>
  );
}
