"use client";

import { formatDateTimeIn } from "@abonten/core/i18n/format";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type { ShopSellerOrder } from "@abonten/types/shopType";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { FaChevronRight } from "react-icons/fa";
import SellerOrderStatusBadge from "../atoms/SellerOrderStatusBadge";

/** One order in the seller's list: who, what, how much is theirs, when. */
export default function SellerOrderRow({ order }: { order: ShopSellerOrder }) {
  const t = useTranslations("shopSeller");
  const tShop = useTranslations("shop");
  const locale = useLocale();
  const items = order.lines.reduce((acc, l) => acc + l.quantity, 0);
  // The seller's money: the price and their delivery fee. Abonten's
  // service fee is the buyer's, on top, and never shown as theirs.
  const yours = formatMoney(
    {
      amountMinor: order.subtotalMinor + order.deliveryFeeMinor,
      currency: order.currency,
    },
    { locale },
  );
  return (
    <li>
      <Link
        href={`/manage/shop/orders/${order.code}`}
        className="flex items-center gap-3 rounded-md border border-border bg-card p-3 text-card-foreground transition-colors hover:bg-accent/40"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold">
              {order.code}
            </span>
            <SellerOrderStatusBadge status={order.status} />
            {order.problemReportedAt && !order.problemResolvedAt ? (
              <span className="text-xs font-medium text-destructive">
                {t("orders.problemReported")}
              </span>
            ) : null}
          </div>
          <p className="truncate text-sm">
            {t("orders.rowSummary", {
              buyer: order.buyerName ?? t("orders.aBuyer"),
              count: items,
            })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("orders.rowMeta", {
              amount: yours,
              fulfilment: tShop(`fulfilment.${order.fulfilment}`),
              when: formatDateTimeIn(
                order.paidAt ?? order.createdAt,
                locale,
                order.timezone,
              ),
            })}
          </p>
        </div>
        <FaChevronRight
          aria-hidden
          className="shrink-0 text-muted-foreground"
        />
      </Link>
    </li>
  );
}
