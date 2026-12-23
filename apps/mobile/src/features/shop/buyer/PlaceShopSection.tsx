import { AppText, SectionTitle } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useRouter } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import { ProductCard } from "./ProductCard";
import { usePlaceShop } from "./useShop";

// A place's Shop (or its Menu, when nothing there is sold online) on its
// details screen. Shows nothing at all when the place has no visible shop
// or the Shop is off for this person: it is an extra on the page, so a
// failed read hides it rather than taking space to say so.

const CARD_WIDTH = 156;

export function PlaceShopSection({ placeId }: { placeId: string }) {
  const t = useTranslations("shopApp");
  const router = useRouter();
  const query = usePlaceShop(placeId);
  const page = query.data?.status === 200 ? query.data.data : null;
  if (!page || page.products.items.length === 0) return null;
  const { shop, products } = page;
  const sellsOnline = products.items.some((p) => p.sellOnline);
  const openShop = () =>
    router.push({
      pathname: "/(app)/shop/[slug]",
      params: { slug: shop.slug },
    });

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <SectionTitle>{sellsOnline ? t("shop") : t("menu")}</SectionTitle>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("seeAllOf", { shop: shop.name })}
          hitSlop={8}
          onPress={openShop}
          className="active:opacity-60"
        >
          <AppText variant="small" tone="brand" className="font-semibold">
            {t("seeAll")}
          </AppText>
        </Pressable>
      </View>
      {sellsOnline && !shop.takingOrders ? (
        <AppText variant="meta">{t("shopNotTakingOrdersNow")}</AppText>
      ) : null}
      <FlatList
        horizontal
        data={products.items}
        keyExtractor={(p) => p.id}
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3"
        renderItem={({ item }) => (
          <ProductCard product={item} width={CARD_WIDTH} />
        )}
      />
    </View>
  );
}
