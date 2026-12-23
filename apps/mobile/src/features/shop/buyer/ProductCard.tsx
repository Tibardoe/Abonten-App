import { useMarket } from "@/features/markets/MarketProvider";
import { formatDistance } from "@abonten/core/units/distance";
import type { ShopProductView } from "@abonten/types/shopType";
import { AppText, Icon, PressableScale } from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { shopPhotoUrl, useSayMoney } from "./shopBits";

// One item as a tile: Explore › Shop's grid, a shop's page, a place's
// Shop / Menu row, an event's Extras. A menu item (not sold online) says
// so; an item that ran out says so. Opens the item's screen.

export function ProductCard({
  product,
  showShop = false,
  width,
}: {
  product: ShopProductView;
  /** Name the shop under the item (lists across shops). */
  showShop?: boolean;
  /** Fixed width (a horizontal row); otherwise it fills its column. */
  width?: number;
}) {
  const t = useTranslations("shopApp");
  const { locale } = useLocale();
  const router = useRouter();
  const { context } = useMarket();
  const say = useSayMoney(product.currency);
  const [imageFailed, setImageFailed] = useState(false);
  const photo = shopPhotoUrl(product.photos[0], 320, 320);
  const showImage = photo != null && !imageFailed;
  // Options may each have their own price: the lowest is the "from" price.
  const price = product.hasOptions
    ? t("fromPrice", { price: say(product.minPriceMinor) })
    : say(product.priceMinor);

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={t("itemCardLabel", { name: product.name, price })}
      activeScale={0.98}
      className="overflow-hidden rounded-2xl border border-border bg-card active:opacity-95"
      style={width ? { width } : { flex: 1 }}
      onPress={() =>
        router.push({
          pathname: "/(app)/shop/[slug]/item/[productId]",
          params: { slug: product.shopSlug, productId: product.id },
        })
      }
    >
      <View className="aspect-square bg-muted">
        {showImage ? (
          <Image
            source={{ uri: photo }}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
            transition={150}
            recyclingKey={product.id}
            onError={() => setImageFailed(true)}
          />
        ) : (
          <View className="flex-1 items-center justify-center">
            <Icon name="bag-handle-outline" size={26} tone="muted" />
          </View>
        )}
        {!product.sellOnline || !product.inStock ? (
          <View
            className="absolute left-2 top-2 rounded-full px-2 py-0.5"
            style={{ backgroundColor: "rgba(17,24,32,0.72)" }}
          >
            <AppText className="text-[11px] font-semibold text-white">
              {!product.inStock ? t("soldOut") : t("menuOnly")}
            </AppText>
          </View>
        ) : null}
      </View>
      <View className="gap-0.5 p-3">
        <AppText variant="bodyStrong" numberOfLines={2}>
          {product.name}
        </AppText>
        <AppText variant="small" className="font-semibold">
          {price}
        </AppText>
        {showShop ? (
          <AppText variant="caption" numberOfLines={1}>
            {product.distanceKm != null
              ? t("shopAndDistance", {
                  shop: product.shopName,
                  distance: formatDistance(
                    product.distanceKm * 1000,
                    context?.distanceUnit ?? "km",
                    locale,
                  ),
                })
              : product.shopName}
          </AppText>
        ) : null}
      </View>
    </PressableScale>
  );
}
