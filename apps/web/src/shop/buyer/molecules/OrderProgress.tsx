"use client";

import { orderProgressStep } from "@abonten/core/shop/rules";
import type { ShopFulfilment, ShopOrderStatus } from "@abonten/types/shopType";
import { useTranslations } from "next-intl";
import { IoCheckmark } from "react-icons/io5";

// Where an order is: placed → paid → accepted → ready (or on the way) →
// completed. A cancelled or expired order shows no line.
export default function OrderProgress({
  status,
  fulfilment,
}: {
  status: ShopOrderStatus;
  fulfilment: ShopFulfilment;
}) {
  const t = useTranslations("shop");
  const step = orderProgressStep(status);
  if (step < 0) return null;
  const steps = [
    "placed",
    "paid",
    "accepted",
    fulfilment === "pickup" ? "ready" : "onTheWay",
    "completed",
  ] as const;
  const label = (code: (typeof steps)[number]) =>
    code === "placed"
      ? t("stepPlaced")
      : code === "paid"
        ? t("stepPaid")
        : code === "accepted"
          ? t("stepAccepted")
          : code === "ready"
            ? t("stepReady")
            : code === "onTheWay"
              ? t("stepOnTheWay")
              : t("stepCompleted");
  return (
    <ol className="grid grid-cols-5 gap-1" aria-label={t("progressLabel")}>
      {steps.map((code, index) => {
        const done = index <= step;
        return (
          <li
            key={code}
            className="flex flex-col items-center gap-1 text-center"
            aria-current={index === step ? "step" : undefined}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                done
                  ? "bg-primary text-primary-foreground"
                  : "border border-border text-muted-foreground"
              }`}
            >
              {done ? <IoCheckmark aria-hidden /> : null}
            </span>
            <span
              className={`text-[11px] leading-tight ${
                done ? "font-medium" : "text-muted-foreground"
              }`}
            >
              {label(code)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
