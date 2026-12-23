"use client";

import { listSellerShopOrders } from "@/actions/shop/listSellerShopOrders";
import { cn } from "@/components/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import type { ShopManage } from "@abonten/types/shopType";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import PickupLookup from "../molecules/PickupLookup";
import SellerOrderRow from "../molecules/SellerOrderRow";
import { sellerShopKeys } from "../sellerShopKeys";

type View = "open" | "done" | "all";
const VIEWS: View[] = ["open", "done", "all"];

/** The shop's paid orders: the ones to act on first (oldest first), then
 * the finished ones (newest first), and the pickup counter. */
export default function ShopOrdersSection({ shop }: { shop: ShopManage }) {
  const t = useTranslations("shopSeller");
  const qc = useQueryClient();
  const [view, setView] = useState<View>("open");

  const query = useInfiniteQuery({
    queryKey: sellerShopKeys.orders(shop.id, view),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      answerOrThrow(
        await listSellerShopOrders({
          shopId: shop.id,
          view,
          cursor: pageParam,
        }),
      ),
    getNextPageParam: (last) =>
      last.status === 200 && "data" in last ? last.data.nextCursor : null,
    // New orders arrive while the page is open.
    refetchInterval: view === "open" ? 60_000 : false,
  });
  const pages = query.data?.pages ?? [];
  const refused = pages.find((p) => p.status !== 200);
  const orders = pages.flatMap((p) =>
    p.status === 200 && "data" in p ? p.data.items : [],
  );

  const refreshAll = () => {
    void qc.invalidateQueries({ queryKey: [...sellerShopKeys.all, "orders"] });
    void qc.invalidateQueries({ queryKey: sellerShopKeys.shop(shop.id) });
    void qc.invalidateQueries({ queryKey: sellerShopKeys.home() });
  };

  return (
    <section className="space-y-4">
      {shop.pickupEnabled ? (
        <PickupLookup shopId={shop.id} onCompleted={refreshAll} />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t("orders.title")}</h2>
        <fieldset className="flex gap-1 rounded-lg bg-muted p-1">
          <legend className="sr-only">{t("orders.filter")}</legend>
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm",
                view === v
                  ? "bg-background font-medium shadow-sm"
                  : "text-muted-foreground",
              )}
            >
              {t(`orders.view.${v}`)}
            </button>
          ))}
        </fieldset>
      </div>

      {query.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : query.isError ? (
        <div className="space-y-2 py-6 text-center text-sm text-muted-foreground">
          <p>{query.error.message || t("orders.couldNotLoad")}</p>
          <button
            type="button"
            className="font-medium underline"
            onClick={() => void query.refetch()}
          >
            {t("common.tryAgain")}
          </button>
        </div>
      ) : refused && "message" in refused ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {refused.message}
        </p>
      ) : orders.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t(`orders.empty.${view}`)}
        </p>
      ) : (
        <>
          <ul className="space-y-2">
            {orders.map((order) => (
              <SellerOrderRow key={order.id} order={order} />
            ))}
          </ul>
          {query.hasNextPage ? (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {t("orders.more")}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
