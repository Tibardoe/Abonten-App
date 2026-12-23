import { useMarket } from "@/features/markets/MarketProvider";
import { ShopThumb } from "@/features/shop/seller/ShopThumb";
import { formatDistance } from "@abonten/core/units/distance";
import type { FeaturedShop } from "@abonten/types/toolsType";
import { AppText, SectionTitle } from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { useRouter } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import { useFeaturedShops, useToolPrograms } from "./useTools";

// The Featured row at the top of Shop (docs/architecture/business-tools.md):
// shops that paid to be featured near the area being explored, each
// with a few of its items' photos. Labelled "Featured". Nothing is shown
// when none is featured here, when the tool is off for the reader, or when
// the read failed.

const CARD = 220;

function FeaturedCard({ shop }: { shop: FeaturedShop }) {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const { context } = useMarket();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("featured.open", { shop: shop.name })}
      onPress={() =>
        router.push({
          pathname: "/(app)/shop/[slug]",
          params: { slug: shop.slug },
        })
      }
      style={{ width: CARD }}
      className="gap-2 rounded-2xl border border-border bg-card p-3 active:opacity-90"
    >
      <View className="flex-row items-center gap-2">
        <ShopThumb photo={shop.image} size={36} radius={10} />
        <View className="flex-1">
          <AppText variant="bodyStrong" numberOfLines={1}>
            {shop.name}
          </AppText>
          <AppText variant="caption" numberOfLines={1}>
            {shop.distanceKm != null
              ? t("featured.distance", {
                  distance: formatDistance(
                    shop.distanceKm * 1000,
                    context?.distanceUnit ?? "km",
                    locale,
                  ),
                })
              : (shop.placeName ?? t("featured.label"))}
          </AppText>
        </View>
      </View>
      <View className="flex-row gap-1.5">
        {shop.productPhotos.slice(0, 3).map((photo) => (
          <ShopThumb
            key={photo.publicId}
            photo={photo}
            size={(CARD - 24 - 12) / 3}
            radius={8}
          />
        ))}
      </View>
    </Pressable>
  );
}

export function FeaturedShopsRow({
  location,
}: {
  location: { lat: number; lng: number } | null;
}) {
  const t = useTranslations("toolsApp");
  const { market } = useMarket();
  const programs = useToolPrograms();
  const q = useFeaturedShops(
    location,
    market?.countryCode ?? null,
    programs.paidTools.enabled,
  );
  const shops = q.data?.status === 200 ? q.data.data : [];
  if (!programs.paidTools.enabled || shops.length === 0) return null;

  return (
    <View className="gap-2 pb-3">
      <View>
        <SectionTitle>{t("featured.title")}</SectionTitle>
        <AppText variant="meta">{t("featured.body")}</AppText>
      </View>
      <FlatList
        horizontal
        data={shops}
        keyExtractor={(s) => s.shopId}
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3"
        renderItem={({ item }) => <FeaturedCard shop={item} />}
      />
    </View>
  );
}
