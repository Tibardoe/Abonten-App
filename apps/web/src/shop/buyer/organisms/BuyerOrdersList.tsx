"use client";

import { listMyShopOrders } from "@/actions/shop/listMyShopOrders";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionTitle } from "@/components/ui/typography";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type { ShopBuyerOrder, ShopOrderPage } from "@abonten/types/shopType";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import OrderStatusBadge from "../atoms/OrderStatusBadge";
import { orderHref, shopPhotoSrc } from "../shopImages";

// The buyer's shop orders: those still under way first, then the rest,
// newest first in each.
const UNDER_WAY = new Set([
  "pending_payment",
  "paid",
  "accepted",
  "ready",
  "out_for_delivery",
]);

export default function BuyerOrdersList() {
  const t = useTranslations("shop");
  const query = useInfiniteQuery({
    queryKey: ["shop", "orders"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }): Promise<ShopOrderPage<ShopBuyerOrder>> => {
      const res = answerOrThrow(await listMyShopOrders({ cursor: pageParam }));
      if (res.status !== 200) throw new Error(res.message);
      return res.data;
    },
    getNextPageParam: (last) => last.nextCursor,
  });

  if (query.isPending) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="space-y-3 py-6 text-center text-muted-foreground">
        <p>{query.error.message || t("couldNotLoad")}</p>
        <button
          type="button"
          className="font-medium underline"
          onClick={() => void query.refetch()}
        >
          {t("tryAgain")}
        </button>
      </div>
    );
  }

  const orders = query.data.pages.flatMap((p) => p.items);
  if (orders.length === 0) {
    return (
      <div className="space-y-3 rounded-2xl border border-dashed border-border p-8 text-center">
        <p className="font-semibold">{t("ordersEmpty")}</p>
        <p className="text-sm text-muted-foreground">{t("ordersEmptyBody")}</p>
        <Button asChild variant="outline">
          <Link href="/shop">{t("browseShop")}</Link>
        </Button>
      </div>
    );
  }

  const open = orders.filter((o) => UNDER_WAY.has(o.status));
  const past = orders.filter((o) => !UNDER_WAY.has(o.status));

  return (
    <div className="space-y-6">
      {open.length > 0 ? (
        <section className="space-y-3">
          <SectionTitle>{t("openOrders")}</SectionTitle>
          <ul className="space-y-3">
            {open.map((order) => (
              <OrderRow key={order.id} order={order} />
            ))}
          </ul>
        </section>
      ) : null}
      {past.length > 0 ? (
        <section className="space-y-3">
          <SectionTitle>{t("pastOrders")}</SectionTitle>
          <ul className="space-y-3">
            {past.map((order) => (
              <OrderRow key={order.id} order={order} />
            ))}
          </ul>
        </section>
      ) : null}
      {query.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? t("loading") : t("loadMore")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function OrderRow({ order }: { order: ShopBuyerOrder }) {
  const t = useTranslations("shop");
  const locale = useLocale();
  const count = order.lines.reduce((n, l) => n + l.quantity, 0);
  return (
    <li>
      <Link
        href={orderHref(order.code)}
        className="flex items-center gap-3 rounded-2xl border border-border p-3 transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-muted">
          <Image
            src={shopPhotoSrc(order.lines[0]?.photo ?? order.shopImage, 56, 56)}
            alt=""
            fill
            sizes="56px"
            className="object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate font-medium">{order.shopName}</p>
            <OrderStatusBadge
              status={order.status}
              refundStatus={order.refundStatus}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("orderSummaryLine", {
              count,
              total: formatMoney(
                { amountMinor: order.totalMinor, currency: order.currency },
                { locale },
              ),
            })}
          </p>
          <p className="text-xs text-muted-foreground">
            {formatDateTimeIn(order.createdAt, locale, order.timezone)}
          </p>
        </div>
      </Link>
    </li>
  );
}
