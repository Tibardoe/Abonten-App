import type { ShopSellerActionBody } from "@abonten/api-client";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import {
  SHOP_DECLINE_REASONS,
  SHOP_SELLER_CANCEL_REASONS,
} from "@abonten/core/shop/rules";
import type {
  ShopCancelReason,
  ShopOrderHistoryEntry,
  ShopSellerAction,
  ShopSellerOrder,
} from "@abonten/types/shopType";
import {
  AppText,
  Badge,
  Button,
  Card,
  Divider,
  Icon,
  Overline,
  useToast,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { useState } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { ReasonSheet } from "./ReasonSheet";
import { ShopPickupSheet } from "./ShopPickupSheet";
import { ShopThumb } from "./ShopThumb";
import { shopMoney } from "./sellerMoney";
import { ORDER_STATUS_TONE, historyKind } from "./shopSellerLabels";
import { useSellerOrderAction } from "./useSellerShop";

// One order as its seller sees it: what was ordered, who it is for, how it
// is fulfilled, its record, and the actions the order allows now
// (`order.actions`, from sellerActions in @abonten/core/shop/rules). The
// buyer's service fee is Abonten's, so the seller's figure is the price and
// their delivery fee only.

type Order = ShopSellerOrder & { history: ShopOrderHistoryEntry[] };

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <AppText variant="body" tone="muted">
        {label}
      </AppText>
      <AppText variant="metaStrong">{value}</AppText>
    </View>
  );
}

