import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { useQueryView } from "@/lib/useQueryView";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import type { ShopSellerOrder } from "@abonten/types/shopType";
import {
  AppText,
  Badge,
  Button,
  EmptyState,
  ListFooter,
  Overline,
  PressableCard,
  SegmentedTabs,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { ShopPickupSheet } from "./ShopPickupSheet";
import { shopMoney } from "./sellerMoney";
import { ORDER_STATUS_TONE } from "./shopSellerLabels";
import { type SellerOrderView, useSellerOrders } from "./useSellerShop";

// The shop's orders: "To do" (paid, accepted, ready, on the way — oldest
// first, new ones on top), "Done" and "All", a page at a time, and the
// pickup desk (scan or type the buyer's code).

function OrderRow({ order }: { order: ShopSellerOrder }) {
  const t = useTranslations("shopAppSeller");
  const ts = useTranslations("shop");
  const { locale } = useLocale();
  const itemCount = order.lines.reduce((n, l) => n + l.quantity, 0);
  return (
    <PressableCard
      className="gap-1.5 p-4"
      accessibilityRole="button"
      accessibilityLabel={t("orders.openOrder", { code: order.code })}
      onPress={() => router.push(`/(app)/organizer/shop/orders/${order.code}`)}
    >
      <View className="flex-row items-center justify-between gap-2">
        <AppText variant="bodyStrong">{order.code}</AppText>
        <Badge
          label={ts(`sellerStatus.${order.status}`)}
          tone={ORDER_STATUS_TONE[order.status]}
        />
      </View>
      <View className="flex-row items-center justify-between gap-2">
        <AppText variant="meta" numberOfLines={1} className="flex-1">
          {order.buyerName
            ? t("orders.buyerAndItems", {
                name: order.buyerName,
                count: itemCount,
              })
            : t("orders.items2", { count: itemCount })}
        </AppText>
        <AppText variant="metaStrong">
          {shopMoney(
            order.subtotalMinor + order.deliveryFeeMinor,
            order.currency,
            locale,
          )}
        </AppText>
      </View>
      <AppText variant="caption">
        {t("orders.fulfilmentAndTime", {
          fulfilment: ts(`fulfilment.${order.fulfilment}`),
          when: formatDateTimeIn(
            order.paidAt ?? order.createdAt,
            locale,
            order.timezone,
          ),
        })}
      </AppText>
    </PressableCard>
  );
}

export function ShopOrdersTab({
  shopId,
  canFulfil,
}: {
  shopId: string;
  canFulfil: boolean;
}) {
  const t = useTranslations("shopAppSeller");
  const [view, setView] = useState<SellerOrderView>("open");
  const [pickupOpen, setPickupOpen] = useState(false);
  const q = useSellerOrders(shopId, view);
  const pages = q.data?.pages ?? [];
  const failed = pages.find((p) => p.status !== 200);
  const items = pages.flatMap((p) => (p.status === 200 ? p.data.items : []));
  const qv = useQueryView(q, () => items.length === 0);

  const fresh = items.filter((o) => o.status === "paid");
  const going = items.filter((o) => o.status !== "paid");

  return (
    <View className="gap-4">
      {canFulfil ? (
        <Button
          title={t("pickup.title")}
          variant="outline"
          leftIcon="qr-code-outline"
          onPress={() => setPickupOpen(true)}
        />
      ) : null}

      <SegmentedTabs
        options={[
          { key: "open", label: t("orders.viewOpen") },
          { key: "done", label: t("orders.viewDone") },
          { key: "all", label: t("orders.viewAll") },
        ]}
        value={view}
        onChange={setView}
      />

      {failed ? (
        <EmptyState
          icon="alert-circle-outline"
          title={t("orders.couldNotLoad")}
          description={failed.message}
          actionLabel={t("retry")}
          onAction={() => q.refetch()}
        />
      ) : qv.kind !== "content" && qv.kind !== "empty" ? (
        <QueryUnavailable
          view={qv}
          subject={t("orders.subject")}
          onRetry={() => q.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title={view === "open" ? t("orders.noneOpen") : t("orders.none")}
          description={view === "open" ? t("orders.noneOpenBody") : undefined}
        />
      ) : view === "open" ? (
        <View className="gap-4">
          {fresh.length > 0 ? (
            <View className="gap-2">
              <Overline>{t("orders.new", { count: fresh.length })}</Overline>
              {fresh.map((o) => (
                <OrderRow key={o.id} order={o} />
              ))}
            </View>
          ) : null}
          {going.length > 0 ? (
            <View className="gap-2">
              <Overline>
                {t("orders.inProgress", { count: going.length })}
              </Overline>
              {going.map((o) => (
                <OrderRow key={o.id} order={o} />
              ))}
            </View>
          ) : null}
        </View>
      ) : (
        <View className="gap-2">
          {items.map((o) => (
            <OrderRow key={o.id} order={o} />
          ))}
        </View>
      )}

      {items.length > 0 ? (
        q.hasNextPage ? (
          <Button
            title={t("orders.loadMore")}
            variant="ghost"
            loading={q.isFetchingNextPage}
            onPress={() => void q.fetchNextPage()}
          />
        ) : (
          <ListFooter
            count={items.length}
            hasNextPage={false}
            isError={q.isError}
            onRetry={() => q.refetch()}
          />
        )
      ) : null}

      <ShopPickupSheet
        open={pickupOpen}
        onClose={() => setPickupOpen(false)}
        mode={{ kind: "lookup", shopId }}
      />
    </View>
  );
}
