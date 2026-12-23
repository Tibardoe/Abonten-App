"use client";

import { getSellerShopOrder } from "@/actions/shop/getSellerShopOrder";
import { Skeleton } from "@/components/ui/skeleton";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import { formatMoney } from "@abonten/core/money/formatMoney";
import { refundPhase } from "@abonten/core/shop/rules";
import type {
  ShopOrderHistoryEntry,
  ShopSellerOrder,
} from "@abonten/types/shopType";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import SellerOrderStatusBadge from "../atoms/SellerOrderStatusBadge";
import ShopPhotoImage from "../atoms/ShopPhotoImage";
import OrderTimeline from "../molecules/OrderTimeline";
import { sellerShopKeys } from "../sellerShopKeys";
import SellerOrderActions from "./SellerOrderActions";

type Detail = ShopSellerOrder & { history: ShopOrderHistoryEntry[] };

/**
 * One order as its seller sees it: what to hand over and to whom, the
 * money that is theirs (price and delivery fee; Abonten's service fee is
 * the buyer's and not shown as theirs), when it becomes theirs to
 * withdraw, and what they can do next.
 */
export default function SellerOrderView({ code }: { code: string }) {
  const t = useTranslations("shopSeller");
  const tShop = useTranslations("shop");
  const locale = useLocale();
  const qc = useQueryClient();
  const key = sellerShopKeys.order(code);

  const query = useQuery({
    queryKey: key,
    queryFn: async () => answerOrThrow(await getSellerShopOrder({ code })),
    refetchInterval: 60_000,
  });

  if (query.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-48 w-full rounded-lg" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="space-y-2 py-8 text-center text-sm text-muted-foreground">
        <p>{query.error.message || t("order.couldNotLoad")}</p>
        <button
          type="button"
          className="font-medium underline"
          onClick={() => void query.refetch()}
        >
          {t("common.tryAgain")}
        </button>
      </div>
    );
  }
  const res = query.data;
  if (res.status !== 200 || !("data" in res) || !res.data) {
    return (
      <div className="space-y-2 py-8 text-center text-sm text-muted-foreground">
        <p>{("message" in res && res.message) || t("order.couldNotLoad")}</p>
        {res.status === 404 ? <p>{t("order.notFoundHint")}</p> : null}
        <Link href="/manage/shop" className="font-medium underline">
          {t("order.backToShop")}
        </Link>
      </div>
    );
  }
  const order: Detail = res.data;
  const say = (amountMinor: number) =>
    formatMoney({ amountMinor, currency: order.currency }, { locale });
  const yoursMinor = order.subtotalMinor + order.deliveryFeeMinor;
  const problemOpen = !!order.problemReportedAt && !order.problemResolvedAt;
  const refund = refundPhase(order.refundStatus);

  const updated = (next: ShopSellerOrder) => {
    qc.setQueryData(key, {
      status: 200 as const,
      data: { ...next, history: order.history },
    });
    void qc.invalidateQueries({ queryKey: key });
    void qc.invalidateQueries({ queryKey: [...sellerShopKeys.all, "orders"] });
    void qc.invalidateQueries({ queryKey: sellerShopKeys.shop(order.shopId) });
    void qc.invalidateQueries({ queryKey: sellerShopKeys.home() });
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-mono text-lg font-bold">{order.code}</h2>
          <SellerOrderStatusBadge status={order.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {t("order.placedAt", {
            shop: order.shopName,
            when: formatDateTimeIn(
              order.paidAt ?? order.createdAt,
              locale,
              order.timezone,
            ),
          })}
        </p>
        <Link
          href={`/manage/shop?shop=${order.shopId}&tab=orders`}
          className="text-sm font-medium text-primary hover:underline"
        >
          {t("order.allOrders")}
        </Link>
      </header>

      {problemOpen ? (
        <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {t("order.problemOpen")}
        </p>
      ) : null}
      {order.problemResolvedAt ? (
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
          {order.problemResolution === "refunded"
            ? t("order.problemRefunded")
            : t("order.problemDismissed")}
        </p>
      ) : null}

      {order.status === "cancelled" ? (
        <section className="space-y-1 rounded-md bg-muted p-3 text-sm">
          <p className="font-medium">
            {order.cancelReason
              ? tShop(`cancelReason.${order.cancelReason}`)
              : tShop("status.cancelled")}
          </p>
          {order.cancelNote ? (
            <p className="text-muted-foreground">{order.cancelNote}</p>
          ) : null}
          {refund !== "none" ? (
            <p className="text-muted-foreground">
              {tShop(`refundStatus.${order.refundStatus}`)}
            </p>
          ) : null}
        </section>
      ) : null}

      <SellerOrderActions order={order} onDone={updated} />

      <section className="space-y-3">
        <h2 className="font-semibold">{t("order.items")}</h2>
        <ul className="divide-y divide-border rounded-md border border-border">
          {order.lines.map((line) => (
            <li key={line.id} className="flex items-center gap-3 p-3">
              <ShopPhotoImage photo={line.photo} alt={line.name} size={48} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{line.name}</p>
                {line.optionName ? (
                  <p className="text-sm text-muted-foreground">
                    {line.optionName}
                  </p>
                ) : null}
                <p className="text-sm text-muted-foreground">
                  {t("order.lineQuantity", {
                    count: line.quantity,
                    price: say(line.unitPriceMinor),
                  })}
                </p>
              </div>
              <span className="shrink-0 font-medium">
                {say(line.lineTotalMinor)}
              </span>
            </li>
          ))}
        </ul>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("order.subtotal")}</dt>
            <dd>{say(order.subtotalMinor)}</dd>
          </div>
          {order.fulfilment === "delivery" ? (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">
                {t("order.deliveryFee")}
              </dt>
              <dd>{say(order.deliveryFeeMinor)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-3 border-t border-border pt-1 font-semibold">
            <dt>{t("order.youReceive")}</dt>
            <dd>{say(yoursMinor)}</dd>
          </div>
        </dl>
        <p className="text-xs text-muted-foreground">
          {order.status === "completed" && order.settlesAt
            ? problemOpen
              ? t("order.moneyOnHold")
              : t("order.moneyFrom", {
                  when: formatDateTimeIn(
                    order.settlesAt,
                    locale,
                    order.timezone,
                  ),
                })
            : order.status === "cancelled"
              ? t("order.moneyNone")
              : t("order.moneyAfterCompletion")}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">
          {order.fulfilment === "delivery"
            ? t("order.deliverTo")
            : t("order.pickupBy")}
        </h2>
        <dl className="space-y-2 text-sm">
          <div>
            <dt className="text-muted-foreground">{t("order.buyer")}</dt>
            <dd>{order.buyerName ?? t("orders.aBuyer")}</dd>
          </div>
          {order.fulfilment === "delivery" ? (
            <>
              {order.deliveryAddress ? (
                <div>
                  <dt className="text-muted-foreground">
                    {t("order.address")}
                  </dt>
                  <dd className="whitespace-pre-line">
                    {order.deliveryAddress}
                  </dd>
                </div>
              ) : null}
              {order.deliveryPhone ? (
                <div>
                  <dt className="text-muted-foreground">{t("order.phone")}</dt>
                  <dd>
                    <a
                      href={`tel:${order.deliveryPhone}`}
                      className="text-primary hover:underline"
                    >
                      {order.deliveryPhone}
                    </a>
                  </dd>
                </div>
              ) : null}
              {order.deliveryNote ? (
                <div>
                  <dt className="text-muted-foreground">
                    {t("order.deliveryNote")}
                  </dt>
                  <dd className="whitespace-pre-line">{order.deliveryNote}</dd>
                </div>
              ) : null}
            </>
          ) : (
            <>
              {order.eventTitle ? (
                <div>
                  <dt className="text-muted-foreground">
                    {t("order.collectAt")}
                  </dt>
                  <dd>{order.eventTitle}</dd>
                </div>
              ) : order.pickupAddress ? (
                <div>
                  <dt className="text-muted-foreground">
                    {t("order.collectAt")}
                  </dt>
                  <dd>{order.pickupAddress}</dd>
                </div>
              ) : null}
              {["paid", "accepted", "ready"].includes(order.status) ? (
                <div>
                  <dt className="text-muted-foreground">
                    {t("order.pickupCodeLabel")}
                  </dt>
                  <dd>{t("order.pickupCodeAsk")}</dd>
                </div>
              ) : null}
            </>
          )}
          {order.buyerNote ? (
            <div>
              <dt className="text-muted-foreground">{t("order.buyerNote")}</dt>
              <dd className="whitespace-pre-line">{order.buyerNote}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <OrderTimeline history={order.history} timeZone={order.timezone} />
    </div>
  );
}
