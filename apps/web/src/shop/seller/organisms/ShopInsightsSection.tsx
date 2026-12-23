"use client";

import { getShopInsights } from "@/actions/shop/getShopInsights";
import StatTile from "@/components/atoms/StatTile";
import { cn } from "@/components/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatCount } from "@abonten/core/i18n/format";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type { ShopManage } from "@abonten/types/shopType";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { sellerShopKeys } from "../sellerShopKeys";

const PERIODS = [7, 30, 90] as const;

/** Orders, sales (the seller's money: price and delivery fee) and best
 * sellers over the last 7, 30 or 90 days. */
export default function ShopInsightsSection({ shop }: { shop: ShopManage }) {
  const t = useTranslations("shopSeller");
  const locale = useLocale();
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);

  const query = useQuery({
    queryKey: sellerShopKeys.insights(shop.id, days),
    queryFn: async () =>
      answerOrThrow(await getShopInsights({ shopId: shop.id, days })),
  });
  const data =
    query.data?.status === 200 && "data" in query.data ? query.data.data : null;
  const say = (amountMinor: number) =>
    formatMoney(
      { amountMinor, currency: data?.currency ?? shop.currency },
      { locale },
    );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t("insights.title")}</h2>
        <fieldset className="flex gap-1 rounded-lg bg-muted p-1">
          <legend className="sr-only">{t("insights.period")}</legend>
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setDays(p)}
              aria-pressed={days === p}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm",
                days === p
                  ? "bg-background font-medium shadow-sm"
                  : "text-muted-foreground",
              )}
            >
              {t("insights.lastDays", { days: p })}
            </button>
          ))}
        </fieldset>
      </div>

      {query.isPending ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {PERIODS.map((p) => (
            <Skeleton key={p} className="h-24 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="space-y-2 py-6 text-center text-sm text-muted-foreground">
          <p>{query.error.message || t("insights.couldNotLoad")}</p>
          <button
            type="button"
            className="font-medium underline"
            onClick={() => void query.refetch()}
          >
            {t("common.tryAgain")}
          </button>
        </div>
      ) : !data ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {query.data && "message" in query.data && query.data.message
            ? query.data.message
            : t("insights.couldNotLoad")}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <StatTile
              label={t("insights.sales")}
              value={say(data.salesMinor)}
              sublabel={t("insights.salesHint")}
            />
            <StatTile
              label={t("insights.orders")}
              value={formatCount(data.orders, locale)}
            />
            <StatTile
              label={t("insights.completed")}
              value={formatCount(data.completedOrders, locale)}
            />
            <StatTile
              label={t("insights.cancelled")}
              value={formatCount(data.cancelledOrders, locale)}
            />
            <StatTile
              label={t("insights.pickup")}
              value={formatCount(data.pickupOrders, locale)}
            />
            <StatTile
              label={t("insights.delivery")}
              value={formatCount(data.deliveryOrders, locale)}
            />
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold">{t("insights.topProducts")}</h3>
            {data.topProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("insights.noSales")}
              </p>
            ) : (
              <ol className="divide-y divide-border rounded-md border border-border">
                {data.topProducts.map((p, index) => (
                  <li
                    key={p.productId ?? `${p.name}-${index}`}
                    className="flex items-center justify-between gap-3 p-3 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {t("insights.rank", { rank: index + 1, name: p.name })}
                    </span>
                    <span className="shrink-0 text-muted-foreground">
                      {t("insights.soldFor", {
                        count: p.quantity,
                        amount: say(p.salesMinor),
                      })}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </>
      )}
    </section>
  );
}
