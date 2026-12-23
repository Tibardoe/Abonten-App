import { AppHeader } from "@/components/app/AppHeader";
import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { OrderStatusBadge } from "@/features/shop/buyer/OrderBits";
import { shopPhotoUrl, useSayMoney } from "@/features/shop/buyer/shopBits";
import { useMyShopOrders } from "@/features/shop/buyer/useShop";
import { useQueryView } from "@/lib/useQueryView";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import type { ShopBuyerOrder } from "@abonten/types/shopType";
import {
  AppText,
  EmptyState,
  Icon,
  ListFooter,
  PressableScale,
  Refresher,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
import { FlatList, View } from "react-native";

// The buyer's shop orders, newest first (docs/architecture/shop.md).

function OrderRow({ order }: { order: ShopBuyerOrder }) {
  const t = useTranslations("shopApp");
  const { locale } = useLocale();
  const router = useRouter();
  const say = useSayMoney(order.currency);
  const image = shopPhotoUrl(order.shopImage, 112, 112);
  const count = order.lines.reduce((n, l) => n + l.quantity, 0);
  const total = say(order.totalMinor);
  const when = formatDateTimeIn(order.createdAt, locale, order.timezone);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={t("orderRowLabel", {
        shop: order.shopName,
        count,
        total,
        date: when,
      })}
      onPress={() =>
        router.push({
          pathname: "/(app)/orders/[code]",
          params: { code: order.code },
        })
      }
      className="flex-row gap-3 rounded-2xl border border-border bg-card p-3"
    >
      {image ? (
        <Image
          source={image}
          style={{ width: 56, height: 56, borderRadius: 12 }}
          contentFit="cover"
          accessible={false}
        />
      ) : (
        <View className="h-14 w-14 items-center justify-center rounded-xl bg-muted">
          <Icon name="storefront-outline" size={22} tone="muted" />
        </View>
      )}
      <View className="flex-1 gap-1">
        <View className="flex-row items-start justify-between gap-2">
          <AppText variant="bodyStrong" numberOfLines={1} className="flex-1">
            {order.shopName}
          </AppText>
          <AppText variant="metaStrong">{total}</AppText>
        </View>
        <AppText variant="meta">
          {t("itemCountAndDate", { count, date: when })}
        </AppText>
        <View className="flex-row">
          <OrderStatusBadge status={order.status} />
        </View>
      </View>
    </PressableScale>
  );
}

export default function ShopOrdersScreen() {
  const t = useTranslations("shopApp");
  const router = useRouter();
  const orders = useMyShopOrders();
  const items = orders.data?.pages.flatMap((p) => p.items) ?? [];
  const view = useQueryView(orders, () => items.length === 0);
  const hasData = orders.data !== undefined;
  const refetch = orders.refetch;

  // Back from an order (paid, cancelled) shows its new state here.
  useFocusEffect(
    useCallback(() => {
      if (hasData) void refetch();
    }, [hasData, refetch]),
  );

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        variant="title"
        title={t("yourOrders")}
        backFallback="/(app)"
      />
      <FlatList
        data={items}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
        refreshControl={<Refresher onRefresh={() => orders.refetch()} />}
        renderItem={({ item }) => <OrderRow order={item} />}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (orders.hasNextPage && !orders.isFetchingNextPage) {
            void orders.fetchNextPage();
          }
        }}
        ListEmptyComponent={
          view.kind === "empty" ? (
            <EmptyState
              icon="bag-handle-outline"
              title={t("noOrdersYet")}
              description={t("noOrdersYetBody")}
              actionLabel={t("browseTheShop")}
              onAction={() => router.push("/(app)/shop")}
            />
          ) : (
            <QueryUnavailable
              view={view}
              subject={t("yourOrdersSubject")}
              onRetry={() => orders.refetch()}
            />
          )
        }
        ListFooterComponent={
          <ListFooter
            count={items.length}
            isFetchingNextPage={orders.isFetchingNextPage}
            hasNextPage={orders.hasNextPage}
            isError={orders.isFetchNextPageError}
            onRetry={() => orders.fetchNextPage()}
          />
        }
      />
    </View>
  );
}
