import { orderProgressStep } from "@abonten/core/shop/rules";
import type { ShopFulfilment, ShopOrderStatus } from "@abonten/types/shopType";
import { AppText, Badge, type BadgeTone, Icon } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { View } from "react-native";

// An order's state for the buyer: a badge with the shared status words
// (shop.json › status) and the steps it goes through.

const STATUS_TONE: Record<ShopOrderStatus, BadgeTone> = {
  pending_payment: "warning",
  paid: "primary",
  accepted: "primary",
  ready: "success",
  out_for_delivery: "success",
  completed: "muted",
  cancelled: "destructive",
  expired: "muted",
};

const STATUS_KEY = {
  pending_payment: "status.pending_payment",
  paid: "status.paid",
  accepted: "status.accepted",
  ready: "status.ready",
  out_for_delivery: "status.out_for_delivery",
  completed: "status.completed",
  cancelled: "status.cancelled",
  expired: "status.expired",
} as const satisfies Record<ShopOrderStatus, string>;

export function OrderStatusBadge({ status }: { status: ShopOrderStatus }) {
  const t = useTranslations("shop");
  return (
    <Badge
      tone={STATUS_TONE[status]}
      label={t(STATUS_KEY[status])}
      uppercase={false}
    />
  );
}

const STEP_KEY = {
  placed: "stepPlaced",
  accepted: "stepAccepted",
  ready: "stepReady",
  onTheWay: "stepOnTheWay",
  completed: "stepCompleted",
} as const;

/** Placed → Accepted → Ready to collect / On the way → Completed. */
export function OrderProgress({
  status,
  fulfilment,
}: {
  status: ShopOrderStatus;
  fulfilment: ShopFulfilment;
}) {
  const t = useTranslations("shopApp");
  const step = orderProgressStep(status);
  if (step < 1) return null;
  const steps = [
    STEP_KEY.placed,
    STEP_KEY.accepted,
    fulfilment === "delivery" ? STEP_KEY.onTheWay : STEP_KEY.ready,
    STEP_KEY.completed,
  ];
  return (
    <View
      className="flex-row items-start"
      accessibilityRole="progressbar"
      accessibilityLabel={t("progressLabel", {
        step: Math.min(step, steps.length),
        total: steps.length,
      })}
    >
      {steps.map((key, i) => {
        const done = step >= i + 1;
        return (
          <View key={key} className="flex-1 items-center gap-1">
            <View className="w-full flex-row items-center">
              <View
                className={`h-0.5 flex-1 ${i === 0 ? "opacity-0" : done ? "bg-primary" : "bg-border"}`}
              />
              <View
                className={`h-6 w-6 items-center justify-center rounded-full ${done ? "bg-primary" : "border border-border bg-card"}`}
              >
                {done ? (
                  <Icon name="checkmark" size={14} tone="inverse" />
                ) : null}
              </View>
              <View
                className={`h-0.5 flex-1 ${i === steps.length - 1 ? "opacity-0" : step >= i + 2 ? "bg-primary" : "bg-border"}`}
              />
            </View>
            <AppText
              variant="caption"
              className="text-center"
              tone={done ? undefined : "muted"}
            >
              {t(key)}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}
