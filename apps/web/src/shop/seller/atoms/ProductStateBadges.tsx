"use client";

import type { ShopProductManage } from "@abonten/types/shopType";
import { useTranslations } from "next-intl";
import StatusPill from "./StatusPill";

/** What stands between an item and buyers: the first check, a staff
 * decision, hiding it, or it being a menu item only. */
export default function ProductStateBadges({
  product,
}: {
  product: Pick<
    ShopProductManage,
    "reviewState" | "moderationState" | "status" | "sellOnline" | "inStock"
  >;
}) {
  const t = useTranslations("shopSeller");
  return (
    <span className="flex flex-wrap gap-1">
      {product.moderationState === "hidden" ||
      product.moderationState === "removed" ? (
        <StatusPill tone="bad">{t("productState.hiddenByAbonten")}</StatusPill>
      ) : null}
      {product.reviewState === "waiting" ? (
        <StatusPill tone="warn">{t("productState.waitingForCheck")}</StatusPill>
      ) : null}
      {product.reviewState === "rejected" ? (
        <StatusPill tone="bad">{t("productState.notApproved")}</StatusPill>
      ) : null}
      {product.status === "hidden" ? (
        <StatusPill tone="neutral">{t("productState.hidden")}</StatusPill>
      ) : null}
      {!product.sellOnline ? (
        <StatusPill tone="info">{t("productState.menuOnly")}</StatusPill>
      ) : null}
      {product.sellOnline && !product.inStock ? (
        <StatusPill tone="neutral">{t("productState.soldOut")}</StatusPill>
      ) : null}
    </span>
  );
}
