"use client";

import { formatMoney } from "@abonten/core/money/formatMoney";
import { useLocale, useTranslations } from "next-intl";

// What an order costs: the items, the seller's delivery fee, Abonten's
// service fee on top (BT1) and the total.
export default function OrderTotals({
  currency,
  subtotalMinor,
  deliveryFeeMinor,
  serviceFeeMinor,
  totalMinor,
  delivery,
}: {
  currency: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  serviceFeeMinor: number;
  totalMinor: number;
  /** Show the delivery row (a delivery order). */
  delivery: boolean;
}) {
  const t = useTranslations("shop");
  const locale = useLocale();
  const say = (amountMinor: number) =>
    formatMoney({ amountMinor, currency }, { locale });
  return (
    <dl className="space-y-1 text-sm">
      <div className="flex justify-between gap-3">
        <dt>{t("subtotal")}</dt>
        <dd className="tabular-nums">{say(subtotalMinor)}</dd>
      </div>
      {delivery ? (
        <div className="flex justify-between gap-3">
          <dt>{t("deliveryFee")}</dt>
          <dd className="tabular-nums">
            {deliveryFeeMinor > 0 ? say(deliveryFeeMinor) : t("free")}
          </dd>
        </div>
      ) : null}
      <div className="flex justify-between gap-3 text-muted-foreground">
        <dt>{t("serviceFee")}</dt>
        <dd className="tabular-nums">{say(serviceFeeMinor)}</dd>
      </div>
      <div className="flex justify-between gap-3 border-t border-border pt-2 font-semibold">
        <dt>{t("total")}</dt>
        <dd className="tabular-nums">{say(totalMinor)}</dd>
      </div>
    </dl>
  );
}
