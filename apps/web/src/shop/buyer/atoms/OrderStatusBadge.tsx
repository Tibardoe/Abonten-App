"use client";

import { refundPhase } from "@abonten/core/shop/rules";
import type {
  ShopOrderStatus,
  ShopRefundStatus,
} from "@abonten/types/shopType";
import { useTranslations } from "next-intl";

const TONE: Record<ShopOrderStatus, string> = {
  pending_payment: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  paid: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  accepted: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  ready: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  out_for_delivery: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  completed: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-muted text-muted-foreground",
  expired: "bg-muted text-muted-foreground",
};

/** The order's state as the buyer reads it; a refund says how it is going. */
export default function OrderStatusBadge({
  status,
  refundStatus,
}: {
  status: ShopOrderStatus;
  refundStatus: ShopRefundStatus;
}) {
  const t = useTranslations("shop");
  const refund = refundPhase(refundStatus);
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[status]}`}
    >
      {refund === "none"
        ? t(`status.${status}`)
        : t(`refundStatus.${refundStatus}`)}
    </span>
  );
}
