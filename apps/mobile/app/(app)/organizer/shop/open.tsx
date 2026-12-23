import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { useMarket } from "@/features/markets/MarketProvider";
import { ShopSettingsForm } from "@/features/shop/seller/ShopSettingsForm";
import { useSellerHome } from "@/features/shop/seller/useSellerShop";
import { useQueryView } from "@/lib/useQueryView";
import { EmptyState } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

// Opening a shop: the account's own (?place absent) or a place's
// (?place=<id>, pickup at the place). The server fixes the currency from
// the market and says which it will be; the delivery fee is typed in it.
export default function OpenShopScreen() {
  const t = useTranslations("shopAppSeller");
  const { place } = useLocalSearchParams<{ place?: string }>();
  const q = useSellerHome();
  const view = useQueryView(q);
  const { markets, context, market } = useMarket();
  const home = q.data?.status === 200 ? q.data.data : null;
  const forPlace = place ? home?.places.find((p) => p.id === place) : null;
  // The server says which currency the new shop will sell in; the market
  // the app is browsing is only a fallback for an older server.
  const currency =
    (forPlace ? forPlace.currency : home?.ownShopCurrency) ??
    markets.find((m) => m.countryCode === context?.marketCountry)
      ?.defaultCurrency ??
    market?.defaultCurrency ??
    null;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: t("open.title") }} />
      {q.data && q.data.status !== 200 ? (
        <EmptyState
          icon="alert-circle-outline"
          title={t("home.couldNotLoad")}
          description={q.data.message}
          actionLabel={t("retry")}
          onAction={() => q.refetch()}
        />
      ) : !home ? (
        <QueryUnavailable
          view={view}
          subject={t("home.subject")}
          onRetry={() => q.refetch()}
        />
      ) : !home.program.enabled ||
        (place ? !forPlace : !home.canOpenOwnShop) ? (
        <EmptyState
          icon="storefront-outline"
          title={t("open.notPossible")}
          description={t("open.notPossibleBody")}
          actionLabel={t("open.backToShop")}
          onAction={() => router.replace("/(app)/organizer/shop")}
        />
      ) : (
        <ShopSettingsForm
          mode={{
            kind: "new",
            placeId: forPlace?.id ?? null,
            defaultName: forPlace?.name ?? "",
          }}
          program={home.program}
          currency={currency}
          onSaved={(shop) =>
            router.replace(`/(app)/organizer/shop?shop=${shop.id}&tab=products`)
          }
        />
      )}
    </View>
  );
}
