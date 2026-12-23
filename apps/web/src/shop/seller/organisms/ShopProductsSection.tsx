"use client";

import { listSellerShopProducts } from "@/actions/shop/listSellerShopProducts";
import { reorderShopProducts } from "@/actions/shop/reorderShopProducts";
import { setShopProductStatus } from "@/actions/shop/setShopProductStatus";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "@/hooks/useConfirm";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type {
  ShopManage,
  ShopProductManage,
  ShopProgram,
} from "@abonten/types/shopType";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { FaArrowDown, FaArrowUp } from "react-icons/fa";
import { IoAddOutline, IoEllipsisHorizontal } from "react-icons/io5";
import ProductStateBadges from "../atoms/ProductStateBadges";
import ShopPhotoImage from "../atoms/ShopPhotoImage";
import { sellerShopKeys } from "../sellerShopKeys";
import ProductEditorDialog from "./ProductEditorDialog";

/** The shop's items in the order buyers see them, with what each needs. */
export default function ShopProductsSection({
  shop,
  program,
}: {
  shop: ShopManage;
  program: ShopProgram;
}) {
  const t = useTranslations("shopSeller");
  const tShop = useTranslations("shop");
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const key = sellerShopKeys.products(shop.id);
  const [editing, setEditing] = useState<ShopProductManage | "new" | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: key,
    queryFn: async () =>
      answerOrThrow(await listSellerShopProducts({ shopId: shop.id })),
  });
  const products = query.data?.status === 200 ? query.data.data : null;

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: key });
    void qc.invalidateQueries({ queryKey: sellerShopKeys.shop(shop.id) });
    void qc.invalidateQueries({ queryKey: sellerShopKeys.home() });
  };

  const move = async (index: number, direction: -1 | 1) => {
    if (!products || busy) return;
    const target = index + direction;
    if (target < 0 || target >= products.length) return;
    const next = [...products];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setBusy(true);
    // Shown in the new order at once; the server's answer settles it.
    qc.setQueryData(key, { status: 200 as const, data: next });
    try {
      const res = await reorderShopProducts({
        shopId: shop.id,
        productIds: next.map((p) => p.id),
      }).catch(actionUnreachable);
      if (res.status !== 200)
        toast.error(res.message || t("products.couldNotReorder"));
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: key });
    }
  };

  const setStatus = async (
    product: ShopProductManage,
    status: "active" | "hidden" | "archived",
  ) => {
    if (busy) return;
    if (status === "archived") {
      const ok = await confirm({
        title: t("products.removeTitle", { name: product.name }),
        message: t("products.removeBody"),
        confirmLabel: t("products.remove"),
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const res = await setShopProductStatus({
        productId: product.id,
        status,
      }).catch(actionUnreachable);
      if (res.status !== 200) {
        toast.error(res.message || t("products.couldNotChange"));
        return;
      }
      toast.success(
        status === "archived"
          ? t("products.removed")
          : status === "hidden"
            ? t("products.hiddenNow")
            : t("products.shownNow"),
      );
      refresh();
    } finally {
      setBusy(false);
    }
  };

  const priceText = (p: ShopProductManage) => {
    const price = formatMoney(
      { amountMinor: p.minPriceMinor, currency: p.currency },
      { locale },
    );
    return p.hasOptions && p.minPriceMinor !== p.priceMinor
      ? t("products.fromPrice", { price })
      : price;
  };

  const stockText = (p: ShopProductManage) => {
    if (p.hasOptions) {
      const left = p.options.reduce<number | null>(
        (acc, o) => (acc == null || o.stock == null ? null : acc + o.stock),
        0,
      );
      return left == null
        ? t("products.optionsCount", { count: p.options.length })
        : t("products.optionsWithStock", { count: p.options.length, left });
    }
    return p.stock == null
      ? t("products.unlimitedStock")
      : t("products.inStock", { count: p.stock });
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">{t("products.title")}</h2>
          <p className="text-sm text-muted-foreground">
            {products
              ? t("products.count", {
                  count: products.length,
                  max: program.maxProductsPerShop,
                })
              : null}
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setEditing("new")}
          disabled={
            shop.status === "closed" ||
            (products ? products.length >= program.maxProductsPerShop : true)
          }
        >
          <IoAddOutline aria-hidden />
          {t("products.add")}
        </Button>
      </div>

      {!shop.trusted ? (
        <p className="rounded-md bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
          {t("products.firstCheckBanner")}
        </p>
      ) : null}
      {!program.sellingEnabled ? (
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
          {t("products.sellingPausedBanner")}
        </p>
      ) : null}

      {query.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : query.isError ? (
        <div className="space-y-2 py-6 text-center text-sm text-muted-foreground">
          <p>{query.error.message || t("products.couldNotLoad")}</p>
          <button
            type="button"
            className="font-medium underline"
            onClick={() => void query.refetch()}
          >
            {t("common.tryAgain")}
          </button>
        </div>
      ) : !products ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {query.data && "message" in query.data && query.data.message
            ? query.data.message
            : t("products.couldNotLoad")}
        </p>
      ) : products.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          <p className="font-medium text-foreground">
            {t("products.emptyTitle")}
          </p>
          <p className="mt-1">{t("products.emptyBody")}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {products.map((p, index) => (
            <li
              key={p.id}
              className="flex items-center gap-3 rounded-md border border-border bg-card p-3 text-card-foreground"
            >
              <ShopPhotoImage photo={p.photos[0]} alt={p.name} size={56} />
              <div className="min-w-0 flex-1 space-y-1">
                <button
                  type="button"
                  onClick={() => setEditing(p)}
                  className="block max-w-full truncate text-left font-medium hover:underline"
                >
                  {p.name}
                </button>
                <p className="text-sm text-muted-foreground">
                  {t("products.summary", {
                    price: priceText(p),
                    category: tShop(`category.${p.category}`),
                    stock: stockText(p),
                  })}
                </p>
                <ProductStateBadges product={p} />
                {p.reviewState === "rejected" && p.reviewReason ? (
                  <p className="text-xs text-destructive">
                    {t("product.rejectedBecause", { reason: p.reviewReason })}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void move(index, -1)}
                  disabled={index === 0 || busy}
                  className="p-2 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  aria-label={t("products.moveUp", { name: p.name })}
                >
                  <FaArrowUp aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => void move(index, 1)}
                  disabled={index === products.length - 1 || busy}
                  className="p-2 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  aria-label={t("products.moveDown", { name: p.name })}
                >
                  <FaArrowDown aria-hidden />
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="p-2 text-muted-foreground hover:text-foreground"
                      aria-label={t("products.more", { name: p.name })}
                    >
                      <IoEllipsisHorizontal aria-hidden />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing(p)}>
                      {t("products.edit")}
                    </DropdownMenuItem>
                    {p.status === "hidden" ? (
                      <DropdownMenuItem
                        onSelect={() => void setStatus(p, "active")}
                      >
                        {t("products.show")}
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem
                        onSelect={() => void setStatus(p, "hidden")}
                      >
                        {t("products.hide")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      className="text-destructive"
                      onSelect={() => void setStatus(p, "archived")}
                    >
                      {t("products.remove")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing ? (
        <ProductEditorDialog
          shop={shop}
          program={program}
          product={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      ) : null}
    </section>
  );
}
