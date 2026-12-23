"use client";

import type { ShopOrderStatus } from "@abonten/types/shopType";
import { useTranslations } from "next-intl";
import StatusPill, { type PillTone } from "./StatusPill";

const TONE: Record<ShopOrderStatus, PillTone> = {
  pending_payment: "neutral",
  paid: "warn",
  accepted: "info",
  ready: "info",
  out_for_delivery: "info",
  completed: "good",
  cancelled: "neutral",
  expired: "neutral",
};

/** An order's state as its seller reads it ("New", "Ready", …). */
export default function SellerOrderStatusBadge({
  status,
}: {
  status: ShopOrderStatus;
}) {
  const t = useTranslations("shop");
  return (
    <StatusPill tone={TONE[status]}>{t(`sellerStatus.${status}`)}</StatusPill>
  );
}