export function SellerOrderDetail({ order }: { order: Order }) {
  const t = useTranslations("shopAppSeller");
  const ts = useTranslations("shop");
  const { locale } = useLocale();
  const toast = useToast();
  const act = useSellerOrderAction();
  const [reasonKind, setReasonKind] = useState<"decline" | "cancel" | null>(
    null,
  );
  const [pickupOpen, setPickupOpen] = useState(false);

  const money = (minor: number) => shopMoney(minor, order.currency, locale);
  const when = (iso: string | null) =>
    iso ? formatDateTimeIn(iso, locale, order.timezone) : "";
  const sellerTotal = order.subtotalMinor + order.deliveryFeeMinor;
  const notCollectedOpen =
    !!order.notCollectedFrom &&
    new Date(order.notCollectedFrom).getTime() <= Date.now();
  const cancelReasons: readonly ShopCancelReason[] =
    SHOP_SELLER_CANCEL_REASONS.filter(
      (r) => r !== "not_collected" || notCollectedOpen,
    );

  async function run(
    action: ShopSellerAction,
    extra: { reason?: ShopCancelReason | null; note?: string | null } = {},
  ) {
    try {
      const res = await act.mutateAsync({
        code: order.code,
        body: {
          action,
          // Only the seller reasons reach here (the sheets offer no other).
          reason: (extra.reason ?? null) as ShopSellerActionBody["reason"],
          note: extra.note ?? null,
        },
      });
      if (res.status === 200) {
        toast.success(t(`actionDone.${action}`));
        setReasonKind(null);
        return;
      }
      toast.error(t("couldNotUpdateOrder"), { description: res.message });
    } catch {
      toast.error(t("couldNotUpdateOrder"), {
        description: t("checkConnection"),
      });
    }
  }

  function confirm(
    action: "accept" | "ready" | "out_for_delivery" | "complete",
  ) {
    Alert.alert(t(`confirm.${action}.title`), t(`confirm.${action}.body`), [
      { text: t("notNow"), style: "cancel" },
      { text: ts(`sellerAction.${action}`), onPress: () => void run(action) },
    ]);
  }

  function onAction(action: ShopSellerAction) {
    if (action === "decline") {
      setReasonKind("decline");
    } else if (action === "cancel_seller") {
      setReasonKind("cancel");
    } else if (action === "complete" && order.fulfilment === "pickup") {
      setPickupOpen(true);
    } else {
      confirm(action);
    }
  }

  // The main step forward first, refusals last.
  const forward = order.actions.filter(
    (a) => a !== "decline" && a !== "cancel_seller",
  );
  const backward = order.actions.filter(
    (a) => a === "decline" || a === "cancel_seller",
  );

  return (
    <View className="gap-4">
      <Card className="gap-2">
        <View className="flex-row items-center justify-between gap-2">
          <AppText variant="sectionTitle">{order.code}</AppText>
          <Badge
            label={ts(`sellerStatus.${order.status}`)}
            tone={ORDER_STATUS_TONE[order.status]}
          />
        </View>
        <AppText variant="meta">
          {t("orders.placedAt", {
            when: when(order.paidAt ?? order.createdAt),
          })}
        </AppText>
        <View className="flex-row flex-wrap items-center gap-2">
          <Badge label={ts(`fulfilment.${order.fulfilment}`)} tone="muted" />
          {order.eventTitle ? (
            <AppText variant="meta">
              {t("orders.atEvent", { event: order.eventTitle })}
            </AppText>
          ) : null}
        </View>
        {order.status === "paid" && order.acceptBy ? (
          <View className="flex-row items-center gap-2">
            <Icon name="time-outline" size={16} tone="warning" />
            <AppText variant="small" tone="warning" className="flex-1">
              {t("orders.acceptBy", { when: when(order.acceptBy) })}
            </AppText>
          </View>
        ) : null}
      </Card>

      {forward.length > 0 || backward.length > 0 ? (
        <View className="gap-2">
          {forward.map((action, i) => (
            <Button
              key={action}
              title={
                action === "complete" && order.fulfilment === "pickup"
                  ? t("orders.handOverPickup")
                  : action === "complete"
                    ? t("orders.markDelivered")
                    : ts(`sellerAction.${action}`)
              }
              variant={i === 0 ? "primary" : "outline"}
              loading={act.isPending}
              disabled={act.isPending}
              onPress={() => onAction(action)}
            />
          ))}
          {backward.map((action) => (
            <Button
              key={action}
              title={ts(`sellerAction.${action}`)}
              variant="ghost"
              disabled={act.isPending}
              onPress={() => onAction(action)}
            />
          ))}
        </View>
      ) : null}

      {order.problemReportedAt ? (
        <Card className="gap-1 border-warning">
          <View className="flex-row items-center gap-2">
            <Icon name="alert-circle-outline" size={18} tone="warning" />
            <AppText variant="bodyStrong">
              {order.problemResolvedAt
                ? order.problemResolution === "refunded"
                  ? t("problem.refunded")
                  : t("problem.dismissed")
                : t("problem.reported")}
            </AppText>
          </View>
          <AppText variant="small" tone="muted">
            {order.problemResolvedAt
              ? t("problem.resolvedOn", { when: when(order.problemResolvedAt) })
              : t("problem.reportedBody")}
          </AppText>
        </Card>
      ) : null}

      {order.status === "cancelled" ? (
        <Card className="gap-1">
          <AppText variant="bodyStrong">
            {order.cancelReason
              ? ts(`cancelReason.${order.cancelReason}`)
              : ts("sellerStatus.cancelled")}
          </AppText>
          {order.cancelNote ? (
            <AppText variant="small">{order.cancelNote}</AppText>
          ) : null}
          {order.refundStatus !== "none" ? (
            <AppText variant="small" tone="muted">
              {ts(`refundStatus.${order.refundStatus}`)}
            </AppText>
          ) : null}
        </Card>
      ) : null}

      <Card className="gap-3">
        <Overline>{t("orders.items")}</Overline>
        {order.lines.map((line) => (
          <View key={line.id} className="flex-row items-center gap-3">
            <ShopThumb photo={line.photo} size={44} />
            <View className="flex-1">
              <AppText variant="bodyStrong" numberOfLines={2}>
                {line.name}
              </AppText>
              {line.optionName ? (
                <AppText variant="meta">{line.optionName}</AppText>
              ) : null}
              <AppText variant="meta">
                {t("orders.quantityTimes", {
                  quantity: line.quantity,
                  price: money(line.unitPriceMinor),
                })}
              </AppText>
            </View>
            <AppText variant="metaStrong">{money(line.lineTotalMinor)}</AppText>
          </View>
        ))}
        <Divider />
        <Row label={t("orders.subtotal")} value={money(order.subtotalMinor)} />
        {order.fulfilment === "delivery" ? (
          <Row
            label={t("orders.deliveryFee")}
            value={money(order.deliveryFeeMinor)}
          />
        ) : null}
        <Row label={t("orders.youReceive")} value={money(sellerTotal)} />
        {order.settlesAt && order.status === "completed" ? (
          <AppText variant="caption">
            {t("orders.settlesAt", { when: when(order.settlesAt) })}
          </AppText>
        ) : null}
      </Card>

      <Card className="gap-2">
        <Overline>
          {order.fulfilment === "delivery"
            ? t("orders.deliverTo")
            : t("orders.pickupBy")}
        </Overline>
        {order.buyerName ? (
          <AppText variant="bodyStrong">{order.buyerName}</AppText>
        ) : null}
        {order.fulfilment === "delivery" ? (
          <>
            {order.deliveryAddress ? (
              <AppText variant="body">{order.deliveryAddress}</AppText>
            ) : null}
            {order.deliveryPhone ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t("orders.callBuyer", {
                  phone: order.deliveryPhone,
                })}
                onPress={() =>
                  Linking.openURL(
                    `tel:${(order.deliveryPhone ?? "").replace(/[^0-9+]/g, "")}`,
                  )
                }
                className="flex-row items-center gap-2 active:opacity-70"
              >
                <Icon name="call-outline" size={16} tone="primary" />
                <AppText variant="body" tone="brand">
                  {order.deliveryPhone}
                </AppText>
              </Pressable>
            ) : null}
            {order.deliveryNote ? (
              <AppText variant="small" tone="muted">
                {t("orders.deliveryNote", { note: order.deliveryNote })}
              </AppText>
            ) : null}
          </>
        ) : order.pickupAddress ? (
          <AppText variant="small" tone="muted">
            {t("orders.pickupAt", { address: order.pickupAddress })}
          </AppText>
        ) : null}
        {order.buyerNote ? (
          <View className="gap-0.5 rounded-lg bg-muted p-3">
            <AppText variant="caption">{t("orders.buyerNote")}</AppText>
            <AppText variant="body">{order.buyerNote}</AppText>
          </View>
        ) : null}
      </Card>

      {order.history.length > 0 ? (
        <Card className="gap-2">
          <Overline>{t("orders.record")}</Overline>
          {order.history.map((entry, index) => (
            <View
              key={`${entry.kind}-${entry.at}-${index}`}
              className="flex-row gap-3"
            >
              <View className="mt-1.5 h-2 w-2 rounded-full bg-primary" />
              <View className="flex-1">
                <AppText variant="body">
                  {t(`history.${historyKind(entry)}`)}
                </AppText>
                <AppText variant="caption">
                  {t(`historyBy.${entry.by}`, { when: when(entry.at) })}
                </AppText>
              </View>
            </View>
          ))}
        </Card>
      ) : null}

      <ReasonSheet
        open={reasonKind !== null}
        onClose={() => setReasonKind(null)}
        kind={reasonKind ?? "decline"}
        reasons={reasonKind === "cancel" ? cancelReasons : SHOP_DECLINE_REASONS}
        busy={act.isPending}
        onConfirm={(reason, note) =>
          void run(reasonKind === "cancel" ? "cancel_seller" : "decline", {
            reason,
            note,
          })
        }
      />
      <ShopPickupSheet
        open={pickupOpen}
        onClose={() => setPickupOpen(false)}
        mode={{ kind: "order", code: order.code }}
      />
    </View>
  );
}
