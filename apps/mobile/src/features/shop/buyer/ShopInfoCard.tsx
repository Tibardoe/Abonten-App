import type { ShopPublic } from "@abonten/types/shopType";
import { AppText, Icon, type IoniconName } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { shopPhotoUrl, useSayMoney } from "./shopBits";

// What a buyer needs to know about a shop before ordering: who runs it,
// whether it takes orders now, how to get the goods (pickup where, or the
// seller's own delivery for a flat fee and the areas they cover). Abonten
// is never the courier (BT2), so delivery is described as the shop's.

function Line({ icon, children }: { icon: IoniconName; children: string }) {
  return (
    <View className="flex-row items-start gap-2">
      <Icon name={icon} size={16} tone="muted" style={{ marginTop: 2 }} />
      <AppText variant="small" className="flex-1">
        {children}
      </AppText>
    </View>
  );
}

export function ShopInfoCard({
  shop,
  compact = false,
}: {
  shop: ShopPublic;
  /** On an item's screen: the name and how to get it, no "about". */
  compact?: boolean;
}) {
  const t = useTranslations("shopApp");
  const router = useRouter();
  const say = useSayMoney(shop.currency);
  const image = shopPhotoUrl(shop.image, 96, 96);

  return (
    <View className="gap-3 rounded-2xl border border-border bg-card p-4">
      <Pressable
        accessibilityRole={compact ? "button" : undefined}
        disabled={!compact}
        onPress={() =>
          router.push({
            pathname: "/(app)/shop/[slug]",
            params: { slug: shop.slug },
          })
        }
        className="flex-row items-center gap-3 active:opacity-80"
      >
        <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-muted">
          {image ? (
            <Image
              source={{ uri: image }}
              style={{ width: "100%", height: "100%" }}
              contentFit="cover"
            />
          ) : (
            <Icon name="storefront-outline" size={22} tone="muted" />
          )}
        </View>
        <View className="flex-1">
          <AppText variant="cardTitle" numberOfLines={2}>
            {shop.name}
          </AppText>
          {shop.placeName ? (
            <AppText variant="meta" numberOfLines={1}>
              {t("shopAtPlace", { place: shop.placeName })}
            </AppText>
          ) : shop.sellerName ? (
            <AppText variant="meta" numberOfLines={1}>
              {t("shopBySeller", { seller: shop.sellerName })}
            </AppText>
          ) : null}
        </View>
        {compact ? (
          <Icon name="chevron-forward" size={16} tone="muted" />
        ) : null}
      </Pressable>

      {!compact && shop.about ? (
        <AppText variant="body">{shop.about}</AppText>
      ) : null}

      {!shop.takingOrders ? (
        <View className="rounded-xl bg-muted px-3 py-2">
          <AppText variant="small" className="font-semibold">
            {shop.status === "paused"
              ? t("shopPausedNow")
              : t("shopNotTakingOrdersNow")}
          </AppText>
        </View>
      ) : null}

      <View className="gap-2">
        {shop.pickupEnabled ? (
          <Line icon="storefront-outline">
            {shop.pickupAddress
              ? t("pickupAt", { address: shop.pickupAddress })
              : t("pickupFromTheShop")}
          </Line>
        ) : null}
        {!compact && shop.pickupEnabled && shop.pickupInstructions ? (
          <Line icon="information-circle-outline">
            {shop.pickupInstructions}
          </Line>
        ) : null}
        {shop.deliveryEnabled ? (
          <Line icon="bicycle-outline">
            {shop.deliveryFeeMinor > 0
              ? t("deliveryByTheShopFee", {
                  fee: say(shop.deliveryFeeMinor),
                })
              : t("deliveryByTheShopFree")}
          </Line>
        ) : null}
        {!compact && shop.deliveryEnabled && shop.deliveryAreas ? (
          <Line icon="map-outline">
            {t("deliversTo", { areas: shop.deliveryAreas })}
          </Line>
        ) : null}
        {!compact && shop.deliveryEnabled && shop.deliveryNote ? (
          <Line icon="information-circle-outline">{shop.deliveryNote}</Line>
        ) : null}
        {shop.readyMinutes ? (
          <Line icon="time-outline">
            {t("usuallyReadyIn", { minutes: shop.readyMinutes })}
          </Line>
        ) : null}
      </View>
    </View>
  );
}
