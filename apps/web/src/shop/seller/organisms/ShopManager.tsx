"use client";

import { getSellerShop } from "@/actions/shop/getSellerShop";
import { cn } from "@/components/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { useActingContext } from "@/teams/useActingContext";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import type { ShopManage, ShopProgram } from "@abonten/types/shopType";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IoOpenOutline } from "react-icons/io5";
import ShopPhotoImage from "../atoms/ShopPhotoImage";
import ShopStatusBadge from "../atoms/ShopStatusBadge";
import ShopStatusControls from "../molecules/ShopStatusControls";
import { sellerShopKeys } from "../sellerShopKeys";
import ShopInsightsSection from "./ShopInsightsSection";
import ShopOrdersSection from "./ShopOrdersSection";
import ShopProductsSection from "./ShopProductsSection";
import ShopSettingsForm from "./ShopSettingsForm";

export type ShopTab = "orders" | "products" | "settings" | "insights";
const TABS: ShopTab[] = ["orders", "products", "settings", "insights"];

/**
 * One shop: its orders, items, settings and figures. Members of a team see
 * the tabs their role covers: shop.manage for items, settings and figures,
 * orders.fulfil for orders (Front desk).
 */
export default function ShopManager({
  shopId,
  initial,
  program,
}: {
  shopId: string;
  initial: ShopManage | undefined;
  program: ShopProgram;
}) {
  const t = useTranslations("shopSeller");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const qc = useQueryClient();
  const acting = useActingContext();

  const query = useQuery({
    queryKey: sellerShopKeys.shop(shopId),
    queryFn: async () => answerOrThrow(await getSellerShop({ shopId })),
    initialData: initial ? { status: 200 as const, data: initial } : undefined,
    staleTime: initial ? 30_000 : 0,
  });
  const shop =
    query.data?.status === 200 && "data" in query.data ? query.data.data : null;

  const allowed = TABS.filter((tab) =>
    tab === "orders" ? acting.can("orders.fulfil") : acting.can("shop.manage"),
  );
  const requested = params.get("tab") as ShopTab | null;
  const fallback: ShopTab =
    shop && shop.productCount === 0 && allowed.includes("products")
      ? "products"
      : (allowed[0] ?? "orders");
  const tab: ShopTab =
    requested && allowed.includes(requested) ? requested : fallback;

  const choose = (next: ShopTab) => {
    const search = new URLSearchParams(params.toString());
    search.set("shop", shopId);
    search.set("tab", next);
    router.replace(`${pathname}?${search.toString()}`, { scroll: false });
  };

  const changed = (next: ShopManage) => {
    qc.setQueryData(sellerShopKeys.shop(shopId), {
      status: 200 as const,
      data: next,
    });
    void qc.invalidateQueries({ queryKey: sellerShopKeys.home() });
  };

  if (query.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full rounded-lg" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }
  if (query.isError || !shop) {
    return (
      <div className="space-y-2 py-8 text-center text-sm text-muted-foreground">
        <p>
          {query.isError
            ? query.error.message || t("shop.couldNotLoad")
            : query.data && "message" in query.data
              ? query.data.message
              : t("shop.couldNotLoad")}
        </p>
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

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center gap-4">
        <ShopPhotoImage
          photo={shop.image}
          alt={shop.name}
          size={64}
          className="rounded-lg"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-bold">{shop.name}</h2>
            <ShopStatusBadge
              status={shop.status}
              pausedReason={shop.pausedReason}
              moderationState={shop.moderationState}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            {shop.placeName
              ? t("shop.placeShop", { place: shop.placeName })
              : t("shop.ownShop")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("shop.counts", {
              products: shop.productCount,
              waiting: shop.waitingCount,
              open: shop.openOrderCount,
            })}
          </p>
        </div>
        {shop.status !== "closed" ? (
          <Link
            href={`/shop/${shop.slug}`}
            className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            {t("shop.viewAsBuyer")}
            <IoOpenOutline aria-hidden />
          </Link>
        ) : null}
      </header>

      {!shop.takingOrders &&
      shop.status === "open" &&
      program.sellingEnabled ? (
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
          {t("shop.notTakingOrders")}
        </p>
      ) : null}

      <div
        role="tablist"
        aria-label={t("shop.sections")}
        className="flex gap-2 overflow-x-auto border-b border-border pb-px"
      >
        {allowed.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => choose(id)}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-sm transition-colors",
              tab === id
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {id === "orders" && shop.openOrderCount > 0
              ? t("tabs.ordersWithCount", { count: shop.openOrderCount })
              : t(`tabs.${id}`)}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "orders" ? <ShopOrdersSection shop={shop} /> : null}
        {tab === "products" ? (
          <ShopProductsSection shop={shop} program={program} />
        ) : null}
        {tab === "settings" ? (
          <div className="space-y-8">
            {shop.status !== "closed" ? (
              <>
                <ShopSettingsForm
                  mode="edit"
                  shop={shop}
                  program={program}
                  onSaved={changed}
                />
                <ShopStatusControls
                  shop={shop}
                  onChanged={changed}
                  onClosed={() => {
                    void qc.invalidateQueries({
                      queryKey: sellerShopKeys.home(),
                    });
                    qc.removeQueries({ queryKey: sellerShopKeys.shop(shopId) });
                    router.replace("/manage/shop");
                  }}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("shop.closedBody")}
              </p>
            )}
          </div>
        ) : null}
        {tab === "insights" ? <ShopInsightsSection shop={shop} /> : null}
      </div>
    </div>
  );
}
