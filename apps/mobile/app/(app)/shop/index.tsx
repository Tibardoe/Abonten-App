import { AppHeader } from "@/components/app/AppHeader";
import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import {
  type CategoryChipItem,
  CategoryChipsRow,
} from "@/components/explore/CategoryChipsRow";
import { useExploreLocation } from "@/features/discovery/ExploreLocationProvider";
import { useMarket } from "@/features/markets/MarketProvider";
import { useDebouncedValue } from "@/features/search/useEventSearch";
import { ProductCard } from "@/features/shop/buyer/ProductCard";
import { useShopBrowse, useShopProgram } from "@/features/shop/buyer/useShop";
import { FeaturedShopsRow } from "@/features/tools/FeaturedShopsRow";
import { useQueryView } from "@/lib/useQueryView";
import { SHOP_CATEGORIES } from "@abonten/core/shop/rules";
import type { ShopCategory } from "@abonten/types/shopType";
import {
  EmptyState,
  Input,
  ListFooter,
  Refresher,
  Spinner,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";

// Explore › Shop (docs/architecture/shop.md): items from shops near
// the area being explored, nearest first, in the area's market only. One
// SQL rule decides what is listed (shop_products_list): hidden, removed,
// unchecked, paused-shop and unlisted-market items never come back.

const CATEGORY_KEY = {
  food: "category.food",
  drinks: "category.drinks",
  clothing: "category.clothing",
  accessories: "category.accessories",
  beauty: "category.beauty",
  home: "category.home",
  art: "category.art",
  books: "category.books",
  merch: "category.merch",
  electronics: "category.electronics",
  sports: "category.sports",
  kids: "category.kids",
  other: "category.other",
} as const satisfies Record<ShopCategory, string>;

export default function ShopBrowseScreen() {
  const t = useTranslations("shopApp");
  const tShop = useTranslations("shop");
  const { area } = useExploreLocation();
  const { market } = useMarket();
  const program = useShopProgram();
  const enabled =
    program.data?.status === 200 && program.data.data.enabled === true;
  const [category, setCategory] = useState<ShopCategory | null>(null);
  const [text, setText] = useState("");
  const query = useDebouncedValue(text.trim(), 350);

  const filter = useMemo(
    () => ({
      category,
      query: query || null,
      lat: area?.lat ?? null,
      lng: area?.lng ?? null,
      countryCode: market?.countryCode ?? null,
    }),
    [category, query, area?.lat, area?.lng, market?.countryCode],
  );
  const browse = useShopBrowse(filter, enabled);
  const items = browse.data?.pages.flatMap((p) => p.items) ?? [];
  const view = useQueryView(browse, () => items.length === 0);

  const chips: CategoryChipItem[] = useMemo(
    () =>
      SHOP_CATEGORIES.map((c) => ({ key: c, label: tShop(CATEGORY_KEY[c]) })),
    [tShop],
  );

  const header = (
    <AppHeader variant="title" title={t("shop")} backFallback="/(app)" />
  );

  if (program.isPending) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <View className="flex-1 items-center justify-center">
          <Spinner />
        </View>
      </View>
    );
  }

  if (!enabled) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <EmptyState
          icon="storefront-outline"
          title={t("shopNotOpenYet")}
          description={t("shopNotOpenYetBody")}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      {header}
      <View className="px-4 pb-2 pt-2">
        <Input
          value={text}
          onChangeText={setText}
          placeholder={t("searchItems")}
          accessibilityLabel={t("searchItems")}
          returnKeyType="search"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      </View>
      <View>
        <CategoryChipsRow
          items={chips}
          selectedKey={category}
          onSelect={(key) => setCategory((key as ShopCategory | null) ?? null)}
        />
      </View>
      <FlatList
        data={items}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<Refresher onRefresh={() => browse.refetch()} />}
        ListHeaderComponent={
          // Shops featured near this area (paid, business-tools.md),
          // above the items while nothing is searched for.
          query || category ? null : (
            <FeaturedShopsRow
              location={area ? { lat: area.lat, lng: area.lng } : null}
            />
          )
        }
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (browse.hasNextPage && !browse.isFetchingNextPage) {
            void browse.fetchNextPage();
          }
        }}
        renderItem={({ item, index }) => (
          <View
            style={{
              flex: 1,
              // A last item alone on its row keeps a column's width.
              maxWidth:
                index === items.length - 1 && index % 2 === 0
                  ? "48.5%"
                  : undefined,
            }}
          >
            <ProductCard product={item} showShop />
          </View>
        )}
        ListEmptyComponent={
          view.kind === "empty" ? (
            <EmptyState
              icon="bag-handle-outline"
              title={
                query || category ? t("noItemsMatch") : t("noItemsNearYet")
              }
              description={
                query || category
                  ? t("noItemsMatchBody")
                  : t("noItemsNearYetBody")
              }
              actionLabel={query || category ? t("clearSearch") : undefined}
              onAction={
                query || category
                  ? () => {
                      setText("");
                      setCategory(null);
                    }
                  : undefined
              }
            />
          ) : (
            <QueryUnavailable
              view={view}
              subject={t("theShop")}
              onRetry={() => browse.refetch()}
            />
          )
        }
        ListFooterComponent={
          <ListFooter
            count={items.length}
            isFetchingNextPage={browse.isFetchingNextPage}
            hasNextPage={browse.hasNextPage}
            isError={browse.isFetchNextPageError}
            onRetry={() => browse.fetchNextPage()}
          />
        }
      />
    </View>
  );
}
