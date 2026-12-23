"use client";

import type { ShopStatus } from "@abonten/types/shopType";
import { useTranslations } from "next-intl";
import StatusPill from "./StatusPill";

/** Whether the shop takes orders: open, paused (by the seller or by staff),
 * closed, or hidden by staff after a report. */
export default function ShopStatusBadge({
  status,
  pausedReason,
  moderationState,
}: {
  status: ShopStatus;
  pausedReason: string | null;
  moderationState: string;
}) {
  const t = useTranslations("shopSeller");
  if (moderationState === "hidden" || moderationState === "removed") {
    return <StatusPill tone="bad">{t("shopState.hiddenByAbonten")}</StatusPill>;
  }
  if (status === "paused" && pausedReason === "staff") {
    return <StatusPill tone="bad">{t("shopState.pausedByAbonten")}</StatusPill>;
  }
  if (status === "paused") {
    return <StatusPill tone="warn">{t("shopState.paused")}</StatusPill>;
  }
  if (status === "closed") {
    return <StatusPill tone="neutral">{t("shopState.closed")}</StatusPill>;
  }
  return <StatusPill tone="good">{t("shopState.open")}</StatusPill>;
}
